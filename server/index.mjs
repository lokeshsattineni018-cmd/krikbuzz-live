import { gzipSync } from 'node:zlib'
import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { pipeline } from 'node:stream/promises'
import { setImmediate as yieldTurn } from 'node:timers/promises'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, extname } from 'node:path'
import { store, fail } from './store.mjs'
import { createEngine } from './engine.mjs'
import { createHub, cursor, validOrigin } from './hub.mjs'
import { createAI } from './ai.mjs'
import { getMatch } from '../public/score.mjs'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}
const assets = new Map()
function serve(path, res, isProd, encoding = '') {
  const isDev = !isProd && process.env.NODE_ENV !== 'production'
  const devLabFile = resolve('dev', 'lab-jerseys.js')
  if (!isDev && (path.startsWith('/lab/') || path.startsWith('/__dev/'))) fail(404, 'Page not found.')
  if (isDev && path === '/__dev/lab-jerseys.js' && existsSync(devLabFile)) {
    res.setHeader('content-type', 'text/javascript')
    res.setHeader('cache-control', 'no-cache')
    return res.end(readFileSync(devLabFile))
  }
  const devLab = isDev && path === '/lab/jerseys' && existsSync(devLabFile)
  if (!isDev && path.startsWith('/lab/')) fail(404, 'Page not found.')
  if (['/', '/live', '/scorecard', '/predict', '/leaderboard', '/chat', '/ask'].includes(path) || devLab)
    path = '/index.html'
  const file = resolve('public', '.' + path)
  if (!file.startsWith(resolve('public') + '/') || !types[extname(file)] || !existsSync(file))
    fail(404, 'Page not found.')
  if (isDev || !assets.has(file)) assets.set(file, readFileSync(file))
  res.setHeader('content-type', types[extname(file)])
  res.setHeader('cache-control', /^\/(assets|fonts)\//.test(path) ? 'public,max-age=86400' : 'no-cache')
  const bytes = assets.get(file)
  // Only compress public text assets. Never negotiate or cache private JSON here.
  if (isProd && bytes.length >= 1024 && types[extname(file)].startsWith('text/')) {
    res.setHeader('vary', 'Accept-Encoding')
    const gzip = encoding.split(',').find(entry => /^\s*gzip\s*(;|$)/i.test(entry))
    if (gzip && !/;\s*q=0(?:\.0*)?\s*$/i.test(gzip)) {
      const key = file + ':gzip'
      if (!assets.has(key)) assets.set(key, gzipSync(bytes))
      res.setHeader('content-encoding', 'gzip')
      return res.end(assets.get(key))
    }
  }
  res.end(bytes)
}
export async function jsonBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) fail(415, 'Send JSON.')
  const parts = []
  let n = 0
  for await (const chunk of req) {
    if ((n += chunk.length) > 8192) fail(413, 'Payload too large.')
    parts.push(chunk)
  }
  let v
  try {
    v = JSON.parse(Buffer.concat(parts).toString())
  } catch {
    fail(400, 'Malformed JSON.')
  }
  if (!v || Array.isArray(v) || typeof v !== 'object') fail(400, 'Expected an object.')
  return v
}
const field = (v, max) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) fail(400, 'Enter up to ' + max + ' characters.')
  return v.trim().replace(/\s+/g, ' ')
}
// Only an explicitly trusted immediate peer may supply a single client address.
// That proxy must replace the inbound X-Real-IP header on every request.
export function clientAddress(req, trusted = process.env.TRUSTED_PROXY_IP) {
  const peer = req.socket?.remoteAddress || 'unknown'
  const address = req.headers['x-real-ip']
  if (trusted && trusted === peer && typeof address === 'string' && isIP(address)) return address
  return peer
}
export async function start(options = {}) {
  const db = store(options.path ?? process.env.DB_PATH ?? 'data/krikbuzz.sqlite')
  const mode = options.ai ?? process.env.AI_MODE ?? (process.env.NODE_ENV === 'production' ? 'off' : 'auto')
  const ai = createAI(mode, { db, gemini: options.gemini })
  const interval = options.interval ?? Math.max(1000, Math.min(2750, Number(process.env.BALL_MS) || 2500))
  const seedFans =
    process.env.NODE_ENV !== 'production' &&
    (options.seedFans ?? (process.argv.includes('--fans') || process.env.DEMO_FANS === '1'))
  let hub
  const publish = (msg) => hub?.publish(msg)
  const engine = createEngine(db, ai, publish, {
    interval,
    seedFans,
    start: options.start,
    book: options.book,
  })
  const server = createServer(
    httpHandler(createApi({ db, engine, ai, publish, seedFans }), options.production ?? process.env.NODE_ENV === 'production'),
  )
  try {
    hub = await createHub(
      server,
      engine,
      options.redis ?? process.env.REDIS_URL,
      options.channel || process.env.REDIS_CHANNEL || 'krikbuzz:demo',
    )
    const port = options.port ?? Number(process.env.PORT || 3000)
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, options.host ?? process.env.HOST ?? '0.0.0.0', () => {
        server.off('error', reject)
        resolve()
      })
    })
  } catch (error) {
    engine.close()
    ai.close()
    await hub?.close()
    db.close()
    throw error
  }
  return {
    port: server.address().port,
    db,
    engine,
    ai,
    async close() {
      engine.close()
      ai.close()
      await hub.close()
      await new Promise((r) => {
        server.close(r)
        server.closeAllConnections()
      })
      db.close()
    },
  }
}
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  if (existsSync('.env')) process.loadEnvFile('.env')
  const app = await start()
  console.log('Krikbuzz Live listening on port ' + app.port)
  const { primary, gemini } = app.ai.diagnostics()
  if (gemini)
    console.log(
      'AI primary: Gemini (' +
        gemini.model +
        '). Backup: Qwen. Caps: ' +
        gemini.limits.rpm +
        '/minute, ' +
        gemini.limits.rpd +
        '/24h.',
    )
  else console.log('AI provider: ' + primary + '. Cloud calls disabled.')
  for (const name of ['SIGINT', 'SIGTERM'])
    process.once(name, async () => {
      await app.close()
      process.exit(0)
    })
}

export function createApi({
  db,
  engine,
  ai,
  publish,
  body = jsonBody,
  peer,
  seedFans = false,
  skipLimits = false,
}) {
  const { all, get, run, transaction } = db
  function chat(cycle, uid) {
    return all(
      `SELECT c.id,c.ts,c.seq,c.text,c.user userId,u.name,u.bot,
   (SELECT COUNT(*) FROM likes l WHERE l.message=c.id) likes,EXISTS(SELECT 1 FROM likes l WHERE l.message=c.id AND l.user=?) liked
   FROM chat c JOIN users u ON c.user=u.id WHERE c.cycle=? AND (u.bot=0 OR ?=1) ORDER BY c.id DESC LIMIT 80`,
      uid || 0,
      cycle,
      Number(seedFans),
    ).reverse()
  }
  function votes(cycle, uid) {
    return {
      counts: [0, 1].map((t) => get('SELECT count(*) n FROM votes WHERE cycle=? AND team=?', cycle, t).n),
      vote: get('SELECT team FROM votes WHERE cycle=? AND user=?', cycle, uid || 0)?.team ?? null,
    }
  }
  function snapshot(uid) {
    const game = engine.match(),
      c = game.cycle
    return {
      ...game,
      ...votes(c, uid),
      chat: chat(c, uid),
      leaderboard: engine.board(c),
      predictions: engine.picks(uid || 0, c),
      summaries: engine.summaryRows(c),
      model: ai.status(),
      pushKey: db.keys.publicKey,
    }
  }
  // Capture a finite high-water mark. Yield between pages so a long history
  // request cannot hold the simulator or require the full log in memory.
  async function* historyChunks(since, through) {
    yield '{"balls":['
    let first = true
    while (since < through) {
      const page = engine.history(since, Math.min(128, through - since))
      if (!page.length || page[0].seq !== since + 1 || page.at(-1).seq !== since + page.length)
        throw Error('Delivery history is incomplete.')
      yield (first ? '' : ',') + JSON.stringify(page).slice(1, -1)
      first = false
      since = page.at(-1).seq
      if (since < through) await yieldTurn()
    }
    yield ']}'
  }
  async function api(req, res, url) {
    const { pathname: p, searchParams: q } = url,
      verb = req.method,
      post = verb === 'POST'
    if (!post && verb !== 'GET') fail(405, 'Unsupported method.')
    if (p === '/api/health' && !post) return { status: 'ok' }
    if (post && !validOrigin(req)) fail(403, 'Request origin is not allowed.')
    const token =
      req.headers.authorization !== undefined
        ? req.headers.authorization.match(/^Bearer (\S+)$/i)?.[1]
        : req.headers.cookie?.match(/(?:^|;\s*)kb=([\w-]+)/)?.[1]
    const user = db.session(token),
      ip = peer ?? clientAddress(req)
    const mustSignIn = () => {
      if (!user) fail(401, 'Sign in to continue.')
    }
    // Passwords stay on the server. Browser sessions are HttpOnly, API clients may use the bearer token.
    const cookie = (s, life) =>
      res.setHeader(
        'set-cookie',
        'kb=' +
          s +
          '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
          life +
          (process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https'
            ? '; Secure'
            : ''),
      )
    if (p === '/api/admin/ai' && !post) {
      mustSignIn()
      if (user.role !== 'admin') fail(403, 'Admin only.')
      const balls = engine.match().deliveries
      const providers = {},
        paths = {}
      for (const b of balls) {
        const prov = b.provider || 'scorebook'
        const cpath = b.commentaryPath || 'fallback'
        providers[prov] = (providers[prov] || 0) + 1
        paths[cpath] = (paths[cpath] || 0) + 1
      }
      return { ...ai.diagnostics(), deliveryCommentary: { total: balls.length, providers, paths } }
    }
    if (post && ['/api/auth/signup', '/api/auth/login'].includes(p)) {
      db.limit('auth', ip, 35, 60000)
      const result = await db.auth(await body(req), p.endsWith('signup'))
      cookie(result.token, 604800)
      return result
    }
    if (p === '/api/auth/me' && !post) return { user: user || null }
    if (p === '/api/auth/logout' && post) {
      if (token) db.logout(token)
      cookie('', 0)
      return { ok: true }
    }
    if (p === '/api/matches' && !post) {
      const m = engine.match(),
        s = getMatch(m),
        d = m.deliveries.at(-1)
      return {
        matches: [
          {
            id: 'demo',
            teams: m.teams,
            name: m.teams[1].name + ' v ' + m.teams[0].name,
            status: 'live',
            overs: m.overs,
            cycle: m.cycle,
            seq: d.seq,
            innings: s.inChase ? 2 : 1,
            over: s.active.current?.number || 0,
            score: {
              runs: s.active.runs,
              wickets: s.active.wickets,
              overs: s.active.overs,
              crr: s.active.crr,
            },
            target: s.target,
            rrr: s.rrr,
            chase: s.chase,
          },
        ],
      }
    }
    const route = p.match(/^\/api\/matches\/demo(?:\/([\w-]+))?$/)
    if (!route) fail(404, 'Match or endpoint not found.')
    const op = route[1],
      last = engine.head(),
      cycle = last.cycle,
      uid = user?.id
    if (!post)
      switch (op) {
        case undefined:
          return { user: user || null, ...snapshot(uid) }
        case 'balls': {
          const since = cursor(q.get('since') ?? '0')
          if (since < 0 || q.getAll('since').length > 1) fail(400, 'Invalid sequence.')
          if (last.seq - since <= 128) return { balls: engine.history(since, Math.max(0, last.seq - since)) }
          res.setHeader('content-type', 'application/json')
          return pipeline(historyChunks(since, last.seq), res)
        }
        case 'leaderboard': {
          const leaderboard = engine.board(cycle)
          return { leaderboard, cycle, myRank: leaderboard.find((row) => row.userId === uid)?.rank ?? null }
        }
        case 'chat':
          return { messages: chat(cycle, uid) }
        case 'predictions':
          mustSignIn()
          return { predictions: engine.picks(uid, cycle) }
        case 'summaries':
          return { summaries: engine.summaryRows(cycle) }
        default:
          fail(404, 'Unknown operation.')
      }
    if (op === 'simulate') {
      mustSignIn()
      if (user.role !== 'admin') fail(403, 'Admin only.')
      if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
        if (Object.keys(await body(req)).length) fail(400, 'Simulation accepts no fields.')
      }
      return { ball: engine.tick(true) }
    }
    if (op !== 'ask') mustSignIn()
    const b = await body(req)
    if (b.cycle !== undefined && (!Number.isSafeInteger(b.cycle) || b.cycle < 1)) fail(400, 'Invalid cycle.')
    if (b.cycle != null && b.cycle !== cycle) fail(409, 'A new match has started.')
    switch (op) {
      case 'predictions':
        return engine.selectPick(uid, b)
      case 'chat': {
        const text = field(b.text, 240)
        if (!skipLimits) db.limit('chat', String(uid), 5, 10000)
        const moderation = await ai.moderate(text, { seq: last.seq })
        if (moderation === 'blocked') fail(422, 'Keep the conversation respectful.')
        const message = transaction(() => {
          const d = engine.head()
          if (d.cycle !== cycle) fail(409, 'A new match has started.')
          const ts = Date.now()
          const id = run(
            'INSERT INTO chat(cycle,user,text,ts,seq) VALUES(?,?,?,?,?)',
            cycle,
            uid,
            text,
            ts,
            d.seq,
          ).lastInsertRowid
          return { id, ts, seq: d.seq, userId: uid, name: user.name, text, likes: 0 }
        })
        publish({ type: 'chat', cycle, message })
        return { message }
      }
      case 'like': {
        db.limit('likes', String(uid), 30, 10000)
        const msg = transaction(() => {
          if (!Number.isInteger(b.id) || !get('SELECT id FROM chat WHERE id=? AND cycle=?', b.id, cycle))
            fail(404, 'Unknown message.')
          if (!run('DELETE FROM likes WHERE user=? AND message=?', uid, b.id).changes)
            run('INSERT INTO likes VALUES(?,?)', b.id, uid)
          return { id: b.id, likes: get('SELECT COUNT(*) n FROM likes WHERE message=?', b.id).n }
        })
        publish({ type: 'like', cycle, ...msg })
        return msg
      }
      case 'poll': {
        if (![0, 1].includes(b.team)) fail(400, 'Choose a team.')
        db.limit('poll', String(uid), 10, 10000)
        run('INSERT OR REPLACE INTO votes VALUES(?,?,?)', cycle, uid, b.team)
        const result = votes(cycle, uid)
        publish({ type: 'poll', cycle, counts: result.counts })
        return result
      }
      case 'ask': {
        if (!skipLimits) db.limit('ask', user ? 'id' + uid : ip, 18, 60000)
        const match = engine.match(cycle),
          question = field(b.question, 200)
        if (b.seq !== undefined) {
          if (!Number.isSafeInteger(b.seq) || b.seq < 1) fail(400, 'Invalid question sequence.')
          if (b.seq > last.seq || b.seq < match.deliveries[0].seq)
            fail(409, 'That delivery is outside the current match. Refresh the score and try again.')
          match.deliveries = match.deliveries.filter((d) => d.seq <= b.seq)
        }
        const reply = await ai.ask(question, match)
        return { ...reply, seq: match.deliveries.at(-1).seq, overs: getMatch(match).active.overs }
      }
      case 'push': {
        db.limit('push', String(uid), 10, 60000)
        const sub = b.subscription
        let url
        try {
          url = new URL(sub.endpoint)
        } catch {
          fail(400, 'Invalid subscription.')
        }
        const allowed = [
          'fcm.googleapis.com',
          'updates.push.services.mozilla.com',
          'web.push.apple.com',
          'wns.windows.com',
          'notify.windows.com',
        ]
        if (
          url.protocol !== 'https:' ||
          url.port ||
          url.username ||
          url.password ||
          !allowed.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))
        )
          fail(400, 'Unsupported push service.')
        if (b.remove) {
          run('DELETE FROM subscriptions WHERE endpoint=? AND user=?', url.href, uid)
          return { ok: true }
        }
        if (
          !/^[A-Za-z0-9_-]{86,88}={0,2}$/.test(sub.keys?.p256dh) ||
          !/^[A-Za-z0-9_-]{22,24}={0,2}$/.test(sub.keys?.auth)
        )
          fail(400, 'Invalid push keys.')
        run(
          'INSERT OR REPLACE INTO subscriptions VALUES (?,?,?)',
          url.href,
          uid,
          JSON.stringify({ endpoint: url.href, keys: sub.keys }),
        )
        return { ok: true }
      }
      default:
        fail(404, 'Unknown operation.')
    }
  }
  return api
}

export function httpHandler(route, isProd = process.env.NODE_ENV === 'production') {
  return async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'same-origin')
    res.setHeader(
      'content-security-policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; img-src 'self' data:; form-action 'self'",
    )
    res.setHeader('cache-control', 'no-store')
    try {
      const url = new URL(req.url, 'http://localhost')
      if (!url.pathname.startsWith('/api/')) return serve(url.pathname, res, isProd, req.headers['accept-encoding'])
      const payload = await route(req, res, url)
      if (res.writableEnded || res.destroyed) return
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(payload))
    } catch (e) {
      if (res.headersSent || res.destroyed) {
        if (!res.destroyed) res.destroy()
        return
      }
      if (!e.status) console.error('Request failed', e.code || e.name)
      res.writeHead(e.status || 500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: e.status ? e.message : 'Request failed. Try again.' }))
    }
  }
}
