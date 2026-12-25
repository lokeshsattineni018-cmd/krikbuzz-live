import demo from '../src/match.json' with { type: 'json' }
import { compile, delivery, standings } from '../server/engine.mjs'
import { bucket, tally } from '../public/score.mjs'
import { createAI, phrases } from '../server/ai.mjs'
import { store } from '../server/store.mjs'

// PostgreSQL holds the immutable delivery template once and an append-only list of
// clock segments. An admin tick starts a new segment. Idle periods cost no writes.
export function initial(now, interval = 2500) {
  const db = store(':memory:')
  const keys = db.keys
  db.close()
  const balls = compile(demo).map((d) =>
    delivery({
      ...d,
      type: 'ball',
      matchId: 'demo',
      provider: 'scorebook',
      source: 'scorebook',
      commentary: d.comment || phrases(d)[0],
      commentaryPath: 'fallback',
      commentaryMs: null,
    }),
  )
  return {
    balls,
    interval,
    segments: [{ seq: 1, ts: now - (demo.start - 1) * interval }],
    keys,
    tables: {},
    events: [],
    nextEvent: 1,
  }
}

export function timeline(state, now) {
  const { balls, segments, interval } = state
  const last = segments.at(-1)
  let end = last.seq + Math.max(0, Math.floor((now - last.ts) / interval))
  function at(seq) {
    const anchor = segments.findLast((s) => s.seq <= seq)
    const ts = anchor.ts + (seq - anchor.seq) * interval
    return {
      ...balls[(seq - 1) % balls.length],
      cycle: Math.ceil(seq / balls.length),
      seq,
      ts,
      createdAt: ts,
    }
  }
  const head = () => at(end)
  function history(since, limit = 128) {
    const rows = []
    for (let i = since + 1; i <= end && rows.length < limit; i++) rows.push(at(i))
    return rows
  }
  function match(cycle = head().cycle) {
    return {
      id: 'demo',
      teams: demo.teams,
      overs: demo.overs,
      cycle,
      deliveries: history((cycle - 1) * balls.length, balls.length),
    }
  }
  function tick() {
    segments.push({ seq: ++end, ts: now })
    return head()
  }
  return { head, match, history, tick }
}

// Short-lived in-memory SQL projection reuses the tested auth, moderation,
// predictions and query paths. Never read or write a function-local database file.
const tables = [
  'users',
  'sessions',
  'picks',
  'chat',
  'votes',
  'likes',
  'limits',
  'subscriptions',
  'gemini_cache',
  'gemini_requests',
  'gemini_leases',
  'gemini_pause',
]
export function project(state, now, gemini) {
  const db = store(':memory:', state.keys)
  try {
    const clock = timeline(state, now)
    db.transaction(() => {
      for (const table of tables) {
        for (const row of state.tables[table] || []) {
          db.run('INSERT INTO ' + table + ' VALUES(' + row.map(() => '?').join(',') + ')', ...row)
        }
      }
    })
    const ai = createAI(gemini ? 'gemini' : 'off', { db, gemini, worker: false })
    const close = () => {
      ai.close()
      db.close()
    }
    function settle() {
      const d = clock.head()
      for (const p of db.all(
        'SELECT DISTINCT cycle,innings,over_no FROM picks WHERE points IS NULL AND cycle<=?',
        d.cycle,
      )) {
        const rows = clock
          .match(p.cycle)
          .deliveries.filter((b) => b.innings === p.innings && b.over === p.over_no)
        if (!rows.some((b) => b.legal && b.number === 6)) continue
        const total = rows.reduce((sum, b) => sum + b.runs, 0)
        for (const [i, name] of ['0-5', '6-10', '11+'].entries())
          db.run(
            'UPDATE picks SET runs=?,points=? WHERE cycle=? AND innings=? AND over_no=? AND bucket=? AND points IS NULL',
            total,
            [10, 3, 0][Math.abs(bucket(total) - i)],
            p.cycle,
            p.innings,
            p.over_no,
            name,
          )
      }
    }
    settle()
    const engine = {
      ...clock,
      ...standings(db, clock.head, demo),
      tick() {
        const d = clock.tick()
        settle()
        return d
      },
      summaryRows: () => summaries,
    }
    const summaries = []
    async function summarize() {
      const local = createAI('off')
      try {
        const { cycle, deliveries } = clock.match()
        for (const d of deliveries.filter((d) => d.inningsEnd)) {
          const stats = tally(deliveries.filter((x) => x.innings === d.innings))
          summaries.push({
            type: 'summary',
            cycle,
            innings: d.innings,
            ...(await local.summary(demo.teams[d.innings - 1].name, stats)),
          })
        }
      } finally {
        local.close()
      }
    }
    function save() {
      db.run('DELETE FROM limits WHERE ts<=?', now - 60000)
      db.run('DELETE FROM sessions WHERE expires<=?', now)
      for (const table of tables)
        state.tables[table] = db.all('SELECT * FROM ' + table).map((row) => Object.values(row))
    }
    function publish(msg) {
      state.events.push({ id: state.nextEvent++, msg })
      state.events = state.events.slice(-128)
    }
    return { db, engine, ai, save, close, publish, summarize }
  } catch (e) {
    db.close()
    throw e
  }
}
