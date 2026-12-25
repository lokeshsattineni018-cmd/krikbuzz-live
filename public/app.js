import { getMatch, ballLabel } from './score.mjs'
import { pages, esc, nav, hero, strip, view, initials, pickState } from './views.js'
import { icon } from './icons.js'
const $ = (q) => document.querySelector(q),
  $$ = (q) => document.querySelectorAll(q)
const path = () =>
  location.pathname === '/live' ? '/' : pages.includes(location.pathname) ? location.pathname : '/'
const v = {
  path: path(),
  m: null,
  user: null,
  s: null,
  choices: {},
  drafts: {},
  busy: {},
  questions: [],
  reversed: false,
  shown: 12,
}
const base = '/api/matches/demo',
  cacheName = 'kb-score-v1'
const modal = $('#dialog'),
  container = $('#content')
let last = 0,
  ws,
  attempt = 0,
  retry,
  notice,
  online = false,
  connecting = false,
  autoAsk = false
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches
$('#desktop').innerHTML = nav(false)
$('#bottom').innerHTML = nav(true)
for (const i of $$('[data-icon]')) i.innerHTML = icon(i.dataset.icon)
function toast(s) {
  clearTimeout(notice)
  $('#toast').textContent = s
  notice = setTimeout(() => ($('#toast').textContent = ''), 3900)
}
async function api(endpoint = '', data, method) {
  const resp = await fetch(endpoint.startsWith('/api/') ? endpoint : base + endpoint, {
    method: method || (data ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(14000),
  })
  const result = await resp.json()
  if (!resp.ok) {
    if (resp.status === 401) {
      v.user = null
      account()
      if (!modal.open) auth(false)
    }
    throw new Error(result.error || 'Could not complete this request.')
  }
  return result
}
function account() {
  const b = $('#account')
  b.setAttribute('aria-label', v.user ? 'Account for ' + v.user.name : 'Sign in')
  b.classList.toggle('avatar', !!v.user)
  b.innerHTML = v.user ? initials(v.user.name) : 'Sign in'
}
function shell() {
  document.body.dataset.page = String(pages.indexOf(v.path))
  for (const a of $$('nav a, .ask-link')) {
    if (a.pathname === v.path) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  document.title =
    ['Live', 'Scorecard', 'Predict', 'Leaderboard', 'Fan chat', 'Ask the match'][pages.indexOf(v.path)] +
    ' · Krikbuzz'
  account()
}
function route(p, replace = false) {
  if (!pages.includes(p)) return
  if (!replace && p !== v.path) history.pushState({}, '', p)
  if (modal.open) modal.close()
  if (v.path === '/ask' && p !== '/ask') recognition?.abort()
  v.path = p
  v.innings = undefined
  v.shown = 12
  shell()
  redraw(true)
  window.scrollTo(0, 0)
  if (motion())
    container.animate(
      [
        { opacity: 0.55, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 205, easing: 'ease-out' },
    )
  askExample()
}
let flightFrame
function score(animate = false) {
  const fields = hero(v.s)
  const prev = $('#score').textContent
  for (const [key, val] of Object.entries(fields)) {
    const el = $('#' + key)
    if (key === 'meta') el.innerHTML = val
    else if (key === 'overs')
      el.innerHTML =
        esc(val.split(' ')[0]) + ' <span class="over-label">ov</span><span class="overs-label">overs</span>'
    else el.textContent = val
  }
  const replayFocused = $('#strip').contains(document.activeElement)
  $('#strip').innerHTML = strip(v.s)
  if (replayFocused) $('#strip .replay')?.focus({ preventScroll: true })
  $('#strip').hidden = !v.s.active.current
  $('#status').title = 'Simulated T20 · demo'
  $('#status').textContent = online ? (v.s.done ? 'Final' : 'Live') : 'Offline'
  if (animate && motion()) {
    if (prev !== fields.score)
      $('#score').animate(
        [
          { color: '#0050e9', transform: 'translateY(5px) scale(.97)' },
          { color: '#081731', transform: 'none' },
        ],
        { duration: 380, easing: 'ease-out' },
      )
    const d = v.m.deliveries.at(-1)
    const chips = $$('#strip .chip:not(.empty)')
    chips[chips.length - 1]?.animate(
      [
        { transform: 'translateY(3px) scale(.8)', opacity: 0.5 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 210, easing: 'ease-out' },
    )
    if (d.bat === 6) {
      const arc = $('.arc')
      cancelAnimationFrame(flightFrame)
      arc.classList.remove('flight')
      flightFrame = requestAnimationFrame(() => {
        if (last !== d.seq || !motion()) return
        arc.classList.add('flight')
        arc.querySelector('animateMotion')?.beginElement?.()
      })
    }
    if (d.bat >= 4 || d.wicket)
      $('.stadium').animate([{ filter: 'brightness(1.07)' }, { filter: 'none' }], { duration: 440 })
  }
}
// Keep the actual composer node (and IME, caret and mobile keyboard) across live refreshes.
function redraw(reset = false, follow = false) {
  if (!v.s) return
  const body = view(v)
  const prev = $('.stream'),
    scroll = prev?.scrollTop || 0
  const followEnd = reset || follow || !prev || prev.scrollHeight - prev.clientHeight - scroll < 36
  const focus = document.activeElement?.closest('button, a')
  const restore = !reset && focus && container.contains(focus)
  const template = document.createElement('template')
  template.innerHTML = body
  const form = container.querySelector('form'),
    replacement = template.content.querySelector('form')
  if (
    !reset &&
    form &&
    replacement &&
    form.dataset.form === replacement.dataset.form &&
    form.parentNode ===
      container.querySelector(form.dataset.form === 'ask' ? '.ask-form' : '.chat-grid>section')
  ) {
    const sel = form.dataset.form === 'ask' ? '.ask-form' : '.chat-grid>section'
    // On the chat and Ask screens the live header is independent of the persistent form.
    for (const part of sel === '.ask-form'
      ? ['.ask-thread .head', '.stream', '.prompts']
      : ['.stream', '.chat-grid aside']) {
      const fresh = template.content.querySelector(part)
      const old = container.querySelector(part)
      if (fresh && old && fresh.innerHTML !== old.innerHTML) old.replaceChildren(...fresh.childNodes)
    }
    form.querySelector('.send').disabled = !!v.busy[v.path]
  } else {
    container.replaceChildren(template.content)
  }
  // Live counts, labels and aria-pressed change without changing the control.
  if (restore && !focus.isConnected) {
    const keys = Object.keys(focus.dataset)
    const twin = [...container.querySelectorAll(focus.localName)].find((node) =>
      keys.length
        ? keys.every((key) => node.dataset[key] === focus.dataset[key])
        : node.getAttribute('href') === focus.getAttribute('href') && node.className === focus.className,
    )
    twin?.focus({ preventScroll: true })
  }
  const stream = $('.stream')
  if (stream) stream.scrollTop = followEnd ? stream.scrollHeight : scroll
}
function saveScore() {
  if (!v.m) return
  const { teams, id, overs, cycle, deliveries, summaries } = v.m
  try {
    localStorage.setItem(cacheName, JSON.stringify({ teams, id, overs, cycle, deliveries, summaries }))
  } catch {}
}
function loadScore() {
  try {
    const record = JSON.parse(localStorage.getItem(cacheName))
    if (!record?.deliveries?.length) return
    v.m = { ...record, chat: [], leaderboard: [], predictions: [], counts: [0, 0], vote: null }
    v.s = getMatch(v.m)
    last = record.deliveries.at(-1).seq
    score()
    redraw(true)
  } catch {
    v.m = null
    v.s = null
    last = 0
  }
}
function connection(up, message = '') {
  online = up
  document.body.classList.toggle('disconnected', !up)
  $('#connect').textContent = message
  $('#status').textContent = up ? (v.s?.done ? 'Final' : 'Live') : v.s ? 'Offline' : 'Connecting'
}
function setData(data, reset = false) {
  // A slow snapshot must never displace a newer live delivery.
  if (!v.m || data.deliveries.at(-1).seq >= last || reset) {
    v.m = data
    last = data.deliveries.at(-1).seq
  } else if (data.cycle === v.m.cycle) {
    for (const field of ['leaderboard', 'predictions', 'chat', 'counts', 'vote', 'summaries', 'pushKey'])
      v.m[field] = data[field]
  }
  v.user = data.user
  account()
  v.s = getMatch(v.m)
  score()
  redraw()
  saveScore()
}
async function sync(reset = false) {
  const m = await api()
  setData(m, reset)
}
function scheduleRetry() {
  clearTimeout(retry)
  connection(
    false,
    v.m ? 'Reconnecting · Showing the last saved score' : 'Waiting for a connection. Retrying…',
  )
  retry = setTimeout(connect, Math.min(6500, 400 * 2 ** attempt++) + Math.random() * 180)
}
let renderFrame = 0,
  latestAnim = false
function flush() {
  renderFrame = 0
  v.s = getMatch(v.m)
  score(latestAnim)
  latestAnim = false
  redraw()
  if (v.path === '/ask') askExample()
  saveScore()
}
function message(msg) {
  const m = v.m
  if (msg.type === 'ball') {
    if (msg.seq <= last) return
    if (msg.seq !== last + 1) {
      ws.close()
      return
    }
    if (msg.cycle !== m.cycle) {
      Object.assign(m, {
        cycle: msg.cycle,
        deliveries: [],
        predictions: [],
        chat: [],
        leaderboard: [],
        summaries: [],
        vote: null,
        counts: [0, 0],
      })
      v.questions = []
      v.innings = undefined
      v.choices = {}
      autoAsk = false
      toast('New match · Australia batting')
    }
    m.deliveries.push(msg)
    last = msg.seq
    latestAnim = !renderFrame && !document.hidden && Math.abs(Date.now() - msg.ts) < 1500
    if (!renderFrame) renderFrame = requestAnimationFrame(flush)
    return
  }
  if (msg.cycle !== m.cycle) return
  // A leaderboard can arrive in the same frame as the final delivery of an over.
  if (renderFrame) {
    cancelAnimationFrame(renderFrame)
    flush()
  }
  if (msg.type === 'commentary') {
    const ball = m.deliveries.find((d) => d.seq === msg.seq)
    if (ball) {
      ball.commentary = msg.commentary
      ball.source = 'model'
      ball.provider = msg.provider
    }
    if (
      (v.path === '/' && $('[data-seq="' + msg.seq + '"]')) ||
      (['/chat', '/ask'].includes(v.path) && msg.seq === last)
    )
      redraw()
  } else if (msg.type === 'summary') {
    m.summaries = m.summaries.filter((d) => d.innings !== msg.innings).concat(msg)
    saveScore()
    redraw()
  } else if (msg.type === 'leaderboard') {
    m.leaderboard = msg.leaderboard
    if (v.user)
      api('/predictions')
        .then((r) => {
          m.predictions = r.predictions
          redraw()
        })
        .catch(() => {})
    redraw()
  } else if (msg.type === 'chat') {
    addChat(msg.message)
  } else if (msg.type === 'like') {
    const chat = m.chat.find((d) => d.id === msg.id)
    if (chat) chat.likes = msg.likes
    if (v.path === '/chat') redraw()
  } else if (msg.type === 'poll') {
    m.counts = msg.counts
    if (v.path === '/chat') redraw()
  }
}
function addChat(item) {
  if (!v.m.chat.some((c) => c.id === item.id)) v.m.chat.push(item)
  v.m.chat = v.m.chat.slice(-80)
  if (v.path === '/chat') redraw(false, item.userId === v.user?.id)
}
async function connect() {
  if (connecting || (ws && ws.readyState < 2)) return
  clearTimeout(retry)
  connecting = true
  try {
    if (!v.m || !v.m.pushKey) await sync(true)
    const socket = (ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') +
        location.host +
        '/ws?matchId=demo&since=' +
        last,
    ))
    socket.onmessage = (e) => {
      if (socket === ws) message(JSON.parse(e.data))
    }
    socket.onopen = () => {
      if (ws !== socket) return
      connection(true)
      attempt = 0
      // Replay is the sole source of missed deliveries. Refresh secondary data separately.
      api()
        .then((d) => {
          if (ws !== socket || v.m.cycle !== d.cycle) return
          for (const k of ['chat', 'leaderboard', 'predictions', 'summaries', 'counts', 'vote']) v.m[k] = d[k]
          v.user = d.user
          account()
          const known = new Map(v.m.deliveries.map((ball) => [ball.seq, ball]))
          for (const ball of d.deliveries)
            if (ball.source === 'model' && known.has(ball.seq))
              Object.assign(known.get(ball.seq), {
                source: 'model',
                provider: ball.provider,
                commentary: ball.commentary,
              })
          redraw()
          saveScore()
        })
        .catch(() => {})
        .finally(() => {
          if (ws === socket && online) askExample()
        })
    }
    socket.onclose = async () => {
      if (socket !== ws) return
      scheduleRetry()
      try {
        const info = (await api('/api/matches')).matches[0]
        if (info.seq < last) await sync(true)
      } catch {}
    }
    socket.onerror = () => socket.close()
  } catch {
    scheduleRetry()
  } finally {
    connecting = false
  }
}
window.addEventListener('online', connect)
window.addEventListener('offline', () => {
  ws?.close()
  connection(false, 'Offline · Last saved score')
})
window.addEventListener('popstate', () => route(path(), true))
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) connect()
})
function dialog(title, content) {
  modal.innerHTML =
    '<div class="row"><h2 id="modal-title">' +
    esc(title) +
    '</h2><button data-action="close" aria-label="Close">' +
    icon('x') +
    '</button></div>' +
    content
  if (!modal.open) modal.showModal()
}
function auth(create) {
  dialog(
    create ? 'Join Krikbuzz' : 'Sign in',
    '<form class="auth" data-form="' +
      (create ? 'signup' : 'login') +
      '">' +
      (create ? '<label>Name<input name="name" maxlength="40" autocomplete="name" required></label>' : '') +
      '<label>Email<input name="email" type="email" autocomplete="email" required></label><label>Password<input name="password" type="password" minlength="8" maxlength="256" placeholder="At least 8 characters" autocomplete="' +
      (create ? 'new-password' : 'current-password') +
      '" required></label><p class="error" role="alert"></p>' +
      '<button class="primary">' +
      (create ? 'Create account' : 'Sign in') +
      '</button><button type="button" class="link" data-action="' +
      (create ? 'login' : 'signup') +
      '">' +
      (create ? 'Already registered? Sign in' : 'Create a fan account') +
      '</button></form>',
  )
  modal.querySelector('input').focus()
}
function signed() {
  if (v.user) return true
  auth(false)
  return false
}
function accountModal() {
  if (!signed()) return
  dialog(
    v.user.name,
    '<p>' +
      esc(v.user.email) +
      ' · ' +
      v.user.role +
      '</p>' +
      (v.user.role === 'admin'
        ? '<button class="primary" data-action="simulate">Simulate next ball</button>'
        : '') +
      '<button data-action="logout" class="secondary">Sign out</button>',
  )
}
function replay(seq) {
  const d = v.m.deliveries.find((b) => b.seq === seq)
  if (!d) return toast('This delivery belongs to a previous round.')
  dialog(
    'Delivery replay',
    '<div class="pitch"><div class="crease"></div><div class="stumps-mark"></div><div class="pitch-ball ' +
      (d.bat >= 4 ? 'high' : d.wicket ? 'wicket' : 'normal') +
      '"></div><b>' +
      esc(ballLabel(d)) +
      '</b></div><h3>' +
      d.label +
      ' &nbsp; ' +
      esc(d.bowler) +
      ' to ' +
      esc(d.batter) +
      '</h3><p>' +
      esc(d.commentary) +
      '</p><p>' +
      v.m.teams[d.innings - 1].name +
      ' ' +
      d.total +
      '/' +
      d.wickets +
      ' · ' +
      d.overs +
      ' overs</p><button class="primary" data-replay="' +
      seq +
      '">' +
      icon('circlePlay') +
      ' Replay again</button>',
  )
}
function search() {
  dialog(
    'Search match',
    '<input id="search" type="search" aria-label="Search the scorebook" placeholder="Player, over or commentary"><div id="results"></div>',
  )
  $('#search').focus()
  results('')
}
function results(q) {
  const rows = [...v.m.deliveries]
    .reverse()
    .filter((x) =>
      [x.label, x.batter, x.bowler, x.commentary].join(' ').toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 30)
  $('#results').innerHTML =
    rows
      .map(
        (d) =>
          '<button data-replay="' +
          d.seq +
          '">' +
          v.m.teams[d.innings - 1].code +
          ' ' +
          d.label +
          ' · ' +
          esc(d.bowler) +
          ' to ' +
          esc(d.batter) +
          '<small>' +
          esc(d.commentary) +
          '</small></button>',
      )
      .join('') || '<p>No matching deliveries.</p>'
}
async function alerts() {
  if (!signed()) return
  if (!('PushManager' in window && navigator.serviceWorker && 'Notification' in window))
    return dialog(
      'Wicket alerts',
      '<p>Use a supported browser over HTTPS or localhost. On iPhone, add Krikbuzz to your Home Screen first.</p>',
    )
  const reg = await navigator.serviceWorker.ready,
    sub = await reg.pushManager.getSubscription()
  dialog(
    'Wicket alerts',
    '<p>Get a notification each time a batter goes out in the demo match.</p><button class="primary" data-action="push">' +
      (sub ? 'Turn off alerts' : 'Enable alerts') +
      '</button>',
  )
}
async function enablePush() {
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription(),
    remove = Boolean(sub)
  if (!remove) {
    if ((await Notification.requestPermission()) !== 'granted') throw Error('Notification permission is off.')
    const key = v.m.pushKey.replace(/-/g, '+').replace(/_/g, '/')
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
    })
  }
  await api('/push', { subscription: sub.toJSON(), remove })
  if (remove) await sub.unsubscribe()
  modal.close()
  toast(remove ? 'Wicket alerts off' : 'Wicket alerts on')
}
async function ask(question) {
  if (!question.trim() || v.busy['/ask']) return
  const entry = { question },
    cycle = v.m.cycle
  v.questions.push(entry)
  v.busy['/ask'] = true
  v.drafts['/ask'] = ''
  if (v.path === '/ask' && $('#draft')) $('#draft').value = ''
  redraw(false, true)
  try {
    entry.reply = await api('/ask', { question, seq: last, cycle })
  } catch (e) {
    v.questions = v.questions.filter((x) => x !== entry)
    toast(e.message)
  } finally {
    v.busy['/ask'] = false
    redraw(false, true)
  }
}
function askExample() {
  if (v.path !== '/ask' || !v.s?.active.last || !online || v.questions.length || autoAsk || v.busy['/ask'])
    return
  autoAsk = true
  const q =
    v.s.inChase && v.m.deliveries.some((d) => d.innings === 2 && d.bat === 6)
      ? 'How much did that six change the chase?'
      : 'Who is the top scorer?'
  void ask(q)
}
let recognition
function voice() {
  if (recognition) {
    recognition.stop()
    return
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Speech) return toast('Voice input is unavailable in this browser. You can type your question.')
  const sr = new Speech()
  sr.lang = 'en-IN'
  sr.onresult = (e) => {
    const t = e.results[0][0].transcript
    v.drafts['/ask'] = t
    if (v.path === '/ask') $('#draft').value = t
  }
  sr.onerror = () => toast('Could not hear your question. Check microphone access.')
  sr.onend = () => {
    recognition = null
    const button = $('[data-action="voice"]')
    button?.classList.remove('listening')
    button?.setAttribute('aria-pressed', 'false')
    v.listening = false
  }
  sr.start()
  recognition = sr
  v.listening = true
  const button = $('[data-action="voice"]')
  button.classList.add('listening')
  button.setAttribute('aria-pressed', 'true')
}
async function savePick(key) {
  if (!signed() || v.saving) return
  const p = pickState(v)
  if (!p.choice || p.key !== key) return toast('This over has just started.')
  v.saving = true
  redraw()
  try {
    const row = await api('/predictions', { cycle: v.m.cycle, ...p.target, bucket: p.choice })
    if (
      v.m.cycle === row.cycle &&
      !v.m.predictions.some((p) => p.innings === row.innings && p.over === row.over)
    )
      v.m.predictions.unshift(row)
    toast('Prediction saved for over ' + row.over)
  } finally {
    v.saving = false
    redraw()
  }
}
async function click(b) {
  const data = b.dataset
  if (data.action === 'close') return modal.close()
  if (data.action === 'account') return accountModal()
  if (data.action === 'signup' || data.action === 'login') return auth(data.action === 'signup')
  if (!v.m) throw Error('Waiting for match data.')
  if (data.replay) return replay(+data.replay)
  if (data.innings) {
    v.innings = +data.innings
    redraw()
    $('[data-innings="' + data.innings + '"]')?.focus({ preventScroll: true })
    return
  }
  if (data.range) {
    if (pickState(v).key !== data.target) return toast('The next over has changed.')
    v.choices[data.target] = data.range
    redraw()
    $('[data-range="' + data.range + '"]')?.focus({ preventScroll: true })
    return
  }
  if (data.q) return ask(data.q)
  if (data.quick) {
    $('#draft').value = v.drafts[v.path] = data.quick
    $('#draft').focus()
    return
  }
  if (data.vote) {
    if (!signed()) return
    Object.assign(v.m, await api('/poll', { team: +data.vote, cycle: v.m.cycle }))
    redraw()
    return
  }
  if (data.like) {
    if (!signed()) return
    const o = await api('/like', { id: +data.like, cycle: v.m.cycle })
    const row = v.m.chat.find((m) => m.id === o.id)
    if (row) {
      row.likes = o.likes
      row.liked = !row.liked
    }
    redraw()
    return
  }
  if (data.copy || data.speak) {
    const answer = v.questions[Number(data.copy || data.speak)].reply.answer
    if (data.copy) {
      await navigator.clipboard.writeText(answer)
      toast('Answer copied')
    } else if ('speechSynthesis' in window) {
      speechSynthesis.cancel()
      speechSynthesis.speak(new SpeechSynthesisUtterance(answer))
    } else toast('Speech is unavailable.')
    return
  }
  switch (data.action) {
    case 'logout':
      await api('/api/auth/logout', {})
      v.user = null
      v.questions = []
      v.choices = {}
      v.drafts = {}
      recognition?.abort()
      if (v.m) {
        v.m.predictions = []
        v.m.vote = null
        for (const msg of v.m.chat) msg.liked = false
      }
      account()
      modal.close()
      redraw(true)
      await sync()
      return
    case 'simulate':
      await api('/simulate', {})
      modal.close()
      return
    case 'share': {
      const text = $('#teams').textContent + ' · ' + $('#score').textContent + ' · ' + $('#chase').textContent
      if (navigator.share) await navigator.share({ text, url: location.href })
      else {
        await navigator.clipboard.writeText(text + ' ' + location.href)
        toast('Score copied')
      }
      return
    }
    case 'search':
      return search()
    case 'alerts':
      return alerts()
    case 'push':
      return enablePush()
    case 'more':
      v.shown += 18
      break
    case 'order':
      v.reversed = !v.reversed
      break
    case 'save':
      return savePick(data.target)
    case 'voice':
      return voice()
    case 'emoji':
      $('#draft').value = v.drafts[v.path] = ($('#draft').value + '🏏').slice(0, 240)
      $('#draft').focus()
      return
    default:
      return
  }
  redraw()
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a')
  if (a && pages.includes(a.getAttribute('href')) && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    route(a.pathname)
    return
  }
  const b = e.target.closest('button')
  if (!b || (b.type === 'submit' && b.form)) return
  click(b).catch((err) => {
    if (err.name === 'AbortError') return
    if (modal.open) dialog('Krikbuzz', '<p>' + esc(err.message) + '</p>')
    else toast(err.message)
  })
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'draft') v.drafts[v.path] = e.target.value
  if (e.target.id === 'search') results(e.target.value)
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target,
    kind = f.dataset.form,
    current = v.path
  const btn = f.querySelector('button[type=submit],button.primary,button.send')
  if (kind === 'ask') return ask($('#draft').value)
  if (kind === 'chat' && !signed()) return
  if (btn.disabled) return
  btn.disabled = true
  try {
    if (kind === 'chat') {
      const cycle = v.m.cycle
      v.busy[current] = true
      const text = $('#draft').value
      const r = await api('/chat', { text, cycle })
      if (cycle !== v.m.cycle) return
      if (v.drafts[current] === text) {
        v.drafts[current] = ''
        if (v.path === current) $('#draft').value = ''
      }
      addChat(r.message)
    } else {
      const reply = await api('/api/auth/' + kind, Object.fromEntries(new FormData(f)))
      v.user = reply.user
      account()
      modal.close()
      toast('Signed in as ' + v.user.name)
      await sync()
    }
  } catch (err) {
    if (f.querySelector('.error')) f.querySelector('.error').textContent = err.message
    else toast(err.message)
  } finally {
    btn.disabled = false
    v.busy[current] = false
  }
})
shell()
loadScore()
connect()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})

// Keep the score still while the illustrated helmets follow a fine pointer.
const field = $('.stadium')
field.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !motion()) return
  const r = field.getBoundingClientRect()
  field.style.setProperty('--lean', ((e.clientX - r.left) / r.width - 0.5) * 12 + 'px')
  field.style.setProperty('--lift', ((e.clientY - r.top) / r.height - 0.5) * 6 + 'px')
})
field.addEventListener('pointerleave', () => {
  field.style.removeProperty('--lean')
  field.style.removeProperty('--lift')
})
