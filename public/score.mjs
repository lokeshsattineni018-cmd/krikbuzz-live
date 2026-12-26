// The only input to each score is the ordered delivery log, never a cached total.
export function overs(n) {
  return Math.floor(n / 6) + '.' + (n % 6)
}
export function rate(runs, balls, scale = 6) {
  return balls > 0 ? ((runs * scale) / balls).toFixed(2) : null
}
export function value(d) {
  return d.bat + Object.values(d.extras ?? {}).reduce((a, b) => a + b, 0)
}
export function legal(d) {
  return !d.extras?.wide && !d.extras?.noBall
}
export function ballLabel(d) {
  if (d.wicket) return 'W'
  const tag = { wide: 'wd', noBall: 'nb', bye: 'b', legBye: 'lb' }
  const key = Object.keys(d.extras || {}).find((k) => d.extras[k])
  return String(value(d)) + (tag[key] || '')
}
export function tally(deliveries) {
  const bats = new Map(),
    bowl = new Map(),
    extras = {},
    falls = [],
    groups = []
  let runs = 0,
    balls = 0
  for (const d of deliveries) {
    const x = d.extras || {}
    const n = Math.floor(balls / 6)
    const over = (groups[n] ??= { number: n + 1, balls: 0, runs: 0, deliveries: [] })
    over.deliveries.push(d)
    over.runs += value(d)
    runs += value(d)
    if (legal(d)) {
      balls++
      over.balls++
    }
    for (const [key, num] of Object.entries(x)) extras[key] = (extras[key] || 0) + num
    for (const name of [d.batter, d.nonStriker]) {
      if (name && !bats.has(name)) bats.set(name, { name, r: 0, b: 0, fours: 0, sixes: 0 })
    }
    const b = bats.get(d.batter)
    b.r += d.bat
    if (!x.wide) b.b++
    if (d.bat === 4) b.fours++
    if (d.bat === 6) b.sixes++
    if (!bowl.has(d.bowler))
      bowl.set(d.bowler, { name: d.bowler, balls: 0, m: 0, r: 0, w: 0, byOver: new Map() })
    const p = bowl.get(d.bowler)
    const split = p.byOver.get(n) || { legal: 0, r: 0 }
    p.byOver.set(n, split)
    const charged = d.bat + (x.wide || 0) + (x.noBall || 0)
    p.r += charged
    split.r += charged
    if (legal(d)) {
      p.balls++
      if (++split.legal === 6 && split.r === 0) p.m++
    }
    if (d.wicket) {
      const { player, kind } = d.wicket
      if (bats.has(player)) bats.get(player).out = kind
      if (!['run out', 'retired out', 'obstructing the field', 'timed out'].includes(kind.toLowerCase()))
        p.w++
      falls.push({ player, runs, wicket: falls.length + 1, over: overs(balls), seq: d.seq })
    }
  }
  const batters = [...bats.values()].map((b) => ({ ...b, sr: rate(b.r, b.b, 100) }))
  const bowlers = [...bowl.values()].map(({ byOver, ...p }) => ({
    ...p,
    o: overs(p.balls),
    econ: rate(p.r, p.balls),
  }))
  return {
    runs,
    balls,
    overs: overs(balls),
    wickets: falls.length,
    falls,
    extras,
    extraRuns: Object.values(extras).reduce((a, b) => a + b, 0),
    crr: rate(runs, balls),
    batters,
    bowlers,
    groups,
    current: groups.at(-1),
    last: deliveries.at(-1),
  }
}
export function getMatch(match, since = match.deliveries.length) {
  const log = match.deliveries.slice(0, since)
  const scores = [1, 2].map((n) => tally(log.filter((d) => d.innings === n)))
  const [first, second] = scores
  const [defending, batting] = match.teams
  const inChase = log.some((d) => d.innings === 2) || first.balls >= match.overs * 6 || first.wickets >= 10
  const active = inChase ? second : first
  const info = { scores, active, defending, batting, inChase, done: false }
  if (!inChase) return info
  const target = first.runs + 1
  const need = Math.max(0, target - second.runs),
    left = Math.max(0, match.overs * 6 - second.balls)
  const done = !need || !left || second.wickets >= 10
  const rrr = done ? null : rate(need, left)
  const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's')
  const chase = !need
    ? batting.name + ' won by ' + plural(10 - second.wickets, 'wicket')
    : !done
      ? batting.name + ' need ' + plural(need, 'run') + ' from ' + plural(left, 'ball')
      : need === 1
        ? 'Match tied'
        : defending.name + ' won by ' + plural(need - 1, 'run')
  return { ...info, done, target, need, left, rrr, chase }
}
export const buckets = ['0–5', '6–10', '11+']
export const bucket = (runs) => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2)
export function points(pick, over) {
  return !over || over.balls < 6 ? null : [10, 3, 0][Math.abs(pick - bucket(over.runs))]
}

// Rotate on completed runs, then once more at the end of a legal over.
// Leave the crease unlabelled until we know a new batter's name.
export function striker(a) {
  const d = a.last
  if (!d) return null
  const crossed =
    (d.bat + (d.extras?.bye || 0) + (d.extras?.legBye || 0) + Math.max(0, (d.extras?.wide || 0) - 1)) % 2 ===
    1
  const name = crossed !== (a.current.balls === 6) ? d.nonStriker : d.batter
  return name === d.wicket?.player ? null : name
}
export function partnership(side) {
  const deliveries = side?.groups?.flatMap((g) => g.deliveries) || []
  const lastWicketIdx = deliveries.findLastIndex((d) => d.wicket)
  const stand = lastWicketIdx >= 0 ? deliveries.slice(lastWicketIdx + 1) : deliveries
  return {
    runs: stand.reduce((sum, d) => sum + value(d), 0),
    balls: stand.reduce((sum, d) => sum + Number(legal(d)), 0),
  }
}

// Fixed left/right crease slots derived purely from deliveries up to `seq` (supports demo and raw Cricsheet shapes).
export function deriveSlots(deliveries, opts = {}) {
  const raw = Array.isArray(deliveries) ? deliveries : []
  const filtered = opts.innings != null ? raw.filter((d) => d.innings === opts.innings) : raw
  const ds = opts.seq != null ? filtered.filter((d) => (d.seq ?? 0) <= opts.seq) : filtered
  const slots = [null, null]
  let lastDismissedSlot = null
  let legalBalls = 0
  let wickets = 0
  let last = null

  for (const d of ds) {
    last = d
    const x = d.extras || {}
    const wd = x.wide ?? x.wides ?? 0
    const nb = x.noBall ?? x.noballs ?? 0
    if (!wd && !nb) legalBalls++

    const b1 = d.batter || null
    const rawNon = d.nonStriker ?? d.non_striker ?? null
    const b2 = rawNon && rawNon !== b1 ? rawNon : null

    if (b1 && !slots.includes(b1)) {
      if (slots[0] === null) slots[0] = b1
      else if (slots[1] === null) slots[1] = b1
      else if (b2 && slots.includes(b2)) slots[slots[0] === b2 ? 1 : 0] = b1
      else slots[0] = b1
    }

    if (b2 && !slots.includes(b2)) {
      if (slots[1] === null) slots[1] = b2
      else if (slots[0] === null) slots[0] = b2
      else if (b1 && slots.includes(b1)) slots[slots[0] === b1 ? 1 : 0] = b2
      else slots[1] = b2
    }

    lastDismissedSlot = null
    const outName = d.wicket?.player ?? d.wickets?.[0]?.player_out ?? null
    if (outName) {
      wickets++
      const idx = slots.indexOf(outName)
      if (idx !== -1) {
        slots[idx] = null
        lastDismissedSlot = idx
      }
    }
  }

  let nextStriker = null
  let overEnded = false
  if (last) {
    const lx = last.extras || {}
    const wd = lx.wide ?? lx.wides ?? 0
    const nb = lx.noBall ?? lx.noballs ?? 0
    const bye = lx.bye ?? lx.byes ?? 0
    const lb = lx.legBye ?? lx.legbyes ?? 0
    const bat = last.bat ?? last.runs?.batter ?? 0
    overEnded = !wd && !nb && legalBalls > 0 && legalBalls % 6 === 0
    const crossed = (bat + bye + lb + Math.max(0, wd - 1)) % 2 === 1
    const non = last.nonStriker ?? last.non_striker ?? null
    const outName = last.wicket?.player ?? last.wickets?.[0]?.player_out ?? null
    const candidate = crossed !== overEnded ? non : last.batter
    nextStriker = candidate && candidate !== outName ? candidate : null
  }

  return {
    slots,
    striker: nextStriker,
    lastDismissedSlot,
    overEnded,
    legalBalls,
    wickets,
  }
}
