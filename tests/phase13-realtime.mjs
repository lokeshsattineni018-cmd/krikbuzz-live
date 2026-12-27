// Loopback-only release checks. No credentials, external providers or existing databases.
import assert from 'node:assert/strict'
import { fork, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { observe, stats } from '../scripts/load-test.mjs'

const mode = process.argv[2] || 'fanout'
const output = 'artifacts/phase-13/realtime'
const host = '127.0.0.1'
const prefix = '/api/matches/demo'
function save(file, data) {
  mkdirSync(output, { recursive: true })
  writeFileSync(join(output, file + '.json'), JSON.stringify(data, null, 2) + '\n')
}

if (mode === 'hub') {
  const { start } = await import('../server/index.mjs')
  const [path, interval, redis] = process.argv.slice(3)
  const app = await start({
    path,
    interval: Number(interval),
    redis,
    host,
    port: 0,
    ai: 'off',
    seedFans: false,
    production: true,
  })
  process.on('message', async (request) => {
    if (request === 'stop') {
      await app.close()
      process.disconnect()
    } else {
      process.send({
        cpu: process.cpuUsage(),
        rss: process.memoryUsage.rss(),
        maxRSSKiB: process.resourceUsage().maxRSS,
      })
    }
  })
  process.send({ port: app.port })
} else {
  const dir = mkdtempSync(join(tmpdir(), 'krikbuzz-realtime-'))
  const startHub = async (interval, redis = '', name = mode) => {
    const child = fork(import.meta.filename, ['hub', join(dir, name + '.sqlite'), interval, redis], {
      env: { NODE_ENV: 'production' },
    })
    const ready = once(child, 'message', { signal: AbortSignal.timeout(10000) })
    child.once('exit', (code) => {
      if (code) console.error('Local server exited with', code)
    })
    const [{ port }] = await ready
    const base = 'http://' + host + ':' + port
    async function request(path, body, token, status = 200) {
      const res = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10000),
      })
      assert.equal(res.status, status, path + ' returned ' + res.status)
      return res.json()
    }
    return {
      base,
      child,
      request,
      head: async () => (await request('/api/matches')).matches[0].seq,
      history: async (since) => (await request(prefix + '/balls?since=' + since)).balls,
      async resource() {
        child.send('sample')
        return (await once(child, 'message', { signal: AbortSignal.timeout(5000) }))[0]
      },
      async stop() {
        if (!child.connected) return
        child.send('stop')
        const [code] = await once(child, 'exit', { signal: AbortSignal.timeout(10000) })
        assert.equal(code, 0)
      },
    }
  }
  if (mode === 'fanout') {
    for (const [count, length] of [
      [1, 5],
      [10, 10],
      [50, 100],
    ]) {
      const app = await startHub(1000, '', 'window-' + count)
      try {
        await fanout(app, count, length)
      } finally {
        await app.stop()
      }
    }
  } else if (mode === 'recovery') {
    const app = await startHub(150)
    try {
      await recovery(app)
    } finally {
      await app.stop()
    }
  } else if (mode === 'redis') await multiInstance(startHub, dir)
  else throw Error('Expected fanout, recovery or redis')
}

async function until(check, timeout = 5000) {
  const end = Date.now() + timeout
  while (!check() && Date.now() < end) await wait(10)
  assert.ok(check(), 'Timed out waiting for WebSocket delivery')
}

async function connect(app, since, stopAfter = Infinity) {
  const socket = new WebSocket(app.base.replace('http:', 'ws:') + '/ws?matchId=demo&since=' + since, {
    handshakeTimeout: 5000,
  })
  const client = { socket, events: [], errors: 0, closed: 0 }
  socket.on('message', (data) => {
    const now = Date.now()
    const msg = JSON.parse(data)
    client.events.push({ now, msg })
    if (client.events.length === stopAfter) socket.terminate()
  })
  socket.on('error', () => client.errors++)
  socket.on('close', () => client.closed++)
  await once(socket, 'open')
  client.opened = Date.now()
  return client
}

async function fanout(app, count, length) {
  const initial = await app.head()
  const clients = await Promise.all(Array.from({ length: count }, () => connect(app, initial)))
  try {
    const before = await app.resource()
    const readyAt = Date.now()
    const first = (await app.head()) + 1
    const last = first + length - 1
    console.log(count, 'ready, measuring', first, 'through', last)
    // Stop by persisted sequence, never by the fastest or slowest client's message count.
    const deadline = readyAt + (length + 4) * 3000
    while ((await app.head()) < last) {
      assert.ok(Date.now() < deadline, 'Server stopped producing balls')
      await wait(400)
    }
    await wait(1050)
    const after = await app.resource()
    const endedAt = Date.now()
    const history = (await app.history(first - 1)).slice(0, length)
    assert.equal(history.length, length)
    const gaps = []
    for (const [i, row] of history.entries()) {
      assert.equal(row.seq, first + i)
      if (i) gaps.push(row.ts - history[i - 1].ts)
    }
    const result = {
      clients: count,
      connections: clients.filter((c) => c.opened <= readyAt).length,
      readyAt,
      endedAt,
      first,
      last,
      deliveries: length,
      expected: count * length,
      received: 0,
      missing: 0,
      duplicates: 0,
      outOfOrder: 0,
      invalid: 0,
      disconnects: 0,
      errors: 0,
      serverCpuMs: (after.cpu.user + after.cpu.system - before.cpu.user - before.cpu.system) / 1000,
      rssStartBytes: before.rss,
      rssEndBytes: after.rss,
      peakRSSKiB: after.maxRSSKiB,
      creationGaps: stats(gaps),
      latency: null,
    }
    const lags = []
    const samples = clients.map((client, index) => {
      const tracker = { last: first - 1, balls: new Map(), invalid: 0, duplicates: 0, outOfOrder: 0 }
      const arrivals = []
      for (const { now, msg } of client.events) {
        if (msg.type !== 'ball' || msg.seq < first || msg.seq > last) continue
        observe(tracker, msg, now)
        arrivals.push([msg.seq, msg.ts, now])
        lags.push(now - msg.ts)
      }
      for (const d of history) {
        const b = tracker.balls.get(d.seq)
        if (!b) result.missing++
        else if (b.total !== d.total || b.wickets !== d.wickets || b.ts !== d.ts) result.invalid++
      }
      result.received += arrivals.length
      result.duplicates += tracker.duplicates
      result.invalid += tracker.invalid
      result.outOfOrder += tracker.outOfOrder
      result.disconnects += client.closed
      result.errors += client.errors
      return { index, opened: client.opened, arrivals }
    })
    result.latency = { ...stats(lags), averageMs: lags.reduce((a, b) => a + b, 0) / lags.length }
    save('fanout-' + count, { result, samples })
    console.log(JSON.stringify(result))
    assert.equal(result.received, result.expected)
    assert.equal(result.connections, count)
    for (const k of ['missing', 'duplicates', 'outOfOrder', 'invalid', 'disconnects', 'errors'])
      assert.equal(result[k], 0, k)
    assert.ok(result.latency.minMs >= 0 && result.latency.maxMs < 1000)
    assert.ok(result.creationGaps.minMs > 0 && result.creationGaps.maxMs < 3000)
  } finally {
    clients.forEach((c) => c.socket.terminate())
  }
}

function balls(c) {
  return c.events.filter((e) => e.msg.type === 'ball').map((e) => e.msg)
}

async function recover(app, cursor, pauseMs, interrupted = false) {
  const disconnectedAt = Date.now()
  await wait(pauseMs)
  const through = await app.head()
  const reconnectAt = Date.now()
  let applied = cursor
  const replay = []
  if (interrupted) {
    const partial = await connect(app, cursor, 25)
    await until(() => partial.closed)
    replay.push(...balls(partial).slice(0, 25))
    assert.equal(replay.length, 25)
    applied = replay.at(-1).seq
  }
  const connection = await connect(app, applied)
  try {
    const openedThrough = await app.head()
    // Require two new deliveries after the reconnect, in addition to persisted replay.
    const end = openedThrough + 2
    await until(() => balls(connection).at(-1)?.seq >= end)
    replay.push(...balls(connection))
    const history = (await app.history(cursor)).slice(0, replay.length)
    assert.deepEqual(replay, history)
    for (const [i, d] of replay.entries()) assert.equal(d.seq, cursor + i + 1)
    assert.ok(through > cursor && end > through)
    assert.equal(connection.errors + connection.closed, 0)
    return {
      requestedPauseMs: pauseMs,
      actualPauseMs: reconnectAt - disconnectedAt,
      disconnectedAt,
      reconnectAt,
      cursor,
      through,
      applied,
      openedThrough,
      missed: through - cursor,
      replayedAndLive: replay.length,
      receivedSequences: replay.map((d) => d.seq),
      resumedThrough: replay.at(-1).seq,
      overChanges: replay.filter((d) => d.legal && d.number === 6).map((d) => d.seq),
      inningsChanges: replay.filter((d) => d.inningsEnd && d.innings === 1).map((d) => d.seq),
      cycleChanges: replay.filter((d) => d.position === 0).map((d) => d.seq),
    }
  } finally {
    connection.socket.terminate()
  }
}

async function recovery(app) {
  const clients = await Promise.all(Array.from({ length: 6 }, () => connect(app, 230)))
  await until(() => clients.every((c) => balls(c).length))
  const cursors = clients.map((c) => {
    c.socket.terminate()
    return balls(c).at(-1).seq
  })
  const rapid = async (cursor) => {
    const rows = []
    for (let i = 0; i < 5; i++) {
      const row = await recover(app, cursor, 400)
      rows.push(row)
      cursor = row.resumedThrough
    }
    return rows
  }
  const [short, medium, long, longest, interrupted, repeated] = await Promise.all([
    ...[5, 15, 30, 60].map((seconds, i) => recover(app, cursors[i], seconds * 1000)),
    recover(app, cursors[4], 35000, true),
    rapid(cursors[5]),
  ])
  const reports = [short, medium, long, longest, interrupted, ...repeated]
  save('recovery', reports)
  assert.ok(longest.inningsChanges.length && longest.cycleChanges.length && longest.overChanges.length)
  assert.ok(interrupted.missed > 128 && interrupted.applied === interrupted.cursor + 25)
  console.table(
    reports.map(({ actualPauseMs, cursor, through, applied, resumedThrough, missed }) => ({
      actualPauseMs,
      cursor,
      through,
      applied,
      resumedThrough,
      missed,
    })),
  )
}

async function multiInstance(startHub, dir) {
  const { createServer } = await import('node:net')
  const { createClient } = await import('redis')
  const probe = createServer()
  probe.listen(0, host)
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise((resolve) => probe.close(resolve))
  const daemon = spawn(
    'redis-server',
    ['--bind', host, '--port', String(port), '--dir', dir, '--save', '', '--appendonly', 'no'],
    { env: { PATH: process.env.PATH }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let ready = false
  daemon.stdout.on('data', (data) => {
    if (data.includes('Ready to accept connections')) ready = true
  })
  const hubs = []
  const clients = []
  const url = 'redis://' + host + ':' + port
  const monitor = createClient({ url, socket: { reconnectStrategy: false } })
  try {
    await until(() => ready)
    await monitor.connect()
    const pubs = []
    await monitor.subscribe('krikbuzz:demo', (json) => pubs.push(JSON.parse(json)))
    // Two server processes, independent timers and a single on-disk clock.
    const interval = 700
    hubs.push(await startHub(interval, url))
    hubs.push(await startHub(interval, url))
    const [a, b] = hubs
    const first = await a.head()
    assert.equal(first, 230)
    for (const h of hubs) clients.push(await connect(h, first))
    const { token } = await a.request('/api/auth/signup', {
      email: 'release@example.org',
      name: 'Release QA',
      password: crypto.randomUUID(),
    })
    await b.request(prefix + '/predictions', { innings: 2, over: 19, bucket: '6-10' }, token)
    const ids = []
    for (let i = 0; i < 5; i++) {
      const { message } = await hubs[i % 2].request(prefix + '/chat', { text: 'Great over ' + i }, token)
      ids.push(message.id)
    }
    await b.request(prefix + '/chat', { text: 'Testing the rate limit' }, token, 429)
    const chats = (c) => c.events.filter((e) => e.msg.type === 'chat').map((e) => e.msg.message.id)
    await until(() => clients.every((c) => chats(c).length === 5))
    for (const c of clients)
      assert.deepEqual(
        chats(c).toSorted((x, y) => x - y),
        ids,
      )
    const owners = ids
      .slice(0, 2)
      .map((id) => pubs.find((p) => p.msg.type === 'chat' && p.msg.message.id === id).id)
    assert.notEqual(owners[0], owners[1])
    // Re-send committed events via the isolated bus, with a distinct publisher,
    // after both fans saw them. Neither hub should forward stale notifications.
    await until(() => clients.every((c) => balls(c).length >= 2))
    const repeat = monitor.duplicate()
    await repeat.connect()
    try {
      for (const msg of balls(clients[0]).slice(0, 2).reverse())
        await repeat.publish('krikbuzz:demo', JSON.stringify({ id: 'qa-repeat', msg }))
    } finally {
      repeat.destroy()
    }
    const board = (c) =>
      c.events.find((e) => e.msg.type === 'leaderboard' && e.msg.leaderboard.length)?.msg.leaderboard
    await until(() => clients.every((c) => board(c)), 11000)
    assert.deepEqual(board(clients[0]), board(clients[1]))
    assert.equal(board(clients[0])[0].points, 10)
    await until(() => pubs.some((p) => p.msg.type === 'ball' && p.msg.seq === 239))
    const publisher = owners.indexOf(pubs.findLast((p) => p.msg.type === 'ball').id)
    assert.ok(publisher >= 0)
    const live = hubs[1 - publisher]
    const lost = clients[publisher]
    const peer = clients[1 - publisher]
    await hubs[publisher].stop()
    await until(() => lost.closed)
    const cursor = balls(lost).at(-1).seq
    await until(() => balls(peer).at(-1)?.seq >= cursor + 2)
    const recovered = await connect(live, cursor)
    clients.push(recovered)
    const snapshot = await live.request(prefix)
    assert.deepEqual(
      snapshot.chat.map((m) => m.id),
      ids,
    )
    assert.deepEqual(snapshot.leaderboard, board(peer))
    await until(() => balls(recovered).at(-1)?.seq >= cursor + 4)
    const history = await live.history(first)
    const end = cursor + 4
    const expected = history.filter((d) => d.seq <= end)
    assert.deepEqual(
      balls(peer).filter((d) => d.seq <= end),
      expected,
    )
    assert.deepEqual(
      [...balls(lost), ...balls(recovered)].filter((d) => d.seq <= end),
      expected,
    )
    assert.equal(pubs.filter((p) => p.id === 'qa-repeat').length, 2)
    const ticks = pubs.filter((p) => p.id !== 'qa-repeat' && p.msg.type === 'ball' && p.msg.seq <= end)
    assert.deepEqual(
      ticks.map((p) => p.msg.seq),
      expected.map((d) => d.seq),
    )
    const gaps = expected.slice(1).map((d, i) => d.ts - expected[i].ts)
    assert.ok(gaps.every((g) => g >= interval && g < 3000))
    assert.ok(ticks.filter((p) => p.msg.seq > cursor).every((p) => p.id === owners[1 - publisher]))
    const result = {
      transport: 'Redis + SQLite WAL',
      first: first + 1,
      end,
      interval,
      gapsMs: gaps,
      publishers: ticks.map((p) => owners.indexOf(p.id)),
      duplicateBusSignals: 2,
      stoppedHub: publisher,
      cursor,
      peer: balls(peer).map((d) => d.seq),
      rejoined: balls(recovered).map((d) => d.seq),
      chatIdsOnEachHub: ids,
      sixthChatStatus: 429,
      settledPoints: board(peer)[0].points,
      recoveredChatCount: snapshot.chat.length,
      recoveredLeaderboardCount: snapshot.leaderboard.length,
    }
    save('redis', result)
    console.log(JSON.stringify(result))
  } finally {
    clients.forEach((c) => c.socket.terminate())
    await Promise.all(hubs.map((h) => h.stop()))
    if (monitor.isOpen) monitor.destroy()
    daemon.kill('SIGTERM')
  }
}
