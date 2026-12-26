import { createServer } from 'node:http'
import { sendNotification } from 'web-push'
import { clientAddress, createApi, httpHandler, jsonBody } from '../server/index.mjs'
import { createHub } from '../server/hub.mjs'
import { fail } from '../server/store.mjs'
import { activeInterval, ballInterval, project, retune, timeline } from './match.mjs'

// Handle both original URLs and function URLs forwarded by a platform rewrite.
export function route(req) {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/api/server') {
    const path = url.searchParams.get('kbroute')
    if (path === 'ws' || /^api\/[a-z0-9/-]+$/i.test(path)) url.pathname = '/' + path
    url.searchParams.delete('kbroute')
    req.url = url.pathname + url.search
  }
}

async function notify(repo, state, d) {
  const subs = state.tables.subscriptions
  if (!subs?.length || !process.env.VAPID_SUBJECT || !(await repo.claim(d.seq))) return
  const payload = JSON.stringify({
    title: 'Wicket! ' + d.wicket.player + ' is out',
    body: d.total + '/' + d.wickets + ' • ' + d.overs + ' overs',
    seq: d.seq,
  })
  await Promise.allSettled(
    subs.map(([, , sub]) =>
      sendNotification(JSON.parse(sub), payload, {
        TTL: 30,
        timeout: 4500,
        vapidDetails: { subject: process.env.VAPID_SUBJECT, ...state.keys },
      }),
    ),
  )
}

// Stagger retries ahead of the 300 s Vercel cutoff, leaving time for a live ball.
export function application(repo, gemini, renewal = () => 270000 + Math.random() * 18000, interval) {
  const target = interval ?? (process.env.BALL_MS?.trim() ? ballInterval(process.env.BALL_MS) : null)
  let snapshot, retuning
  async function syncInterval(state) {
    if (target === null || activeInterval(state) === target) return null
    await (retuning ??= repo.write((s, ms) => retune(s, ms, target)).finally(() => (retuning = null)))
    return repo.read()
  }
  async function read() {
    const row = await repo.read(snapshot?.revision)
    if (row.state && (!snapshot || row.revision > snapshot.revision)) snapshot = row
    const active = !row.state && snapshot?.revision !== row.revision ? await repo.read() : row
    if (active.state && (!snapshot || active.revision > snapshot.revision)) snapshot = active
    const updated = await syncInterval(active.state || snapshot.state)
    if (updated) {
      if (updated.state && (!snapshot || updated.revision > snapshot.revision)) snapshot = updated
      return { state: updated.state, now: updated.now }
    }
    return { state: active.state || snapshot.state, now: active.now }
  }
  const handle = httpHandler(async (req, res, url) => {
    // Read untrusted request bytes before acquiring a shared database lock.
    const peer = clientAddress(req)
    const post = req.method === 'POST'
    let body
    if (post) {
      try {
        body = await jsonBody(req)
        // PostgreSQL JSONB cannot store NUL or isolated UTF-16 surrogates.
        const valid = (v) =>
          typeof v === 'string'
            ? !v.includes('\0') && v.isWellFormed()
            : !v || typeof v !== 'object' || Object.values(v).every(valid)
        if (!valid(body)) fail(400, 'Invalid text.')
      } catch (e) {
        body = e
      }
    }
    async function run(state, now) {
      if (post && target !== null && activeInterval(state) !== target) retune(state, now, target)
      const room = project(state, now, gemini)
      try {
        if (!post && ['/api/matches/demo', '/api/matches/demo/summaries'].includes(url.pathname))
          await room.summarize()
        const api = createApi({
          ...room,
          peer,
          body: async () => {
            if (body instanceof Error) throw body
            if (!body) fail(400, 'Malformed JSON.')
            return body
          },
        })
        try {
          return { payload: await api(req, res, url) }
        } catch (error) {
          // Rejected chat and failed password attempts still consume their quota.
          if (!error.status) throw error
          return { error }
        } finally {
          if (post) room.save()
        }
      } finally {
        room.close()
      }
    }
    let result
    if (post) {
      try {
        result = await repo.write(run)
      } catch (e) {
        res.removeHeader('set-cookie')
        throw e
      }
    } else {
      const { state, now } = await read()
      result = await run(state, now)
    }
    if (result.error) throw result.error
    return result.payload
  })
  const server = createServer((req, res) => {
    route(req)
    return handle(req, res)
  })
  server.on('upgrade', route)
  let state,
    clock,
    revision = 0,
    event = 0
  const stream = { head: () => clock.head(), history: (since, limit) => clock.history(since, limit) }
  async function refresh() {
    let next = await repo.read(revision)
    const prior = clock?.head().seq
    if (next.state) state = next.state
    const updated = await syncInterval(state)
    if (updated) {
      next = updated
      if (next.state) state = next.state
    }
    revision = next.revision
    clock = timeline(state, next.now)
    const messages = prior === undefined ? [] : state.events.filter((e) => e.id > event).map((e) => e.msg)
    event = state.nextEvent - 1
    const last = clock.head()
    if (prior !== undefined && last.seq > prior) {
      const delta = clock.history(Math.max(prior, last.seq - state.balls.length), state.balls.length)
      if (delta.some((d) => d.inningsEnd || d.position === 0 || (d.legal && d.number === 6))) {
        const room = project(state, next.now)
        try {
          messages.push({ type: 'leaderboard', cycle: last.cycle, leaderboard: room.engine.board() })
          if (delta.some((d) => d.inningsEnd)) {
            await room.summarize()
            messages.push(...room.engine.summaryRows())
          }
        } finally {
          room.close()
        }
      }
      if (last.wicket) void notify(repo, state, last).catch(() => console.warn('Push unavailable'))
    }
    return messages
  }
  const hub = createHub(server, stream, null, null, refresh, renewal)
  return {
    server,
    async close() {
      await (await hub).close()
      server.closeAllConnections()
      server.close()
    },
  }
}
