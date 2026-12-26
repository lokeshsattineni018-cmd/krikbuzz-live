import { WebSocketServer, WebSocket } from 'ws'
import { randomUUID } from 'node:crypto'
export function validOrigin(req, expected = process.env.APP_ORIGIN) {
  if (!req.headers.origin) return true
  try {
    const origin = new URL(req.headers.origin)
    if (!['http:', 'https:'].includes(origin.protocol) || origin.origin !== req.headers.origin) return false
    if (!expected?.trim()) return origin.host === req.headers.host
    return expected
      .trim()
      .split(/[,\s]+/)
      .some((entry) => {
        try {
          return new URL(entry).origin === origin.origin
        } catch {
          return false
        }
      })
  } catch {
    return false
  }
}
export function cursor(value) {
  return /^\d+$/.test(value) && Number.isSafeInteger(+value) ? +value : -1
}
export async function createHub(server, engine, redisUrl, channel, refresh, renewal) {
  const id = randomUUID(),
    wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  let pub,
    sub,
    last = refresh ? 0 : engine.head().seq
  const clients = wss.clients
  function send(ws, s) {
    if (ws.readyState !== WebSocket.OPEN) return
    if (ws.bufferedAmount > 2 ** 20) {
      ws.close(1013, 'Reconnect using your last sequence')
      return
    }
    ws.send(s)
  }
  function broadcast(msg) {
    const encoded = JSON.stringify(msg)
    for (const ws of clients) {
      if (msg.type === 'ball') {
        if (ws.replaying || msg.seq <= ws.cursor) continue
        ws.cursor = msg.seq
      } else if (ws.replaying) continue
      send(ws, encoded)
      // Finish the live batch first so clients get a full ball interval to resume.
      if (msg.type === 'ball' && performance.now() >= ws.renewAt && msg.seq === engine.head().seq)
        ws.close(1012, 'Reconnect using your last sequence')
    }
  }
  // Redis only signals committed rows. A gap, duplicate or dropped publish is recoverable from SQLite.
  function catchUp() {
    if (!clients.size) {
      last = engine.head().seq
      return
    }
    for (const d of engine.history(last)) {
      broadcast(d)
      last = d.seq
    }
  }
  function dispatch(msg) {
    if (msg.type !== 'ball') return broadcast(msg)
    if (msg.seq <= last) return
    if (msg.seq !== last + 1) return catchUp()
    last = msg.seq
    broadcast(msg)
  }
  function publish(msg) {
    dispatch(msg)
    if (pub?.isReady) pub.publish(channel, JSON.stringify({ id, msg })).catch(() => {})
  }
  if (redisUrl) {
    const { createClient } = await import('redis')
    pub = createClient({ url: redisUrl })
    sub = pub.duplicate()
    for (const c of [pub, sub]) c.on('error', (e) => console.warn('Redis:', e.message))
    await Promise.all([pub.connect(), sub.connect()])
    await sub.subscribe(channel, (s) => {
      let v
      try {
        v = JSON.parse(s)
      } catch {
        return
      }
      if (v?.id !== id && v?.msg?.type) dispatch(v.msg)
    })
  }
  let pending
  function sync() {
    if (!pending)
      pending = refresh()
        .then((events) => {
          catchUp()
          for (const event of events) broadcast(event)
        })
        .finally(() => {
          pending = undefined
        })
    return pending
  }
  const check = setInterval(() => {
    if (!clients.size) return
    if (!refresh) return catchUp()
    sync().catch(() => {
      for (const ws of clients) ws.close(1013, 'Reconnect using your last sequence')
    })
  }, 350)
  check.unref()
  const heartbeat = setInterval(() => {
    for (const ws of clients) {
      if (!ws.alive) {
        ws.terminate()
        continue
      }
      ws.alive = false
      ws.ping()
    }
  }, 20000)
  heartbeat.unref()
  function replay(ws) {
    if (ws.readyState !== WebSocket.OPEN) return
    if (ws.bufferedAmount > 256 * 1024) {
      setTimeout(() => replay(ws), 20).unref()
      return
    }
    const page = engine.history(ws.cursor, 128)
    for (const d of page) {
      send(ws, JSON.stringify(d))
      ws.cursor = d.seq
    }
    if (page.length === 128) {
      setImmediate(() => replay(ws))
      return
    }
    // The last SELECT and flipping the flag are synchronous, so a live callback cannot interleave.
    ws.replaying = false
  }
  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const deny = (code = 400, message = 'Invalid WebSocket request') =>
      socket.end(
        `HTTP/1.1 ${code} ${message}\r\nConnection: close\r\nContent-Type: application/json\r\n\r\n` +
          JSON.stringify({ error: message }),
      )
    let url
    try {
      url = new URL(req.url, 'http://localhost')
    } catch {
      return deny()
    }
    if (url.pathname !== '/ws' || url.searchParams.get('matchId') !== 'demo')
      return deny(404, 'Unknown match or path')
    if (!validOrigin(req)) return deny(403, 'Origin not allowed')
    if (refresh) {
      try {
        await sync()
      } catch {
        return deny(503, 'Stream unavailable')
      }
      if (socket.destroyed) return
    }
    const latest = engine.head().seq,
      since = cursor(url.searchParams.get('since') ?? String(latest))
    if (since < 0 || url.searchParams.getAll('since').length > 1) return deny(400, 'Invalid since sequence')
    if (since > latest) return deny(400, 'Sequence exceeds latest ball')
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => ws.terminate())
      ws.alive = true
      ws.on('pong', () => (ws.alive = true))
      ws.on('message', () => ws.close(1008, 'Read-only connection'))
      ws.renewAt = renewal ? performance.now() + renewal() : Infinity
      ws.cursor = since
      ws.replaying = true
      replay(ws)
    })
  })
  return {
    publish,
    close: async () => {
      clearInterval(check)
      clearInterval(heartbeat)
      for (const ws of clients) ws.terminate()
      wss.close()
      for (const c of [sub, pub]) if (c?.isOpen) c.destroy()
    },
  }
}
