// Vercel's Node WebSocket entry point. Each connection uses one fixed upstream.
// Only the public stream query and browser origin are forwarded.
import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'

export function gateway(origin) {
  const server = createServer((_, res) => res.writeHead(426).end())
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 2048 })
  server.on('upgrade', (req, socket, head) => {
    const url = new URL('/ws', origin)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.search = new URL(req.url, 'http://localhost').search
    const upstream = new WebSocket(url, {
      origin: req.headers.origin,
      handshakeTimeout: 8000,
      perMessageDeflate: false,
    })
    let client
    const reject = (code) => {
      if (!socket.destroyed && !socket.writableEnded)
        socket.end('HTTP/1.1 ' + code + ' Stream unavailable\r\nConnection: close\r\n\r\n')
    }
    socket.on('error', () => socket.destroy())
    socket.once('close', () => upstream.terminate())
    upstream.on('unexpected-response', (_, res) => {
      res.resume()
      reject([400, 403, 404].includes(res.statusCode) ? res.statusCode : 502)
    })
    upstream.on('error', () => (client ? client.terminate() : reject(502)))
    upstream.on('close', () => (client ? client.close(1012, 'Resume from last sequence') : reject(502)))
    upstream.on('open', () => {
      if (socket.destroyed) return upstream.terminate()
      wss.handleUpgrade(req, socket, head, (ws) => {
        client = ws
        ws.on('error', () => ws.terminate())
        ws.on('message', () => ws.close(1008, 'Read-only connection'))
        let alive = true
        ws.on('pong', () => {
          alive = true
        })
        upstream.on('ping', () => {
          if (!alive) return ws.terminate()
          alive = false
          if (ws.readyState === WebSocket.OPEN) ws.ping()
        })
        upstream.on('message', (raw, binary) => {
          if (ws.readyState !== WebSocket.OPEN) return
          if (ws.bufferedAmount > 2 ** 20) return ws.close(1013, 'Resume from last sequence')
          ws.send(raw, { binary })
        })
      })
    })
  })
  return server
}
