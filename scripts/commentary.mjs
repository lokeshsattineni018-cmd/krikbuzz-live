import { setTimeout as wait } from 'node:timers/promises'
import { createAI, phrases } from '../server/ai.mjs'
import { createEngine } from '../server/engine.mjs'
import { store } from '../server/store.mjs'
import { stats, targets } from './load-test.mjs'

export function summarize(balls) {
  const providers = {},
    paths = {},
    timings = {}
  let model = 0,
    fallback = 0,
    invalid = 0,
    untimed = 0
  for (const d of balls) {
    if (!d.commentary?.trim() || /[\r\n]/.test(d.commentary) || !phrases(d).includes(d.commentary)) {
      invalid++
      continue
    }
    if (d.source === 'model' && ['gemini', 'qwen'].includes(d.provider)) model++
    else if (d.source === 'scorebook') fallback++
    else {
      invalid++
      continue
    }
    const key = d.provider ?? 'scorebook'
    providers[key] = (providers[key] ?? 0) + 1
    const cpath = d.commentaryPath ?? 'unknown'
    paths[cpath] = (paths[cpath] ?? 0) + 1
    if (Number.isFinite(d.commentaryMs)) (timings[d.commentaryPath] ??= []).push(d.commentaryMs)
    else untimed++
  }
  return {
    first: balls[0]?.seq,
    last: balls.at(-1)?.seq,
    total: balls.length,
    model,
    fallback,
    invalid,
    providers,
    paths,
    untimed,
    latency: Object.fromEntries(Object.entries(timings).map(([key, values]) => [key, stats(values)])),
  }
}
async function recent(url, count) {
  const { base } = targets(url)
  const read = async (path) => {
    const res = await fetch(base + path, { signal: AbortSignal.timeout(10000), redirect: 'error' })
    if (!res.ok) throw Error('Read failed with HTTP ' + res.status)
    return res.json()
  }
  const { seq } = (await read('/api/matches')).matches.find((m) => m.id === 'demo')
  const { balls } = await read('/api/matches/demo/balls?since=' + Math.max(0, seq - count))
  return summarize(balls.filter((d) => d.seq <= seq))
}
async function sample(mode, count) {
  const db = store(':memory:'),
    ai = createAI(mode, { db })
  let engine
  try {
    const until = Date.now() + 90000
    while (ai.status() === 'loading' && Date.now() < until) await wait(100)
    if (mode === 'local' && ai.status() !== 'ready') throw Error('Qwen failed to initialize')
    engine = createEngine(db, ai, () => {}, { interval: 3600000, start: 1 })
    for (let i = 1; i <= count; i++) {
      if (i > 1) engine.tick(true)
      const end = Date.now() + 10000
      while (mode === 'local' && engine.head().source !== 'model' && Date.now() < end) await wait(10)
    }
    return { ...summarize(engine.history(0)), workerPeakKiB: ai.diagnostics().peakKiB }
  } finally {
    engine?.close()
    ai.close()
    db.close()
  }
}
if (import.meta.main) {
  const [target = 'http://localhost:3000', n = '30'] = process.argv.slice(2)
  const count = Number(n)
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw Error('Expected a count from 1 to 1000.')
  const result = ['--local', '--off'].includes(target)
    ? await sample(target.slice(2), count)
    : await recent(target, count)
  console.log(JSON.stringify(result, null, 2))
  if (!result.total || result.invalid) process.exitCode = 1
}
