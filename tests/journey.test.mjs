import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { start } from '../server/index.mjs'
import { seedAdmin } from '../scripts/seed-admin.mjs'
import { client, account, pick } from './support/api.mjs'
import { setup, listen } from './support/app.mjs'
import { view } from '../public/views.js'
import { getMatch } from '../public/score.mjs'

test('New fan ranks ahead of labelled samples and sees their own standing', async (t) => {
  const a = await setup(t, { seedFans: true }),
    api = client(a)
  const { user, token } = await api('/api/auth/signup', account)
  const fan = await listen(a, 230)
  await api('/simulate', {}, token, 403)
  await api('/predictions', pick, token)
  await api('/chat', { text: 'Great finish' }, token)
  for (let i = 0; i < 9; i++) a.engine.tick(true)
  await fan.until((rows) =>
    rows.some((d) => d.type === 'leaderboard' && d.leaderboard[0]?.userId === user.id),
  )
  assert.ok(fan.messages.some((d) => d.type === 'chat' && d.message.userId === user.id))
  const { leaderboard, myRank } = await api('/leaderboard', undefined, token)
  assert.equal(myRank, 1)
  assert.equal(leaderboard[0].points, 10)
  assert.ok(
    leaderboard.length > 1 && leaderboard.slice(1).every((d) => d.bot && d.name.startsWith('Demo · ')),
  )
  const m = await api('', undefined, token)
  assert.match(view({ path: '/leaderboard', m, s: getMatch(m), user }), /Your rank<b>#1/)
})
test('Admin seed before first start, no promotion of existing fans, production hides old bots, clock resumes', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-resume-'))
  const opts = {
    path: join(dir, 'match.db'),
    interval: 180,
    port: 0,
    host: '127.0.0.1',
    ai: 'off',
    redis: '',
    seedFans: true,
  }
  const env = { ADMIN_EMAIL: 'admin@example.org', ADMIN_PASSWORD: 'only-for-unit-tests' }
  const { store } = await import('../server/store.mjs')
  const db = store(opts.path)
  await assert.rejects(seedAdmin(db, {}), /ADMIN_EMAIL/)
  await seedAdmin(db, env)
  assert.match(await seedAdmin(db, env), /already exists/)
  assert.equal(db.get('SELECT count(*) n FROM sessions').n, 0)
  db.close()
  let app,
    continued,
    previous = process.env.NODE_ENV
  t.after(async () => {
    if (previous === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previous
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  for (const prod of [false, true]) {
    process.env.NODE_ENV = prod ? 'production' : 'development'
    app = await start(opts)
    const a = {
      ...app,
      ws: 'ws://127.0.0.1:' + app.port + '/ws?matchId=',
      url: 'http://127.0.0.1:' + app.port,
    }
    const api = client(a),
      seq = app.engine.head().seq
    if (prod) assert.equal(seq, continued)
    else assert.equal(seq, 230)
    const socket = await listen(a, seq)
    await socket.until((rows) => rows.some((d) => d.type === 'ball' && d.seq === seq + 1))
    assert.equal(
      (await api('/chat')).messages.some((m) => m.bot),
      !prod,
    )
    assert.equal(
      (await api('/leaderboard')).leaderboard.some((r) => r.bot),
      !prod,
    )
    if (!prod) {
      const { token } = await api('/api/auth/login', { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })
      await api('/simulate', {}, token)
      await api('/api/auth/signup', account)
      await assert.rejects(seedAdmin(app.db, { ...env, ADMIN_EMAIL: account.email }), /fan/)
    }
    continued = app.engine.head().seq
    await app.close()
    app = null
  }
})
