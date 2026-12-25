import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setup, listen } from './support/app.mjs'

const redis = process.env.TEST_REDIS || ''
test(
  '25 clients per hub recover twice across hubs and cycles using ' + (redis ? 'Redis' : 'SQLite polling'),
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'kb-rejoin-'))
    const options = { path: join(dir, 'match.sqlite'), redis, channel: 'rejoin-' + process.pid }
    const a = await setup(t, options)
    const b = await setup(t, options)
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const hubs = [a, b]
    let clients = await Promise.all(Array.from({ length: 50 }, (_, i) => listen(hubs[i % 2], 230)))
    for (let wave = 0; wave < 2; wave++) {
      const cursor = a.engine.head().seq
      clients.forEach((c) => c.socket.terminate())
      // More than one page, including a cycle transition on the first wave.
      for (let n = 0; n < 135; n++) hubs[wave].engine.tick(true)
      clients = await Promise.all(clients.map((_, i) => listen(hubs[(i + wave + 1) % 2], cursor)))
      for (let n = 0; n < 3; n++) hubs[1 - wave].engine.tick(true)
      const reference = a.engine.history(cursor)
      assert.equal(reference.length, 138)
      await Promise.all(
        clients.map((c) => c.until((rows) => rows.some((d) => d.type === 'ball' && d.seq === cursor + 138))),
      )
      for (const client of clients) {
        const balls = client.messages.filter((d) => d.type === 'ball')
        assert.deepEqual(balls, reference)
      }
      assert.equal(a.engine.head().seq, b.engine.head().seq)
    }
  },
)
