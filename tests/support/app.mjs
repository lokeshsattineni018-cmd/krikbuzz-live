import { once } from 'node:events'
import { WebSocket } from 'ws'
import { start } from '../../server/index.mjs'

export async function setup(t, options = {}) {
  const app = await start({
    path: ':memory:',
    interval: 60000,
    ai: 'off',
    port: 0,
    host: '127.0.0.1',
    redis: '',
    ...options,
  })
  t.after(() => app.close())
  const host = '127.0.0.1:' + app.port
  return { ...app, url: 'http://' + host, ws: 'ws://' + host + '/ws?matchId=' }
}
export async function listen(app, since, origin) {
  const socket = new WebSocket(app.ws + 'demo&since=' + since, { origin })
  const messages = []
  socket.on('message', (raw) => messages.push(JSON.parse(raw)))
  await once(socket, 'open')
  return {
    socket,
    messages,
    async until(fn) {
      const signal = AbortSignal.timeout(3500)
      while (!fn(messages)) await once(socket, 'message', { signal })
    },
  }
}
