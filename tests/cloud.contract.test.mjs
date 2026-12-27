import test from 'node:test'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { application } from '../cloud/server.mjs'
import { memory } from './support/room.mjs'
import { client, account, pick } from './support/api.mjs'
import { listen } from './support/app.mjs'
import { check } from '../scripts/post-deploy.mjs'
import { measure } from '../scripts/load-test.mjs'
import { activeInterval, ballInterval, initial, project, retune, timeline } from '../cloud/match.mjs'
import { seedAdmin } from '../scripts/seed-admin.mjs'
import { connect, normalizePostgresUrl } from '../cloud/postgres.mjs'

async function launch(t, repo, gemini, renewal, interval) {
  const a = application(repo, gemini, renewal, interval)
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
  const load = await launch(t, memory(Date.now, 150), null, undefined, 150)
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

test(
  'PostgreSQL retunes legacy 2500 ms state to BALL_MS=2000 idempotently without shifting history',
  { skip: !process.env.KB_TEST_POSTGRES },
  async (t) => {
    const dbUrl = new URL(process.env.KB_TEST_POSTGRES)
    assert.ok(['localhost', '127.0.0.1'].includes(dbUrl.hostname))
    const repo = await connect(process.env.KB_TEST_POSTGRES)
    t.after(() => repo.close())

    const priorBallMs = process.env.BALL_MS
    t.after(() => {
      if (priorBallMs === undefined) delete process.env.BALL_MS
      else process.env.BALL_MS = priorBallMs
    })

    await repo.read()
    const backup = structuredClone((await repo.read()).state)
    try {
      await repo.write((state, ms) => {
        const legacy = initial(ms, 2500)
        for (const s of legacy.segments) delete s.interval
        legacy.interval = 2500
        for (const k of Object.keys(state)) delete state[k]
        Object.assign(state, legacy)
      })
      const seeded = await repo.read()
      assert.equal(seeded.state.interval, 2500)
      assert.equal(seeded.state.segments.length, 1)
      assert.equal('interval' in seeded.state.segments[0], false)

      const beforeClock = timeline(seeded.state, seeded.now)
      const beforeHead = beforeClock.head()
      const beforeHistory = beforeClock.history(0, 500)

      process.env.BALL_MS = '2000'
      let retuneNow, currentAtRetune
      const changed = await repo.write((state, ms) => {
        retuneNow = ms
        currentAtRetune = timeline(state, ms).head()
        return retune(state, ms, ballInterval())
      })
      assert.equal(changed, true)

      const after = await repo.read()
      assert.equal(after.state.interval, 2000)
      assert.equal(activeInterval(after.state), 2000)
      assert.equal(after.state.segments.length, 2)
      assert.deepEqual(after.state.segments[0], { ...seeded.state.segments[0], interval: 2500 })
      assert.deepEqual(after.state.segments[1], {
        seq: currentAtRetune.seq,
        ts: currentAtRetune.ts,
        interval: 2000,
      })

      const afterClock = timeline(after.state, retuneNow)
      assert.equal(afterClock.head().seq, beforeHead.seq)
      assert.equal(afterClock.head().seq, currentAtRetune.seq)
      assert.deepEqual(afterClock.history(0, 500), beforeHistory)

      assert.equal(timeline(after.state, currentAtRetune.ts + 1999).head().seq, currentAtRetune.seq)
      const next1 = timeline(after.state, currentAtRetune.ts + 2000).head()
      const next2 = timeline(after.state, currentAtRetune.ts + 4000).head()
      assert.equal(next1.seq, currentAtRetune.seq + 1)
      assert.equal(next1.ts - currentAtRetune.ts, 2000)
      assert.equal(next2.seq, currentAtRetune.seq + 2)
      assert.equal(next2.ts - next1.ts, 2000)

      const second = await repo.write((state, ms) => retune(state, ms, ballInterval()))
      assert.equal(second, false)
      const afterSecond = await repo.read()
      assert.equal(afterSecond.state.segments.length, 2)
      assert.deepEqual(afterSecond.state.segments, after.state.segments)
    } finally {
      await repo.write((state) => {
        for (const k of Object.keys(state)) delete state[k]
        Object.assign(state, backup)
      })
    }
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

test('BALL_MS clamps cleanly, defaults to 2500 when unset, and retunes 2500 to 2000 without shifting history', async (t) => {
  assert.equal(ballInterval(undefined), 2500)
  assert.equal(ballInterval(''), 2500)
  assert.equal(ballInterval('0'), 2500)
  assert.equal(ballInterval('abc'), 2500)
  assert.equal(ballInterval('500'), 1000)
  assert.equal(ballInterval('2000'), 2000)
  assert.equal(ballInterval('5000'), 2750)

  const prior = process.env.BALL_MS
  delete process.env.BALL_MS
  t.after(() => {
    if (prior === undefined) delete process.env.BALL_MS
    else process.env.BALL_MS = prior
  })

  let now = Date.UTC(2026, 11, 26, 10, 0, 0)
  const freshDefault = initial(now)
  assert.equal(freshDefault.interval, 2500)
  assert.equal(timeline(freshDefault, now).head().seq, 230)
  assert.equal(timeline(freshDefault, now + 2000).head().seq, 230)
  assert.equal(timeline(freshDefault, now + 2500).head().seq, 231)

  // Simulate an existing persisted Neon state whose segments predate per-segment interval fields.
  const repo = memory(() => now, 2500)
  await repo.write((state) => {
    for (const s of state.segments) delete s.interval
    state.segments.push({ seq: 231, ts: now + 1500 })
  })
  now += 4000 // 232 fired at now_initial + 4000 (2500 ms after 231).
  const before = (await repo.read()).state
  const priorBalls = timeline(before, now).history(0, 500)
  assert.equal(priorBalls.length, 232)
  assert.equal(priorBalls.at(-1).ts, now)

  // When BALL_MS is unset, an existing 2500 ms room stays at 2500 ms.
  const unchanged = client(await launch(t, repo))
  assert.equal((await unchanged('/balls?since=231')).balls.length, 1)
  now += 2000
  assert.equal((await unchanged('/balls?since=232')).balls.length, 0)
  now += 500
  assert.equal((await unchanged('/balls?since=232')).balls[0].seq, 233)

  // Transition 2500 -> 2000 mid-interval (1200 ms after seq 233): end does not jump and history stays fixed.
  const historyBefore = (await unchanged('/balls?since=0')).balls
  assert.equal(historyBefore.length, 233)
  now += 1200
  process.env.BALL_MS = '2000'
  const app = await launch(t, repo),
    api = client(app)
  const stream = await listen(app, 229)
  t.after(() => stream.socket.terminate())
  await stream.until((rows) => rows.filter((d) => d.type === 'ball').length === 4)

  const afterRetune = (await api('/balls?since=0')).balls
  assert.equal(afterRetune.length, 233)
  assert.deepEqual(afterRetune, historyBefore)

  now += 799 // 1999 ms after seq 233
  assert.equal((await api('/balls?since=233')).balls.length, 0)
  now += 1 // 2000 ms after seq 233
  await stream.until((rows) => rows.some((d) => d.seq === 234))
  now += 2000
  await stream.until((rows) => rows.some((d) => d.seq === 235))

  const boundaryHttp = (await api('/balls?since=229')).balls
  const boundaryWs = stream.messages.filter((d) => d.type === 'ball')
  assert.deepEqual(boundaryWs, boundaryHttp)
  assert.deepEqual(
    boundaryHttp.map((d) => d.seq),
    [230, 231, 232, 233, 234, 235],
  )
  assert.equal(boundaryHttp[3].ts - boundaryHttp[2].ts, 2500)
  assert.equal(boundaryHttp[4].ts - boundaryHttp[3].ts, 2000)
  assert.equal(boundaryHttp[5].ts - boundaryHttp[4].ts, 2000)

  // If >= new interval elapsed under the old 2500 ms clock, retune preserves all past seqs and advances one step.
  let lateNow = Date.UTC(2026, 11, 26, 11, 0, 0)
  const lateState = initial(lateNow, 2500)
  const lateBefore = timeline(lateState, lateNow).history(0, 500)
  lateNow += 2200
  assert.equal(retune(lateState, lateNow, 2000), true)
  const lateAfter = timeline(lateState, lateNow).history(0, 500)
  assert.deepEqual(lateAfter.slice(0, 230), lateBefore)
  assert.equal(lateAfter.length, 231)
  assert.equal(lateAfter[230].ts, lateNow)
  assert.equal(timeline(lateState, lateNow + 2000).head().seq, 232)
})

test('normalizePostgresUrl upgrades weak pg SSL aliases to verify-full and eliminates SECURITY WARNING', async () => {
  assert.equal(
    normalizePostgresUrl('postgresql://u:p@ep.neon.tech/neondb?sslmode=require&channel_binding=require'),
    'postgresql://u:p@ep.neon.tech/neondb?sslmode=verify-full&channel_binding=require',
  )
  assert.equal(
    normalizePostgresUrl('postgres://u:p@ep.neon.tech/neondb?sslmode=prefer'),
    'postgres://u:p@ep.neon.tech/neondb?sslmode=verify-full',
  )
  assert.equal(
    normalizePostgresUrl('postgres://u:p@ep.neon.tech/neondb?sslmode=VERIFY-CA'),
    'postgres://u:p@ep.neon.tech/neondb?sslmode=verify-full',
  )
  assert.equal(
    normalizePostgresUrl('postgresql://u:p@ep.neon.tech/neondb?sslmode=verify-full'),
    'postgresql://u:p@ep.neon.tech/neondb?sslmode=verify-full',
  )
  assert.equal(
    normalizePostgresUrl('postgresql://postgres:postgres@127.0.0.1:5432/krikbuzz?sslmode=disable'),
    'postgresql://postgres:postgres@127.0.0.1:5432/krikbuzz?sslmode=disable',
  )
  assert.equal(
    normalizePostgresUrl('postgresql://u:p@ep.neon.tech/neondb?uselibpqcompat=true&sslmode=require'),
    'postgresql://u:p@ep.neon.tech/neondb?uselibpqcompat=true&sslmode=require',
  )
  assert.equal(
    normalizePostgresUrl('postgresql://postgres:postgres@127.0.0.1:5432/krikbuzz'),
    'postgresql://postgres:postgres@127.0.0.1:5432/krikbuzz',
  )

  const runFile = promisify(execFile)
  const { stdout, stderr } = await runFile(process.execPath, [
    '--input-type=module',
    '-e',
    `import { connect } from './cloud/postgres.mjs';
     const repo = await connect('postgresql://u:p@127.0.0.1:1/db?sslmode=require');
     await repo.read().catch(() => {});
     await repo.close();`,
  ])
  assert.doesNotMatch(stdout + stderr, /SECURITY WARNING|sslmode=verify-full/)
})

test(
  'cloud-admin cleanup backs up outside repo with 0600, previews dry-run, removes only qa-fan data via repo.write',
  { skip: !process.env.KB_TEST_POSTGRES },
  async (t) => {
    const { cleanup } = await import('../scripts/cloud-admin.mjs')
    const { mkdtempSync, readFileSync, rmSync, statSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const repo = await connect(process.env.KB_TEST_POSTGRES)
    t.after(() => repo.close())

    const backupDir = mkdtempSync(join(tmpdir(), 'kb-cleanup-'))
    t.after(() => rmSync(backupDir, { recursive: true, force: true }))
    const backupFile = join(backupDir, 'backup.json')

    await repo.write(async (state, now) => {
      const room = project(state, now)
      try {
        for (const t of ['likes', 'chat', 'picks', 'votes', 'sessions', 'subscriptions', 'limits', 'gemini_cache', 'gemini_requests', 'users']) {
          room.db.run('DELETE FROM ' + t)
        }
        await seedAdmin(room.db, { ADMIN_EMAIL: 'admin@krikbuzz.live', ADMIN_PASSWORD: 'AdminPassword123!' })
        room.db.run(
          "INSERT INTO users(id,email,name,salt,password,role,bot) VALUES (2,'judge@gmail.com','Judge Fan','s','h','fan',0)",
        )
        room.db.run(
          "INSERT INTO users(id,email,name,salt,password,role,bot) VALUES (3,'qa-fan-test-1@example.com','QA Fan 1','s','h','fan',0)",
        )
        room.db.run(
          "INSERT INTO users(id,email,name,salt,password,role,bot) VALUES (4,'legacy-uuid@example.org','Release check','s','h','fan',0)",
        )
        room.db.run("INSERT INTO picks(cycle,innings,over_no,user,bucket,runs,points) VALUES (1,1,2,2,'0-5',5,10)")
        room.db.run("INSERT INTO picks(cycle,innings,over_no,user,bucket,runs,points) VALUES (1,1,2,3,'11+',5,0)")
        room.db.run("INSERT INTO picks(cycle,innings,over_no,user,bucket,runs,points) VALUES (1,1,2,4,'6-10',5,3)")
        room.db.run("INSERT INTO chat(id,cycle,user,text,ts,seq) VALUES (1,1,2,'Keep judge message',1000,10)")
        room.db.run("INSERT INTO chat(id,cycle,user,text,ts,seq) VALUES (2,1,3,'Remove qa-fan message',1001,11)")
        room.db.run('INSERT INTO likes(message,user) VALUES (2,2)')
        room.db.run('INSERT INTO likes(message,user) VALUES (1,3)')
        room.db.run("INSERT INTO votes(cycle,user,team) VALUES (1,3,1)")
        room.db.run("INSERT INTO sessions(hash,user,expires) VALUES ('tok-qa',3,?)", now + 60000)
        room.db.run("INSERT INTO gemini_cache(id,result,expires) VALUES ('cache-1','{}',?)", now + 60000)
        room.db.run("INSERT INTO gemini_requests(ts,units,kind) VALUES (?,1,'ask')", now)
        state.balls[0].source = 'model'
        state.balls[0].provider = 'gemini'
        state.balls[0].commentary = 'Verified line.'
        room.save()
      } finally {
        room.close()
      }
    })

    await assert.rejects(cleanup(repo, { apply: false, backupPath: join(process.cwd(), 'bad-backup.json') }), /outside the repository/)
    await assert.rejects(cleanup(repo, { apply: false, backupPath: backupFile, ids: [1] }), /non-fan account/)

    const dry = await cleanup(repo, { apply: false, backupPath: backupFile })
    assert.equal(dry.mode, 'dry-run')
    assert.equal(dry.backup.mode, '0600')
    assert.equal(statSync(backupFile).mode & 0o777, 0o600)
    assert.deepEqual(dry.remove.users.map((u) => u.email), ['qa-fan-test-1@example.com'])
    assert.equal(dry.remove.counts.picks, 1)
    assert.equal(dry.remove.counts.chat, 1)
    assert.equal(dry.remove.counts.likes, 2)
    assert.equal(dry.remove.counts.votes, 1)
    assert.equal(dry.remove.counts.sessions, 1)

    const appliedDefault = await cleanup(repo, { apply: true, backupPath: backupFile })
    assert.equal(appliedDefault.mode, 'applied')
    assert.deepEqual(appliedDefault.remaining.users.map((u) => u.email), [
      'admin@krikbuzz.live',
      'judge@gmail.com',
      'legacy-uuid@example.org',
    ])

    const appliedExplicit = await cleanup(repo, { apply: true, backupPath: backupFile, ids: [4] })
    assert.deepEqual(appliedExplicit.removed.users.map((u) => u.email), ['legacy-uuid@example.org'])
    assert.deepEqual(appliedExplicit.remaining.users.map((u) => u.email), ['admin@krikbuzz.live', 'judge@gmail.com'])
    assert.equal(appliedExplicit.remaining.picksTotal, 1)
    assert.equal(appliedExplicit.remaining.chatTotal, 1)
    assert.equal(appliedExplicit.preserved.geminiCacheEntries, 1)
    assert.equal(appliedExplicit.preserved.geminiRequestsCount, 1)

    const { state: afterState, now } = await repo.read(0)
    assert.equal(afterState.balls[0].provider, 'gemini')
    const checkRoom = project(afterState, now)
    try {
      assert.equal(checkRoom.db.get('SELECT COUNT(*) AS n FROM likes').n, 0)
      assert.equal(checkRoom.db.get('SELECT COUNT(*) AS n FROM votes').n, 0)
      assert.equal(checkRoom.db.get('SELECT COUNT(*) AS n FROM sessions').n, 0)
      const backedUp = JSON.parse(readFileSync(backupFile, 'utf8'))
      assert.ok(backedUp.tables.users.length >= 3)
    } finally {
      checkRoom.close()
    }
  },
)

test('Cloud push accepts padded keys, notify.windows.com, and legacy states without ai_events', async (t) => {
  const repo = memory()
  // Simulate an older persisted state snapshot predating ai_events.
  await repo.write((state) => {
    delete state.tables.ai_events
  })
  const app = await launch(t, repo)
  const api = client(app)
  const { token } = await api('/api/auth/signup', { ...account, email: 'push-pad@example.org' })
  await api(
    '/push',
    {
      subscription: {
        endpoint: 'https://notify.windows.com/wns2/test-channel',
        keys: { p256dh: 'A'.repeat(86) + '==', auth: 'B'.repeat(22) + '==' },
      },
    },
    token,
  )
  await api(
    '/push',
    {
      subscription: {
        endpoint: 'https://notify.windows.com/wns2/test-channel',
        keys: { p256dh: 'A'.repeat(86) + '==', auth: 'B'.repeat(22) + '==' },
      },
      remove: true,
    },
    token,
  )
  assert.equal((await repo.read()).state.tables.subscriptions.length, 0)
})

test(
  'PostgreSQL FOR UPDATE lock is released before slow Gemini HTTP calls',
  { skip: !process.env.KB_TEST_POSTGRES },
  async (t) => {
    const repo = await connect(process.env.KB_TEST_POSTGRES, 'kb_pg_lock_' + process.pid)
    t.after(() => repo.close())
    let enteredFetch
    const fetchStarted = new Promise((r) => {
      enteredFetch = r
    })
    const gemini = {
      env: { GEMINI_API_KEY: 'pg-lock-test-key', GEMINI_RPM: '20', GEMINI_RPD: '20', GEMINI_TIMEOUT_MS: '2500' },
      fetchImpl: async (_, req) => {
        enteredFetch?.()
        enteredFetch = null
        await new Promise((r) => setTimeout(r, 900))
        const schema = JSON.parse(req.body).generationConfig.responseJsonSchema
        const answer = Object.fromEntries(
          Object.entries(schema.properties).map(([k, field]) => [k, field.enum.at(-1)]),
        )
        return Response.json({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(answer) }] } }],
        })
      },
    }
    const app = await launch(t, repo, gemini)
    const api = client(app)
    const slowAsk = api('/ask', { question: 'top scorer' })
    await fetchStarted

    const startedAt = performance.now()
    const fan = await api('/api/auth/signup', { ...account, email: 'pg-concurrent-' + randomUUID() + '@example.org' })
    const match = await api('')
    const openOver = match.deliveries.at(-1).over + 1
    await api(
      '/predictions',
      { cycle: match.cycle, innings: match.deliveries.at(-1).innings, over: openOver, bucket: '6-10' },
      fan.token,
    )
    const lockElapsed = performance.now() - startedAt
    assert.ok(lockElapsed < 350, 'PostgreSQL writes blocked behind Gemini HTTP: ' + lockElapsed + 'ms')

    const askRes = await slowAsk
    assert.equal(askRes.provider, 'gemini')
  },
)
