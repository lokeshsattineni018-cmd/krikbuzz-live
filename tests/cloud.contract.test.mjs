import test from 'node:test'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { application } from '../cloud/server.mjs'
import { memory } from './support/room.mjs'
import { client, account, pick } from './support/api.mjs'
import { listen } from './support/app.mjs'
import { check } from '../scripts/post-deploy.mjs'
import { measure } from '../scripts/load-test.mjs'
import { project } from '../cloud/match.mjs'
import { seedAdmin } from '../scripts/seed-admin.mjs'
import { connect } from '../cloud/postgres.mjs'

async function launch(t, repo, gemini, renewal) {
  const a = application(repo, gemini, renewal)
  await new Promise((r) => a.server.listen(0, '127.0.0.1', r))
  t.after(() => a.close())
  const host = '127.0.0.1:' + a.server.address().port
  return { url: 'http://' + host, ws: 'ws://' + host + '/ws?matchId=' }
}
test('Cloud routes, session, replay, moderation and predictions survive instance replacement', async (t) => {
  let now = Date.now()
  const repo = memory(() => now)
  const app = await launch(t, repo),
    one = client(app)
  assert.deepEqual(await one('/api/server?kbroute=api/health'), { status: 'ok' })
  const { token, user } = await one('/api/auth/signup', account)
  const other = await launch(t, repo),
    two = client(other)
  assert.deepEqual((await two('/api/auth/me', undefined, token)).user, user)
  const stream = await listen({ ...app, ws: app.ws.replace('/ws?', '/api/server?kbroute=ws&') }, 229)
  t.after(() => stream.socket.terminate())
  await stream.until((rows) => rows.some((r) => r.seq === 230))
  await two('/chat', { text: 'You are an idiot' }, token, 422)
  await two('/chat', { text: 'Great match' }, token)
  await stream.until((rows) => rows.some((r) => r.type === 'chat'))
  assert.deepEqual(
    (await one('/chat')).messages.map((m) => m.text),
    ['Great match'],
  )
  for (let i = 0; i < 3; i++) await two('/chat', { text: 'Nice shot' }, token)
  await one('/chat', { text: 'Nice shot' }, token, 429)
  await two('/simulate', {}, token, 403)
  assert.equal((await one('/ask', { question: 'Who will win?' }, token)).source, 'refusal')
  const race = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      fetch((i % 2 ? app : other).url + '/api/matches/demo/predictions', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify(pick),
      }),
    ),
  )
  assert.equal(race.filter((r) => r.status === 200).length, 1)
  assert.equal(race.filter((r) => r.status === 409).length, 11)
  const snap = await one('')
  const state = (await repo.read()).state
  const final = state.balls.find((d) => d.innings === 2 && d.over === 19 && d.number === 6 && d.legal)
  now += (final.position + 1 - 230) * 2500
  assert.equal((await two('/leaderboard', undefined, token)).myRank, 1)
  assert.equal((await two('/predictions', undefined, token)).predictions[0].status, 'scored')
  await stream.until((rows) => rows.some((r) => r.type === 'leaderboard'))
  now += 2500 * 500
  const three = client(await launch(t, repo))
  assert.equal((await three('')).pushKey, snap.pushKey)
  const history = (await three('/balls?since=0')).balls
  assert.equal(history.length, final.position + 501)
  assert.ok(history.every((d, i) => d.seq === i + 1 && d.score.runs === d.total))
  assert.deepEqual(history.slice(0, 230), snap.deliveries)
  await three('/balls?since=-1', undefined, token, 400)
  await three('/balls?since=1&since=2', undefined, token, 400)
  await three('/api/auth/logout', {}, token)
  assert.equal((await one('/api/auth/me', undefined, token)).user, null)
})
test('Cloud manual tick appends an immutable clock segment and admin roles survive a cold start', async (t) => {
  let now = Date.now()
  const repo = memory(() => now)
  await repo.write(async (state, ms) => {
    const room = project(state, ms)
    await seedAdmin(room.db, { ADMIN_EMAIL: account.email, ADMIN_PASSWORD: account.password })
    room.save()
    room.close()
  })
  const api = client(await launch(t, repo))
  const { token } = await api('/api/auth/login', account)
  now += 1700
  assert.equal((await api('/simulate', {}, token)).ball.seq, 231)
  now += 2500
  const { balls } = await api('/balls?since=229')
  assert.deepEqual(
    balls.map((d) => d.ts),
    [now - 4200, now - 2500, now],
  )
})
test('Cloud API and 50 sockets on a time-based match', async (t) => {
  const a = await launch(t, memory())
  await check(a.url, () => {})
  const load = await launch(t, memory(Date.now, 150))
  const r = await measure(load.url, () => {}, 4400, { renew: true })
  assert.equal(r.renewed, 40)
  assert.equal(r.received, r.expected)
  assert.equal(r.recovered, 10)
})
test(
  'PostgreSQL persists state, rolls back failures and serializes concurrent writes',
  { skip: !process.env.KB_TEST_POSTGRES },
  async (t) => {
    const repo = await connect(process.env.KB_TEST_POSTGRES)
    t.after(() => repo.close())
    const id = randomUUID()
    await repo.read()
    await assert.rejects(
      repo.write((s) => {
        s[id] = 42
        throw Error('rollback')
      }),
      /rollback/,
    )
    assert.equal((await repo.read()).state[id], undefined)
    await Promise.all(
      Array.from({ length: 8 }, () =>
        repo.write((s) => {
          s[id] = (s[id] || 0) + 1
        }),
      ),
    )
    const r = await repo.read()
    assert.equal(r.state[id], 8)
    assert.equal((await repo.read(r.revision)).state, null)
    await check((await launch(t, repo)).url, () => {})
  },
)

test('A single validated Gemini batch survives replacement. 429 keeps fallback and persists cooldown', async (t) => {
  const { provision } = await import('../scripts/cloud-admin.mjs')
  const env = { GEMINI_API_KEY: 'mock-only' }
  const repo = memory()
  let attempts = 0
  const limited = async () => {
    attempts++
    return Response.json({ error: { code: 429 } }, { status: 429 })
  }
  for (let i = 0; i < 2; i++) assert.match(await provision(repo, 'commentary', env, limited), /No verified/)
  assert.equal(attempts, 1)
  assert.ok((await repo.read()).state.balls.every((b) => b.source === 'scorebook'))
  const other = memory()
  let calls = 0
  const ok = async (_, r) => {
    calls++
    const schema = JSON.parse(r.body).generationConfig.responseJsonSchema
    const lines = Object.fromEntries(
      Object.entries(schema.properties).map(([k, v]) => [k, v.items.enum.slice(0, 2)]),
    )
    return Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(lines) }] } }],
    })
  }
  assert.match(await provision(other, 'commentary', env, ok), /Verified/)
  assert.equal(calls, 1)
  const api = client(await launch(t, other))
  assert.ok((await api('')).deliveries.every((d) => d.provider === 'gemini'))
})

test('Cloud POST validation returns JSON and failed storage never issues a cookie', async (t) => {
  const repo = memory()
  const app = await launch(t, repo),
    api = client(app)
  await api('/api/auth/signup', '{', null, 400)
  await api('/api/auth/signup', account, null, 415, 'text/plain')
  await api('/api/auth/signup', { ...account, name: 'a\0b' }, null, 400)
  await api('/api/auth/signup', { ...account, name: 'a'.repeat(9000) }, null, 413)
  const rollback = repo.write
  repo.write = (fn) =>
    rollback(async (...args) => {
      await fn(...args)
      throw Object.assign(Error('commit unavailable'), { status: 503 })
    })
  const response = await fetch(app.url + '/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(account),
  })
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('set-cookie'), null)
  assert.deepEqual((await repo.read()).state.tables.users, [])
})

test('Cloud deadline closes after a live ball, never during replay, and preserves the resume cursor', async (t) => {
  let now = Date.now()
  const app = await launch(
    t,
    memory(() => now),
    null,
    () => 0,
  )
  const stream = await listen(app, 228)
  const closed = once(stream.socket, 'close', { signal: AbortSignal.timeout(3000) })
  await stream.until((rows) => rows.some((d) => d.seq === 230))
  now += 2500
  const [code] = await closed
  assert.equal(code, 1012)
  const seqs = (client) => client.messages.filter((d) => d.type === 'ball').map((d) => d.seq)
  assert.deepEqual(seqs(stream), [229, 230, 231])
  now += 5000
  const resumed = await listen(app, seqs(stream).at(-1))
  await resumed.until((rows) => rows.some((d) => d.seq === 233))
  assert.deepEqual(seqs(resumed), [232, 233])
})
