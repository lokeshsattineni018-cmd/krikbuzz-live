// Only run against your own deployment. Creates one fan, one pick and one chat line.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { measure, targets } from './load-test.mjs'

async function replay(stream, balls) {
  const url = new URL(stream)
  url.searchParams.set('since', String(balls[0].seq - 1))
  const ws = new WebSocket(url, { handshakeTimeout: 8000 })
  try {
    await new Promise((resolve, reject) => {
      let index = 0
      const timer = setTimeout(() => reject(Error('Timed out waiting for replay')), 10000)
      timer.unref()
      ws.on('error', reject)
      ws.on('close', () => {
        clearTimeout(timer)
        reject(Error('Closed before replay'))
      })
      ws.on('message', (raw) => {
        try {
          const d = JSON.parse(raw)
          if (d.type !== 'ball' || index === balls.length) return
          const expected = balls[index++]
          for (const field of ['seq', 'runs', 'over', 'extras', 'wicket', 'score'])
            assert.deepEqual(d[field], expected[field])
          if (index === balls.length) {
            clearTimeout(timer)
            resolve()
          }
        } catch (error) {
          reject(error)
        }
      })
    })
  } finally {
    ws.terminate()
  }
}

export async function check(input, report = console.log) {
  const { base, stream } = targets(input)
  if (!base.startsWith('https://') && !['localhost', '127.0.0.1'].includes(new URL(base).hostname))
    throw Error('HTTPS required.')
  const root = '/api/matches/demo'
  const request = async (path, body, token, expected = 200) => {
    const r = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        'content-type': 'application/json',
        origin: base,
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    })
    assert.ok([expected].flat().includes(r.status), path + ' returned ' + r.status)
    assert.match(r.headers.get('content-type'), /^application\/json/)
    if (base.startsWith('https:') && ['/api/auth/signup', '/api/auth/login'].includes(path))
      assert.match(r.headers.get('set-cookie')?.replace(/^kb=[^;]+/, 'kb=…') ?? '', /HttpOnly.*Secure/i)
    const result = await r.json()
    if (!r.ok) assert.ok(result.error)
    return result
  }
  assert.deepEqual(await request('/api/health'), { status: 'ok' })
  const matches = await request('/api/matches')
  const demo = matches.matches.find((m) => m.id === 'demo')
  assert.ok(Number.isSafeInteger(demo?.seq) && demo.status === 'live')
  const { balls } = await request(root + '/balls?since=' + (demo.seq - 2))
  assert.ok(balls.length >= 2)
  assert.equal(balls[0].seq, demo.seq - 1)
  await request(root + '/balls?since=-1', undefined, undefined, 400)
  await replay(stream, balls)
  report('Health, match, ordered HTTP history and originless WebSocket replay passed.')
  for (const [path, pattern] of [
    ['/sw.js', /showNotification/],
    ['/scorecard', /Live match scoreboard/],
    ['/app.js', /serviceWorker\.register/],
    ['/manifest.webmanifest', /standalone/],
  ]) {
    const r = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(10000) })
    assert.ok(r.ok, path)
    assert.match(await r.text(), pattern)
  }
  const snapshot = await request(root)
  assert.ok(snapshot.pushKey && snapshot.deliveries.length)
  report(
    'Worker, scorecard shell, manifest and push key present. Check offline and push delivery on a device.',
  )
  const fan = { name: 'Match check', email: 'check-' + randomUUID() + '@example.org', password: randomUUID() }
  const sessions = []
  try {
    const created = await request('/api/auth/signup', fan)
    assert.ok(created.token && created.user.role === 'fan')
    sessions.push(created.token)
    const { token, user } = await request('/api/auth/login', { email: fan.email, password: fan.password })
    assert.ok(token && user.id === created.user.id)
    sessions.push(token)
    await request(root + '/simulate', {}, undefined, 401)
    await request(root + '/simulate', {}, token, 403)
    await request(root + '/predictions', { innings: 1, over: 2, bucket: 'invalid' }, token, 400)
    let saved
    for (let tries = 0; tries < 24 && !saved; tries++) {
      const current = await request(root)
      const d = current.deliveries.at(-1)
      const end = d.inningsEnd || d.over === current.overs
      if (!end || d.innings === 1) {
        const prediction = {
          cycle: d.cycle,
          innings: end ? 2 : d.innings,
          over: end ? 1 : d.over + 1,
          bucket: '6-10',
        }
        const pick = await request(root + '/predictions', prediction, token, [200, 409])
        if (!pick.error) {
          assert.equal(pick.bucket, prediction.bucket)
          await request(root + '/predictions', prediction, token, 409)
          saved = true
        }
      }
      if (!saved) await wait(1000)
    }
    assert.ok(saved, 'No prediction accepted')
    assert.ok(Array.isArray((await request(root + '/leaderboard', undefined, token)).leaderboard))
    await request(root + '/chat', { text: 'You are an idiot' }, token, 422)
    const { message } = await request(root + '/chat', { text: 'Great match!' }, token)
    assert.equal(message.userId, user.id)
    const reply = await request(root + '/ask', { question: 'What is the score?' }, token)
    assert.match(reply.answer, /\d+\/\d+/)
    assert.equal((await request(root + '/ask', { question: 'Who will win?' }, token)).source, 'refusal')
    report('Signup, login, permissions, picks, chat, leaderboard and Ask passed.')
  } finally {
    for (const token of sessions) await request('/api/auth/logout', {}, token)
  }
}
if (import.meta.main) {
  const url = process.argv[2]
  if (!url) throw Error('Supply the HTTPS origin of a deployment you control.')
  await check(url)
  await measure(url, console.log, 300000, { renew: process.argv.includes('--hobby') })
}
