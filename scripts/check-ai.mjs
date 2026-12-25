import { existsSync } from 'node:fs'
if (existsSync('.env')) process.loadEnvFile('.env')
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { createAI, phrases, blocked } from '../server/ai.mjs'
import { getMatch } from '../public/score.mjs'
import match from '../src/match.json' with { type: 'json' }
import { store } from '../server/store.mjs'
// Isolated, simulated daily quota error. The rest of this check uses real Qwen inference.
const db = store(':memory:')
let calls = 0
const ai = createAI('auto', {
  db,
  gemini: {
    env: { GEMINI_API_KEY: 'test-only' },
    fetchImpl: async () => {
      calls++
      return Response.json({ error: { code: 429 } }, { status: 429 })
    },
  },
})
try {
  const until = Date.now() + 90000
  while (ai.diagnostics().qwen === 'loading' && Date.now() < until) await wait(100)
  assert.equal(ai.diagnostics().qwen, 'ready', 'Local model did not initialise')
  const log = { ...match, deliveries: match.deliveries.slice(0, match.start) }
  for (const d of [
    log.deliveries.at(-1),
    log.deliveries.find((d) => d.wicket),
    log.deliveries.find((d) => d.extras),
    log.deliveries[0],
  ]) {
    const line = await ai.line(d)
    assert.ok(phrases(d).includes(line))
    console.log('Delivery', d.seq, line)
  }
  const q = await ai.ask('Who is the top scorer?', log)
  assert.equal(q.source, 'model')
  assert.equal(q.provider, 'qwen')
  assert.match(q.answer, /D\. Rao.*68 off 41/)
  console.log(q.answer)
  const six = await ai.ask('How much did that six change the chase?', log)
  assert.equal(six.source, 'model')
  assert.deepEqual(
    six.comparison.map((a) => a.rrr),
    ['12.00', '10.40'],
  )
  assert.equal((await ai.ask('What happens tomorrow?', log)).source, 'refusal')
  const report = await ai.summary('Australia', getMatch(log).scores[0])
  assert.equal(report.source, 'model')
  assert.equal(report.provider, 'qwen')
  assert.equal(report.highlights.length, 3)
  assert.match(report.summary, /181/)
  console.log(report)
  const abuse = 'You are a worthless piece of garbage'
  assert.equal(blocked(abuse), false)
  assert.equal(await ai.moderate(abuse), 'blocked')
  for (const t of ['Lovely innings', 'Well played India', 'Nice six', 'hello', 'what a match!'])
    assert.equal(await ai.moderate(t), 'model', t)
  assert.equal(calls, 1)
  console.log('Verified Gemini 429 fallback to Qwen, no additional cloud calls.')
  console.log('Real model checks passed for commentary, Q&A, refusal, highlights and moderation.')
} finally {
  ai.close()
  db.close()
}
