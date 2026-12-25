// Same-origin read-only check. Run only against a deployment you control.
// Client and server clocks must be synchronized for absolute latency.
export async function measure(origin, report = console.log) {
  const root = new URL(origin)
  if (!['http:', 'https:'].includes(root.protocol) || root.username || root.password)
    throw Error('Expected an HTTP(S) origin without credentials.')
  const count = 50,
    rounds = 5
  const stream = new URL('/ws?matchId=demo', root)
  stream.protocol = root.protocol === 'https:' ? 'wss:' : 'ws:'
  const read = async (path) => {
    const r = await fetch(new URL(path, root), {
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
      cache: 'no-store',
    })
    if (!r.ok) throw Error('HTTP ' + r.status)
    return r.json()
  }
  const head = async () => {
    const item = (await read('/api/matches')).matches.find((m) => m.id === 'demo')
    if (!Number.isSafeInteger(item?.seq)) throw Error('Missing demo cursor.')
    return item.seq
  }
  const clients = []
  let failure
  async function until(check, ms, reason) {
    const deadline = performance.now() + ms
    while (!check()) {
      if (failure) throw failure
      if (performance.now() > deadline) throw Error(reason)
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    if (failure) throw failure
  }
  function open(since) {
    const socket = new WebSocket(stream.href + '&since=' + since)
    const client = { socket, last: since, balls: new Map() }
    clients.push(client)
    socket.onmessage = (event) => {
      const now = Date.now()
      try {
        const d = JSON.parse(event.data)
        if (d.type !== 'ball') return
        if (d.seq !== client.last + 1 || !Number.isSafeInteger(d.ts) || d.matchId !== 'demo')
          throw Error('Expected demo ball ' + (client.last + 1) + ', received ' + d.seq)
        client.last = d.seq
        client.balls.set(d.seq, { ts: d.ts, lag: now - d.ts, total: d.total, wickets: d.wickets })
      } catch (error) {
        failure ||= error
      }
    }
    socket.onerror = () => {
      failure ||= Error('WebSocket error.')
    }
    socket.onclose = () => {
      if (!client.closing) failure ||= Error('Unexpected disconnect.')
    }
    return client
  }
  function close(c) {
    c.closing = true
    c.socket.close()
  }
  try {
    const initial = await head()
    for (let i = 0; i < count; i++) open(initial)
    await until(() => clients.every((c) => c.socket.readyState === 1), 10000, 'Could not open 50 sockets.')
    const start = await head()
    report('50 connected. Measuring five live balls after sequence ' + start + '.')
    await until(() => clients.every((c) => c.last >= start + rounds), 19000, 'Live ball timeout.')
    const times = [],
      gaps = []
    const history = (await read('/api/matches/demo/balls?since=' + start)).balls
    for (let i = 0; i < rounds; i++) {
      const d = history[i]
      if (d?.seq !== start + i + 1) throw Error('HTTP history gap.')
      if (i) gaps.push(d.ts - history[i - 1].ts)
      for (const c of clients) {
        const ball = c.balls.get(d.seq)
        if (!ball || ball.ts !== d.ts || ball.total !== d.total || ball.wickets !== d.wickets)
          throw Error('History mismatch at sequence ' + d.seq)
        times.push(ball.lag)
      }
    }
    times.sort((a, b) => a - b)
    const result = {
      clients: count,
      received: times.length,
      expected: count * rounds,
      minMs: times[0],
      p99Ms: times[Math.ceil(times.length * 0.99) - 1],
      maxMs: times.at(-1),
      maxGapMs: Math.max(...gaps),
    }
    report(JSON.stringify(result))
    // Rejoin after two missed balls. Also force replay over the 128-row page boundary.
    const cursor = clients[0].last
    close(clients[0])
    await until(() => clients[1].last >= cursor + 2, 8000, 'Wait for missed balls timed out.')
    const resumed = open(cursor),
      backlog = open(Math.max(0, cursor - 130))
    const target = clients[1].last + 1
    await until(() => [clients[1], resumed, backlog].every((c) => c.last >= target), 7000, 'Replay timeout.')
    for (let seq = cursor + 1; seq <= target; seq++) {
      const ref = clients[1].balls.get(seq)
      for (const c of [resumed, backlog]) {
        const b = c.balls.get(seq)
        if (!ref || !b || ref.ts !== b.ts || ref.total !== b.total || ref.wickets !== b.wickets)
          throw Error('Replay mismatch at sequence ' + seq)
      }
    }
    report('Ordered replay through sequence ' + target + ', including next live ball.')
    if (result.minMs < 0) throw Error('Clock mismatch. Synchronize the machines before timing.')
    if (result.maxMs >= 1000 || result.maxGapMs > 3000) throw Error('Latency or cadence missed target.')
    return result
  } finally {
    for (const client of clients) if (!client.closing) close(client)
  }
}
if (typeof window === 'undefined' && import.meta.main) {
  try {
    await measure(process.argv[2] || 'http://127.0.0.1:3000')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
