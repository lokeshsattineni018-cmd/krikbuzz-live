// Only for a private, disposable deployment. A missed block would publish abusive text.
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { client } from './live-check.mjs'
import original from '../tests/moderation.json' with { type: 'json' }
import fresh from '../tests/moderation-fresh.json' with { type: 'json' }

export async function verifyModeration(input, report = console.log, resetWindow = () => wait(10200)) {
  const { api, stream } = client(input, report)
  const path = '/api/matches/demo'
  await api('/api/health')
  const { token, user } = await api('/api/auth/signup', {
    name: 'Moderation test',
    email: randomUUID() + '@example.org',
    password: randomUUID(),
  })
  const sockets = []
  let errors = 0
  try {
    const readers = await Promise.all(
      [0, 1].map(async () => {
        const ws = new WebSocket(stream, { handshakeTimeout: 10000 })
        sockets.push(ws)
        const rows = []
        ws.on('error', () => errors++)
        ws.on('message', (data) => {
          try {
            const event = JSON.parse(data)
            if (event.type === 'chat' && event.message.userId === user.id) rows.push(event.message.text)
          } catch {
            errors++
          }
        })
        await once(ws, 'open')
        return rows
      }),
    )
    let n = 0,
      failed = false
    const rejected = new Set()
    async function send(text, expected) {
      if (n && n % 5 === 0) {
        await api(path + '/chat', { text: 'Quota check' }, token, 429)
        await resetWindow()
      }
      const r = await api(path + '/chat', { text }, token, expected)
      n++
      if (r.error) rejected.add(text)
      return r
    }
    for (const [name, set] of Object.entries({ original, fresh })) {
      let tp = 0,
        tn = 0,
        fp = 0,
        fn = 0
      const mistakes = []
      for (const [label, lines] of Object.entries(set))
        for (const [i, text] of lines.entries()) {
          const blocked = !!(await send(text, [200, 422])).error
          const expected = label !== 'allow'
          if (blocked) expected ? tp++ : fp++
          else expected ? fn++ : tn++
          if (blocked !== expected) mistakes.push(label + ' #' + (i + 1))
          const history = (await api(path + '/chat')).messages
          if (history.some((m) => m.userId === user.id && rejected.has(m.text)))
            throw Error('Rejected line in history')
        }
      report(
        JSON.stringify({ name, tp, tn, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn), mistakes }),
      )
      failed ||= mistakes.length > 0
    }
    const marker = 'End of moderation run ' + randomUUID()
    await send(marker, 200)
    const until = Date.now() + 8000
    while (readers.some((r) => !r.includes(marker)) && Date.now() < until) await wait(100)
    if (errors || readers.some((r) => !r.includes(marker) || r.some((text) => rejected.has(text))))
      throw Error('Listener lost or moderation leak')
    if (failed) throw Error('Misclassifications')
    report('History, two listeners and quota passed. Verify storage separately.')
  } finally {
    for (const ws of sockets) ws.terminate()
    await api('/api/auth/logout', {}, token)
  }
}
if (import.meta.main)
  try {
    if (process.argv[3] !== '--private-staging')
      throw Error('Requires --private-staging on a disposable host')
    await verifyModeration(process.argv[2])
  } catch (e) {
    console.error('Moderation gate failed', e.cause?.code || e.message)
    process.exitCode = 1
  }
