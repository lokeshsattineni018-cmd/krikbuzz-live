import test from 'node:test'
import assert from 'node:assert/strict'
import { store } from '../server/store.mjs'
import { createAI } from '../server/ai.mjs'
import { createEngine } from '../server/engine.mjs'
import { setup } from './support/app.mjs'
import { client, account, pick } from './support/api.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const ball = (innings, bat = 0, fields = {}) => ({
  innings,
  bat,
  batter: 'A',
  nonStriker: 'B',
  bowler: 'C',
  ...fields,
})
const first = Array.from({ length: 10 }, () => ball(1, 0, { wicket: { kind: 'Bowled', player: 'A' } }))
const dots = Array.from({ length: 6 }, () => ball(2))
function game(t, deliveries) {
  const db = store(':memory:'),
    ai = createAI('off'),
    events = []
  db.run("INSERT INTO users(id,name,email) VALUES(1,'One','1@example.org'),(2,'Two','2@example.org')")
  const engine = createEngine(db, ai, (d) => events.push(d), {
    interval: 60000,
    book: { teams: [{ name: 'A' }, { name: 'B' }], overs: 20, start: 1, deliveries },
  })
  t.after(() => {
    engine.close()
    ai.close()
    db.close()
  })
  return {
    engine,
    events,
    advance(n) {
      for (let i = 0; i < n; i++) engine.tick(true)
    },
  }
}
const selection = (innings, over, cycle = 1) => ({ innings, over, cycle, bucket: '0-5' })
test('All out mid-over, winning wide and unplayed next over are void, earlier scores survive rollover', (t) => {
  const { engine, events, advance } = game(t, [
    ...first,
    ...dots,
    ball(2),
    ball(2, 0, { extras: { wide: 1 } }),
  ])
  engine.selectPick(1, selection(1, 2))
  advance(8)
  assert.equal(engine.picks(1)[0].status, 'pending')
  assert.deepEqual(engine.board(), [])
  advance(1)
  assert.equal(engine.picks(1)[0].status, 'void')
  assert.throws(() => engine.selectPick(2, selection(1, 3)), { status: 409 })
  engine.selectPick(1, selection(2, 1))
  advance(1)
  engine.selectPick(1, selection(2, 2))
  advance(5)
  assert.equal(engine.board()[0].points, 10)
  advance(1)
  engine.selectPick(2, selection(2, 3))
  advance(1)
  assert.equal(engine.head().inningsEnd, true)
  assert.equal(engine.head().legal, false)
  assert.deepEqual(
    engine.picks(1).map((p) => p.status),
    ['void', 'scored', 'void'],
  )
  assert.equal(engine.picks(2)[0].status, 'void')
  assert.equal(engine.picks(2)[0].points, null)
  assert.deepEqual(
    engine.board().map((p) => [p.userId, p.points, p.completed]),
    [[1, 10, 1]],
  )
  assert.equal(events.at(-1).type, 'leaderboard')
  assert.throws(() => engine.selectPick(1, selection(2, 3)), { status: 409 })
  advance(1)
  assert.equal(engine.head().cycle, 2)
  assert.deepEqual(engine.board(), [])
  assert.deepEqual(engine.picks(1), [])
  assert.equal(engine.board(1)[0].points, 10)
  assert.equal(engine.picks(2, 1)[0].status, 'void')
  assert.throws(() => engine.selectPick(1, selection(1, 2, 1)), { status: 409 })
  engine.selectPick(1, selection(1, 2, 2))
})

test('First no-ball locks, legal sixth-ball win settles exactly once including extras', (t) => {
  const early = first.map((d, i) => ({ ...d, bat: i === 0 ? 1 : 0 }))
  const { engine, advance } = game(t, [
    ...early,
    ball(2, 0, { extras: { noBall: 1 } }),
    ...dots.slice(1),
    ball(2, 1),
  ])
  advance(9)
  engine.selectPick(1, selection(2, 1))
  advance(1)
  assert.throws(() => engine.selectPick(2, selection(2, 1)), { status: 409 })
  advance(5)
  assert.equal(engine.picks(1)[0].status, 'pending')
  advance(1)
  assert.equal(engine.head().inningsEnd, true)
  assert.equal(engine.picks(1)[0].runs, 2)
  assert.equal(engine.picks(1)[0].status, 'scored')
  advance(18)
  assert.deepEqual(
    engine.board(1).map((p) => [p.points, p.completed]),
    [[10, 1]],
  )
})
test('Twelve simultaneous requests over two hubs yield one durable pick and one score', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-race-'))
  const path = join(dir, 'db.sqlite')
  const a = await setup(t, { path }),
    b = await setup(t, { path })
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { token, user } = await client(a)('/api/auth/signup', account)
  const responses = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      fetch((i % 2 ? a : b).url + '/api/matches/demo/predictions', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify(pick),
      }),
    ),
  )
  for (const r of responses) await r.json()
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, ...Array(11).fill(409)])
  for (let n = 0; n < 9; n++) a.engine.tick(true)
  assert.equal(b.engine.picks(user.id).length, 1)
  assert.deepEqual(
    b.engine.board().map((p) => [p.points, p.completed]),
    [[10, 1]],
  )
})
