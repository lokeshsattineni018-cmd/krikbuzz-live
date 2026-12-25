import test from 'node:test'
import assert from 'node:assert/strict'
import record from './fixtures/1415755.json' with { type: 'json' }
import { setup, listen } from './support/app.mjs'
import { client } from './support/api.mjs'
import { getMatch } from '../public/score.mjs'

// Cricsheet, ODC-By 1.0. See fixtures/README.md. No feed or production DB involved.
const extraKeys = { wides: 'wide', noballs: 'noBall', byes: 'bye', legbyes: 'legBye' }
test('Recorded final: every stored score, paged WebSocket replay, HTTP log and winning margin agree', async (t) => {
  const deliveries = [],
    expected = []
  for (const [i, innings] of record.innings.entries()) {
    let runs = 0,
      wickets = 0,
      legal = 0
    for (const over of innings.overs) {
      for (const b of over.deliveries) {
        const extras = {}
        for (const [name, n] of Object.entries(b.extras ?? {})) {
          assert.ok(extraKeys[name])
          extras[extraKeys[name]] = n
        }
        const out = b.wickets?.[0]
        runs += b.runs.total
        wickets += b.wickets?.length ?? 0
        if (!b.extras?.wides && !b.extras?.noballs) legal++
        expected.push([
          i + 1,
          over.over + 1,
          b.runs.total,
          runs,
          wickets,
          Math.floor(legal / 6) + '.' + (legal % 6),
        ])
        deliveries.push({
          innings: i + 1,
          batter: b.batter,
          bowler: b.bowler,
          nonStriker: b.non_striker,
          bat: b.runs.batter,
          extras,
          wicket: out ? { player: out.player_out, kind: out.kind } : null,
        })
      }
    }
  }
  const book = { overs: 20, start: 1, teams: record.innings.map((i) => ({ name: i.team })), deliveries }
  const a = await setup(t, { book }),
    api = client(a)
  for (let n = 1; n < deliveries.length; n++) a.engine.tick(true)
  const { balls } = await api('/balls?since=0')
  assert.equal(balls.length, 251)
  const fan = await listen(a, 0)
  await fan.until((rows) => rows.some((d) => d.type === 'ball' && d.seq === 251))
  assert.deepEqual(
    fan.messages.filter((d) => d.type === 'ball'),
    balls,
  )
  for (const [i, d] of balls.entries()) {
    assert.equal(d.seq, i + 1)
    assert.deepEqual([d.innings, d.over, d.runs, d.score.runs, d.score.wickets, d.score.overs], expected[i])
    if (d.wicket?.kind === 'run out') assert.ok(d.commentary.includes(d.wicket.player))
  }
  const score = getMatch(a.engine.match())
  assert.deepEqual(
    score.scores.map((c) => [c.runs, c.wickets, c.balls]),
    [
      [176, 7, 120],
      [169, 8, 120],
    ],
  )
  assert.equal(score.chase, record.info.outcome.winner + ' won by ' + record.info.outcome.by.runs + ' runs')
  assert.equal(score.scores[0].batters.find((b) => b.name === 'V Kohli').r, 76)
  t.diagnostic('251 deliveries, 240 legal, 176/7 vs 169/8. ' + score.chase + '.')
})
