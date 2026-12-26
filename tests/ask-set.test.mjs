import test from 'node:test'
import assert from 'node:assert/strict'
import { createAI } from '../server/ai.mjs'
import { store } from '../server/store.mjs'
import { createEngine } from '../server/engine.mjs'
import { summarize } from '../scripts/commentary.mjs'
import { match, cases, validate } from './support/ask.mjs'
import { setup } from './support/app.mjs'
import { client } from './support/api.mjs'

test('30 original and 10 additional Ask cases at seq 230 check subject, numbers and refusals', async (t) => {
  const ai = createAI(process.env.TEST_AI === 'local' ? 'local' : 'off')
  t.after(() => ai.close())
  assert.equal(cases.length, 40)
  assert.equal(new Set(cases.map((c) => c[0])).size, 40)
  for (const group of [cases.slice(0, 30), cases.slice(30)]) {
    let model = 0
    for (const row of group) {
      const reply = await ai.ask(row[0], match)
      validate(row, reply)
      if (reply.source === 'model') model++
    }
    t.diagnostic(group.length + ' cases, ' + model + ' model choices')
  }
})
test('All forty Ask cases also pass through the pinned HTTP API', async (t) => {
  const app = await setup(t),
    api = client(app)
  for (const [i, row] of cases.entries()) {
    if (i && i % 18 === 0) app.db.run("UPDATE limits SET ts=ts-60001 WHERE category='ask'")
    const reply = await api('/ask', { question: row[0], seq: 230 })
    assert.equal(reply.seq, 230)
    validate(row, reply)
  }
})
test('Tied top scorers are both named', async (t) => {
  const ai = createAI('off')
  t.after(() => ai.close())
  const deliveries = match.deliveries.slice(0, 2).map((d) => ({ ...d, bat: 1 }))
  const { answer } = await ai.ask('Top scorer?', { ...match, deliveries })
  assert.match(answer, /B\. Reed.*J\. Ward/)
})
for (const reason of ['rate limit', 'invalid output']) {
  test('Gemini ' + reason + ' cannot replace verified numbers or leak into cache', async (t) => {
    const db = store(':memory:')
    let calls = 0
    const ai = createAI('auto', {
      db,
      gemini: {
        env: { GEMINI_API_KEY: 'test-only' },
        fetchImpl: async () => {
          calls++
          return reason === 'rate limit'
            ? Response.json({}, { status: 429 })
            : Response.json({
                candidates: [
                  { finishReason: 'STOP', content: { parts: [{ text: '{"line":"India scored 500"}' }] } },
                ],
              })
        },
      },
    })
    t.after(() => {
      ai.close()
      db.close()
    })
    const reply = await ai.ask('Who is the top scorer?', match)
    assert.match(reply.answer, /D\. Rao.*68 off 41/)
    assert.doesNotMatch(reply.answer, /500/)
    assert.equal((await ai.ask('Who will win?', match)).source, 'refusal')
    assert.equal(calls, 1)
    assert.equal(db.get('SELECT count(*) n FROM gemini_cache').n, 0)
  })
}
test('Every persisted ball has one permitted line and measured fallback timing', (t) => {
  const db = store(':memory:'),
    ai = createAI('off', { db })
  const engine = createEngine(db, ai, () => {}, { start: 245, interval: 60000 })
  t.after(() => {
    engine.close()
    ai.close()
    db.close()
  })
  const result = summarize(engine.history(0))
  assert.deepEqual(
    [result.total, result.invalid, result.fallback, result.model, result.untimed],
    [245, 0, 245, 0, 0],
  )
})
