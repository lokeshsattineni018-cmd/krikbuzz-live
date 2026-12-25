import test from 'node:test'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { setup, listen } from './support/app.mjs'

test('Originless replay, configured browser origins and explicit upgrade failures', async (t) => {
  const app = await setup(t)
  const prior = process.env.APP_ORIGIN
  process.env.APP_ORIGIN = 'https://one.example, https://two.example:8443'
  t.after(() => {
    if (prior === undefined) delete process.env.APP_ORIGIN
    else process.env.APP_ORIGIN = prior
  })
  // Simulate a record from before the delivery contract added these keys.
  app.db.run("UPDATE balls SET record=json_remove(record,'$.score','$.wicket','$.extras') WHERE seq=1")
  const replay = await listen(app, 0)
  const latest = app.engine.head().seq
  const fans = await Promise.all(
    ['https://one.example', 'https://two.example:8443'].map((origin) => listen(app, latest, origin)),
  )
  app.engine.tick(true)
  for (const fan of [replay, ...fans]) {
    await fan.until((rows) => rows.some((d) => d.seq === latest + 1))
    const balls = fan.messages.filter((d) => d.type === 'ball')
    assert.deepEqual(balls, app.engine.history(fan === replay ? 0 : latest))
    for (const [i, d] of balls.entries()) {
      assert.equal(d.type, 'ball')
      assert.ok(Number.isSafeInteger(d.seq))
      assert.equal(d.seq, (fan === replay ? 0 : latest) + i + 1)
      assert.ok(Number.isInteger(d.over) && Number.isInteger(d.runs))
      assert.ok(d.extras && typeof d.extras === 'object')
      assert.ok(d.wicket === null || d.wicket?.player)
      assert.deepEqual(d.score, { runs: d.total, wickets: d.wickets, overs: d.overs, crr: d.crr })
    }
  }
  for (const [query, status, reason, origin] of [
    ['demo&since=99999', 400, /exceeds/],
    ['demo&since=-1', 400, /Invalid/],
    ['demo&since=text', 400, /Invalid/],
    ['other&since=0', 404, /Unknown/],
    ['demo&since=0', 403, /Origin/, 'https://bad.example'],
  ]) {
    const socket = new WebSocket(app.ws + query, { origin, handshakeTimeout: 3000 })
    const res = await new Promise((resolve, reject) => {
      socket.once('unexpected-response', (_, res) => resolve(res))
      socket.once('open', () => reject(Error('Unexpected successful upgrade')))
      socket.once('error', reject)
    })
    assert.equal(res.statusCode, status)
    assert.match(res.statusMessage, reason)
    res.resume()
  }
})
