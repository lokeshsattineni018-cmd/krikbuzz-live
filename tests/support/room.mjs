import { initial } from '../../cloud/match.mjs'
// Mirrors PostgreSQL snapshot isolation and serialized mutation in a test process.
export function memory(now = Date.now, interval = 2500) {
  let state = initial(now(), interval),
    revision = 1,
    tail = Promise.resolve()
  return {
    async read(v) {
      return { state: v === revision ? null : structuredClone(state), revision, now: now() }
    },
    write(fn) {
      const job = tail.then(async () => {
        const draft = structuredClone(state)
        const result = await fn(draft, now())
        state = draft
        revision++
        return result
      })
      tail = job.catch(() => {})
      return job
    },
  }
}
