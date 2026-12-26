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
  const read = async (path) => {
    const r = await fetch(base + path, {
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
      cache: 'no-store',
    })
    if (!r.ok) throw Error('HTTP ' + r.status)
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
    duplicates: 0,
    outOfOrder: 0,
  }))
  const dropped = clients.slice(0, 10)
  let disconnects = 0
  function open(c) {
    const endpoint = new URL(stream)
    endpoint.searchParams.set('since', String(c.last))
    const ws = (c.socket = new WebSocket(endpoint, { handshakeTimeout: 8000 }))
    ws.on('message', (raw) => {
      if (c.socket !== ws) return
      const now = Date.now()
      try {
        observe(c, JSON.parse(raw), now)
      } catch {
        c.invalid++
      }
    })
    ws.on('error', () => {
      c.invalid++
    })
    ws.on('close', () => {
      if (c.socket === ws) disconnects++
    })
  }
  function close(c) {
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
    if (!(await until(() => clients.every((c) => c.socket.readyState === 1), 10000)))
      throw Error('Could not open 50 sockets')
    const first = await head(),
      start = performance.now()
    report('50 connected after seq ' + first + '. Measuring ' + durationMs / 1000 + ' seconds.')
    await wait(durationMs / 2)
    for (const c of dropped) {
      close(c)
      c.resumeFrom = c.last
    }
    const before = await head()
    await until(() => clients[10].last >= before + 2, 8000)
    const through = await head()
    const rejoin = Date.now()
    dropped.forEach(open)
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
    const { balls } = await read('/api/matches/demo/balls?since=' + first)
    const elapsedMs = Math.round(performance.now() - start)
    const end = balls.at(-1)?.seq ?? first
    await until(() => clients.every((c) => c.last >= end), 2000)
    let missing = 0,
      invalid = 0,
      duplicates = 0,
      outOfOrder = 0,
      maxGapMs = 0,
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
        lastReplay = 0
      for (const d of balls) {
        const b = c.balls.get(d.seq)
        const replay = c.resumeFrom !== undefined && d.seq > c.resumeFrom && d.seq <= through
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
        } else times.push(b.lag)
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
      disconnects ||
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
