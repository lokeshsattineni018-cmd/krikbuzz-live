// Optional test-only transport for runners that cannot bind a port. HTTP parsing,
// upgrade, WebSocket framing and SQLite still execute. No TCP or Redis is tested.
import http from 'node:http'
import net from 'node:net'
import { duplexPair } from 'node:stream'
import { mock } from 'node:test'

if (process.env.NODE_TEST_CONTEXT || process.env.KB_LOAD_STREAMS === '1') {
  if (process.env.TEST_REDIS) throw Error('Run npm test for a real Redis integration.')
  process.env.KB_TEST_TRANSPORT = 'streams'
  const servers = new Map()
  let id = 10000
  mock.method(http.Server.prototype, 'listen', function (port, host, ready) {
    if (host !== '127.0.0.1' || port !== 0) throw Error('Expected a loopback test server.')
    const testPort = ++id
    servers.set(testPort, this)
    this.once('close', () => servers.delete(testPort))
    this.address = () => ({ port: testPort })
    queueMicrotask(ready)
    return this
  })
  function connect({ port }) {
    const server = servers.get(+port)
    if (!server) throw Error('Unknown in-process server.')
    const [client, peer] = duplexPair()
    for (const socket of [client, peer]) {
      socket.remoteAddress = '127.0.0.1'
      socket.setTimeout = socket.setNoDelay = socket.setKeepAlive = () => socket
      socket.ref = socket.unref = () => socket
      socket.connecting = false
    }
    server.emit('connection', peer)
    return client
  }
  mock.method(net, 'connect', connect)
  mock.method(globalThis, 'fetch', async (url, init = {}) => {
    if (new URL(url).hostname !== '127.0.0.1') throw Error('Only test URLs are supported.')
    return new Promise((resolve, reject) => {
      const request = http.request(
        url,
        { ...init, createConnection: connect, headers: { connection: 'close', ...init.headers } },
        (res) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () =>
            resolve(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: res.headers })),
          )
          res.on('error', reject)
        },
      )
      request.on('error', reject)
      request.end(init.body)
    })
  })
}
