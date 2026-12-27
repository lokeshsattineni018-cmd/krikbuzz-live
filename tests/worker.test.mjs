import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

function worker() {
  const events = {},
    stored = new Map(),
    notifications = [],
    opened = []
  const cache = {
    async addAll(paths) {
      for (const path of paths) {
        const file = 'public' + (path === '/' ? '/index.html' : path)
        assert.ok(existsSync(file), file)
        stored.set(path, readFileSync(file))
      }
    },
    async match(req) {
      return stored.get(typeof req === 'string' ? req : new URL(req.url).pathname)
    },
  }
  const location = new URL('https://cricket.example')
  const clients = {
    async claim() {},
    async matchAll() {
      return []
    },
    async openWindow(path) {
      opened.push(path)
    },
  }
  const self = {
    addEventListener(name, handler) {
      events[name] = handler
    },
    clients,
    async skipWaiting() {},
    registration: {
      async showNotification(title, detail) {
        notifications.push({ title, ...detail })
      },
    },
  }
  const caches = {
    async open() {
      return cache
    },
    async keys() {
      return []
    },
    match: cache.match,
  }
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self,
    clients,
    location,
    URL,
    caches,
    fetch: async () => {
      throw Error('offline')
    },
  })
  function emit(type, data) {
    let pending
    const handle = (promise) => {
      pending = promise
    }
    events[type]({ ...data, waitUntil: handle, respondWith: handle })
    return pending
  }
  function read(path, mode = 'cors', method = 'GET') {
    return emit('fetch', { request: { url: new URL(path, location).href, mode, method } })
  }
  return { emit, read, notifications, opened }
}
test('Offline scorecard gets the shell and dependencies, never API responses or writes', async () => {
  const w = worker()
  await w.emit('install')
  await w.emit('activate')
  assert.match((await w.read('/scorecard', 'navigate')).toString(), /Live match scoreboard/)
  for (const file of [
    '/app.js',
    '/score.mjs',
    '/views.js',
    '/icons.js',
    '/jersey.js',
    '/styles.css',
    '/assets/helmets.webp',
  ])
    assert.ok((await w.read(file)).length, file)
  assert.equal(w.read('/api/matches/demo'), undefined)
  assert.equal(w.read('/api/auth/me'), undefined)
  assert.equal(w.read('/api/matches/demo/predictions'), undefined)
  assert.equal(w.read('/api/matches/demo/chat', 'cors', 'POST'), undefined)
  assert.equal(w.read('https://other.example/app.js'), undefined)
  const appSource = readFileSync('public/app.js', 'utf8')
  const saveBlock = appSource.match(/function saveScore\(\)\s*\{[\s\S]*?\n\}/)?.[0] || ''
  assert.match(saveBlock, /\{ teams, id, overs, cycle, deliveries, summaries \}/)
  assert.doesNotMatch(saveBlock, /token|user|predictions|chat/)
})
test('Worker renders the delivered wicket and opens the match when the notification is clicked', async () => {
  const w = worker()
  const payload = { title: 'Wicket! D. Rao is out', body: 'India 156/5 • 17.4 overs', seq: 231 }
  await w.emit('push', { data: { json: () => payload } })
  assert.deepEqual(w.notifications, [
    { title: payload.title, body: payload.body, icon: '/assets/k192.png', tag: 'wicket-231' },
  ])
  let closed = false
  await w.emit('notificationclick', {
    notification: {
      close() {
        closed = true
      },
    },
  })
  assert.ok(closed)
  assert.deepEqual(w.opened, ['/'])
})
