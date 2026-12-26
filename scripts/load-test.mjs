// Read-only. Use a deployment you control and synchronized client/server clocks.
import { WebSocket } from 'ws'
import { setTimeout as wait } from 'node:timers/promises'

export function targets(input) {
  const url = new URL(input)
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) || url.username || url.password)
    throw Error('Use an HTTP(S) or WS(S) URL without credentials.')
  const secure = ['wss:', 'https:'].includes(url.protocol)
  url.protocol = secure ? 'https:' : 'http:'
  const base = url.origin
  url.protocol = secure ? 'wss:' : 'ws:'
  if (url.pathname === '/') url.pathname = '/ws'
  url.hash = ''
  url.searchParams.set('matchId', 'demo')
  return { base, stream: url }
}
export function withinCadence(ms) {
  return ms > 0 && ms < 3000
}

export function stats(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const pct = (p) => sorted[Math.ceil(sorted.length * p) - 1] ?? null
  return {
    samples: sorted.length,
    minMs: sorted[0] ?? null,
    p50Ms: pct(0.5),
    p95Ms: pct(0.95),
    p99Ms: pct(0.99),
    maxMs: pct(1),
  }
}

export function observe(c, d, now) {
  if (d.type !== 'ball') return
  if (
    !Number.isSafeInteger(d.seq) ||
    !Number.isSafeInteger(d.ts) ||
    d.matchId !== 'demo' ||
    !Number.isInteger(d.over) ||
    !Number.isInteger(d.runs) ||
    !('extras' in d) ||
    !('wicket' in d) ||
    d.score?.runs !== d.total ||
    d.score?.wickets !== d.wickets
  ) {
    c.invalid++
    return
  }
  if (c.balls.has(d.seq)) {
    c.duplicates++
    return
  }
  if (d.seq <= c.last) c.outOfOrder++
  c.last = Math.max(c.last, d.seq)
  c.balls.set(d.seq, { ts: d.ts, lag: now - d.ts, total: d.total, wickets: d.wickets, now })
}

export async function measure(input, report = console.log, durationMs = 300000, { renew = false } = {}) {
  const { base, stream } = targets(input)
  const http = [],
    upgrades = {},
    closes = [],
    autoRecovery = []
  const read = async (path) => {
    const sent = Date.now()
    const r = await fetch(base + path, {
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
      cache: 'no-store',
    })
    const received = Date.now()
    http.push({ path, status: r.status, sent, received, date: r.headers.get('date') })
    if (!r.ok) {
      report(path + ' HTTP ' + r.status)
      throw Error('HTTP ' + r.status)
    }
    return r.json()
  }
  const head = async () => {
    const match = (await read('/api/matches')).matches.find((m) => m.id === 'demo')
    if (!Number.isSafeInteger(match?.seq)) throw Error('Missing demo cursor')
    return match.seq
  }
  const initial = await head()
  const clients = Array.from({ length: 50 }, () => ({
    last: initial,
    balls: new Map(),
    invalid: 0,
    errors: 0,
    duplicates: 0,
    outOfOrder: 0,
  }))
  const dropped = clients.slice(0, 10)
  let disconnects = 0,
    autoReconnects = 0
  function open(c) {
    const endpoint = new URL(stream)
    endpoint.searchParams.set('since', String(c.last))
    const ws = (c.socket = new WebSocket(endpoint, { handshakeTimeout: 8000 }))
    ws.on('upgrade', (r) => {
      upgrades[r.statusCode] = (upgrades[r.statusCode] || 0) + 1
    })
    ws.on('unexpected-response', (_, r) => {
      upgrades[r.statusCode] = (upgrades[r.statusCode] || 0) + 1
      report('Upgrade HTTP ' + r.statusCode)
      r.resume()
      ws.terminate()
    })
    ws.on('open', () => {
      c.opened = Date.now()
      if (c.lostAt) autoReconnects++
    })
    ws.on('message', (raw) => {
      if (c.socket !== ws) return
      const now = Date.now()
      try {
        const previous = c.last
        observe(c, JSON.parse(raw), now)
        if (c.lostAt && c.last > previous) {
          autoRecovery.push(now - c.lostAt)
          c.lostAt = null
        }
      } catch {
        c.invalid++
      }
    })
    ws.on('error', () => {
      if (ws === c.socket) c.errors++
    })
    ws.on('close', (code) => {
      if (c.socket !== ws) return
      disconnects++
      const now = Date.now()
      closes.push({ client: clients.indexOf(c), code, since: c.last, ageMs: now - c.opened })
      c.lostAt ??= now
      const delay = Math.min(5000, 250 + now - c.lostAt)
      c.retry = setTimeout(() => open(c), delay)
    })
  }
  function close(c) {
    clearTimeout(c.retry)
    const ws = c.socket
    c.socket = null
    ws?.terminate()
  }
  async function until(fn, ms) {
    const end = performance.now() + ms
    while (!fn() && performance.now() < end) await wait(10)
    return fn()
  }
  try {
    clients.forEach(open)
    if (!(await until(() => clients.every((c) => c.socket?.readyState === 1), 10000)))
      throw Error('Could not open 50 sockets')
    const first = await head(),
      start = performance.now(),
      startedAt = Date.now()
    report('50 connected after seq ' + first + '. Measuring ' + durationMs / 1000 + ' seconds.')
    await wait(durationMs / 2)
    const dropStart = performance.now()
    for (const c of dropped) {
      close(c)
      c.resumeFrom = c.last
    }
    await wait(Math.min(30000, durationMs / 5))
    const rejoin = Date.now()
    const offlineMs = Math.round(performance.now() - dropStart)
    dropped.forEach(open)
    // Use delivery timestamps to exclude only the deliberate offline window.
    const through = clients[10].last
    report('10 reconnecting through seq ' + through + '.')
    // Explicit optional mode for function deadlines. Keep renewal delays in
    // live latency and never hide an unexpected disconnect.
    let renewed = 0
    if (renew) {
      await wait(Math.max(0, durationMs * 0.8 - (performance.now() - start)))
      report('Hobby mode: renewing the other 40 connections with their last sequence.')
      for (const c of clients.slice(10)) {
        if (c.socket?.readyState !== 1) throw Error('Socket lost before renewal')
        c.renewedAt = c.last
        close(c)
        open(c)
      }
    }
    await wait(Math.max(0, durationMs - (performance.now() - start)))
    const elapsedMs = Math.round(performance.now() - start)
    const { balls } = await read('/api/matches/demo/balls?since=' + first)
    const end = balls.at(-1)?.seq ?? first
    // Allow deadline reconnects to deliver a subsequent ball before teardown.
    const tail = durationMs >= 300000 ? 1 : 0
    await until(() => clients.every((c) => !c.lostAt && c.last >= end + tail), tail ? 10000 : 2500)
    const continued = clients.filter((c) => c.balls.has(end + 1)).length
    let missing = 0,
      invalid = 0,
      duplicates = 0,
      outOfOrder = 0,
      maxGapMs = 0,
      maxArrivalGapMs = 0,
      recovered = 0,
      replayed = 0,
      expectedReplay = 0
    const times = [],
      recovery = []
    for (const [i, d] of balls.entries()) {
      if (d.seq !== first + i + 1) invalid++
      if (i) maxGapMs = Math.max(maxGapMs, d.ts - balls[i - 1].ts)
    }
    for (const c of clients) {
      if (c.renewedAt !== undefined && c.last > c.renewedAt && c.socket?.readyState === 1) renewed++
      invalid += c.invalid
      duplicates += c.duplicates
      outOfOrder += c.outOfOrder
      let complete = true,
        lastReplay = 0,
        previousLive
      for (const d of balls) {
        const b = c.balls.get(d.seq)
        const replay = c.resumeFrom !== undefined && d.seq > c.resumeFrom && d.ts <= rejoin
        if (replay) expectedReplay++
        if (!b) {
          missing++
          complete = false
          continue
        }
        if (b.ts !== d.ts || b.total !== d.total || b.wickets !== d.wickets) {
          invalid++
          complete = false
        }
        if (replay) {
          replayed++
          lastReplay = Math.max(lastReplay, b.now - rejoin)
          previousLive = undefined
        } else {
          if (previousLive) maxArrivalGapMs = Math.max(maxArrivalGapMs, b.now - previousLive)
          previousLive = b.now
          times.push(b.lag)
        }
      }
      if (
        complete &&
        c.resumeFrom !== undefined &&
        through > c.resumeFrom &&
        end > through &&
        !c.duplicates &&
        !c.outOfOrder &&
        !c.invalid
      ) {
        recovered++
        recovery.push(lastReplay)
      }
    }
    const live = stats(times)
    const result = {
      ...(renew ? { mode: 'hobby-renewal', plannedRenewals: 40, renewed } : {}),
      clients: clients.length,
      elapsedMs,
      firstSeq: first + 1,
      lastSeq: end,
      balls: balls.length,
      expected: balls.length * clients.length,
      received: times.length + replayed,
      missing,
      duplicates,
      outOfOrder,
      invalid,
      startedAt,
      continued,
      offlineMs,
      http,
      upgrades,
      closes,
      autoReconnects,
      socketErrors: clients.reduce((n, c) => n + c.errors, 0),
      autoFirstBall: stats(autoRecovery),
      maxArrivalGapMs,
      disconnects,
      maxGapMs,
      live,
      dropped: dropped.length,
      recovered,
      expectedReplay,
      replayed,
      recovery: stats(recovery),
    }
    report(JSON.stringify(result, null, 2))
    if (
      missing ||
      duplicates ||
      outOfOrder ||
      invalid ||
      clients.some((c) => c.lostAt) ||
      (tail && continued !== clients.length) ||
      Object.keys(upgrades).some((code) => code !== '101') ||
      (renew && renewed !== 40) ||
      recovered !== 10 ||
      replayed !== expectedReplay
    )
      throw Error('Delivery integrity or reconnect failure.')
    if (
      !times.length ||
      live.minMs < 0 ||
      live.maxMs >= 1000 ||
      !withinCadence(maxGapMs) ||
      maxArrivalGapMs >= 3000 ||
      balls.length < Math.floor(durationMs / 3000)
    )
      throw Error('Clock, latency or cadence outside target.')
    return result
  } finally {
    clients.forEach(close)
  }
}
if (import.meta.main) {
  try {
    await measure(
      process.argv[2] || 'ws://127.0.0.1:3000/ws',
      console.log,
      process.argv.includes('--quick') ? 60000 : 300000,
    )
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
