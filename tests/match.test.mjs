import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getMatch, tally, rate, overs, striker, bucket, points, ballLabel } from '../public/score.mjs'

const match = JSON.parse(readFileSync(new URL('../src/match.json', import.meta.url)))
const start = getMatch(match, match.start)
const ball = (bat = 0, extras) => ({ innings: 2, batter: 'A', nonStriker: 'B', bowler: 'C', bat, extras })
const over = (runs) => runs.map((r) => ball(r))
function chase(runs) {
  const first = over([0, 2, 0, 0, 0, 2]).map((d) => ({ ...d, innings: 1 }))
  return getMatch({ ...match, overs: 1, deliveries: first.concat(over(runs)) })
}

test('The log is sequenced, and the scorecard balances at every replay cursor', () => {
  for (const d of match.deliveries) {
    assert.equal(match.deliveries[d.seq - 1], d)
    for (const s of getMatch(match, d.seq).scores) {
      assert.equal(s.batters.reduce((x, b) => x + b.r, 0) + s.extraRuns, s.runs)
      assert.equal(
        s.bowlers.reduce((x, p) => x + p.balls, 0),
        s.balls,
      )
      assert.equal(
        s.bowlers.reduce((x, p) => x + p.r, 0) + (s.extras.bye || 0) + (s.extras.legBye || 0),
        s.runs,
      )
      assert.ok(s.groups.every((g) => g.balls <= 6))
    }
  }
})
test('Stored opening cursor displays the right teams, totals, chase and rates', () => {
  const {
    scores: [aus, ind],
    target,
    need,
    left,
    rrr,
    chase,
  } = start
  assert.deepEqual([aus.runs, aus.wickets, aus.overs], [181, 6, '20.0'])
  assert.deepEqual([ind.runs, ind.wickets, ind.overs, ind.crr, ind.extraRuns], [156, 4, '17.3', '8.91', 5])
  assert.deepEqual(
    [target, need, left, rrr, chase],
    [182, 26, 15, '10.40', 'India need 26 runs from 15 balls'],
  )
  assert.deepEqual(ind.current.deliveries.map(ballLabel), ['1', '0', '6'])
  assert.equal(ind.current.number, 18)
})
test('Batting and bowling use balls faced and legal balls respectively', () => {
  assert.deepEqual(start.active.batters[2], {
    name: 'D. Rao',
    r: 68,
    b: 41,
    fours: 6,
    sixes: 4,
    sr: '165.85',
  })
  assert.deepEqual(start.active.bowlers[0], {
    name: 'J. Hart',
    balls: 21,
    o: '3.3',
    m: 0,
    r: 34,
    w: 1,
    econ: '9.71',
  })
})
test('Wickets include only the deliveries reached at the cursor', () => {
  const falls = (s) => s.active.falls.map((f) => [f.player, f.runs, f.wicket, f.over])
  assert.deepEqual(falls(start), [
    ['R. Nair', 36, 1, '3.5'],
    ['A. Verma', 51, 2, '5.4'],
    ['S. Patel', 95, 3, '10.5'],
    ['M. Dev', 108, 4, '13.3'],
  ])
  assert.deepEqual(falls(getMatch(match, match.start + 1)).at(-1), ['D. Rao', 156, 5, '17.4'])
})
test('Changing either innings alters the chase and subsequent wicket totals independently', () => {
  const edited = structuredClone(match)
  edited.deliveries[0].bat += 2
  const s = getMatch(edited, match.start)
  assert.deepEqual([s.target, s.need, s.rrr], [184, 28, '11.20'])
  edited.deliveries.find((d) => d.innings === 2 && d.bat === 4).bat = 0
  const t = getMatch(edited, match.start)
  assert.equal(t.chase, 'India need 32 runs from 15 balls')
  assert.equal(t.rrr, '12.80')
  assert.deepEqual(
    t.active.falls.map((w) => w.runs),
    [32, 47, 91, 104],
  )
})
test('Wides and no-balls add runs without consuming a legal ball', () => {
  const s = tally([
    ball(0, { wide: 2 }),
    ball(4, { noBall: 1 }),
    ball(0, { bye: 1 }),
    ball(0, { legBye: 2 }),
    ...over([0, 1, 0, 0, 1]),
  ])
  assert.deepEqual([s.balls, s.overs, s.runs, s.extraRuns, s.bowlers[0].r], [7, '1.1', 12, 6, 9])
  assert.equal(s.groups[0].deliveries.length, 8)
  assert.equal(s.groups[0].runs, 11)
  assert.equal(s.batters[0].b, 8)
  assert.equal(s.groups[1].runs, 1)
  assert.equal(overs(119), '19.5')
})
test('A maiden needs six legal deliveries and may include byes', () => {
  const seq = [ball(0, { bye: 2 }), ...over([0, 0, 0, 0, 0])]
  assert.equal(tally(seq.slice(1)).bowlers[0].m, 0)
  assert.equal(tally(seq).bowlers[0].m, 1)
  assert.equal(tally([ball(0, { wide: 1 }), ...seq]).bowlers[0].m, 0)
})
test('A non-striker run out changes the team score and does not credit the bowler', () => {
  const s = tally([{ ...ball(1), wicket: { player: 'B', kind: 'Run out' }, seq: 1 }])
  assert.deepEqual(s.falls, [{ player: 'B', runs: 1, wicket: 1, over: '0.1', seq: 1 }])
  assert.equal(s.bowlers[0].w, 0)
  assert.equal(s.batters[1].out, 'Run out')
})
test('Missing and undefined rates remain absent before play or without a legal ball', () => {
  const s = getMatch(match, 0)
  assert.equal(s.active.crr, null)
  assert.equal(rate(4, 0), null)
  assert.equal(s.target, undefined)
  assert.equal(s.rrr, undefined)
  assert.equal(s.chase, undefined)
  assert.equal(tally([ball(0, { wide: 1 })]).bowlers[0].econ, null)
})
test('The last ball uses singular wording and finished matches have no RRR', () => {
  assert.equal(chase([4, 0, 0, 0, 0]).chase, 'India need 1 run from 1 ball')
  for (const [seq, result] of [
    [[6], 'India won by 10 wickets'],
    [[1, 1, 1, 1, 0, 0], 'Match tied'],
    [[0, 0, 0, 1, 1, 1], 'Australia won by 1 run'],
  ]) {
    const s = chase(seq)
    assert.equal(s.chase, result)
    assert.equal(s.rrr, null)
    assert.equal(s.done, true)
  }
  assert.equal(getMatch(match).chase, 'Australia won by 2 runs')
})
test('Predictions score only for completed overs, including bucket boundaries', () => {
  assert.deepEqual([0, 5, 6, 10, 11, 25].map(bucket), [0, 0, 1, 1, 2, 2])
  assert.equal(points(1, start.active.current), null)
  assert.deepEqual(
    [0, 1, 2].map((p) => points(p, { balls: 6, runs: 11 })),
    [0, 3, 10],
  )
})
import { createAI } from '../server/ai.mjs'
test('Ask answers refer to the selected cursor and reject unknown data', async () => {
  const ai = createAI('off')
  const snapshot = { ...match, deliveries: match.deliveries.slice(0, match.start) }
  const answer = async (q) => (await ai.ask(q, snapshot)).answer
  assert.match(await answer('Who is the top scorer right now?'), /D\. Rao .*68/)
  assert.match(await answer('Runs this over'), /7 runs off 3 legal balls/)
  assert.match(await answer('Last wicket'), /M\. Dev .*108\/4/)
  assert.match(await answer('Required run rate'), /10\.40/)
  assert.match(await answer('How far did the six travel?'), /can’t answer/)
  assert.match(await answer('How many runs did Rao score?'), /68 off 41/)
  assert.match(
    await answer('How many sixes?'),
    new RegExp(String(start.active.batters.reduce((n, b) => n + b.sixes, 0))),
  )
  assert.match(await answer('Who is on strike?'), /Rao/)
  ai.close()
})
test('A single, a wide, and an over boundary all update the striker consistently', () => {
  for (const d of match.deliveries.slice(0, -1)) {
    const next = match.deliveries[d.seq],
      a = getMatch(match, d.seq).active
    if (!a.last || d.innings !== next.innings) continue
    if (striker(a)) assert.equal(striker(a), next.batter)
  }
})

test('Current batters come only from the recorded pair at the question cursor', async () => {
  const ai = createAI('off')
  const ask = async (n, question) =>
    (await ai.ask(question, { ...match, deliveries: match.deliveries.slice(0, n) })).answer
  const n = match.deliveries.findIndex((d) => getMatch(match, d.seq).active.balls === 22) + 1
  const first = await ask(n, 'who is currently batting')
  assert.match(first, /Australia/)
  for (const name of [match.deliveries[n - 1].batter, match.deliveries[n - 1].nonStriker])
    assert.ok(first.includes(name))
  const second = await ask(match.start, 'Who’s batting right now?')
  assert.match(second, /India/)
  assert.match(second, /Rao \(68 off 41\) on strike/)
  const wicket = match.deliveries.find((d) => d.wicket)
  const after = await ask(wicket.seq, 'Who is at the crease?')
  assert.ok(!after.includes(wicket.wicket.player))
  assert.match(after, /incoming batter/)
  assert.match(await ask(match.deliveries.length, 'Who is batting?'), /obody is batting/)
  assert.match(await ask(n, 'Who is batting tomorrow?'), /can’t answer/)
  ai.close()
})
