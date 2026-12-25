import demo from '../src/match.json' with { type: 'json' }
import { getMatch, rate, legal, value, overs, bucket, tally } from '../public/score.mjs'
import { fail } from './store.mjs'
import { phrases } from './ai.mjs'
import { sendNotification } from 'web-push'
const buckets = ['0-5', '6-10', '11+']
export function compile(book) {
  const balls = [0, 0],
    runs = [0, 0],
    wickets = [0, 0]
  return book.deliveries.map((ball, position) => {
    const n = ball.innings - 1,
      ok = legal(ball),
      over = Math.floor(balls[n] / 6) + 1,
      number = (balls[n] % 6) + 1
    if (ok) balls[n]++
    if (ball.wicket) wickets[n]++
    runs[n] += value(ball)
    const inningsEnd = balls[n] === book.overs * 6 || wickets[n] === 10 || (n === 1 && runs[1] > runs[0])
    return {
      ...ball,
      position,
      legal: ok,
      over,
      number,
      label: over - 1 + '.' + number,
      runs: value(ball),
      overs: overs(balls[n]),
      total: runs[n],
      wickets: wickets[n],
      crr: rate(runs[n], balls[n]),
      inningsEnd,
    }
  })
}
// Normalize legacy rows too, so replay and live messages share the same shape.
export function delivery(d) {
  return {
    ...d,
    extras: d.extras ?? {},
    wicket: d.wicket ?? null,
    score: { runs: d.total, wickets: d.wickets, overs: d.overs, crr: d.crr },
  }
}
const parse = (row) => row && delivery(JSON.parse(row.record))
export function createEngine(
  db,
  ai,
  publish,
  { interval, seedFans = false, book = demo, start = book.start },
) {
  const schedule = compile(book)
  const base = { id: 'demo', teams: book.teams, overs: book.overs }
  const { get, all, run, transaction } = db
  let closed = false
  const head = () => parse(get('SELECT record FROM balls ORDER BY seq DESC LIMIT 1'))
  const history = (since, limit = -1) =>
    all('SELECT record FROM balls WHERE seq>? ORDER BY seq LIMIT ?', since, limit).map(parse)
  function match(cycle = head().cycle) {
    return {
      ...base,
      cycle,
      deliveries: all('SELECT record FROM balls WHERE cycle=? ORDER BY seq', cycle).map(parse),
    }
  }
  function summaryRows(cycle) {
    return all('SELECT detail FROM summaries WHERE cycle=? ORDER BY innings', cycle).map((r) =>
      JSON.parse(r.detail),
    )
  }
  const { board, picks, selectPick } = standings(db, head, book, seedFans)
  function addBall(last, now) {
    const pos = last ? (last.position + 1) % schedule.length : 0
    const cycle = (last?.cycle || 0) + (pos === 0 ? 1 : 0),
      seq = (last?.seq || 0) + 1
    const began = performance.now()
    const info = schedule[pos],
      cached = ai.cachedCommentary(info)
    const d = delivery({
      ...info,
      seq,
      cycle,
      type: 'ball',
      matchId: 'demo',
      ts: now,
      createdAt: now,
      provider: cached?.provider || 'scorebook',
      commentary: cached?.text || info.comment || phrases(info)[0],
      source: cached ? 'model' : 'scorebook',
      commentaryMs: +(performance.now() - began).toFixed(3),
      commentaryPath: cached ? 'cache' : 'fallback',
    })
    run('INSERT INTO balls VALUES (?,?,?,?,?)', seq, cycle, d.innings, d.over, JSON.stringify(d))
    if (d.legal && d.number === 6) {
      const total = get(
        "SELECT sum(json_extract(record,'$.runs')) n FROM balls WHERE cycle=? AND innings=? AND over_no=?",
        cycle,
        d.innings,
        d.over,
      ).n
      for (let i = 0; i < 3; i++)
        run(
          'UPDATE picks SET runs=?,points=? WHERE cycle=? AND innings=? AND over_no=? AND bucket=? AND points IS NULL',
          total,
          [10, 3, 0][Math.abs(bucket(total) - i)],
          cycle,
          d.innings,
          d.over,
          buckets[i],
        )
    }
    return d
  }
  function samplePicks(cycle, innings, over) {
    const users = all('SELECT id FROM users WHERE bot=1 ORDER BY id')
    for (const user of users)
      run(
        'INSERT OR IGNORE INTO picks(cycle,innings,over_no,user,bucket) VALUES (?,?,?,?,?)',
        cycle,
        innings,
        over,
        user.id,
        buckets[Math.floor(Math.random() * 3)],
      )
  }
  // Optional demo opponents make their picks before each over, under the same scoring rules.
  const seeded = transaction(() => {
    if (seedFans)
      for (const [i, name] of [
        'Aarav Mehta',
        'Isha Rao',
        'Vikram Sen',
        'Neha Kapoor',
        'Rohan Talwar',
        'Aditi Kumar',
        'Sahil Khan',
        'Priya Nair',
      ].entries()) {
        run('INSERT OR IGNORE INTO users(name,email,bot) VALUES (?,?,1)', name, i + '@demo.invalid')
      }
    if (head()) return false
    const now = Date.now()
    let last
    for (let i = 0; i < start; i++) {
      const s = schedule[i]
      if (seedFans && s.number === 1) samplePicks(1, s.innings, s.over)
      last = addBall(last, now - (start - 1 - i) * interval)
    }
    run('INSERT INTO clock VALUES(1,?)', now + interval)
    if (seedFans && start === book.start) {
      const bots = all('SELECT id FROM users WHERE bot=1 ORDER BY id')
      const demo = [
        'That was a good over.',
        'Can Rao get us home?',
        'Great time for a boundary.',
        'What a shot! Straight into the stands.',
        '26 off 15. One more like that, please!',
      ]
      for (let i = 0; i < demo.length; i++)
        run(
          'INSERT INTO chat(cycle,user,text,ts,seq) VALUES(?,?,?,?,?)',
          1,
          bots[[2, 7, 3, 0, 1][i]].id,
          demo[i],
          now - (4 - i) * 3000,
          last.seq - Math.max(0, 3 - i),
        )
    }
    return true
  })
  async function comment(d, historical = false) {
    if (d.provider === 'gemini' || (d.source === 'model' && !ai.hasGemini)) return
    const began = performance.now()
    const result = await ai.commentary(d, historical)
    const elapsed = +(performance.now() - began).toFixed(3)
    if (!result || closed || result.provider === d.provider) return
    const { text: line, provider } = result
    // Avoid downgrading a concurrent Gemini write by the other hub.
    const updated = run(
      `UPDATE balls SET record=json_set(record,'$.commentary',?,'$.source','model','$.provider',?,
       '$.commentaryMs',?,'$.commentaryPath',?)
       WHERE seq=? AND coalesce(json_extract(record,'$.provider'),'')!='gemini'`,
      line,
      provider,
      elapsed,
      historical ? 'backfill' : 'async',
      d.seq,
    )
    if (updated.changes)
      publish({ type: 'commentary', cycle: d.cycle, seq: d.seq, commentary: line, provider })
  }
  async function finish(d) {
    const a = tally(match(d.cycle).deliveries.filter((x) => x.innings === d.innings))
    const generated = await ai.summary(book.teams[d.innings - 1].name, a)
    if (closed) return
    const msg = { type: 'summary', cycle: d.cycle, innings: d.innings, ...generated }
    const updated = run(
      `INSERT INTO summaries VALUES(?,?,?) ON CONFLICT(cycle,innings)
      DO UPDATE SET detail=excluded.detail WHERE coalesce(json_extract(detail,'$.provider'),'')!='gemini'`,
      d.cycle,
      d.innings,
      JSON.stringify(msg),
    )
    if (updated.changes) publish(msg)
  }
  async function push(d) {
    const payload = JSON.stringify({
      title: 'Wicket! ' + d.wicket.player + ' is out',
      body: book.teams[d.innings - 1].name + ' ' + d.total + '/' + d.wickets + ' • ' + d.overs + ' overs',
      seq: d.seq,
    })
    for (const row of all('SELECT * FROM subscriptions')) {
      try {
        await sendNotification(JSON.parse(row.sub), payload, {
          TTL: 30,
          timeout: 4500,
          vapidDetails: { subject: process.env.VAPID_SUBJECT || 'mailto:admin@example.com', ...db.keys },
        })
      } catch (e) {
        if (!closed && [404, 410].includes(e.statusCode))
          run('DELETE FROM subscriptions WHERE endpoint=?', row.endpoint)
      }
    }
  }
  if (seeded || ai.status() !== 'fallback') {
    const log = match().deliveries.reverse()
    for (const d of log) {
      if (!d.inningsEnd) continue
      const report = get('SELECT detail FROM summaries WHERE cycle=? AND innings=?', d.cycle, d.innings)
      if (!report || (ai.hasGemini && JSON.parse(report.detail).provider !== 'gemini')) void finish(d)
    }
    ;(async () => {
      for (const d of log) {
        if (closed) return
        await comment(d, true)
      }
    })()
  }
  // Demo reactions are disclosed, stored with their event and disabled in normal production.
  function react(d) {
    if (!d.wicket && d.bat !== 6 && d.number !== 1) return
    const bots = all('SELECT id,name FROM users WHERE bot=1 ORDER BY id')
    const bot = bots[(d.seq * 3 + d.over) % bots.length]
    if (!bot) return
    const name = d.batter.split(' ').at(-1)
    const comments = d.wicket
      ? ['What a breakthrough!', 'Who comes in next?', 'Big wicket. That changes things.']
      : d.bat === 6
        ? ['Six! What a strike by ' + name + '.', 'That’s how you clear the rope!', 'Another one, please!']
        : [
            'Backing ' + book.teams[d.innings - 1].name + ' this over.',
            'Come on, ' + name + '!',
            'Who’s got their prediction in?',
            'I’m going for 6–10 next over.',
          ]
    const text = comments[(d.seq + d.cycle) % comments.length]
    const id = run(
      'INSERT INTO chat(cycle,user,text,ts,seq) VALUES(?,?,?,?,?)',
      d.cycle,
      bot.id,
      text,
      d.ts,
      d.seq,
    ).lastInsertRowid
    publish({
      type: 'chat',
      cycle: d.cycle,
      message: { id, ts: d.ts, seq: d.seq, userId: bot.id, bot: 1, name: bot.name, text, likes: 0 },
    })
  }
  function tick(force = false) {
    const now = Date.now()
    if (!force && get('SELECT due FROM clock WHERE id=1').due > now) return
    const d = transaction(() => {
      if (!force && get('SELECT due FROM clock WHERE id=1').due > now) return
      const last = head(),
        d = addBall(last, now)
      if (seedFans && !d.inningsEnd && d.number === 1 && d.over < book.overs)
        samplePicks(d.cycle, d.innings, d.over + 1)
      if (seedFans && d.over === book.overs && d.innings === 1 && d.number === 1) samplePicks(d.cycle, 2, 1)
      run('UPDATE clock SET due=? WHERE id=1', now + interval)
      return d
    })
    if (!d) return
    publish(d)
    if (seedFans) react(d)
    void comment(d)
    if (d.wicket) void push(d)
    if ((d.number === 6 && d.legal) || d.position === 0 || d.inningsEnd)
      publish({ type: 'leaderboard', cycle: d.cycle, leaderboard: board(d.cycle) })
    if (d.inningsEnd) void finish(d)
    return d
  }
  const timer = setInterval(
    () => {
      try {
        tick()
      } catch (e) {
        console.error('Tick failed:', e.message)
      }
    },
    Math.min(interval, 75),
  )
  return {
    history,
    head,
    board,
    picks,
    match,
    summaryRows,
    tick,
    selectPick,
    close() {
      closed = true
      clearInterval(timer)
    },
  }
}

export function standings(db, head, book, seedFans = false) {
  const { all, run, transaction } = db
  function board(cycle = head().cycle) {
    return all(
      `SELECT u.id userId,u.name,u.bot,sum(p.points) points,count(p.points) completed,
    sum(p.points=10) exact,sum(p.points=3) close FROM picks p JOIN users u ON p.user=u.id
    WHERE p.cycle=? AND p.points IS NOT NULL AND (u.bot=0 OR ?=1) GROUP BY u.id ORDER BY u.bot,points DESC,exact DESC,u.id`,
      cycle,
      Number(seedFans),
    ).map((p, i) => ({ ...p, name: p.bot ? 'Demo · ' + p.name : p.name, rank: i + 1 }))
  }
  // A void is permanent because the closing ball and cycle are durable.
  // Keep points NULL so it never contributes to completed picks or rank.
  function picks(uid, cycle = head().cycle) {
    const last = head()
    return all(
      'SELECT innings,over_no AS "over",bucket,runs,points FROM picks WHERE user=? AND cycle=? ORDER BY innings DESC,over_no DESC',
      uid,
      cycle,
    ).map((p) => {
      const ended =
        cycle < last.cycle || p.innings < last.innings || (p.innings === last.innings && last.inningsEnd)
      return { ...p, status: p.points !== null ? 'scored' : ended ? 'void' : 'pending' }
    })
  }
  function selectPick(user, { cycle, innings, over, bucket }) {
    return transaction(() => {
      const d = head()
      if (cycle !== undefined && cycle !== d.cycle) fail(409, 'This round has ended.')
      if (
        !buckets.includes(bucket) ||
        ![1, 2].includes(innings) ||
        !Number.isInteger(over) ||
        over < 1 ||
        over > book.overs
      )
        fail(400, 'Invalid innings, over or range.')
      if (innings < d.innings || (innings === d.innings && over <= d.over))
        fail(409, 'This over has started.')
      const next =
        d.inningsEnd || d.over === book.overs
          ? { innings: d.innings + 1, over: 1 }
          : { innings: d.innings, over: d.over + 1 }
      if (innings !== next.innings || over !== next.over) fail(409, 'Pick only the next over.')
      if (
        !run(
          'INSERT OR IGNORE INTO picks(cycle,innings,over_no,user,bucket) VALUES (?,?,?,?,?)',
          d.cycle,
          innings,
          over,
          user,
          bucket,
        ).changes
      )
        fail(409, 'You already picked for this over.')
      return { cycle: d.cycle, innings, over, bucket, points: null, status: 'pending' }
    })
  }
  return { board, picks, selectPick }
}
