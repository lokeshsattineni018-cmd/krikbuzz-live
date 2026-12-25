import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './support/app.mjs'
import { client, account, pick } from './support/api.mjs'
const signup = '/api/auth/signup',
  login = '/api/auth/login'
const long = 'a'.repeat(500)

test('Public reads, optional guest Ask, bearer-only mutations and admin simulation', async (t) => {
  const a = await setup(t),
    api = client(a)
  const { token, user } = await api(signup, { ...account, role: 'admin' })
  assert.ok(token && user.role === 'fan' && !('password' in user))
  for (const auth of [undefined, token, 'invalid']) {
    assert.deepEqual(await api('/api/health', undefined, auth), { status: 'ok' })
    assert.ok(
      (await api('/api/matches', undefined, auth)).matches.some(
        (m) => m.id === 'demo' && m.status === 'live',
      ),
    )
    assert.deepEqual((await api('/balls?since=229', undefined, auth)).balls, a.engine.history(229))
    assert.deepEqual((await api('/leaderboard', undefined, auth)).leaderboard, [])
    assert.match((await api('/ask', { question: 'score' }, auth)).answer, /156\/4/)
    assert.equal((await api(login, account, auth)).user.id, user.id)
    await api(signup, account, auth, 409)
    await api('/simulate', {}, auth, auth === token ? 403 : 401)
    if (auth !== token) {
      await api('/predictions', pick, auth, 401)
      await api('/chat', { text: 'Hello' }, auth, 401)
    }
  }
  for (const path of ['balls', 'leaderboard', 'chat', 'ask', 'predictions', 'simulate'])
    await api(
      '/api/matches/unknown/' + path,
      ['balls', 'leaderboard'].includes(path) ? undefined : {},
      token,
      404,
    )
  await api('/chat', { text: 'Hello' }, token)
  await api('/predictions', pick, token)
  await api('/predictions', pick, token, 409)
  a.db.run("UPDATE users SET role='admin' WHERE id=?", user.id)
  assert.equal((await api('/simulate', {}, token)).ball.seq, 231)
  a.db.run('UPDATE sessions SET expires=0')
  await api('/simulate', {}, token, 401)
})

test('Every POST rejects malformed, non-object, wrong media type and excessive bodies as JSON', async (t) => {
  const app = await setup(t),
    api = client(app)
  const { token } = await api(signup, account)
  app.db.run("UPDATE users SET role='admin'")
  for (const path of [signup, login, '/predictions', '/chat', '/ask', '/simulate']) {
    for (const body of ['{', 'null', '[]', '42']) await api(path, body, token, 400)
    await api(path, '{}', token, 415, 'text/plain')
    await api(path, { text: 'a'.repeat(9000) }, token, 413)
  }
  await api('/simulate', { runs: 100 }, token, 400)
  assert.equal(app.engine.head().seq, 230)
})

test('Field types, size bounds, bucket spelling, cycle conflicts and missing fields', async (t) => {
  const api = client(await setup(t))
  const { token } = await api(signup, account)
  for (const path of [signup, login]) {
    for (const value of [
      {},
      { email: 1 },
      { email: 'a@b@c.in' },
      { email: long + '@foo.io' },
      { password: [] },
      { password: long },
    ]) {
      await api(path, Object.keys(value).length ? { ...account, ...value } : value, undefined, 400)
    }
  }
  for (const value of [{ name: long }, { name: {} }, { name: ' ' }, { password: 'short' }])
    await api(signup, { ...account, ...value }, token, 400)
  await api(login, { ...account, password: 'incorrect' }, undefined, 401)
  for (const value of [null, {}, [], false, 1, ' ', long]) {
    await api('/ask', { question: value }, token, 400)
    await api('/chat', { text: value }, token, 400)
  }
  for (const op of ['predictions', 'ask', 'chat']) await api('/' + op, {}, token, 400)
  for (const value of [
    { innings: '2' },
    { innings: 3 },
    { over: 0 },
    { over: 21 },
    { over: 19.5 },
    { over: '19' },
    { cycle: '1' },
    ...[1, ['0-5'], '0–5', '5-10', '10+', '11+ ', long].map((bucket) => ({ bucket })),
  ])
    await api('/predictions', { ...pick, ...value }, token, 400)
  for (const over of [18, 20]) await api('/predictions', { ...pick, over }, token, 409)
  for (const [i, bucket] of ['0-5', '6-10', '11+'].entries()) {
    const fan = await api(signup, { ...account, email: 'fan' + i + '@example.org' }, token)
    assert.equal((await api('/predictions', { ...pick, bucket }, fan.token)).bucket, bucket)
  }
})

test('Missing since starts at zero, future is empty and invalid or repeated cursors fail', async (t) => {
  const app = await setup(t),
    api = client(app)
  assert.deepEqual((await api('/balls')).balls, app.engine.history(0))
  for (const since of ['-1', '0.1', 'NaN', 'hello', '', '+1', '1&since=2', '9007199254740992'])
    await api('/balls?since=' + since, undefined, undefined, 400)
  for (const since of [230, 999999]) assert.deepEqual(await api('/balls?since=' + since), { balls: [] })
})
