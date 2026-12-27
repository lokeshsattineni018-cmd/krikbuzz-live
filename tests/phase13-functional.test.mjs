import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import demo from '../src/match.json' with { type: 'json' }
import { getMatch, partnership, striker, tally } from '../public/score.mjs'
import { listen, setup } from './support/app.mjs'

// Use an isolated clock and database per case. No inference providers, external services or fixed passwords.
async function room(t, options = {}) {
  const app = await setup(t, { seedFans: false, ...options })
  const api = async (path, body, auth, expected = 200) => {
    const res = await fetch(app.url + (path.startsWith('/api/') ? path : '/api/matches/demo' + path), {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(auth && { authorization: 'Bearer ' + auth }) },
      body: body && JSON.stringify(body),
    })
    assert.equal(res.status, expected, path)
    const json = await res.json()
    if (expected >= 400) assert.ok(json.error)
    return json
  }
  return { ...app, api }
}

const fan = (id) => ({ name: 'Fan ' + id, email: 'fan' + id + '@example.org', password: randomUUID() })

test('Three complete recorded games balance at every cursor, close both innings and start a clean fourth cycle', async (t) => {
  const { engine, api } = await room(t, { start: 1 })
  const game = (await api('/api/matches')).matches[0]
  assert.equal(game.id, 'demo')
  assert.equal(game.status, 'live')
  assert.equal(game.overs, 20)
  let seq = 0
  for (let cycle = 1; cycle <= 3; cycle++) {
    const tallies = [
      { runs: 0, wickets: 0, legal: 0 },
      { runs: 0, wickets: 0, legal: 0 },
    ]
    for (const raw of demo.deliveries) {
      const d = seq ? engine.tick(true) : engine.head()
      assert.equal(d.cycle, cycle)
      assert.equal(d.seq, ++seq)
      assert.equal(d.innings, raw.innings)
      assert.ok(d.commentary?.trim())
      const side = tallies[d.innings - 1]
      side.runs += raw.bat + Object.values(raw.extras ?? {}).reduce((sum, n) => sum + n, 0)
      if (raw.wicket) side.wickets++
      if (!raw.extras?.wide && !raw.extras?.noBall) side.legal++
      assert.deepEqual(d.score, {
        runs: side.runs,
        wickets: side.wickets,
        overs: Math.floor(side.legal / 6) + '.' + (side.legal % 6),
        crr: side.legal ? ((6 * side.runs) / side.legal).toFixed(2) : null,
      })
      assert.equal(d.inningsEnd, side.legal === 120)
    }
    const snapshot = await api('')
    const final = getMatch(snapshot)
    assert.deepEqual(
      final.scores.map((s) => [s.runs, s.wickets, s.balls]),
      [
        [181, 6, 120],
        [179, 5, 120],
      ],
    )
    assert.equal(final.chase, 'Australia won by 2 runs')
    assert.equal(final.done, true)
    assert.equal(final.rrr, null)
    assert.equal(snapshot.summaries.length, 2)
    assert.ok(snapshot.summaries.every((s) => s.highlights.length === 3))
  }
  const next = engine.tick(true)
  assert.deepEqual([next.cycle, next.innings, next.over, next.number], [4, 1, 1, 1])
  assert.equal((await api('')).deliveries.length, 1)
  const history = await api('/balls?since=0')
  assert.deepEqual(
    history.balls.map((d) => d.seq),
    Array.from({ length: seq + 1 }, (_, i) => i + 1),
  )
  t.diagnostic('Contiguous database log including rollover: ' + history.balls.length + ' deliveries')
})

test('Consecutive extras, no-ball four, triple, wicket, replacement, new bowler and the legal-sixth strike change', () => {
  const deliveries = []
  function record(batter, nonStriker, bat, attrs = {}) {
    deliveries.push({
      innings: 1,
      seq: deliveries.length + 1,
      batter,
      nonStriker,
      bat,
      bowler: 'D',
      ...attrs,
    })
    return tally(deliveries)
  }
  record('A', 'B', 0, { extras: { wide: 1 } })
  const extra = record('A', 'B', 4, { extras: { noBall: 1 } })
  assert.deepEqual([extra.runs, extra.overs, extra.crr, extra.batters[0].b], [6, '0.0', null, 1])
  assert.equal(striker(record('A', 'B', 3)), 'B')
  record('B', 'A', 2)
  assert.equal(striker(record('B', 'A', 1)), 'A')
  assert.equal(striker(record('A', 'B', 0, { wicket: { kind: 'Bowled', player: 'A' } })), null)
  record('C', 'B', 0)
  const end = record('C', 'B', 6)
  assert.equal(striker(end), 'B')
  const side = record('B', 'C', 1, { bowler: 'E' })
  assert.deepEqual([side.runs, side.wickets, side.overs, side.crr], [19, 1, '1.1', '16.29'])
  assert.deepEqual(side.falls, [{ player: 'A', runs: 12, wicket: 1, over: '0.4', seq: 6 }])
  assert.deepEqual(partnership(side), { runs: 7, balls: 3 })
  assert.deepEqual(
    side.batters.map((p) => [p.name, p.r, p.b, p.fours, p.sixes]),
    [
      ['A', 7, 3, 1, 0],
      ['B', 4, 3, 0, 0],
      ['C', 6, 2, 0, 1],
    ],
  )
  assert.deepEqual(
    side.bowlers.map((p) => [p.name, p.r, p.w, p.o, p.econ]),
    [
      ['D', 18, 1, '1.0', '18.00'],
      ['E', 1, 0, '0.1', '6.00'],
    ],
  )
})

function fiveOverBook() {
  const deliveries = []
  for (const innings of [1, 2]) {
    let [batter, nonStriker] = innings === 1 ? ['A', 'B'] : ['C', 'D']
    const overs =
      innings === 1 ? [[], [], ['wide', 4], ['noBallFour', 1], [6, 4]] : [[6, 4, 1], [], [], [], []]
    for (const [i, over] of overs.entries()) {
      let legal = 0
      for (let attempt = 0; legal < 6; attempt++) {
        const play = over[attempt] ?? 0
        const extras = play === 'wide' ? { wide: 1 } : play === 'noBallFour' ? { noBall: 1 } : undefined
        const bat = extras ? (extras.noBall ? 4 : 0) : play
        const bowler = (innings === 1 ? ['C', 'D'] : ['A', 'B'])[i % 2]
        deliveries.push({ innings, batter, nonStriker, bowler, bat, extras })
        if (!extras) legal++
        if ((bat % 2 === 1) !== (legal === 6)) [batter, nonStriker] = [nonStriker, batter]
      }
    }
  }
  return { teams: [{ name: 'First' }, { name: 'Second' }], overs: 5, start: 6, deliveries }
}

test('Five-over fixture: full 3×3 bucket matrix through HTTP, opening illegal balls lock and standings reset', async (t) => {
  const { engine, api, ...app } = await room(t, { book: fiveOverBook() })
  const users = []
  for (let i = 0; i < 3; i++) users.push(await api('/api/auth/signup', fan(i)))
  const spectator = await listen(app, engine.head().seq)
  const totals = [0, 0, 0]
  const buckets = ['0-5', '6-10', '11+']
  let lastBoard
  for (const [innings, over, runs, attempts, matrix] of [
    [1, 2, 0, 6, [10, 3, 0]],
    [1, 3, 5, 7, [10, 3, 0]],
    [1, 4, 6, 7, [3, 10, 3]],
    [1, 5, 10, 6, [3, 10, 3]],
    [2, 1, 11, 6, [0, 3, 10]],
  ]) {
    const pick = { innings, over, cycle: 1, bucket: buckets[0] }
    for (const [i, u] of users.entries()) {
      const res = await api('/predictions', { ...pick, bucket: buckets[i] }, u.token)
      assert.equal(res.status, 'pending')
    }
    await api('/predictions', pick, users[0].token, 409)
    const first = engine.tick(true)
    assert.equal(first.legal, attempts === 6)
    assert.deepEqual([first.innings, first.over], [innings, over])
    const lock = await api('/predictions', pick, users[0].token, 409)
    assert.match(lock.error, /started/)
    for (let j = 1; j < attempts - 1; j++) engine.tick(true)
    assert.equal((await api('/predictions', undefined, users[0].token)).predictions[0].status, 'pending')
    engine.tick(true)
    for (const [i, u] of users.entries()) {
      const settled = (await api('/predictions', undefined, u.token)).predictions[0]
      assert.deepEqual([settled.runs, settled.points, settled.status], [runs, matrix[i], 'scored'])
      totals[i] += matrix[i]
    }
    lastBoard = (await api('/leaderboard')).leaderboard
    const order = [0, 1, 2].sort((a, b) => totals[b] - totals[a] || a - b)
    assert.deepEqual(
      lastBoard.map((r) => [r.rank, r.userId, r.points]),
      order.map((i, j) => [j + 1, users[i].user.id, totals[i]]),
    )
    if (innings === 2) {
      const chase = getMatch(await api(''))
      assert.deepEqual([chase.target, chase.need, chase.left, chase.rrr], [22, 11, 24, '2.75'])
    }
    t.diagnostic(runs + ' runs → ' + matrix.join('/'))
  }
  assert.deepEqual(totals, [26, 29, 16])
  assert.deepEqual(
    lastBoard.map((p) => [p.completed, p.exact, p.close]),
    [
      [5, 2, 3],
      [5, 2, 2],
      [5, 1, 2],
    ],
  )
  await spectator.until((msgs) =>
    msgs.some((m) => m.type === 'leaderboard' && m.leaderboard[0]?.completed === 5),
  )
  assert.deepEqual(spectator.messages.filter((m) => m.type === 'leaderboard').at(-1).leaderboard, lastBoard)
  assert.equal((await api('/leaderboard', undefined, users[1].token)).myRank, 1)
  for (let i = 0; i < 24; i++) engine.tick(true)
  assert.equal(getMatch(await api('')).chase, 'First won by 10 runs')
  engine.tick(true)
  assert.deepEqual((await api('/leaderboard')).leaderboard, [])
  assert.deepEqual(engine.board(1), lastBoard)
  await api('/predictions', { cycle: 1, innings: 1, over: 2, bucket: '0-5' }, users[0].token, 409)
})

test('Independent bearer sessions, expiry, role checks and public response hygiene', async (t) => {
  const { api, db } = await room(t)
  const credentials = fan(1)
  const one = await api('/api/auth/signup', { ...credentials, role: 'admin' })
  const two = await api('/api/auth/login', credentials)
  assert.ok(one.token && two.token && one.token !== two.token)
  for (const session of [one, two]) {
    assert.deepEqual(Object.keys(session.user).sort(), ['email', 'id', 'name', 'role'])
    assert.equal(session.user.role, 'fan')
    assert.deepEqual((await api('/api/auth/me', undefined, session.token)).user, session.user)
  }
  await api('/api/auth/logout', {}, one.token)
  await api('/chat', { text: 'Hi' }, one.token, 401)
  await api('/simulate', {}, two.token, 403)
  await api('/chat', { text: 'Great match!' }, two.token)
  const snapshot = await api('')
  assert.equal(snapshot.user, null)
  const publicData = JSON.stringify(snapshot)
  for (const field of [
    credentials.password,
    credentials.email,
    one.token,
    two.token,
    '"password":',
    '"salt":',
  ])
    assert.ok(!publicData.includes(field))
  db.run("UPDATE users SET role='admin' WHERE id=?", two.user.id)
  assert.equal((await api('/simulate', {}, two.token)).ball.seq, demo.start + 1)
  db.run('UPDATE sessions SET expires=0')
  await api('/simulate', {}, two.token, 401)
  assert.equal((await api('/api/auth/me', undefined, two.token)).user, null)
})

test('Chat limits follow the user across sessions, recover after ten seconds, preserve Unicode and isolate likes', async (t) => {
  const app = await room(t)
  const { api } = app
  const credentials = fan(1)
  const a = await api('/api/auth/signup', credentials)
  const b = await api('/api/auth/login', credentials)
  const reader = await api('/api/auth/signup', fan(2))
  const observer = await listen(app, app.engine.head().seq)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const text = '🏏'.repeat(120)
  assert.equal(text.length, 240)
  const sent = []
  for (const [i, line] of [text, 'बढ़िया चौका!', 'Great shot!', '👏👏👏', 'Go team!'].entries()) {
    const { message } = await api('/chat', { text: line }, i % 2 ? b.token : a.token)
    assert.deepEqual(
      [message.text, message.userId, message.ts, message.seq],
      [line, a.user.id, now, demo.start],
    )
    sent.push(message.id)
  }
  await api('/chat', { text: 'Too early' }, b.token, 429)
  now += 9999
  await api('/chat', { text: 'Still too early' }, a.token, 429)
  await api('/chat', { text: 'You are an idiot!' }, reader.token, 422)
  await api('/chat', { text: '  ' }, reader.token, 400)
  await api('/chat', { text: text + 'x' }, reader.token, 400)
  const { message } = await api('/chat', { text: 'Hello!' }, reader.token)
  sent.push(message.id)
  now++
  sent.push((await api('/chat', { text: 'Recovered' }, a.token)).message.id)
  await observer.until((messages) => messages.some((m) => m.message?.text === 'Recovered'))
  assert.deepEqual(
    observer.messages.filter((m) => m.type === 'chat').map((m) => m.message.id),
    sent,
  )
  assert.deepEqual(
    (await api('/chat')).messages.map((m) => m.id),
    sent,
  )
  assert.equal((await api('/like', { id: message.id }, a.token)).likes, 1)
  for (const [user, liked] of [
    [b, 1],
    [reader, 0],
  ]) {
    const fresh = (await api('', undefined, user.token)).chat.find((m) => m.id === message.id)
    assert.deepEqual([fresh.liked, fresh.likes], [liked, 1])
  }
  assert.equal((await api('/like', { id: message.id }, b.token)).likes, 0)
})

test('Chat snapshot retains ordered latest 80 for this cycle, older messages stay persisted', async (t) => {
  const { db, api } = await room(t)
  const { user } = await api('/api/auth/signup', fan(1))
  for (let i = 1; i <= 81; i++)
    db.run(
      'INSERT INTO chat(cycle,user,text,ts,seq) VALUES(?,?,?,?,?)',
      1,
      user.id,
      'Fixture ' + i,
      Date.now(),
      demo.start,
    )
  assert.deepEqual(
    (await api('/chat')).messages.map((m) => m.id),
    Array.from({ length: 80 }, (_, i) => i + 2),
  )
  assert.equal(db.get('SELECT count(*) n FROM chat').n, 81)
})
