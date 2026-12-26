// Use the same computed oracle on each repeat of the demo fixture. Respect guest quotas.
import { setTimeout as wait } from 'node:timers/promises'
import { client } from './live-check.mjs'
import { cases, validate, match } from '../tests/support/ask.mjs'
export async function checkAsk(input, report = console.log) {
  const { api } = client(input, report)
  await api('/api/health')
  const deadline = Date.now() + 45 * 60 * 1000
  let i = 0
  while (i < cases.length) {
    if (Date.now() > deadline) throw Error('Timed out waiting for fixture window')
    const { deliveries } = await api('/api/matches/demo')
    if (deliveries.length < 230) {
      await wait(Math.min(30000, (230 - deliveries.length) * 2000))
      continue
    }
    const d = deliveries[229]
    if (
      !match.deliveries.every(
        (v, k) =>
          v.bat === deliveries[k].bat &&
          v.innings === deliveries[k].innings &&
          !!v.wicket === !!deliveries[k].wicket &&
          JSON.stringify(v.extras ?? {}) === JSON.stringify(deliveries[k].extras ?? {}),
      )
    )
      throw Error('Fixture changed, recompute oracle')
    const reply = await api(
      '/api/matches/demo/ask',
      { seq: d.seq, question: cases[i][0] },
      null,
      [200, 409, 429],
    )
    if (reply.error) {
      await wait(61000)
      continue
    }
    if (reply.seq !== d.seq) throw Error('Cursor mismatch')
    validate(cases[i], reply)
    report('Case ' + ++i + ' passed at seq ' + d.seq + ' (' + reply.source + ')')
    if (i % 18 === 0) await wait(61000)
  }
}
if (import.meta.main)
  try {
    await checkAsk(process.argv[2])
  } catch (e) {
    console.error('Ask gate failed', e.cause?.code || e.code || 'check fixture, service and cursor')
    process.exitCode = 1
  }
