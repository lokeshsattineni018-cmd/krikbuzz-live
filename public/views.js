import { icon, flag } from './icons.js'
import { ballLabel, striker } from './score.mjs'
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
export const wave = '<span class="wave" aria-hidden="true"></span>'
export function nav(mobile) {
  const names = mobile
    ? ['Live', 'Scorecard', 'Predict', 'Ranks', 'Chat', 'Ask']
    : ['Overview', 'Scorecard', 'Predict', 'Leaderboard', 'Fan chat']
  const glyphs = ['live', 'score', 'bars', 'cup', 'chat', 'ask']
  return names
    .map((n, i) => '<a href="' + pages[i] + '">' + (mobile ? icon(glyphs[i]) : '') + n + '</a>')
    .join('')
}
const stat = (name, v) => (v == null ? '' : '<span>' + name + ' ' + esc(v) + '</span>')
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
function chip(d) {
  if (!d) return '<span class="chip empty" aria-hidden="true"></span>'
  return (
    '<span class="chip ' +
    (d.wicket ? 'out' : d.bat >= 4 ? 'boundary' : Object.keys(d.extras ?? {}).length ? 'extra' : '') +
    '">' +
    esc(ballLabel(d)) +
    '</span>'
  )
}
const prettyName = (x) => esc(x?.split(' ').at(-1))
const who = (d) => prettyName(d.bowler) + ' to ' + prettyName(d.batter)
function replayButton(d, short = false) {
  return (
    '<button class="replay" aria-label="Watch delivery replay" data-replay="' +
    d.seq +
    '">' +
    icon('circlePlay') +
    (short ? '' : '<span>Watch replay</span>') +
    '</button>'
  )
}
export function strip(s) {
  const a = s.active,
    g = a.current,
    last = a.last
  if (!g) return ''
  const players = a.batters.filter((b) => !b.out)
  const strike = striker(a)
  players.sort((a, b) => Number(b.name === strike) - Number(a.name === strike))
  return (
    '<div class="over"><strong>This over</strong><div class="chips">' +
    g.deliveries.map(chip).join('') +
    Array(6 - g.balls)
      .fill(chip())
      .join('') +
    '</div></div>' +
    players
      .map(
        (b) =>
          '<div class="striker"><b>' +
          esc(b.name) +
          (b.name === strike && !s.done ? '*' : '') +
          '</b> ' +
          b.r +
          ' <span>(' +
          b.b +
          ')</span></div>',
      )
      .join('') +
    replayButton(last)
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
  if (!target)
    return (
      '<div class="predict card"><h2>' +
      icon('bars') +
      'Predictions closed</h2><p>See the results for this round.</p>' +
      bottom +
      '</div>'
    )
  return (
    '<section class="predict card ' +
    (full ? 'big' : 'small') +
    '">' +
    (full ? '<div class="object stumps"></div>' : '') +
    '<h2>' +
    icon('bars') +
    'Predict over ' +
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
function ballRow(d, m) {
  const target = m.deliveries.findLast((b) => b.innings === 1)?.total + 1
  const tail =
    d.innings === 2 && d.bat >= 4 && d.total < target ? ' India need ' + (target - d.total) + ' more.' : ''
  return (
    '<button data-replay="' +
    d.seq +
    '" class="feed-item" data-seq="' +
    d.seq +
    '"><span>' +
    d.label +
    '</span>' +
    chip(d) +
    '<span><b>' +
    who(d) +
    '</b><small>' +
    esc(d.commentary) +
    tail +
    '</small></span></button>'
  )
}
function live(v) {
  const { m, reversed, shown } = v
  const list = reversed ? m.deliveries : [...m.deliveries].reverse()
  const rows = list.slice(0, shown)
  const feed = rows
    .map(
      (d, i) =>
        (d.innings !== rows[i - 1]?.innings && i !== 0
          ? '<div class="change">' + m.teams[d.innings - 1].name + ' innings</div>'
          : '') + ballRow(d, m),
    )
    .join('')
  return (
    '<div class="layout live-grid"><section class="ball-feed"><div class="row head">' +
    title('Ball by ball') +
    '<button data-action="order">' +
    (reversed ? 'Oldest' : 'Latest') +
    ' first ' +
    icon('down') +
    '</button></div>' +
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
  const bat = a.batters.map((b) => {
    const w = b.out && a.groups.flatMap((g) => g.deliveries).find((r) => r.wicket?.player === b.name)
    const out = w
      ? (b.out === 'Caught' ? 'c ' + prettyName(w.wicket.fielder) + ' ' : b.out === 'LBW' ? 'lbw ' : '') +
        'b ' +
        prettyName(w.bowler)
      : 'Not out'
    const batName =
      '<div class="player ' +
      (!w ? 'in' : '') +
      '"><span>' +
      esc(b.name) +
      (!w && strike === b.name ? '*' : '') +
      '</span><small>' +
      out +
      '</small></div>'
    return [batName, b.r, b.b, b.fours, b.sixes, b.sr]
  })
  const bowl = a.bowlers.map((p) => [esc(p.name), p.o, p.m, p.r, p.w, p.econ])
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
  return (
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
      : '<button type="button" data-action="emoji" aria-label="Insert emoji">' +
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
  const { m } = v,
    d = m.deliveries.at(-1)
  const event =
    '<div class="event">' +
    chip(d) +
    '<b>' +
    d.label +
    '</b><span>' +
    esc(d.commentary) +
    '</span>' +
    replayButton(d, true) +
    '</div>'
  const msgs = m.chat.map(
    (msg) =>
      '<div class="message">' +
      avatar(msg) +
      '<div><div><b>' +
      esc(msg.name) +
      '</b> <small>' +
      (msg.bot ? 'Demo · ' : '') +
      new Date(msg.ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) +
      '</small></div><p>' +
      esc(msg.text) +
      '</p></div><button aria-label="Like message from ' +
      esc(msg.name) +
      '" aria-pressed="' +
      !!msg.liked +
      '" data-like="' +
      msg.id +
      '">' +
      icon('heart') +
      ' ' +
      msg.likes +
      '</button></div>',
  )
  msgs.splice(m.chat.filter((q) => q.seq < d.seq).length, 0, event)
  return (
    '<div class="layout chat-grid"><section><div class="row head">' +
    title('Fan chat') +
    '<span>' +
    icon('shield') +
    'Moderated</span></div><div class="stream" aria-live="polite">' +
    msgs.join('') +
    (!m.chat.length ? '<div class="blank">Be the first to react to this delivery.</div>' : '') +
    '</div>' +
    '<div class="quick">' +
    ['SIX!', 'What a shot!', 'India!', 'Come on, Aus!']
      .map((t, i) => '<button data-quick="' + t + '">' + (i > 1 ? flag(i === 2) : '') + t + '</button>')
      .join('') +
    '</div>' +
    compose(v, false) +
    '</section>' +
    '<aside>' +
    poll(v) +
    prediction(v) +
    '<p class="hint">' +
    icon('shield') +
    'Chat is moderated. Keep it friendly.</p></aside></div>'
  )
}
function ask(v) {
  const item = v.questions.at(-1),
    d = v.m.deliveries.at(-1)
  const qs = [
    item?.question === 'Who is the top scorer?'
      ? 'What’s the current run rate?'
      : v.s.inChase
        ? 'Who is India’s top scorer?'
        : 'Who is Australia’s top scorer?',
    'How many runs this over?',
    'What’s the current partnership?',
    v.s.active.falls.length ? 'Who took the last wicket?' : 'How many sixes?',
  ]
  if (
    v.s.inChase &&
    (!item || !item.reply?.comparison) &&
    v.m.deliveries.some((d) => d.innings === 2 && d.bat === 6)
  )
    qs.unshift('How much did that six change the chase?')
  const thread = v.questions
    .map(
      ({ question, reply }, i) =>
        '<div class="bubble">' +
        esc(question) +
        '</div>' +
        (!reply
          ? '<p class="thinking">Reading the scorecard…</p>'
          : '<article>' +
            wave +
            '<div><b>' +
            esc(reply.answer) +
            '</b>' +
            (reply.comparison
              ? '<div class="comparison">' +
                reply.comparison
                  .map(
                    (a, j) =>
                      '<div>' +
                      (j ? 'After' : 'Before') +
                      ' · ' +
                      a.overs +
                      '<strong>' +
                      a.need +
                      ' off ' +
                      a.left +
                      '</strong><span>RRR &nbsp;' +
                      a.rrr +
                      '</span></div>',
                  )
                  .join('') +
                icon('arrow') +
                '</div>'
              : '') +
            '<div class="row source"><a href="/scorecard">' +
            icon('score') +
            'Scorecard · ' +
            esc(reply.overs) +
            ' overs</a><button data-speak="' +
            i +
            '" aria-label="Listen to answer">' +
            icon('headphones') +
            '</button><button data-copy="' +
            i +
            '" aria-label="Copy answer">' +
            icon('copy') +
            '</button></div></div></article>'),
    )
    .join('')
  return (
    '<div class="layout ask-grid"><section class="ask-thread"><div class="row head">' +
    wave +
    title('Ask the match') +
    '<span>Through ' +
    v.s.active.overs +
    '</span></div><div class="stream" aria-live="polite">' +
    (thread ||
      '<div class="welcome">' +
        wave +
        '<h3>What do you want to know?</h3><p>Ask about the chase, a wicket or a player’s innings.</p><button class="link" data-q="Who is the top scorer?">Who is the top scorer? ' +
        icon('arrow') +
        '</button></div>') +
    '</div></section>' +
    '<aside class="prompts"><h3>' +
    (item ? 'More to ask' : 'Try a question') +
    '</h3>' +
    qs
      .map(
        (q, i) =>
          '<button data-q="' +
          esc(q) +
          '">' +
          icon(['bat', 'bars', 'people', 'ball', 'trend'][i]) +
          esc(q) +
          icon('right') +
          '</button>',
      )
      .join('') +
    '<div class="latest">Latest delivery<h3>' +
    chip(d) +
    d.label +
    ' &nbsp; ' +
    who(d) +
    '</h3><p>' +
    esc(d.commentary) +
    '</p>' +
    replayButton(d) +
    '</div></aside>' +
    '<div class="ask-form">' +
    compose(v, true) +
    '<small>Answers use recorded balls. Questions may go to Google Gemini. Avoid personal details.</small></div></div>'
  )
}
export function view(v) {
  return [live, scorecard, predict, leaderboard, chat, ask][pages.indexOf(v.path)](v)
}
