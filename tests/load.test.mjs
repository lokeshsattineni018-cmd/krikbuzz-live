import test from 'node:test'
import assert from 'node:assert/strict'
import { targets, observe, stats, measure, withinCadence } from '../scripts/load-test.mjs'
import { setup } from './support/app.mjs'

test('Load targets, nearest-rank latency and separate error counters', () => {
  for (const scheme of ['ws', 'wss', 'http', 'https']) {
    const secure = ['wss', 'https'].includes(scheme)
    const { stream, base } = targets(scheme + '://host.example:3333')
    assert.equal(stream.href, (secure ? 'wss' : 'ws') + '://host.example:3333/ws?matchId=demo')
    assert.equal(base, (secure ? 'https' : 'http') + '://host.example:3333')
  }
  assert.equal(targets('wss://host.example/custom?matchId=demo').stream.pathname, '/custom')
  assert.deepEqual(stats(Array.from({ length: 100 }, (_, i) => 100 - i)), {
    samples: 100,
    minMs: 1,
    p50Ms: 50,
    p95Ms: 95,
    p99Ms: 99,
    maxMs: 100,
  })
  const c = { last: 0, balls: new Map(), duplicates: 0, outOfOrder: 0, invalid: 0 }
  for (const seq of [1, 3, 3, 2, '4'])
    observe(
      c,
      {
        type: 'ball',
        matchId: 'demo',
        seq,
        ts: 1,
        total: 2,
        wickets: 0,
        score: { runs: 2, wickets: 0 },
        over: 1,
        runs: 0,
        extras: {},
        wicket: null,
      },
      2,
    )
  assert.deepEqual([c.duplicates, c.outOfOrder, c.invalid], [1, 1, 1])
})
test('50 clients reconcile their window including ten deliberate disconnects', async (t) => {
  const app = await setup(t, { interval: 100 })
  const result = await measure(app.ws + 'demo', () => {}, 2400)
  assert.equal(result.recovered, 10)
  assert.ok(result.replayed >= 20)
  assert.equal(result.expected, result.received)
})

test('The release gate rejects a gap of exactly three seconds', () => {
  assert.equal(withinCadence(2999), true)
  assert.equal(withinCadence(3000), false)
  assert.equal(withinCadence(3001), false)
})

test('An unplanned disconnect resumes at the last applied sequence and catches up', async (t) => {
  const { application } = await import('../cloud/server.mjs')
  const { memory } = await import('./support/room.mjs')
  const app = application(memory(Date.now, 150))
  t.after(() => app.close())
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + app.server.address().port
  const cursors = []
  app.server.on('upgrade', (req, socket) => {
    cursors.push(Number(new URL(req.url, url).searchParams.get('since')))
    if (cursors.length === 1) setTimeout(() => socket.destroy(), 520)
  })
  const result = await measure(url, () => {}, 3200)
  assert.equal(result.disconnects, 1)
  assert.equal(result.autoReconnects, 1)
  assert.ok(cursors[50] > cursors[0])
  assert.equal(result.expected, result.received)
  assert.equal(result.missing + result.duplicates + result.outOfOrder, 0)
})
