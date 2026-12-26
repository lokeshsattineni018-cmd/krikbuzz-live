import { stripJersey } from './jersey.js'
import { icon, flag, PlayerJersey, canonicalPlayerId, playerInitials, jerseyMark } from './icons.js'
export { PlayerJersey, canonicalPlayerId, playerInitials, jerseyMark }
import { ballLabel, deriveSlots, getMatch, legal, partnership, striker, value } from './score.mjs'
export const pages = ['/', '/scorecard', '/predict', '/leaderboard', '/chat', '/ask']
const range = ['0-5', '6-10', '11+']
export const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v],
  )
export const label = (b) => esc(b).replace('-', '–')
const title = (t) => '<h2>' + t + '</h2>'
export function initials(name) {
  return esc(
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((t) => t[0])
      .join('')
      .toUpperCase(),
  )
}
const avatar = (user) =>
  '<span aria-hidden="true" class="avatar tint' +
  (user.bot ? (user.userId % 5) + 1 : 0) +
  '">' +
  initials(user.name) +
  '</span>'
export const wave = icon('ask').replace('<svg ', '<svg class="wave" ')
export function nav(mobile) {
  const names = mobile
    ? ['Live', 'Scorecard', 'Predict', 'Ranks', 'Chat', 'Ask']
    : ['Live', 'Scorecard', 'Predict', 'Leaderboard', 'Fan chat']
  const glyphs = ['live', 'score', 'bars', 'cup', 'chat', 'ask']
  return names
    .map((n, i) => '<a href="' + pages[i] + '">' + (mobile ? icon(glyphs[i]) : '') + '<span>' + n + '</span></a>')
    .join('')
}
const stat = (name, v) => (v == null ? '' : '<span>' + name + ' <b>' + esc(v) + '</b></span>')
export function hero(s) {
  const a = s.active,
    team = s.inChase ? s.batting : s.defending
  return {
    teams: [s.batting.name, s.defending.name].join('   v   '),
    score: a.runs + '/' + a.wickets,
    overs: a.overs + ' overs',
    innings: s.done ? 'Result' : s.inChase ? '2nd innings' : '1st innings',
    chase: s.done
      ? s.chase
      : s.inChase
        ? team.name + ' need ' + s.need + ' off ' + s.left
        : team.name + ' batting',
    meta: stat('Target', s.target) + stat('CRR', a.crr) + stat('RRR', s.rrr),
  }
}
export function overChipKind(d) {
  if (!d) return ''
  if (d.wicket) return 'out'
  if (d.bat === 6) return 'boundary six'
  if (d.bat === 4) return 'boundary four'
  if (Object.keys(d.extras ?? {}).length) return 'extra'
  return ''
}
export function overChipLabel(d) {
  if (!d) return ''
  if (d.wicket) return 'W'
  const x = d.extras || {}
  if (x.wide ?? x.wides) return 'Wd' + value(d)
  if (x.noBall ?? x.noballs) return 'Nb' + value(d)
  return ballLabel(d)
}
function chip(d, current = false, extraClass = '') {
  if (!d) return '<span class="chip empty" aria-hidden="true"></span>'
  const kind = overChipKind(d)
  return (
    '<span class="chip ' +
    kind +
    (current ? ' is-current' : '') +
    (extraClass ? ' ' + extraClass : '') +
    '"' +
    (current ? ' aria-current="true"' : '') +
    '>' +
    esc(ballLabel(d)) +
    '</span>'
  )
}
function overChipHtml(d, current = false) {
  if (!d) return '<span class="over-chip is-empty" aria-hidden="true"></span>'
  const kind = overChipKind(d)
  return (
    '<span class="over-chip' +
    (kind ? ' ' + kind : '') +
    (current ? ' is-current' : '') +
    '"' +
    (current ? ' aria-current="true"' : '') +
    '>' +
    esc(overChipLabel(d)) +
    '</span>'
  )
}
const prettyName = (x) => esc(x?.split(' ').at(-1))
const who = (d) => prettyName(d.bowler) + ' to ' + prettyName(d.batter)
export function dismissalDetail(d) {
  if (!d?.wicket) return ''
  const { kind = '', fielder = '' } = d.wicket
  const k = kind.toLowerCase()
  if (k === 'caught') return (fielder ? 'c ' + fielder + ' ' : 'c ') + 'b ' + d.bowler
  if (k === 'bowled') return 'b ' + d.bowler
  if (k === 'lbw') return 'lbw b ' + d.bowler
  if (k === 'stumped') return (fielder ? 'st ' + fielder + ' ' : 'st ') + 'b ' + d.bowler
  if (k === 'run out') return 'run out' + (fielder ? ' (' + fielder + ')' : '')
  return kind + (fielder ? ' (' + fielder + ')' : '') + ' b ' + d.bowler
}
export function ballMoment(d) {
  if (!d) return null
  if (d.wicket)
    return {
      kind: 'wicket',
      code: 'W',
      label: 'WICKET',
      tone: 'wicket',
      sub: d.wicket.player + ' · ' + dismissalDetail(d),
      arc: false,
    }
  if (d.bat === 6)
    return {
      kind: 'six',
      code: '6',
      label: 'SIX',
      tone: 'six',
      sub: d.bowler + ' to ' + d.batter,
      arc: true,
    }
  if (d.bat === 4)
    return {
      kind: 'four',
      code: '4',
      label: 'FOUR',
      tone: 'four',
      sub: d.bowler + ' to ' + d.batter,
      arc: false,
    }
  if (d.extras?.noBall)
    return {
      kind: 'noball',
      code: ballLabel(d),
      label: 'NO BALL',
      tone: 'extra',
      sub: d.bowler + ' to ' + d.batter + ' · ' + value(d) + ' run' + (value(d) === 1 ? '' : 's'),
      arc: false,
    }
  if (d.extras?.wide)
    return {
      kind: 'wide',
      code: ballLabel(d),
      label: 'WIDE',
      tone: 'extra',
      sub: d.bowler + ' to ' + d.batter + ' · ' + value(d) + ' run' + (value(d) === 1 ? '' : 's'),
      arc: false,
    }
  return null
}
export function renderMomentBanner(d) {
  const info = ballMoment(d)
  if (!info) return ''
  return (
    '<div class="moment-card ' +
    info.tone +
    '" data-moment-seq="' +
    d.seq +
    '" data-moment-kind="' +
    info.kind +
    '">' +
    '<span class="moment-badge">' +
    esc(info.code) +
    '</span>' +
    '<span class="moment-copy"><strong>' +
    esc(info.label) +
    '</strong><span>' +
    esc((d.label ? d.label + ' ' : '') + d.bowler + ' to ' + d.batter) +
    '</span><small>' +
    esc(info.sub) +
    '</small></span>' +
    (info.arc
      ? '<svg class="moment-arc" viewBox="0 0 92 40" aria-hidden="true"><path class="moment-arc-line" d="M8 34 Q46 -2 84 22"/><circle class="moment-arc-ball" cx="84" cy="22" r="4"/></svg>'
      : '') +
    '</div>'
  )
}
const SECTORS = [
  [/\b(?:deep\s+)?long[- ]?on\b/, { id: 'long-on', label: 'Long-on', rope: [76, 33], over: [70, 18], inner: [92, 68] }],
  [/\b(?:deep\s+)?long[- ]?off\b/, { id: 'long-off', label: 'Long-off', rope: [164, 33], over: [170, 18], inner: [148, 68] }],
  [/\b(?:extra\s+|deep\s+)?cover\b/, { id: 'cover', label: 'Cover', rope: [210, 72], over: [220, 62], inner: [176, 94] }],
  [/\b(?:deep\s+)?mid[- ]?wicket\b/, { id: 'midwicket', label: 'Midwicket', rope: [30, 72], over: [20, 62], inner: [64, 94] }],
  [/\bmid[- ]?off\b/, { id: 'mid-off', label: 'Mid-off', rope: [164, 33], over: [170, 18], inner: [152, 68] }],
  [/\bmid[- ]?on\b/, { id: 'mid-on', label: 'Mid-on', rope: [76, 33], over: [70, 18], inner: [88, 68] }],
  [/\b(?:deep\s+|backward\s+)?point\b/, { id: 'point', label: 'Point', rope: [224, 120], over: [232, 120], inner: [182, 124] }],
  [/\b(?:deep\s+|backward\s+)?square[- ]?leg\b/, { id: 'square-leg', label: 'Square leg', rope: [16, 120], over: [8, 120], inner: [58, 124] }],
  [/\b(?:deep\s+)?third[- ]?man\b/, { id: 'third-man', label: 'Third man', rope: [184, 196], over: [194, 208], inner: [158, 174] }],
  [/\b(?:deep\s+)?fine[- ]?leg\b/, { id: 'fine-leg', label: 'Fine leg', rope: [56, 196], over: [46, 208], inner: [82, 174] }],
  [/\b(?:straight|back to)\b/, { id: 'straight', label: 'Straight', rope: [120, 24], over: [120, 12], inner: [120, 64] }],
]
export function shotSector(shot) {
  const raw = String(shot || '').trim().toLowerCase()
  if (!raw) return null
  for (const [pattern, sector] of SECTORS) if (pattern.test(raw)) return sector
  return null
}
export function nextMatchCountdown(m, nowMs = Date.now()) {
  const ds = m?.deliveries || []
  const dLast = ds.at(-1),
    dPrev = ds.at(-2)
  if (!dLast?.ts) return { stepMs: 2500, remainingMs: 0, seconds: 0 }
  const stepMs =
    dPrev?.ts && dLast.ts > dPrev.ts ? Math.min(10000, Math.max(1000, dLast.ts - dPrev.ts)) : 2500
  const remainingMs = Math.max(0, dLast.ts + stepMs - nowMs)
  return { stepMs, remainingMs, seconds: Math.ceil(remainingMs / 1000) }
}
function replayButton(d, short = false) {
  return (
    '<button type="button" class="replay" aria-label="Watch delivery replay" data-replay="' +
    d.seq +
    '">' +
    icon('circlePlay') +
    (short ? '' : '<span>Watch replay</span>') +
    '</button>'
  )
}
export function batterRecentBalls(deliveries, name, limit = 3) {
  return (deliveries || []).filter((d) => d.batter === name && !d.extras?.wide).slice(-limit)
}
export function bowlerOverStats(overGroup, bowlerName) {
  const balls = (overGroup?.deliveries || []).filter((d) => d.bowler === bowlerName)
  return {
    balls: balls.length,
    dots: balls.filter((d) => legal(d) && value(d) === 0).length,
    runs: balls.reduce((sum, d) => sum + d.bat + (d.extras?.wide || 0) + (d.extras?.noBall || 0), 0),
    wides: balls.filter((d) => d.extras?.wide).length,
  }
}
export function stripData(s, m = null) {
  const a = s?.active,
    g = a?.current,
    last = a?.last
  if (!a || !g) return null
  const isReal = Boolean(m?.id && m.id !== 'demo')
  const inningsDeliveries = a.groups?.flatMap((ov) => ov.deliveries) || []
  const maxOvers = m?.overs || 20
  const inningsEnded = s.done || a.balls >= maxOvers * 6 || a.wickets >= 10
  const slotInfo = deriveSlots(inningsDeliveries)
  const strike = s.done || inningsEnded ? null : slotInfo.striker
  const batTeamIdx = s.inChase ? 1 : 0
  const bowlTeamIdx = s.inChase ? 0 : 1
  const batCode = (s.inChase ? s.batting?.code || s.batting?.name : s.defending?.code || s.defending?.name) || (batTeamIdx === 1 ? 'IND' : 'AUS')
  const bowlCode = (s.inChase ? s.defending?.code || s.defending?.name : s.batting?.code || s.batting?.name) || (bowlTeamIdx === 1 ? 'IND' : 'AUS')

  const batSlots = [0, 1].map((slotIdx) => {
    const name = slotInfo.slots[slotIdx]
    if (name) {
      const stat = a.batters?.find((b) => b.name === name) || { name, r: 0, b: 0 }
      const pid = canonicalPlayerId(name, batCode)
      return {
        slot: slotIdx,
        name,
        id: pid,
        r: stat.r || 0,
        b: stat.b || 0,
        sr: stat.sr,
        onStrike: name === strike,
        incoming: false,
        teamCode: batCode,
        teamIdx: batTeamIdx,
        isReal,
      }
    }
    if (slotInfo.lastDismissedSlot === slotIdx && !inningsEnded) {
      return {
        slot: slotIdx,
        name: null,
        id: null,
        r: 0,
        b: 0,
        onStrike: false,
        incoming: true,
        teamCode: batCode,
        teamIdx: batTeamIdx,
        isReal,
      }
    }
    return null
  })

  const rawBowler = last ? a.bowlers?.find((p) => p.name === last.bowler) : null
  const bowler = rawBowler
    ? {
        name: rawBowler.name,
        id: canonicalPlayerId(rawBowler.name, bowlCode),
        econ: rawBowler.econ,
        w: rawBowler.w ?? 0,
        r: rawBowler.r ?? 0,
        o: rawBowler.o ?? '0.0',
        teamCode: bowlCode,
        teamIdx: bowlTeamIdx,
        isReal,
      }
    : null

  const stand = partnership(a)
  const lastFall = a.falls?.at(-1)
  const lastFallBat = lastFall ? a.batters?.find((b) => b.name === lastFall.player) : null
  const lastWkt = lastFall
    ? lastFall.player + (lastFallBat ? ' ' + lastFallBat.r + ' (' + lastFallBat.b + ')' : '')
    : '—'

  const overs = (a.groups || []).map((ov) => ({
    number: ov.number,
    balls: ov.balls,
    runs: ov.runs,
    deliveries: ov.deliveries,
    done: ov.balls >= 6 || inningsEnded,
  }))
  if (g.balls >= 6 && g.number < maxOvers && !inningsEnded) {
    overs.push({
      number: g.number + 1,
      balls: 0,
      runs: 0,
      deliveries: [],
      done: false,
      pending: true,
    })
  }

  return {
    inningsIdx: s.inChase ? 2 : 1,
    batSlots,
    bowler,
    stand,
    lastWkt,
    last,
    overs,
    latestSeq: last?.seq ?? 0,
  }
}
function renderSlotPlaceholder(slotIdx) {
  return (
    '<div class="player-slot is-incoming" data-slot="' +
    slotIdx +
    '" aria-label="Incoming batter, 0 off 0">' +
    '<svg class="row-jersey is-placeholder" viewBox="0 0 58 58" width="52" height="52" aria-hidden="true">' +
    '<path fill="#e3e7ee" d="M20.5 7.5 11.5 12 4.5 23 11 27 15.5 20.5 15.5 51 42.5 51 42.5 20.5 47 27 53.5 23 46.5 12 37.5 7.5 C34.8 11.3 23.2 11.3 20.5 7.5 Z"/>' +
    '</svg>' +
    '<span class="slot-info"><span class="slot-name">Incoming</span>' +
    '<span class="slot-score"><b class="slot-runs">0</b> <small class="slot-balls">(0)</small></span></span></div>'
  )
}
export function renderStripRow(data) {
  if (!data) return ''
  const [leftSlot, rightSlot] = data.batSlots
  const renderSlot = (slot) => {
    if (!slot) return ''
    if (slot.incoming) return renderSlotPlaceholder(slot.slot)
    return (
      '<button type="button" class="player-slot' +
      (slot.onStrike ? ' is-striker' : '') +
      '" data-slot="' +
      slot.slot +
      '" data-action="player" data-player-id="' +
      esc(slot.id) +
      '" data-player-name="' +
      esc(slot.name) +
      '" data-team-code="' +
      esc(slot.teamCode) +
      '" data-team-idx="' +
      slot.teamIdx +
      '" data-role="' +
      (slot.onStrike ? 'batter (on strike)' : 'batter') +
      '">' +
      stripJersey(slot.name, slot.teamCode) +
      '<span class="slot-info"><span class="slot-name"><b>' +
      esc(slot.name) +
      '</b><span class="strike-mark" aria-hidden="true">' +
      icon('bat') +
      '</span></span>' +
      '<span class="slot-score"><b class="slot-runs">' +
      slot.r +
      '</b> <small class="slot-balls">(' +
      slot.b +
      ')</small></span><span class="slot-rate">' +
      (slot.sr == null ? '' : 'SR ' + esc(slot.sr)) +
      '</span></span>' +
      (slot.onStrike ? '<span class="sr-only">On strike</span>' : '') +
      '</button>'
    )
  }
  const batHtml = '<div class="strip-batters">' + renderSlot(leftSlot) + renderSlot(rightSlot) + '</div>'
  const partnershipHtml = `<div class="strip-meta-line">
    <b>Partnership</b>
    <span class="slot-score"><b class="slot-runs">${data.stand.runs}</b>
    <small class="slot-balls">off ${data.stand.balls}</small></span>
    <span class="last-fall">Last wicket <strong>${esc(data.lastWkt)}</strong></span>
  </div>`
  const bowlHtml = data.bowler
    ? '<button type="button" class="player-slot bowl-slot" data-action="player" data-player-id="' +
      esc(data.bowler.id) +
      '" data-player-name="' +
      esc(data.bowler.name) +
      '" data-team-code="' +
      esc(data.bowler.teamCode) +
      '" data-team-idx="' +
      data.bowler.teamIdx +
      '" data-role="bowler">' +
      stripJersey(data.bowler.name, data.bowler.teamCode) +
      '<span class="slot-info"><span class="slot-name"><b>' +
      esc(data.bowler.name) +
      '</b><span class="bowl-glyph" aria-hidden="true">' + icon('ball') + '</span></span>' +
      '<span class="slot-score"><b class="slot-runs">' +
      esc(data.bowler.w + '/' + data.bowler.r) +
      '</b> <small class="slot-balls">(' +
      esc(data.bowler.o) +
      ')</small></span><span class="slot-rate">' +
      (data.bowler.econ == null ? '' : 'ECON ' + esc(data.bowler.econ)) +
      '</span></span></button>'
    : ''
  return batHtml + partnershipHtml + bowlHtml
}
export function overAriaLabel(ov) {
  if (!ov.deliveries.length) return 'Over ' + ov.number + ': waiting for first ball, total 0'
  return (
    'Over ' +
    ov.number +
    ': ' +
    ov.deliveries.map((d) => overChipLabel(d)).join(', ') +
    ', total ' +
    ov.runs
  )
}
export function renderOverSegment(ov, latestSeq = 0) {
  const dotsNeeded = ov.done ? 0 : Math.max(0, 6 - ov.balls)
  return (
    '<div class="over-seg' +
    (ov.done ? ' is-done' : ' is-active') +
    '" role="listitem" data-over="' +
    ov.number +
    '" data-done="' +
    (ov.done ? '1' : '0') +
    '" data-over-total="' +
    ov.runs +
    '" data-over-count="' +
    ov.deliveries.length +
    '" aria-label="' +
    esc(overAriaLabel(ov)) +
    '">' +
    '<span class="over-num">Over ' +
    ov.number +
    '</span>' +
    '<div class="over-balls">' +
    ov.deliveries.map((d) => overChipHtml(d, d.seq === latestSeq)).join('') +
    Array(dotsNeeded).fill(overChipHtml(null)).join('') +
    '</div>' +
    '<span class="over-eq">= <b>' +
    ov.runs +
    '</b></span></div>'
  )
}
export function latestBallAnnouncement(s) {
  const d = s?.active?.last
  if (!d) return ''
  const ovNum = s.active.current?.number || 1
  const outcome = d.wicket
    ? 'Wicket, ' + d.wicket.player + ' out'
    : d.extras?.wide
      ? 'Wide, ' + value(d) + ' run' + (value(d) === 1 ? '' : 's')
      : d.extras?.noBall
        ? 'No ball, ' + value(d) + ' run' + (value(d) === 1 ? '' : 's')
        : d.bat === 4
          ? 'Four runs'
          : d.bat === 6
            ? 'Six runs'
            : value(d) + ' run' + (value(d) === 1 ? '' : 's')
  return 'Over ' + ovNum + ', ' + d.bowler + ' to ' + d.batter + ': ' + outcome
}
export function strip(s, m = null) {
  const data = stripData(s, m)
  if (!data) return ''
  return (
    '<div class="strip-row" data-innings="' +
    data.inningsIdx +
    '">' +
    renderStripRow(data) +
    '</div>' +
    '<div class="strip-overs">' +
    '<div class="over-track" role="list" aria-label="Overs in this innings" tabindex="0">' +
    data.overs.map((ov) => renderOverSegment(ov, data.latestSeq)).join('') +
    '</div>' +
    '<div class="over-actions">' +
    '<button type="button" class="over-latest" data-action="over-latest" hidden>Latest</button>' +
    replayButton(data.last) +
    '</div></div>' +
    '<p class="sr-only" id="over-live" aria-live="polite" aria-atomic="true">' +
    esc(latestBallAnnouncement(s)) +
    '</p>'
  )
}
function playerOverSeries(groups, name, mode) {
  const rows = []
  for (const g of groups || []) {
    const balls = g.deliveries.filter((d) => (mode === 'bat' ? d.batter === name : d.bowler === name))
    if (!balls.length) continue
    rows.push({
      over: g.number,
      runs: balls.reduce(
        (sum, d) =>
          sum + (mode === 'bat' ? d.bat : d.bat + (d.extras?.wide || 0) + (d.extras?.noBall || 0)),
        0,
      ),
    })
  }
  return rows
}
function renderOverChart(labelText, series) {
  if (!series.length) return ''
  const max = Math.max(6, ...series.map((r) => r.runs))
  return (
    '<div class="player-sheet-block"><h4>' +
    esc(labelText) +
    '</h4><div class="player-over-chart" role="img" aria-label="' +
    esc(labelText + ': ' + series.map((r) => 'Over ' + r.over + ' ' + r.runs + ' runs').join(', ')) +
    '">' +
    series
      .map(
        (r) =>
          '<div class="po-col"><b class="po-val">' +
          r.runs +
          '</b><div class="po-track"><span class="po-bar" style="height:' +
          Math.max(4, Math.round((r.runs / max) * 56)) +
          'px"></span></div><span class="po-lbl">Ov ' +
          r.over +
          '</span></div>',
      )
      .join('') +
    '</div></div>'
  )
}
export function renderPlayerSheet(m, s, { id, name, teamCode, teamIdx, role = '' }) {
  const idx = Number(teamIdx)
  const isReal = Boolean(m?.id && m.id !== 'demo')
  const team = m?.teams?.[idx] || { name: teamCode, code: teamCode }
  const sideBat = s?.scores?.[idx]
  const sideBowl = s?.scores?.[idx === 1 ? 0 : 1]
  const bat = sideBat?.batters?.find((b) => b.name === name)
  const bowl = sideBowl?.bowlers?.find((p) => p.name === name)
  const wktBall = bat?.out && sideBat?.groups?.flatMap((g) => g.deliveries).find((d) => d.wicket?.player === name)
  const status = bat ? (bat.out ? dismissalDetail(wktBall) || bat.out : 'Not out') : ''
  const pid = id || canonicalPlayerId(name, team.code)
  const mark = jerseyMark({ id: pid, player: name, team: team.code, real: isReal })
  const batOvers = playerOverSeries(sideBat?.groups, name, 'bat')
  const bowlOvers = playerOverSeries(sideBowl?.groups, name, 'bowl')
  return (
    '<div class="player-sheet">' +
    '<div class="player-sheet-head">' +
    PlayerJersey({
      id: pid,
      player: name,
      team: team.code,
      real: isReal,
      size: 160,
      slot: 'sheet',
      className: 'player-sheet-jersey',
    }) +
    '<div><div class="player-sheet-team">' +
    flag(idx === 1) +
    '<span>' +
    esc(team.name) +
    '</span>' +
    '<span class="sheet-kit-tag">' +
    (mark.isNumber ? '#' + esc(mark.text) : 'Initials ' + esc(mark.text)) +
    '</span></div><h3>' +
    esc(name) +
    '</h3><p class="player-sheet-role">' +
    esc(role || 'Player') +
    '</p></div></div>' +
    (bat
      ? '<div class="player-sheet-block"><h4>Batting · ' +
        esc(status) +
        '</h4><table class="player-sheet-table"><thead><tr><th scope="col">Status</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">SR</th></tr></thead><tbody><tr><th scope="row">' +
        esc(status) +
        '</th><td>' +
        bat.r +
        '</td><td>' +
        bat.b +
        '</td><td>' +
        bat.fours +
        '</td><td>' +
        bat.sixes +
        '</td><td>' +
        esc(bat.sr ?? '—') +
        '</td></tr></tbody></table></div>'
      : '') +
    (bowl
      ? '<div class="player-sheet-block"><h4>Bowling</h4><table class="player-sheet-table"><thead><tr><th scope="col">O</th><th scope="col">M</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Econ</th></tr></thead><tbody><tr><th scope="row">' +
        esc(bowl.o) +
        '</th><td>' +
        bowl.m +
        '</td><td>' +
        bowl.r +
        '</td><td>' +
        bowl.w +
        '</td><td>' +
        esc(bowl.econ ?? '—') +
        '</td></tr></tbody></table></div>'
      : '') +
    renderOverChart('Per-over batting runs', batOvers) +
    renderOverChart('Per-over bowling runs conceded', bowlOvers) +
    '<p class="player-sheet-note">Figures computed strictly from recorded deliveries in this match.</p>' +
    '</div>'
  )
}
export function next(s) {
  const n = s.active.current?.number || 0
  if (s.done || (s.inChase && n >= 20)) return null
  return n === 20 ? { innings: 2, over: 1 } : { innings: s.inChase ? 2 : 1, over: n + 1 }
}
export function pickState(v) {
  const target = next(v.s),
    key = target && [v.m.cycle, target.innings, target.over].join('-')
  const saved = v.m.predictions.find((p) => p.innings === target?.innings && p.over === target?.over)
  return { target, key, saved, choice: saved?.bucket ?? v.choices[key] }
}
function prediction(v, full = false) {
  const { target, key, saved, choice } = pickState(v)
  const team = target ? v.m.teams[target.innings - 1].name : ''
  const left = v.s.active.current ? 6 - v.s.active.current.balls : 0
  const message =
    left > 0 ? left + ' ball' + (left === 1 ? '' : 's') + ' left to pick' : 'Closes on the next ball'
  const bottom = '<a href="/leaderboard">' + icon('cup') + 'View leaderboard</a>'
  if (!target) {
    const picked = v.m.predictions?.length || 0
    return (
      '<div class="predict card' +
      (full ? ' big' : ' small') +
      '"><h2>Predictions closed</h2><p>' +
      (v.s.done
        ? 'Match complete. Over 1 picks open with the next match.'
        : 'All overs closed for this round.') +
      (picked ? ' You recorded ' + picked + ' pick' + (picked === 1 ? '' : 's') + ' this round.' : '') +
      '</p>' +
      bottom +
      '</div>'
    )
  }
  return (
    '<section class="predict card ' +
    (full ? 'big' : 'small') +
    '">' +
    (full ? '<div class="object stumps"></div>' : '') +
    '<h2>Predict over ' +
    target.over +
    '</h2><p>How many runs will ' +
    team +
    ' score?</p>' +
    '<div class="options" role="group" aria-label="Runs in over ' +
    target.over +
    '">' +
    range
      .map(
        (b) =>
          '<button data-range="' +
          b +
          '" data-target="' +
          key +
          '" aria-pressed="' +
          (choice === b) +
          '" ' +
          (saved ? 'disabled' : '') +
          '>' +
          (choice === b ? '<span class="pick-check">' + icon('check') + '</span>' : '') +
          label(b) +
          '</button>',
      )
      .join('') +
    '</div>' +
    (full || choice
      ? '<div class="lockrow">' +
        (saved
          ? '<span class="saved">' +
            icon('check') +
            'Pick saved · ' +
            label(saved.bucket) +
            ' runs</span><a href="/leaderboard">Ranks ' +
            icon('right') +
            '</a>'
          : '<span>' +
            icon('time') +
            (full ? message : 'Confirm your pick') +
            '</span><button class="primary" data-action="save" data-target="' +
            key +
            '" ' +
            (!choice || v.saving ? 'disabled' : '') +
            '>' +
            (v.saving ? 'Saving…' : choice ? 'Lock in ' + label(choice) + ' runs' : 'Lock in pick') +
            '</button>') +
        '</div>'
      : bottom) +
    '</section>'
  )
}
export function feedMeta(m) {
  const bySeq = new Map()
  const legalSeen = { 1: 0, 2: 0 }
  const totalRuns = { 1: 0, 2: 0 }
  const totalWickets = { 1: 0, 2: 0 }
  const overRuns = { 1: 0, 2: 0 }
  for (const d of m?.deliveries || []) {
    const inn = d.innings
    overRuns[inn] += value(d)
    totalRuns[inn] += value(d)
    if (d.wicket) totalWickets[inn]++
    if (legal(d)) {
      legalSeen[inn]++
      if (legalSeen[inn] % 6 === 0) {
        const overNo = legalSeen[inn] / 6
        const teamName = m.teams[inn - 1]?.name || ''
        bySeq.set(
          d.seq,
          'End of over ' +
            overNo +
            ': ' +
            overRuns[inn] +
            ' run' +
            (overRuns[inn] === 1 ? '' : 's') +
            ', ' +
            teamName +
            ' ' +
            totalRuns[inn] +
            '/' +
            totalWickets[inn],
        )
        overRuns[inn] = 0
      }
    }
  }
  return bySeq
}
export function resultCard(v) {
  if (!v.s?.done) return ''
  const now = Date.now() + (v.serverOffsetMs || 0)
  const { seconds } = nextMatchCountdown(v.m, now)
  const count = v.m.predictions?.length || 0
  const pickNote = count
    ? count + ' prediction' + (count === 1 ? '' : 's') + ' saved this round; picks reset next match.'
    : 'Predictions closed until over 1 of the next match.'
  return (
    '<section class="match-result card" aria-label="Match result">' +
    '<div class="result-top"><span class="result-pill">Match complete</span>' +
    '<span class="next-match">Next match starting <strong data-countdown>' +
    (seconds > 0 ? 'in ' + seconds + 's' : 'shortly') +
    '</strong></span></div>' +
    '<h3>' +
    esc(v.s.chase) +
    '</h3>' +
    '<p>' +
    esc(pickNote) +
    '</p></section>'
  )
}
function ballRow(d, m, overNote = '', active = false, reversed = false) {
  const target = m.deliveries.findLast((b) => b.innings === 1)?.total + 1
  const chaseTeam = m.teams?.[1]?.name
  const tail =
    d.innings === 2 && d.bat >= 4 && d.total < target && chaseTeam
      ? ' ' + chaseTeam + ' need ' + (target - d.total) + ' more.'
      : ''
  const out = dismissalDetail(d)
  const wBadge = d.wicket
    ? '<em class="wicket-tag">Out · ' + esc(d.wicket.player + ' (' + out + ')') + '</em>'
    : ''
  const isReal = Boolean(m?.id && m.id !== 'demo')
  const batTeam = m.teams?.[d.innings - 1]?.code || m.teams?.[d.innings - 1]?.name || (d.innings === 2 ? 'IND' : 'AUS')
  const wJersey = d.wicket
    ? '<span class="feed-jersey-wrap">' +
      PlayerJersey({
        id: canonicalPlayerId(d.wicket.player, batTeam),
        player: d.wicket.player,
        team: batTeam,
        real: isReal,
        size: 56,
        slot: 'feed-wkt-' + d.seq,
        className: 'feed-jersey',
      }) +
      '</span>'
    : ''
  const summaryRow = overNote ? '<div class="over-summary">' + esc(overNote) + '</div>' : ''
  const rBadge = active ? '<em class="replay-tag">Replaying</em>' : ''
  const rowHtml =
    '<button data-replay="' +
    d.seq +
    '" class="feed-item' +
    (d.wicket ? ' wicket-card' : '') +
    '" data-seq="' +
    d.seq +
    '" aria-pressed="' +
    active +
    '"><span>' +
    d.label +
    '</span>' +
    chip(d) +
    '<span class="feed-body"><span class="feed-copy"><b>' +
    who(d) +
    '</b>' +
    rBadge +
    wBadge +
    '<small>' +
    esc(d.commentary) +
    tail +
    '</small></span>' +
    wJersey +
    '</span></button>'
  return reversed ? rowHtml + summaryRow : summaryRow + rowHtml
}
function live(v) {
  const { m, reversed, shown } = v
  const filter = v.filter || 'all'
  const overNotes = filter === 'all' ? feedMeta(m) : new Map()
  const base = reversed ? m.deliveries : [...m.deliveries].reverse()
  const list =
    filter === 'boundaries'
      ? base.filter((d) => d.bat >= 4)
      : filter === 'wickets'
        ? base.filter((d) => d.wicket)
        : base
  const rows = list.slice(0, shown)
  const feed = rows.length
    ? rows
        .map(
          (d, i) =>
            (d.innings !== rows[i - 1]?.innings && i !== 0
              ? '<div class="change">' + m.teams[d.innings - 1].name + ' innings</div>'
              : '') + ballRow(d, m, overNotes.get(d.seq) || '', v.replaySeq === d.seq, reversed),
        )
        .join('')
    : '<p class="empty-feed">No ' +
        (filter === 'all' ? 'deliveries' : filter === 'boundaries' ? 'boundaries' : 'wickets') +
        ' recorded yet.</p>'
  return (
    resultCard(v) +
    '<div class="layout live-grid"><section class="ball-feed"><div class="row head">' +
    title('Ball by ball') +
    '<div class="feed-controls"><div class="filters" role="group" aria-label="Filter deliveries">' +
    [
      ['all', 'All'],
      ['boundaries', 'Boundaries'],
      ['wickets', 'Wickets'],
    ]
      .map(
        ([k, name]) =>
          '<button data-action="filter" data-filter="' +
          k +
          '" aria-pressed="' +
          (filter === k) +
          '">' +
          (filter === k ? '<span class="tab-check">' + icon('check') + '</span>' : '') +
          name +
          '</button>',
      )
      .join('') +
    '</div><button data-action="order">' +
    (reversed ? 'Oldest' : 'Latest') +
    ' first ' +
    icon('down') +
    '</button></div></div>' +
    feed +
    (shown < list.length
      ? '<button class="more" data-action="more">Show more deliveries ' + icon('down') + '</button>'
      : '') +
    '</section>' +
    '<aside class="live-side">' +
    prediction(v) +
    '<a class="ask-row" href="/ask">' +
    icon('ask') +
    '<span>' +
    (v.s.rrr ? 'What’s the required run rate?' : 'Who’s the top scorer?') +
    '</span><em>Ask the match</em>' +
    icon('right') +
    '</a>' +
    summary(v) +
    '</aside></div>'
  )
}
function summary(v) {
  const item =
    v.path === '/scorecard'
      ? v.m.summaries.find((row) => row.innings === (v.innings ?? Number(v.s.inChase)) + 1)
      : v.m.summaries.at(-1)
  return item
    ? '<section class="summary"><h3>' +
        v.m.teams[item.innings - 1].name +
        ' innings</h3><p>' +
        esc(item.summary) +
        '</p><ul>' +
        item.highlights.map((h) => '<li>' + esc(h) + '</li>').join('') +
        '</ul></section>'
    : ''
}
function table(labels, rows, id) {
  return (
    '<table class="' +
    id +
    '"><thead><tr>' +
    labels.map((l) => '<th scope="col">' + l + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          '<tr>' +
          r.map((v, i) => (i ? '<td>' + (v ?? '—') + '</td>' : '<th scope="row">' + v + '</th>')).join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  )
}
function scorecard(v) {
  const s = v.s,
    idx = v.innings ?? Number(s.inChase),
    a = s.scores[idx],
    team = v.m.teams[idx]
  const strike = idx === Number(s.inChase) && !s.done ? striker(a) : null
  const tabs = (s.inChase ? [1, 0] : [0])
    .map((i) => {
      const sc = s.scores[i],
        t = v.m.teams[i]
      return (
        '<button data-innings="' +
        i +
        '" aria-pressed="' +
        (idx === i) +
        '">' +
        (idx === i ? '<span class="tab-check">' + icon('check') + '</span>' : '') +
        flag(i) +
        '<span class="wide">' +
        t.name +
        '</span><span class="narrow">' +
        t.code +
        '</span> ' +
        sc.runs +
        '/' +
        sc.wickets +
        ' &nbsp;(' +
        sc.overs +
        ')</button>'
      )
    })
    .join('')
  const isReal = Boolean(v.m?.id && v.m.id !== 'demo')
  const bat = a.batters.map((b, bi) => {
    const w = b.out && a.groups.flatMap((g) => g.deliveries).find((r) => r.wicket?.player === b.name)
    const out = w
      ? (b.out === 'Caught' ? 'c ' + prettyName(w.wicket.fielder) + ' ' : b.out === 'LBW' ? 'lbw ' : '') +
        'b ' +
        prettyName(w.bowler)
      : 'Not out'
    const pid = canonicalPlayerId(b.name, team.code)
    const batName =
      '<div class="player ' +
      (!w ? 'in' : '') +
      '"><button type="button" class="sc-player-btn" data-action="player" data-player-id="' +
      esc(pid) +
      '" data-player-name="' +
      esc(b.name) +
      '" data-team-code="' +
      esc(team.code) +
      '" data-team-idx="' +
      idx +
      '" data-role="' +
      (!w && strike === b.name ? 'batter (on strike)' : 'batter') +
      '">' +
      PlayerJersey({
        id: pid,
        player: b.name,
        team: team.code,
        real: isReal,
        size: 56,
        slot: 'sc-bat-' + bi,
        className: 'sc-jersey',
      }) +
      '<span><b>' +
      esc(b.name) +
      (!w && strike === b.name ? '*' : '') +
      '</b><small>' +
      out +
      '</small></span></button></div>'
    return [batName, b.r, b.b, b.fours, b.sixes, b.sr]
  })
  const bowlTeamIdx = idx === 1 ? 0 : 1
  const bowlTeam = v.m.teams[bowlTeamIdx]
  const bowl = a.bowlers.map((p, pi) => {
    const bid = canonicalPlayerId(p.name, bowlTeam.code)
    const bowlName =
      '<button type="button" class="sc-player-btn" data-action="player" data-player-id="' +
      esc(bid) +
      '" data-player-name="' +
      esc(p.name) +
      '" data-team-code="' +
      esc(bowlTeam.code) +
      '" data-team-idx="' +
      bowlTeamIdx +
      '" data-role="bowler">' +
      PlayerJersey({
        id: bid,
        player: p.name,
        team: bowlTeam.code,
        real: isReal,
        size: 56,
        slot: 'sc-bowl-' + pi,
        className: 'sc-jersey',
      }) +
      '<span><b>' +
      esc(p.name) +
      '</b></span></button>'
    return [bowlName, p.o, p.m, p.r, p.w, p.econ]
  })
  const extras = { bye: 'b', legBye: 'lb', wide: 'wd', noBall: 'nb' }
  const detail = Object.entries(extras)
    .filter(([k]) => a.extras[k])
    .map(([k, t]) => a.extras[k] + ' ' + t)
    .join(', ')
  const fow = a.falls
    .map(
      (f) =>
        '<span><b>' +
        f.runs +
        '/' +
        f.wicket +
        '</b><span>' +
        esc(f.player) +
        '</span><small>(' +
        f.over +
        ')</small></span>',
    )
    .join('')
  const stand = partnership(a)
  const lastFall = a.falls.at(-1)
  const lastWicketBall = lastFall
    ? a.groups.flatMap((g) => g.deliveries).find((d) => d.seq === lastFall.seq)
    : null
  const lastBat = lastFall ? a.batters.find((b) => b.name === lastFall.player) : null
  const lastWicketText = lastFall
    ? lastFall.player +
      (lastBat ? ' ' + lastBat.r + ' (' + lastBat.b + ')' : '') +
      (lastWicketBall ? ' · ' + dismissalDetail(lastWicketBall) : '') +
      ' — ' +
      lastFall.runs +
      '/' +
      lastFall.wicket +
      ' (' +
      lastFall.over +
      ')'
    : 'No wickets yet'
  return (
    resultCard(v) +
    '<section class="scorecard"><div class="row">' +
    title('Scorecard') +
    '<button data-action="share" class="link" aria-label="Share score">' +
    icon('share') +
    '<span class="wide">Share</span></button></div>' +
    '<div class="teams">' +
    tabs +
    '</div><div class="tables"><div>' +
    table(['Batter', 'R', 'B', '4s', '6s', 'SR'], bat, 'batting') +
    '<div class="extras"><span>Extras</span><b>' +
    a.extraRuns +
    '</b><span>' +
    (detail ? '(' + detail + ')' : '') +
    '</span><strong>CRR &nbsp;' +
    (a.crr ?? '—') +
    '</strong></div>' +
    '<div class="total"><b>' +
    team.name +
    '</b><b>' +
    a.runs +
    '/' +
    a.wickets +
    '</b><span>' +
    a.overs +
    ' overs</span><b>CRR &nbsp; ' +
    (a.crr ?? '—') +
    '</b></div></div><div>' +
    table(['Bowler', 'O', 'M', 'R', 'W', 'Econ'], bowl, 'bowling') +
    '<div class="sc-extras"><div><span>Current partnership</span><b>' +
    (a.groups?.length ? stand.runs + ' (' + stand.balls + 'b)' : '—') +
    '</b></div><div><span>Last wicket</span><b>' +
    esc(lastWicketText) +
    '</b></div></div>' +
    '<h3>Fall of wickets</h3><div class="falls">' +
    (fow || 'No wickets yet') +
    '</div></div></div>' +
    summary(v) +
    '</section>'
  )
}
function recent(s) {
  const bars = s.active.groups.slice(-5),
    max = Math.max(12, ...bars.map((b) => b.runs))
  return (
    '<section class="recent"><div class="row"><h3>Recent overs</h3><small>* Over in progress</small></div><div class="bars">' +
    bars
      .map(
        (g) =>
          '<div><b>' +
          g.runs +
          (g.balls === 6 ? '' : '*') +
          '</b><div style="height:' +
          Math.max(2, (g.runs * 100) / max) +
          'px"></div><span>Ov ' +
          g.number +
          '</span></div>',
      )
      .join('') +
    '</div></section>'
  )
}
function predict(v) {
  const me = v.m.leaderboard.find((r) => r.userId === v.user?.id)
  const my = v.m.predictions
  const data = my.map((p) => [
    p.innings + ' · ' + p.over,
    label(p.bucket),
    p.runs ??
      (p.innings === Number(v.s.inChase) + 1 && v.s.active.current?.number === p.over ? 'In play' : '—'),
    p.status === 'void'
      ? 'Void'
      : p.points === null
        ? 'Pending'
        : '<b class="p' + p.points + '">+' + p.points + '</b>',
  ])
  return (
    '<div class="layout predict-grid"><div>' +
    prediction(v, true) +
    recent(v.s) +
    '</div><div><div class="row head">' +
    title('Your predictions') +
    '<b class="link">' +
    (me?.points || 0) +
    ' pts</b></div>' +
    (my.length
      ? table(['Inn · Over', 'Your pick', 'Runs', 'Points'], data, 'history')
      : '<div class="blank">' +
        (v.user
          ? 'Your first pick will appear here.'
          : '<button class="link" data-action="account">Sign in</button> to save your picks and earn points.') +
        '</div>') +
    '<p class="hint">' +
    icon('info') +
    '10 points for a hit, 3 for the next range.</p><div class="ranklink">' +
    icon('cup') +
    '<b>' +
    (me ? 'Rank #' + me.rank : 'Unranked') +
    '</b><a href="/leaderboard">View leaderboard ' +
    icon('right') +
    '</a></div></div></div>'
  )
}
function leaderboard(v) {
  const rows = v.m.leaderboard,
    me = rows.find((r) => r.userId === v.user?.id)
  const body = rows
    .map(
      (p) =>
        '<tr class="' +
        (p === me ? 'mine' : '') +
        '"><td><span class="position">' +
        p.rank +
        '</span></td><td><div>' +
        avatar(p) +
        '<span>' +
        esc(p.name) +
        (p === me ? ' (You)' : '') +
        '</span></div></td><td>' +
        p.exact +
        '</td><td>' +
        p.close +
        '</td><td><b>' +
        p.points +
        '</b></td></tr>',
    )
    .join('')
  return (
    '<div class="layout ranks"><div class="row head">' +
    title('Leaderboard') +
    '<span>' +
    icon('people') +
    rows.length +
    ' player' +
    (rows.length === 1 ? '' : 's') +
    '</span></div>' +
    '<aside class="standing card"><div class="object trophy"></div><div>Your rank<b>' +
    (me ? '#' + me.rank : '—') +
    '</b></div><div class="numbers">' +
    ['Points', 'Exact picks', 'Close picks']
      .map((s, i) => '<div>' + s + '<b>' + ([me?.points, me?.exact, me?.close][i] || 0) + '</b></div>')
      .join('') +
    '</div></aside>' +
    '<section class="list">' +
    (rows.length
      ? '<table><thead><tr><th>Rank</th><th>Fan</th><th>Exact</th><th>Close</th><th>Points</th></tr></thead><tbody>' +
        body +
        '</tbody></table>'
      : '<div class="blank">The first scored picks will appear here when the over ends.</div>') +
    (rows.some((r) => r.bot) ? '<small class="note">Includes demo opponents.</small>' : '') +
    '</section>' +
    '<aside class="rules"><h3>How points work</h3><div class="rule">Exact range <b class="p10">+10 pts</b></div><div class="rule">Adjacent range <b class="p3">+3 pts</b></div><div class="rule">Other range <b>0 pts</b></div><span>Exact +10 · Close +3</span><a href="/predict" class="primary">Predict ' +
    (next(v.s) ? 'over ' + next(v.s).over : 'results') +
    '</a></aside></div>'
  )
}
function compose(v, ask) {
  const hint = ask ? 'Ask about this match…' : 'Join the conversation…'
  return (
    '<form class="compose" data-form="' +
    (ask ? 'ask' : 'chat') +
    '">' +
    (ask
      ? wave
      : '<button type="button" data-action="emoji" aria-controls="fan-emoji" aria-expanded="false" aria-label="Insert emoji">' +
        icon('smile') +
        '</button>') +
    '<input id="draft" type="text" autocomplete="off" maxlength="' +
    (ask ? 200 : 240) +
    '" placeholder="' +
    hint +
    '" aria-label="' +
    hint +
    '" value="' +
    esc(v.drafts[v.path]) +
    '" required>' +
    (ask
      ? '<button type="button" data-action="voice" class="' +
        (v.listening ? 'listening' : '') +
        '" aria-pressed="' +
        Boolean(v.listening) +
        '" aria-label="Ask by voice">' +
        icon('mic') +
        '</button>'
      : '') +
    '<button class="send" aria-label="Send" ' +
    (v.busy[v.path] ? 'disabled' : '') +
    '>' +
    icon(ask ? 'sendup' : 'send') +
    '</button></form>'
  )
}
function poll(v) {
  const total = v.m.counts.reduce((x, y) => x + y, 0)
  return (
    '<section class="poll"><h3>Fan poll</h3><p>Who wins from here?</p>' +
    [1, 0]
      .map((i) => {
        const pc = total ? Math.round((100 * v.m.counts[i]) / total) : 0
        return (
          '<button data-vote="' +
          i +
          '" aria-pressed="' +
          (v.m.vote === i) +
          '">' +
          flag(i) +
          v.m.teams[i].name +
          (v.m.vote === i ? icon('check') : '') +
          '<b>' +
          pc +
          '%</b><span><i style="width:' +
          pc +
          '%"></i></span></button>'
        )
      })
      .join('') +
    '<small>' +
    total +
    ' votes</small></section>'
  )
}
function chat(v) {
  const { m, s } = v
  const last = m.deliveries.at(-1)
  const side = s.inChase ? s.batting : s.defending
  const score = hero(s)
  const moments = m.deliveries.filter(d => d.wicket || d.bat === 4 || d.bat === 6)
  const start = m.chat[0]?.seq ?? moments.at(-3)?.seq ?? moments[0]?.seq
  const events = moments.filter(d => d.seq >= start)
  const lines = []
  let cursor = 0
  function addMoments(until) {
    while (cursor < events.length && events[cursor].seq <= until) {
      const d = events[cursor++]
      const kind = d.wicket ? 'Wicket' : d.bat === 6 ? 'Six' : 'Four'
      lines.push(`<div class="fan-event" data-entry="ball-${d.seq}" data-kind="${kind}">
        <b>${kind}</b><span>${esc(d.label)} · ${esc(d.wicket?.player || d.batter || d.commentary)}</span>
        ${replayButton(d, true)}</div>`)
    }
  }
  for (const msg of m.chat) {
    addMoments(msg.seq)
    const time = new Date(msg.ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    lines.push(`<article class="fan-line${msg.userId === v.user?.id ? ' fan-own' : ''}" data-entry="msg-${msg.id}">
      ${avatar(msg)}<div class="fan-bubble"><div><b>${esc(msg.name)}</b>
      <small>${msg.bot ? 'Demo · ' : ''}${time}</small></div><p>${esc(msg.text)}</p></div>
      <button class="fan-heart" data-like="${msg.id}" aria-pressed="${!!msg.liked}"
        aria-label="Like message from ${esc(msg.name)}, ${msg.likes} likes">${icon('heart')}${msg.likes || ''}</button>
    </article>`)
  }
  addMoments(Infinity)
  const quick = ['SIX!', 'What a shot!', ...m.teams.map(t => (t.code || t.name) + '!')]
  return (
    `<div class="layout chat-grid"><section class="fan-room">
      <div class="row head">${title('Fan chat')}<span>${icon('shield')}Moderated</span></div>
      <div class="fan-score"><strong>${esc(side.code || side.name)} ${esc(score.score)}</strong>
        <span>${esc(score.overs)}</span><span>${esc(s.done ? score.chase : score.innings)}</span>
        ${last ? replayButton(last, true) : ''}</div>
      <div class="fan-window">
        <div class="stream" role="log" aria-label="Fan conversation" tabindex="0" data-cycle="${m.cycle}">
          ${lines.join('')}${m.chat.length ? '' : '<div class="blank" data-entry="empty">Start the conversation about this match.</div>'}
        </div>
        <button class="fan-new" hidden>New messages ↓</button>
      </div>
      <div class="quick">${quick.map(text => `<button data-quick="${esc(text)}">${esc(text)}</button>`).join('')}</div>
      <div class="fan-feedback" role="status"></div>
      <div id="fan-emoji" role="group" aria-label="Insert emoji" hidden>
        ${['🏏','👏','❤️','🔥','🙌','😮','😂','🎯'].map(e => `<button data-insert="${e}">${e}</button>`).join('')}
      </div>` +
    compose(v, false) +
    '</section><aside>' +
    poll(v) +
    prediction(v) +
    '<p class="hint">' +
    icon('shield') +
    'Chat is moderated. Keep it friendly.</p></aside></div>'
  )
}
const matchVoice = `<svg class="intel-wave" aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">
  ${[5, 14, 26, 17, 9, 4].map((h, i) => `<path style="animation-delay:-${i * 83}ms" d="M${4 + i * 5.6} ${18 - h / 2}v${h}"/>`).join('')}
</svg>`

function answerDetails(reply) {
  const stats = pairs => `<dl class="intel-stats">${pairs.filter(([, n]) => n != null && n !== '')
    .map(([label, n]) => `<div><dt>${label}</dt><dd>${esc(n)}</dd></div>`).join('')}</dl>`
  if (reply.comparison?.length === 2) {
    return `<div class="intel-compare">${reply.comparison.map((a, i) => `<div>
      <small>${i ? 'After' : 'Before'} · ${esc(a.overs)} overs</small>
      <strong>${esc(a.need)} off ${esc(a.left)}</strong>
      ${a.rrr != null ? `<span>Required rate ${esc(a.rrr)}</span>` : ''}</div>`).join('')}</div>`
  }
  // Only expand complete scorebook formats. Keep the original answer for copy and speech.
  const score = reply.answer.match(/^(.+?) (\d+\/\d+) after ([\d.]+) overs\.(?: Run rate (\d+(?:\.\d+)?)\.)?/)
  if (score) return stats([[esc(score[1]), score[2]], ['Overs', score[3]], ['Run rate', score[4]]])
  const bat = /^(.+?) — (\d+) off (\d+), (\d+) fours?, (\d+) six(?:es)?(?:, SR (\d+(?:\.\d+)?))?$/
  const bowl = /^(.+?) — (\d+) wickets? for (\d+) in (\d+(?:\.\d+)?) overs?(?:, economy (\d+(?:\.\d+)?))?$/
  const lines = reply.answer.replace(/\.$/, '').split(/(?<=\d|s|x)\. (?=[^\d])/)
  const rows = lines.map(line => line.match(bat) || line.match(bowl))
  if (!rows.every(Boolean)) return ''
  return rows.map(r => `<div class="intel-player"><strong>${esc(r[1])}</strong>${stats(r.length === 7
    ? [['Runs', r[2]], ['Balls', r[3]], ['4s', r[4]], ['6s', r[5]], ['SR', r[6]]]
    : [['Wickets', r[2]], ['Runs', r[3]], ['Overs', r[4]], ['Econ', r[5]]])}</div>`).join('')
}

function ask(v) {
  const { s, m } = v
  const side = s.inChase ? s.batting : s.defending
  const d = m.deliveries.at(-1)
  const current = v.questions.at(-1)
  const choices = [
    ['bat', 'Who is the top scorer?'],
    ['bars', 'How many runs this over?'],
    ['people', 'What is the current partnership?'],
    ['ball', s.active.falls.length ? 'Who took the last wicket?' : 'How many sixes?'],
    ['trend', 'What is the current run rate?'],
    ['score', 'What is the current score?'],
  ]
  if (s.inChase && m.deliveries.some(ball => ball.innings === 2 && ball.bat === 6))
    choices.unshift(['target', 'How much did that six change the chase?'])
  const prompts = choices.filter(([, q]) => q !== current?.question).slice(0, 4)
  const thread = v.questions.map(({ question, reply, example }, i) => {
    const response = reply && reply.answer.split(/(\b\d+(?:[./]\d+)?\b)/).map((part, n) => n % 2 ? '<strong>' + part + '</strong>' : esc(part)).join('')
    return `<div class="intel-turn">
      <div class="intel-query">${example ? '<small>Example question</small>' : ''}${esc(question)}</div>
      <article class="intel-answer">${matchVoice}<div>
        ${!reply ? '<span class="intel-wait">Reading the scorecard<i></i><i></i><i></i></span>' : `
          <p>${response}</p>${answerDetails(reply)}
          <div class="intel-actions">
            <a href="/scorecard">${icon('score')} Scorecard${reply.overs != null ? ' · ' + esc(reply.overs) + ' ov' : ''}</a>
            <button data-copy="${i}" aria-label="Copy answer" title="Copy answer">${icon('copy')}</button>
            <button data-speak="${i}" aria-label="Read answer aloud" title="Read aloud">${icon('headphones')}</button>
          </div>`}
      </div></article></div>`
  }).join('')
  return `<div class="intel">
    <section class="ask-thread">
      <div class="head"><div class="intel-title">${matchVoice}${title('Ask the match')}</div>
        <div class="intel-context"><b>${esc(side.code || side.name)} ${esc(hero(s).score)}</b>
          <span>${esc(s.active.overs)} ov</span><span>${esc(s.done ? s.chase : hero(s).innings)}</span></div></div>
      <div class="stream" role="log" aria-label="Match questions and answers" tabindex="0">
        ${thread || '<div class="intel-intro"><h3>What do you want to know?</h3><p>Explore the chase, a partnership or a player’s innings.</p></div>'}
      </div>
    </section>
    <aside class="intel-picks"><h3>${current ? 'Ask next' : 'Try a question'}</h3>
      <div>${prompts.map(([symbol, q]) => `<button data-q="${esc(q)}" ${v.busy['/ask'] ? 'disabled' : ''}>
        ${icon(symbol)}<span>${esc(q)}</span>${icon('right')}</button>`).join('')}</div>
      ${d ? `<section><small>Latest delivery · ${esc(d.label)}</small><h4>${esc(d.bowler)} to ${esc(d.batter)}</h4>
        <p>${esc(d.commentary)}</p>${replayButton(d)}</section>` : ''}
    </aside>
    <div class="ask-form">
      <form class="compose" data-form="ask">
        ${matchVoice}<textarea id="draft" rows="1" maxlength="200" required aria-label="Ask about this match"
          placeholder="Ask about this match…" autocomplete="off">${esc(v.drafts['/ask'])}</textarea>
        <button type="button" data-action="voice" aria-label="Voice input" aria-pressed="${!!v.listening}">${icon('mic')}</button>
        <button class="send" aria-label="Send question" ${v.busy['/ask'] ? 'disabled' : ''}>${icon('sendup')}</button>
      </form>
      <small>Answers use recorded balls. Questions may go to Google Gemini. Avoid personal details.</small>
    </div></div>`
}
function resultWord(d) {
  if (d.wicket) return 'WICKET'
  if (d.bat === 6) return 'SIX'
  if (d.bat === 4) return 'FOUR'
  if (d.extras?.wide) return 'WIDE'
  if (d.extras?.noBall) return 'NO BALL'
  const r = value(d)
  if (r === 0) return 'DOT'
  if (r === 1) return 'SINGLE'
  return r + ' RUNS'
}
export function replayModel(m, seq, speed = 1) {
  const ds = m?.deliveries || []
  const idx = ds.findIndex((b) => b.seq === seq)
  if (idx < 0) return null
  const d = ds[idx]
  const snap = getMatch(m, idx + 1)
  const side = snap.scores[d.innings - 1]
  const team = m.teams[d.innings - 1]
  const fullSide = getMatch(m).scores[d.innings - 1]
  const overNumber = side.current?.number || 1
  const overDeliveries = fullSide.groups[overNumber - 1]?.deliveries || side.current?.deliveries || [d]
  const overPos = Math.max(
    0,
    overDeliveries.findIndex((b) => b.seq === d.seq),
  )
  let legalBefore = 0
  for (let i = 0; i < idx; i++) if (ds[i].innings === d.innings && legal(ds[i])) legalBefore++
  const ballCode = d.label ?? Math.floor(legalBefore / 6) + '.' + ((legalBefore % 6) + 1)
  const validSpeed = [0.5, 1, 2].includes(speed) ? speed : 1
  const baseSec = d.bat >= 4 || d.wicket ? 0.68 : 0.48
  const durSec = Number(Math.min(1.45, baseSec / validSpeed).toFixed(2))
  return {
    d,
    idx,
    prevSeq: idx > 0 ? ds[idx - 1].seq : null,
    nextSeq: idx + 1 < ds.length ? ds[idx + 1].seq : null,
    team,
    side,
    overNumber,
    overDeliveries,
    overPos,
    sector: shotSector(d.shot),
    word: resultWord(d),
    headline: ballCode + ' ' + d.bowler + ' to ' + d.batter,
    dismissal: d.wicket ? d.wicket.player + ' · ' + dismissalDetail(d) : '',
    batSnap: side.batters.find((b) => b.name === d.batter) || null,
    nonStrikerSnap: side.batters.find((b) => b.name === d.nonStriker) || null,
    bowlSnap: side.bowlers.find((p) => p.name === d.bowler) || null,
    speed: validSpeed,
    durSec,
  }
}
function replayPathData(r) {
  const { d, sector } = r
  if (sector) {
    const end = d.bat === 6 ? sector.over : d.bat === 4 ? sector.rope : sector.inner
    const ctrlX = Math.round((120 + end[0]) / 2 + (d.bat === 6 ? (end[0] - 120) * 0.08 : 0))
    const ctrlY = Math.round((144 + end[1]) / 2 - (d.bat === 6 ? 26 : 8))
    return {
      directional: true,
      path: 'M 120 144 Q ' + ctrlX + ' ' + ctrlY + ' ' + end[0] + ' ' + end[1],
      endX: end[0],
      endY: end[1],
      kind: d.wicket ? 'wicket' : d.bat === 6 ? 'six' : d.bat === 4 ? 'four' : 'quiet',
    }
  }
  if (d.wicket) {
    return {
      directional: false,
      path: 'M 120 92 L 120 148',
      endX: 120,
      endY: 148,
      kind: 'wicket',
    }
  }
  if (d.bat === 6) {
    return {
      directional: false,
      path: 'M 120 144 Q 120 112 120 128',
      endX: 120,
      endY: 128,
      kind: 'six',
    }
  }
  if (d.bat === 4) {
    return {
      directional: false,
      path: 'M 120 92 L 120 144',
      endX: 120,
      endY: 144,
      kind: 'four',
    }
  }
  const wideOffset = d.extras?.wide ? 127 : 120
  return {
    directional: false,
    path: 'M 120 92 L ' + wideOffset + ' 144',
    endX: wideOffset,
    endY: 144,
    kind: 'quiet',
  }
}
export function renderReplayPanel(v, reducedMotion = false) {
  const r = replayModel(v.m, v.replaySeq, v.replaySpeed)
  if (!r) return ''
  const { d, team, side, sector, batSnap, nonStrikerSnap, bowlSnap } = r
  const anim = replayPathData(r)
  const batClass = d.innings === 1 ? 'team-aus' : 'team-ind'
  const bowlClass = d.innings === 1 ? 'team-ind' : 'team-aus'
  const ropeClass = d.bat === 4 ? 'rope-flash' : d.bat === 6 && !sector ? 'rope-loft' : ''
  const srText =
    r.word +
    '. ' +
    r.headline +
    '. ' +
    team.name +
    ' ' +
    side.runs +
    ' for ' +
    side.wickets +
    ' in ' +
    side.overs +
    ' overs.' +
    (r.dismissal ? ' Out: ' + r.dismissal + '.' : '') +
    (sector ? ' Zone: ' + sector.label + '.' : '')
  return (
    '<div class="replay-card" data-replay-seq="' +
    d.seq +
    '" data-replay-tick="' +
    (v.replayTick || 0) +
    '">' +
    '<div class="replay-head"><div><h2 id="replay-title">Delivery replay</h2>' +
    '<span class="replay-note">Animated replay, not tracking data</span></div>' +
    '<button type="button" class="go-live" data-action="replay-live">' +
    icon('live') +
    ' Go live</button></div>' +
    '<div class="ground-box">' +
    '<svg class="ground-svg ' +
    (reducedMotion ? 'is-reduced' : 'is-live') +
    '" viewBox="0 0 240 240" style="--replay-dur:' +
    r.durSec +
    's" role="img" aria-label="Top-down cricket ground diagram">' +
    '<ellipse class="ground-turf" cx="120" cy="120" rx="112" ry="104"/>' +
    '<ellipse class="ground-rope ' +
    ropeClass +
    '" cx="120" cy="120" rx="104" ry="96"/>' +
    '<ellipse class="ground-inner" cx="120" cy="120" rx="60" ry="56"/>' +
    '<rect class="ground-pitch" x="111" y="88" width="18" height="64" rx="2"/>' +
    '<line class="crease" x1="106" y1="95" x2="134" y2="95"/>' +
    '<line class="crease" x1="106" y1="145" x2="134" y2="145"/>' +
    '<g class="stumps-top"><line x1="117" y1="89" x2="117" y2="93"/><line x1="120" y1="89" x2="120" y2="93"/><line x1="123" y1="89" x2="123" y2="93"/></g>' +
    '<g class="stumps-bot ' +
    (d.wicket ? 'is-broken' : '') +
    '"><line class="stump-l" x1="117" y1="147" x2="117" y2="151"/><line class="stump-m" x1="120" y1="147" x2="120" y2="151"/><line class="stump-r" x1="123" y1="147" x2="123" y2="151"/></g>' +
    '<circle class="marker ' +
    bowlClass +
    '" cx="120" cy="80" r="4.5"/>' +
    '<text class="field-tag" x="120" y="71">' +
    prettyName(d.bowler) +
    '</text>' +
    '<circle class="marker ' +
    batClass +
    '" cx="120" cy="144" r="4.5"/>' +
    '<text class="field-tag" x="120" y="162">' +
    prettyName(d.batter) +
    '</text>' +
    '<path class="shot-line ' +
    (anim.directional ? 'is-dir ' : 'is-neutral ') +
    'kind-' +
    anim.kind +
    '" d="' +
    anim.path +
    '"/>' +
    (reducedMotion
      ? '<circle class="ground-ball still kind-' +
        anim.kind +
        '" cx="' +
        anim.endX +
        '" cy="' +
        anim.endY +
        '" r="4.4"/>'
      : '<circle class="ground-ball kind-' +
        anim.kind +
        '" cx="0" cy="0" r="4.4"><animateMotion class="replay-motion" dur="' +
        r.durSec +
        's" begin="indefinite" fill="freeze" path="' +
        anim.path +
        '"/></circle>') +
    '</svg>' +
    '<div class="ground-cap">' +
    '<span>' +
    (sector ? 'Sector: ' + esc(sector.label) : 'Neutral animation (no shot sector stored)') +
    '</span>' +
    (reducedMotion ? '<span>Still frame (reduced motion)</span>' : '') +
    '</div></div>' +
    '<div class="replay-info">' +
    '<div class="replay-top"><span class="replay-word kind-' +
    anim.kind +
    '">' +
    esc(r.word) +
    '</span><span class="replay-score">' +
    esc(team.code + ' ' + side.runs + '/' + side.wickets + ' (' + side.overs + ' ov)') +
    '</span></div>' +
    '<h3 class="replay-headline">' +
    esc(r.headline) +
    '</h3>' +
    (r.dismissal ? '<p class="replay-dismissal">' + esc(r.dismissal) + '</p>' : '') +
    '<p class="replay-comm">' +
    esc(d.commentary) +
    '</p>' +
    '<div class="replay-chips" role="group" aria-label="Deliveries in over ' +
    r.overNumber +
    '">' +
    r.overDeliveries
      .map(
        (b) =>
          '<button type="button" class="r-chip ' +
          (b.wicket
            ? 'out'
            : b.bat === 6
              ? 'boundary six'
              : b.bat === 4
                ? 'boundary four'
                : Object.keys(b.extras ?? {}).length
                  ? 'extra'
                  : '') +
          (b.seq === d.seq ? ' is-current' : '') +
          '" data-replay="' +
          b.seq +
          '" aria-pressed="' +
          (b.seq === d.seq) +
          '">' +
          esc(ballLabel(b)) +
          '</button>',
      )
      .join('') +
    '</div>' +
    '<div class="replay-snap">' +
    (batSnap
      ? '<div><span>Batter</span><b>' +
        esc(batSnap.name) +
        '</b> <small>' +
        batSnap.r +
        ' (' +
        batSnap.b +
        ')</small></div>'
      : '') +
    (nonStrikerSnap
      ? '<div><span>Partner</span><b>' +
        esc(nonStrikerSnap.name) +
        '</b> <small>' +
        nonStrikerSnap.r +
        ' (' +
        nonStrikerSnap.b +
        ')</small></div>'
      : '') +
    (bowlSnap
      ? '<div><span>Bowler</span><b>' +
        esc(bowlSnap.name) +
        '</b> <small>' +
        esc(bowlSnap.o + '–' + bowlSnap.m + '–' + bowlSnap.r + '–' + bowlSnap.w) +
        '</small></div>'
      : '') +
    '</div></div>' +
    '<div class="replay-controls">' +
    '<label class="scrubber-row"><span>Over ' +
    r.overNumber +
    ' · ball ' +
    (r.overPos + 1) +
    '/' +
    r.overDeliveries.length +
    '</span><input type="range" min="0" max="' +
    Math.max(0, r.overDeliveries.length - 1) +
    '" value="' +
    r.overPos +
    '" data-action="replay-scrub" aria-label="Scrub over ' +
    r.overNumber +
    ' deliveries"></label>' +
    '<div class="replay-btns">' +
    '<button type="button" data-action="replay-prev" ' +
    (r.prevSeq == null ? 'disabled' : '') +
    '>' +
    icon('left') +
    ' Previous ball</button>' +
    '<button type="button" class="primary" data-action="replay-again">' +
    icon('restart') +
    ' Replay</button>' +
    '<button type="button" data-action="replay-next" ' +
    (r.nextSeq == null ? 'disabled' : '') +
    '>Next ball ' +
    icon('right') +
    '</button></div>' +
    '<div class="replay-speeds" role="group" aria-label="Replay speed">' +
    [0.5, 1, 2]
      .map(
        (sp) =>
          '<button type="button" data-action="replay-speed" data-speed="' +
          sp +
          '" aria-pressed="' +
          (r.speed === sp) +
          '">' +
          (r.speed === sp ? '<span class="tab-check">' + icon('check') + '</span>' : '') +
          sp +
          'x</button>',
      )
      .join('') +
    '</div></div>' +
    '<p class="sr-only" aria-live="polite" id="replay-sr">' +
    esc(srText) +
    '</p></div>'
  )
}
export function view(v) {
  return [live, scorecard, predict, leaderboard, chat, ask][pages.indexOf(v.path)](v)
}
