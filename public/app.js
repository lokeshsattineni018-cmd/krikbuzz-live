import { getMatch, ballLabel } from './score.mjs'
import {
  pages,
  esc,
  nav,
  hero,
  strip,
  stripData,
  renderStripRow,
  renderOverSegment,
  latestBallAnnouncement,
  view,
  initials,
  pickState,
  ballMoment,
  renderMomentBanner,
  renderReplayPanel,
  renderPlayerSheet,
  replayModel,
  nextMatchCountdown,
  PlayerJersey,
  canonicalPlayerId,
  jerseyMark,
} from './views.js'
import { icon } from './icons.js'
const $ = (q, root = document) => root.querySelector(q),
  $$ = (q, root = document) => root.querySelectorAll(q)
const extraPages = []
/* dev-lab-start */
extraPages.push('/lab/jerseys')
let labMod = null
const ensureLab = () =>
  labMod
    ? Promise.resolve(labMod)
    : import('/__dev/lab-jerseys.js')
        .then((mod) => {
          labMod = mod
          redraw(true)
          return mod
        })
        .catch(() => null)
/* dev-lab-end */
const path = () =>
  location.pathname === '/live'
    ? '/'
    : pages.includes(location.pathname) || extraPages.includes(location.pathname)
      ? location.pathname
      : '/'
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
  filter: 'all',
  replaySeq: null,
  replaySpeed: 1,
  replayTick: 0,
  serverOffsetMs: 0,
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
  autoAsk = false,
  momentTimer,
  countdownTimer,
  wsOpenedAt = 0,
  replayTrigger = null,
  lastReplayKey = '',
  stripCycle = null,
  stripInnings = null,
  lastAnnouncedSeq = 0,
  userScrolledOver = false,
  programmaticOverScroll = false
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches
const desktop = $('#desktop')
desktop.innerHTML = nav(false) + '<span class="nav-line" aria-hidden="true"></span>'
function positionLine(animate = false) {
  const line = $('.nav-line')
  const label = $('#desktop [aria-current] span')
  const old = line.getBoundingClientRect()
  line.hidden = !label
  if (!label || !label.offsetWidth) return
  const rect = label.getBoundingClientRect()
  line.style.left = rect.left - desktop.getBoundingClientRect().left + 'px'
  line.style.width = rect.width + 'px'
  if (animate && motion() && old.width && old.left !== rect.left) {
    line.animate([{ transform: 'translateX(' + (old.left - rect.left) + 'px)' }, { transform: 'none' }],
      { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
  }
}
const navResize = new ResizeObserver(() => positionLine())
navResize.observe(desktop)
for (const link of desktop.querySelectorAll('a')) navResize.observe(link)
document.fonts.ready.then(() => positionLine())
$('#bottom').innerHTML = nav(true)
for (const i of $$('[data-icon]')) i.innerHTML = icon(i.dataset.icon)
function toast(s) {
  clearTimeout(notice)
  $('#toast').textContent = s
  notice = setTimeout(() => ($('#toast').textContent = ''), 4000)
}
async function api(endpoint = '', data, method) {
  const resp = await fetch(endpoint.startsWith('/api/') ? endpoint : base + endpoint, {
    method: method || (data ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(14000),
  })
  const dateHdr = resp.headers.get('date')
  if (dateHdr) {
    const srv = Date.parse(dateHdr)
    if (Number.isFinite(srv)) v.serverOffsetMs = srv - Date.now()
  }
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
  if (v.user) {
    b.setAttribute('aria-controls', 'profile')
    b.setAttribute('aria-expanded', String(!profile.inert))
  } else {
    closeProfile()
    b.removeAttribute('aria-controls')
    b.removeAttribute('aria-expanded')
  }
  b.classList.toggle('avatar', !!v.user)
  const label = v.user ? initials(v.user.name) : 'Sign in'
  if (b.innerHTML !== label) b.innerHTML = label
}
function shell() {
  const idx = pages.indexOf(v.path)
  document.documentElement.dataset.page = document.body.dataset.page = idx >= 0 ? String(idx) : 'lab'
  for (const a of $$('nav a, .ask-link')) {
    if (a.pathname === v.path) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  positionLine(true)
  const names = ['Live', 'Scorecard', 'Predict', 'Leaderboard', 'Fan chat', 'Ask the match']
  let pageTitle = idx >= 0 ? names[idx] : 'Live'
  /* dev-lab-start */
  if (v.path === '/lab/jerseys') {
    pageTitle = 'Jersey workbench'
    void ensureLab()
  }
  /* dev-lab-end */
  document.title = pageTitle + ' · Krikbuzz'
  account()
}
// Account for keyboards that resize the viewport as well as those that overlay it.
const viewport = window.visualViewport
let restingHeight = window.innerHeight
function syncKeyboard() {
  const root = document.documentElement
  const editing = document.activeElement?.matches('textarea, input:not([type=range])')
  const height = viewport?.height ?? window.innerHeight
  if (!editing) restingHeight = Math.max(height, window.innerHeight)
  const gap = Math.max(0, window.innerHeight - height - (viewport?.offsetTop || 0))
  const visible = editing && window.innerWidth <= 900 && (viewport?.scale ?? 1) === 1 &&
    Math.max(restingHeight - height, gap) > 120
  root.toggleAttribute('data-keyboard', Boolean(visible))
  if (visible) root.style.setProperty('--keyboard-gap', gap + 'px')
  else root.style.removeProperty('--keyboard-gap')
}
viewport?.addEventListener('resize', syncKeyboard)
window.addEventListener('resize', syncKeyboard)
document.addEventListener('focusin', syncKeyboard)
document.addEventListener('focusout', () => requestAnimationFrame(syncKeyboard))

let pageTransition
function route(p, replace = false) {
  const changed = p !== v.path
  if (!pages.includes(p) && !extraPages.includes(p)) return
  if (!replace && p !== v.path) history.pushState({}, '', p)
  if (modal.open) modal.close()
  if (changed) $('#toast').textContent = ''
  if (v.path === '/ask' && p !== '/ask') recognition?.abort()
  v.path = p
  v.innings = undefined
  v.shown = 12
  v.feedUntil = null
  shell()
  if (!userScrolledOver) scrollOverToLatest($('#strip .over-track'), true)
  redraw(true)
  window.scrollTo(0, 0)
  pageTransition?.cancel()
  if (changed && motion())
    pageTransition = container.animate(
      [
        { opacity: 0.75, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 210, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  askExample()
}
let flightFrame
function showDelivery(button) {
  const r = replayModel(v.m, Number(button.dataset.delivery))
  if (!r) return
  const popup = $('#strip .delivery-detail')
  const { d, side, overNumber, word } = r
  popup.innerHTML = `<button aria-label="Close delivery details">${icon('x')}</button>
    <strong>Over ${overNumber} · ${esc(word)} · ${side.runs}/${side.wickets}</strong>
    <div>${esc(d.bowler)} to ${esc(d.batter)}</div>
    ${d.commentary ? '<p>' + esc(d.commentary) + '</p>' : ''}`
  popup.dataset.seq = d.seq
  popup.showPopover()
  const rect = button.getBoundingClientRect()
  const x = rect.left + rect.width / 2 - popup.offsetWidth / 2
  popup.style.left = Math.max(8, Math.min(innerWidth - popup.offsetWidth - 8, x)) + 'px'
  popup.style.top = (rect.top > popup.offsetHeight + 16 ? rect.top - popup.offsetHeight - 9 : rect.bottom + 9) + 'px'
  const close = popup.querySelector('button')
  close.onclick = () => popup.hidePopover()
  close.focus({ preventScroll: true })
}
function bindOverTrack() {
  const track = $('#strip .over-track')
  if (!track || track.dataset.bound) return
  track.dataset.bound = '1'
  const row = track.parentElement
  const popup = $('.delivery-detail', row)
  const prev = $('[data-step="-1"]', row)
  const next = $('[data-step="1"]', row)
  function update() {
    if (!track.clientWidth) return
    const end = track.scrollWidth - track.clientWidth - track.scrollLeft < 3
    prev.disabled = track.scrollLeft < 3
    next.disabled = end
    if (!programmaticOverScroll) userScrolledOver = !end
    $('.over-latest', row).hidden = !userScrolledOver
  }
  function step(direction) {
    programmaticOverScroll = false
    const width = track.firstElementChild?.offsetWidth || track.clientWidth
    track.scrollBy({ left: direction * width, behavior: motion() ? 'smooth' : 'instant' })
  }
  prev.onclick = () => step(-1)
  next.onclick = () => step(1)
  track.addEventListener('scroll', update, { passive: true })
  track.addEventListener('pointerdown', () => { programmaticOverScroll = false })
  track.addEventListener('wheel', e => {
    programmaticOverScroll = false
    if (e.deltaX || e.ctrlKey || !e.deltaY || (e.deltaY < 0 ? prev : next).disabled) return
    e.preventDefault()
    step(Math.sign(e.deltaY))
  }, { passive: false })
  popup.addEventListener('toggle', e => {
    if (e.newState === 'closed' && document.activeElement === document.body)
      track.querySelector('[data-delivery="' + popup.dataset.seq + '"]')?.focus({ preventScroll: true })
  })
  track.addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const buttons = [...track.querySelectorAll('[data-delivery]')]
    const from = buttons.indexOf(e.target)
    const delta = e.key === 'ArrowRight' ? 1 : -1
    if (e.key === 'End') scrollOverToLatest(track)
    if (from === -1 && e.key.startsWith('Arrow')) return step(delta)
    const target = e.key === 'End' ? buttons.at(-1) : e.key === 'Home' ? buttons[0] : buttons[from + delta]
    if (!target) return
    target.focus({ preventScroll: true })
    target.closest('.over-seg').scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: motion() ? 'smooth' : 'instant' })
  })
  requestAnimationFrame(update)
}
function scrollOverToLatest(track, instant = false) {
  if (!track?.clientWidth) return
  const want = Math.max(0, track.scrollWidth - track.clientWidth)
  userScrolledOver = false
  const btn = $('#strip .over-latest')
  if (btn) btn.hidden = true
  if (Math.abs(track.scrollLeft - want) < 2) return
  programmaticOverScroll = true
  if (!instant && motion()) {
    track.scrollTo({ left: want, behavior: 'smooth' })
    setTimeout(() => {
      if (!programmaticOverScroll) return
      track.scrollLeft = want
      programmaticOverScroll = false
    }, 260)
  } else {
    track.scrollLeft = want
    requestAnimationFrame(() => {
      track.scrollLeft = Math.max(0, track.scrollWidth - track.clientWidth)
      programmaticOverScroll = false
    })
  }
}
function syncStrip() {
  const host = $('#strip')
  const data = stripData(v.s, v.m)
  if (!data) {
    host.innerHTML = ''
    host.hidden = true
    stripInnings = null
    return
  }
  host.hidden = false
  const cycle = v.m?.cycle ?? 0
  const rowEl = $('.strip-row', host)
  const track = $('.over-track', host)
  if (!rowEl || !track || stripCycle !== cycle || stripInnings !== data.inningsIdx) {
    host.innerHTML = strip(v.s, v.m)
    stripCycle = cycle
    stripInnings = data.inningsIdx
    lastAnnouncedSeq = data.latestSeq
    userScrolledOver = false
    bindOverTrack()
    scrollOverToLatest($('.over-track', host), true)
    document.fonts?.ready?.then(() => {
      if (!userScrolledOver && stripInnings === data.inningsIdx) {
        scrollOverToLatest($('.over-track', host), true)
      }
    })
    return
  }

  // Preserve player-slot DOM nodes whenever the same batter/bowler remains in that slot so marker transitions stay smooth.
  const active = document.activeElement
  const focusedSlot = active?.closest?.('.player-slot')
  const focusedType = focusedSlot ? focusedSlot.dataset.slot || focusedSlot.dataset.role : null

  const tmp = document.createElement('div')
  tmp.innerHTML = renderStripRow(data)
  const batters = rowEl.querySelector('.strip-batters')
  for (const selector of ['[data-slot="0"]', '[data-slot="1"]', '.strip-meta-line', '.bowl-slot']) {
    const current = rowEl.querySelector(selector)
    const next = tmp.querySelector(selector)
    if (!next) {
      current?.remove()
      continue
    }
    if (!current || current.dataset.playerId !== next.dataset.playerId) {
      if (current) current.replaceWith(next)
      else if (next.dataset.slot === '0') batters.prepend(next)
      else if (next.dataset.slot === '1') batters.append(next)
      else rowEl.append(next)
      if (motion()) next.animate([{ opacity: 0.45, transform: 'translateY(4px)' }, {}], { duration: 200 })
      continue
    }
    if (next.dataset.slot != null) {
      const striker = next.classList.contains('is-striker')
      current.classList.toggle('is-striker', striker)
      if (next.dataset.role) current.dataset.role = next.dataset.role
      const hint = current.querySelector('.sr-only')
      if (striker && !hint) current.append(next.querySelector('.sr-only'))
      else if (!striker) hint?.remove()
    }
    for (const field of ['.slot-runs', '.slot-balls', '.slot-rate', '.last-fall strong']) {
      const node = current.querySelector(field)
      const value = next.querySelector(field)?.textContent
      if (!node || value == null || node.textContent === value) continue
      const scored = field === '.slot-runs' && current.dataset.slot != null && Number(value) > Number(node.textContent)
      node.textContent = value
      if (motion()) {
        node.animate([{ transform: 'translateY(3px)', opacity: 0.7 }, {}], { duration: 200, easing: 'ease-out' })
        if (scored) node.animate([{ color: '#1447e6' }, {}], { duration: 450 })
      }
    }
  }

  // Never rebuild already-finished over segments so their DOM nodes and geometry remain locked.
  for (const ov of data.overs) {
    const existing = track.querySelector('.over-seg[data-over="' + ov.number + '"]')
    const shouldHaveCur = ov.deliveries.some((d) => d.seq === data.latestSeq)
    if (
      existing &&
      existing.dataset.done === (ov.done ? '1' : '0') &&
      existing.dataset.overTotal === String(ov.runs) &&
      existing.dataset.overCount === String(ov.deliveries.length)
    ) {
      if (!shouldHaveCur) {
        for (const c of existing.querySelectorAll('.over-chip.is-current')) {
          c.classList.remove('is-current')
          c.removeAttribute('aria-current')
          c.tabIndex = -1
        }
        continue
      }
      if (existing.querySelector('.over-chip.is-current')) continue
    }
    const segTmp = document.createElement('div')
    segTmp.innerHTML = renderOverSegment(ov, data.latestSeq)
    const nextSeg = segTmp.firstElementChild
    const focused = existing?.contains(document.activeElement) && document.activeElement.dataset.delivery
    if (existing) existing.replaceWith(nextSeg)
    else track.append(nextSeg)
    if (focused) nextSeg.querySelector('[data-delivery="' + focused + '"]')?.focus({ preventScroll: true })
  }
  const maxOverNo = data.overs.at(-1)?.number || 0
  for (const el of [...track.querySelectorAll('.over-seg')]) {
    if (Number(el.dataset.over) > maxOverNo) el.remove()
  }

  const replayBtn = $('.replay', host)
  if (replayBtn && data.last) replayBtn.dataset.replay = String(data.last.seq)

  const liveEl = $('#over-live', host)
  if (liveEl && data.latestSeq !== lastAnnouncedSeq) {
    lastAnnouncedSeq = data.latestSeq
    liveEl.textContent = latestBallAnnouncement(v.s)
  }

  if (focusedType) {
    const twin =
      rowEl.querySelector('.player-slot[data-slot="' + focusedType + '"]') ||
      rowEl.querySelector('.player-slot[data-role="' + focusedType + '"]')
    if (twin && document.activeElement !== twin) twin.focus({ preventScroll: true })
  }

  if (userScrolledOver) $('[data-step="1"]', host).disabled = false
  if (!userScrolledOver) {
    const lastSeg = track.querySelector('.over-seg:last-of-type')
    if (lastSeg && lastSeg.offsetLeft + lastSeg.offsetWidth > track.scrollLeft + track.clientWidth - 2) {
      scrollOverToLatest(track, true)
    }
  }
}
function liveIndicator() {
  const live = online && v.s && !v.s.done && v.replaySeq == null && !document.body.classList.contains('is-between')
  const status = $('#status')
  status.toggleAttribute('data-live', Boolean(live))
  const text = !online ? (v.s ? 'Offline' : 'Connecting') : v.s?.done ? 'Final' :
    document.body.classList.contains('is-between') ? 'Innings break' : 'Live'
  if (status.textContent !== text) status.textContent = text
  for (const link of $$('nav a[href="/"]')) {
    link.classList.toggle('on-air', Boolean(live))
    const label = online ? 'Live' : v.s ? 'Live, offline' : 'Live, connecting'
    if (link.getAttribute('aria-label') !== label) link.setAttribute('aria-label', label)
  }
}

const sky = $('.sky')
const mini = $('#mini-score')
const brand = $('.brand')
function syncMiniScore() {
  if (!v.s) return
  const side = v.s.inChase ? v.s.batting : v.s.defending
  const summary = v.s.done ? 'Final' : v.s.active.overs + ' ov'
  const text = (side.code || side.name) + ' ' + v.s.active.runs + '/' + v.s.active.wickets + '\n' + summary
  if (mini.textContent !== text) mini.textContent = text
  const label = mini.hidden ? 'Krikbuzz Live' : 'Krikbuzz Live, ' + text.replace('\n', ', ')
  if (brand.getAttribute('aria-label') !== label) brand.setAttribute('aria-label', label)
}
const scoreObserver = new IntersectionObserver(([entry]) => {
  mini.hidden = entry.isIntersecting || entry.boundingClientRect.bottom > 0
  syncMiniScore()
})
scoreObserver.observe($('#score'))
const pointerMotion = matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
let lean = 0, goal = 0, leanFrame = 0
function easeHelmet() {
  lean += (goal - lean) * 0.14
  if (Math.abs(goal - lean) < 0.005) lean = goal
  sky.style.setProperty('--lean', lean * 4 + 'px')
  sky.style.setProperty('--tilt', lean * 0.55 + 'deg')
  leanFrame = goal === lean ? 0 : requestAnimationFrame(easeHelmet)
}
function steer(value) {
  goal = value
  if (!leanFrame && lean !== goal) leanFrame = requestAnimationFrame(easeHelmet)
}
sky.addEventListener('pointermove', e => {
  if (pointerMotion.matches && e.pointerType === 'mouse' && v.path === '/') steer(2 * e.clientX / innerWidth - 1)
}, { passive: true })
sky.addEventListener('pointerleave', () => steer(0))
pointerMotion.addEventListener('change', () => steer(0))
document.addEventListener('visibilitychange', () => {
  sky.classList.toggle('paused', document.hidden)
  if (document.hidden) steer(0)
})
if (v.path === '/' && motion()) {
  for (const helmet of $$('.helmet')) {
    helmet.classList.add('entering')
    helmet.addEventListener('animationend', e => {
      if (e.animationName === 'helmet-in') helmet.classList.remove('entering')
    }, { once: true })
  }
}

let lastHeroSeq = 0
function score(animate = false) {
  syncMiniScore()
  const fields = hero(v.s)
  const prev = $('#score').textContent
  for (const [key, val] of Object.entries(fields)) {
    const el = $('#' + key)
    if (key === 'meta') {
      if (el.innerHTML !== val) el.innerHTML = val
    } else if (key === 'teams') {
      if (el.textContent !== val) el.innerHTML = esc(val).replace('   v   ', '   <span>v</span>   ')
    } else if (key === 'overs') {
      const count = val.split(' ')[0]
      if (el.firstChild?.textContent.trim() !== count)
        el.innerHTML = esc(count) + ' <span class="over-label">ov</span><span class="overs-label">overs</span>'
    } else if (el.textContent !== val) el.textContent = val
  }
  $('#score').classList.toggle('long-score', fields.score.length > 5)
  const replayFocused = $('#strip .replay')?.contains(document.activeElement)
  syncStrip()
  if (replayFocused) $('#strip .replay')?.focus({ preventScroll: true })
  $('#status').title =
    (v.m?.teams ? v.m.teams.map((t) => t.name).join(' v ') : 'T20') + ' · ' + (v.m?.id || 'demo')
  const lastBall = v.m?.deliveries?.at(-1)
  document.body.classList.toggle('is-final', Boolean(v.s.done))
  document.body.classList.toggle(
    'is-between',
    Boolean(v.s.done || (lastBall?.innings === 1 && lastBall?.inningsEnd)),
  )
  liveIndicator()
  const d = lastBall
  if (animate && motion() && d) {
    const fresh = online && d.seq > lastHeroSeq && d.ts >= wsOpenedAt + v.serverOffsetMs && v.replaySeq == null
    if (fresh && prev !== fields.score) {
      const el = $('#score')
      el.animate([{ transform: 'translateY(3px)', opacity: 0.84 }, { transform: 'none', opacity: 1 }],
        { duration: 210, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
      if (d.wicket || d.bat === 4)
        el.animate([{ color: d.wicket ? 'var(--hero-wicket, #c92a3a)' : 'var(--hero-brand, #1447e6)' }, {}],
          { duration: d.wicket ? 520 : 400, easing: 'ease-out' })
    }
    if (fresh) {
      const chip = $('#strip .over-chip.is-current')
      const seg = chip?.closest('.over-seg')
      const options = { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      chip?.animate([{ transform: 'scale(.78)', opacity: .35 }, { transform: 'scale(1)', opacity: 1 }], options)
      if (chip?.matches('.boundary, .out'))
        chip.animate([{ boxShadow: '0 0 0 6px ' + (d.wicket ? '#dc262642' : '#1447e633') }, { boxShadow: 'none' }], 290)
      if (seg?.dataset.done === '1') {
        $('.over-eq', seg).animate([{ opacity: 0, transform: 'translateY(4px)' }, {}], options)
        seg.nextElementSibling?.animate([{ opacity: .3, transform: 'translateX(16px)' }, {}], options)
      }
    }
    if (fresh && d.bat === 6) {
      const arc = $('.arc')
      cancelAnimationFrame(flightFrame)
      arc.classList.remove('flight')
      flightFrame = requestAnimationFrame(() => {
        if (last !== d.seq || !motion()) return
        arc.classList.add('flight')
        arc.querySelector('animateMotion')?.beginElement?.()
      })
    }
  }
  lastHeroSeq = Math.max(lastHeroSeq, d?.seq || 0)
}
// Preserve horizontal reading positions independently of the page's scroll position.
function refreshBook(previous, delivery) {
  const book = $('.scorecard')
  if (!book || !previous) return
  const switched = previous.node.dataset.book !== book.dataset.book
  if (!switched) {
    const before = previous.offsets
    $$('.book-scroll, .book-falls', book).forEach((el, i) => {
      el.scrollLeft = before[i] || 0
    })
  }
  if (!motion()) return
  const options = { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  if (switched) {
    const tab = $('.book-tabs [aria-pressed="true"]', book)
    const from = $('.book-tabs [data-innings="' + previous.innings + '"]', book)
    if (from && from !== tab) {
      tab.animate([{ transform: 'translateX(' + (from.offsetLeft - tab.offsetLeft) + 'px)' }, { transform: 'none' }],
        { ...options, pseudoElement: '::after' })
    }
    $('#innings-book', book).animate([{ opacity: 0.65, transform: 'translateY(4px)' }, {}], options)
    return
  }
  if (!delivery || !online || delivery.ts < wsOpenedAt + v.serverOffsetMs ||
      Number($('.book-tabs [aria-pressed="true"]', book).dataset.innings) !== delivery.innings - 1) return
  const oldRows = new Map([...$$('.sc-player-btn', previous.node)].map(b => [b.dataset.playerId, b.closest('tr')]))
  for (const button of $$('.sc-player-btn', book)) {
    const old = oldRows.get(button.dataset.playerId)
    const row = button.closest('tr')
    if (!old) continue
    for (const cell of $$('td', row)) {
      const prior = old.cells[cell.cellIndex].textContent
      if (prior === cell.textContent) continue
      const milestone = row.closest('.batting') && cell.cellIndex === 1 &&
        Math.floor(Number(prior) / 50) < Math.floor(Number(cell.textContent) / 50)
      cell.animate([{ opacity: .6, transform: 'translateY(2px)', backgroundColor: milestone ? '#cde2ff' : '#edf5ff' }, {}], options)
    }
    if (button.dataset.playerName === delivery.wicket?.player)
      button.animate([{ color: '#b42336', opacity: .65 }, {}], options)
  }
}

const pendingHearts = new Set()
function fanFeedback(message) {
  const feedback = $('.fan-feedback')
  if (!feedback) return
  feedback.textContent = message === 'Too many requests. Try again shortly.'
    ? 'Give it a few seconds, then try again.'
    : message === 'Keep the conversation respectful.'
      ? 'Please rephrase your message to keep the chat friendly.'
      : message
}

function syncConversation(stream, fresh, follow) {
  const button = $('.fan-new')
  if (stream.dataset.cycle !== fresh.dataset.cycle) {
    stream.dataset.cycle = fresh.dataset.cycle
    stream.replaceChildren(...fresh.children)
    button.hidden = true
    return stream.scrollHeight
  }
  const previous = new Map([...stream.children].map(node => [node.dataset.entry, node]))
  const top = stream.getBoundingClientRect().top
  const anchor = !follow && [...stream.children].find(node => node.getBoundingClientRect().bottom > top)
  const before = anchor && anchor.getBoundingClientRect().top
  const offset = stream.scrollTop
  const additions = []
  let current = stream.firstElementChild
  for (const next of [...fresh.children]) {
    const key = next.dataset.entry
    const old = previous.get(key)
    if (!old) {
      stream.insertBefore(next, current)
      if (key !== 'empty') additions.push(next)
      continue
    }
    while (current && current !== old) {
      const removed = current
      current = current.nextElementSibling
      removed.remove()
    }
    if (!old.isEqualNode(next)) {
      const heart = $('.fan-heart', old)
      const updated = $('.fan-heart', next)
      if (heart && updated && old.querySelector('.fan-bubble').isEqualNode(next.querySelector('.fan-bubble'))) {
        old.className = next.className
        if (!heart.isEqualNode(updated)) {
          heart.innerHTML = updated.innerHTML
          heart.setAttribute('aria-pressed', updated.getAttribute('aria-pressed'))
          heart.setAttribute('aria-label', updated.getAttribute('aria-label'))
          if (motion()) heart.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1.2)' }, {}], { duration: 220 })
        }
      } else old.replaceChildren(...next.childNodes)
    }
    current = old.nextElementSibling
  }
  while (current) {
    const removed = current
    current = current.nextElementSibling
    removed.remove()
  }
  if (follow) button.hidden = true
  else if (additions.length) {
    button.hidden = false
    button.textContent = additions.some(node => node.matches('.fan-line')) ? 'New messages ↓' : 'Match update ↓'
  }
  if (motion() && follow) for (const node of additions.slice(-3))
    node.animate([{ opacity: 0, transform: 'translateY(7px)' }, {}], { duration: 210, easing: 'ease-out' })
  if (follow) return stream.scrollHeight
  return anchor?.isConnected ? offset + anchor.getBoundingClientRect().top - before : 0
}

container.addEventListener('scroll', e => {
  const stream = e.target
  if (stream.matches('.fan-window .stream') && stream.scrollHeight - stream.clientHeight - stream.scrollTop < 36)
    $('.fan-new').hidden = true
}, true)

function likeBubble(bubble) {
  const heart = $('.fan-heart', bubble.parentElement)
  if (heart.getAttribute('aria-pressed') === 'false') heart.click()
}
let lastTap
container.addEventListener('pointerup', e => {
  const bubble = e.target.closest('.fan-bubble')
  if (!bubble || e.pointerType !== 'touch') return
  if (lastTap?.bubble === bubble && e.timeStamp - lastTap.time < 320 &&
      Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 25) {
    likeBubble(bubble)
    lastTap = null
  } else lastTap = { bubble, time: e.timeStamp, x: e.clientX, y: e.clientY }
})
container.addEventListener('dblclick', e => {
  const bubble = e.target.closest('.fan-bubble')
  if (bubble) likeBubble(bubble)
})

function emojiTray(open) {
  const tray = $('#fan-emoji')
  if (!tray) return
  tray.hidden = !open
  const toggle = $('[data-action="emoji"]')
  toggle.setAttribute('aria-expanded', open)
  if (open) $('button', tray).focus({ preventScroll: true })
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#fan-emoji:not([hidden])')) {
    emojiTray(false)
    $('[data-action="emoji"]').focus()
  }
})
document.addEventListener('pointerdown', e => {
  if ($('#fan-emoji:not([hidden])') && !e.target.closest('#fan-emoji, [data-action="emoji"]')) emojiTray(false)
})
window.visualViewport?.addEventListener('resize', () => {
  const room = $('.fan-room')
  if (!room) return
  room.style.setProperty('--fan-height', window.visualViewport.height + 'px')
  if (document.activeElement === $('#draft')) $('.compose', room).scrollIntoView({ block: 'nearest' })
})

// Keep the actual composer node (and IME, caret and mobile keyboard) across live refreshes.
function filterRanks(board) {
  const query = $('input', board).value.trim().toLowerCase()
  const group = $('select', board).value
  const rows = $$('tbody tr', board)
  let count = 0
  for (const row of rows) {
    row.hidden = !$('th span:last-child', row).textContent.toLowerCase().includes(query) ||
      (group === 'top' && Number(row.dataset.rank) > 10) ||
      (group === 'correct' && !Number(row.dataset.exact))
    if (!row.hidden) count++
  }
  if (rows.length) $('.blank', board).hidden = count > 0
}

container.addEventListener('input', event => {
  if (event.target.closest('.rank-tools')) filterRanks(event.target.closest('.competition'))
})

function updateRanks(board, fresh) {
  const stage = $('.rank-stage', board)
  const list = $('.rank-list', board)
  const incoming = $('.rank-list', fresh)
  const animate = motion()
  const old = new Map([...$$('tbody tr', list)].map(row => [row.dataset.player, {
    rank: Number(row.dataset.rank), points: $('[data-total]', row).textContent,
    top: animate && !row.hidden ? row.getBoundingClientRect().top : null,
    movement: $('small', row).cloneNode(true),
  }]))
  const leader = $('.place-1', stage)?.dataset.player
  const mine = $('.is-you', list)?.dataset.player
  const pop = el => {
    if (animate && el) el.animate([{ opacity: .55, transform: 'scale(.93)' },
      { transform: 'scale(1.06)', offset: .55 }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'ease-out' })
  }
  for (const selector of ['.rank-title', '.rank-personal', 'footer']) {
    const current = $(selector, board), next = $(selector, fresh)
    if (!current.isEqualNode(next)) current.replaceWith(next)
  }
  $('.rank-tools', board).hidden = $('.rank-tools', fresh).hidden
  // Keep search focus and avoid interrupting movement on unrelated live messages.
  if (board.rankMarkup === incoming.innerHTML) return
  board.rankMarkup = incoming.innerHTML
  const nextStage = $('.rank-stage', fresh)
  if (!stage.isEqualNode(nextStage)) stage.replaceWith(nextStage)
  list.replaceWith(incoming)
  filterRanks(board)
  for (const row of $$('tbody tr', incoming)) {
    const before = old.get(row.dataset.player)
    if (!before) continue
    const delta = before.rank - Number(row.dataset.rank)
    const mark = $('small', row)
    if (delta) {
      mark.className = delta > 0 ? 'rank-up' : 'rank-down'
      mark.textContent = (delta > 0 ? '↑' : '↓') + Math.abs(delta)
      mark.title = (delta > 0 ? 'Up ' : 'Down ') + Math.abs(delta)
    } else mark.replaceWith(before.movement)
    if (before.points !== $('[data-total]', row).textContent) {
      pop($('[data-total]', row))
      if (row.classList.contains('is-you') && mine === row.dataset.player) pop($('.rank-personal [data-total]', board))
    }
    if (before.top != null && !row.hidden) {
      const dy = before.top - row.getBoundingClientRect().top
      if (dy) row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
        { duration: 400, easing: 'cubic-bezier(.2,.75,.25,1)' })
    }
  }
  for (const prize of $$('.prize', board)) {
    const before = old.get(prize.dataset.player)
    if (!before || before.rank > 3) pop(prize)
    else if (before.points !== $('[data-total]', prize).textContent) pop($('[data-total]', prize))
    if (leader && leader !== prize.dataset.player) pop($('.rank-crown', prize))
  }
}

function redraw(reset = false, follow = false, delivery = null) {
  const book = !reset && v.path === '/scorecard' ? $('.scorecard') : null
  const previousBook = book && {
    node: book,
    innings: $('.book-tabs [aria-pressed="true"]', book).dataset.innings,
    offsets: [...$$('.book-scroll, .book-falls', book)].map(el => el.scrollLeft),
  }
  if (!v.s) return
  if (!profile.inert) updateProfileStats()
  let body
  /* dev-lab-start */
  if (v.path === '/lab/jerseys') {
    if (!labMod) {
      void ensureLab()
      container.innerHTML = '<p class="blank">Loading jersey workbench…</p>'
      return
    }
    body = labMod.labJerseys(v, { PlayerJersey, canonicalPlayerId, jerseyMark, esc })
  }
  /* dev-lab-end */
  const feed = !reset && v.path === '/' ? $('.ball-feed') : null
  const first = feed && $('.feed-item', feed)
  const feedCursor = Number(feed?.dataset.cursor)
  const latest = v.m.deliveries.at(-1)?.seq
  if (feed && feed.dataset.cycle !== String(v.m.cycle)) v.feedUntil = null
  else if (first && latest > feedCursor && v.feedUntil == null &&
    (first.getBoundingClientRect().bottom < $('header').getBoundingClientRect().bottom ||
      (v.reversed && $('.more', feed)) || v.replaySeq != null)) {
    v.feedUntil = feedCursor
  }
  if (body === undefined) body = view(v)
  let chatOffset
  const prev = $('.stream'),
    scroll = prev?.scrollTop || 0
  const followEnd = reset || follow || !prev || prev.scrollHeight - prev.clientHeight - scroll < 36
  const focus = document.activeElement?.closest('button, a')
  const restore = !reset && focus && container.contains(focus)
  const template = document.createElement('template')
  template.innerHTML = body
  const nextFeed = template.content.querySelector('.ball-feed')
  if (nextFeed) {
    nextFeed.dataset.cursor = latest || 0
    nextFeed.dataset.cycle = v.m.cycle
  }
  const board = $('.competition', container)
  const freshBoard = $('.competition', template.content)
  const form = container.querySelector('form'),
    replacement = template.content.querySelector('form')
  if (board && freshBoard && board.dataset.cycle === freshBoard.dataset.cycle) {
    updateRanks(board, freshBoard)
  } else if (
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
      ? ['.ask-thread .head', '.stream', '.intel-picks']
      : ['.fan-score', '.stream', '.quick', '.chat-grid aside']) {
      const fresh = template.content.querySelector(part)
      const old = container.querySelector(part)
      if (part === '.stream' && sel !== '.ask-form') chatOffset = syncConversation(old, fresh, followEnd)
      else if (fresh && old && fresh.innerHTML !== old.innerHTML) {
        if (part === '.stream' && fresh.firstElementChild?.matches('.intel-turn')) {
          if ($('.intel-intro', old)) old.replaceChildren()
          for (const [index, turn] of [...fresh.children].entries()) {
            const prior = old.children[index]
            if (!prior) old.append(turn)
            else if (!prior.isEqualNode(turn)) prior.replaceWith(turn)
          }
          while (old.children.length > v.questions.length) old.lastElementChild.remove()
        } else old.replaceChildren(...fresh.childNodes)
      }
    }
    form.querySelector('.send').disabled = !!v.busy[v.path]
  } else if (feed && nextFeed && feed.parentElement.matches('.live-grid') &&
      !$('.match-result', container) && !template.content.querySelector('.match-result')) {
    // Keep the native sort picker open across deliveries and reuse unchanged replay buttons.
    let cursor = feed.firstElementChild
    for (const next of [...nextFeed.children]) {
      if (cursor?.isEqualNode(next) || (cursor?.classList.contains('feed-arrival') &&
          cursor.dataset.seq === next.dataset.seq && cursor.innerHTML === next.innerHTML)) {
        cursor = cursor.nextElementSibling
      } else if (cursor && (next.matches('.feed-head, .feed-catchup') ||
          (next.dataset.seq && next.dataset.seq === cursor.dataset.seq))) {
        const old = cursor
        cursor = cursor.nextElementSibling
        old.replaceWith(next)
      } else {
        feed.insertBefore(next, cursor)
      }
    }
    while (cursor) {
      const old = cursor
      cursor = cursor.nextElementSibling
      old.remove()
    }
    Object.assign(feed.dataset, nextFeed.dataset)
    const side = $('.live-side', container)
    const nextSide = template.content.querySelector('.live-side')
    if (!side.isEqualNode(nextSide)) side.replaceWith(nextSide)
  } else {
    const incoming = template.content.childNodes
    const unchanged = !reset && incoming.length === container.childNodes.length &&
      [...incoming].every((node, index) => node.isEqualNode(container.childNodes[index]))
    if (!unchanged) container.replaceChildren(template.content)
  }
  if (freshBoard?.isConnected) {
    freshBoard.rankMarkup = $('.rank-list', freshBoard).innerHTML
    if (motion()) $('.rank-stage', freshBoard).animate(
      [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, easing: 'ease-out' })
  }
  if (previousBook) refreshBook(previousBook, delivery)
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
  if (v.path === '/ask' && stream !== prev) sizeQuestion()
  if (stream) stream.scrollTop = chatOffset ?? (followEnd ? stream.scrollHeight : scroll)
  syncCountdown()
  if (v.replaySeq != null) renderReplay(false, false)
}
function syncCountdown() {
  clearInterval(countdownTimer)
  if (!v.s?.done || !v.m?.deliveries?.length) return
  const tick = () => {
    const el = $('[data-countdown]')
    if (!el) return
    const { seconds } = nextMatchCountdown(v.m, Date.now() + v.serverOffsetMs)
    el.textContent = seconds > 0 ? 'in ' + seconds + 's' : 'shortly'
  }
  tick()
  countdownTimer = setInterval(tick, 250)
}
function showMoment(d) {
  const host = $('#moment')
  if (!host) return
  clearTimeout(momentTimer)
  if (document.hidden || !motion() || !ballMoment(d)) {
    host.innerHTML = ''
    return
  }
  host.innerHTML = renderMomentBanner(d)
  momentTimer = setTimeout(() => {
    host.innerHTML = ''
  }, 1100)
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
    document.documentElement.classList.add('is-loaded')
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
  liveIndicator()
  document.body.classList.toggle('disconnected', !up)
  const banner = $('#connect')
  const state = up ? 'online' : navigator.onLine ? 'retry' : 'offline'
  const text = state === 'offline' ? (v.s ? 'Offline · Last saved score' : 'Offline · Waiting for a connection') : message
  if (banner.dataset.state !== state) banner.dataset.state = state
  if (banner.textContent !== text) banner.textContent = text
}
function setData(data, reset = false) {
  // A slow snapshot must never displace a newer live delivery.
  const tailSeq = data.deliveries?.at(-1)?.seq || 0
  if (!v.m || tailSeq >= last || reset) {
    v.m = data
    last = tailSeq
  } else if (data.cycle === v.m.cycle) {
    for (const field of ['leaderboard', 'predictions', 'chat', 'counts', 'vote', 'summaries', 'pushKey'])
      v.m[field] = data[field]
  }
  document.documentElement.classList.add('is-loaded')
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
  latestAnim = false,
  batchCount = 0,
  momentCandidate = null
function flush() {
  const dMoment = momentCandidate
  batchCount = 0
  momentCandidate = null
  renderFrame = 0
  v.s = getMatch(v.m)
  if (v.replaySeq != null && !v.m.deliveries.some((b) => b.seq === v.replaySeq)) closeReplay(true)
  score(latestAnim)
  latestAnim = false
  redraw(false, false, dMoment)
  if (v.path === '/ask') askExample()
  saveScore()
  if (dMoment && v.path === '/' && motion() && online && v.replaySeq == null &&
      dMoment.ts >= wsOpenedAt + v.serverOffsetMs) {
    const row = $('.feed-item[data-seq="' + dMoment.seq + '"]')
    if (row) {
      row.classList.add('feed-arrival')
      setTimeout(() => row.classList.remove('feed-arrival'), 800)
    }
  }
  if (dMoment) showMoment(dMoment)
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
      toast('New match · ' + (m.teams?.[0]?.name || 'First innings') + ' batting')
    }
    m.deliveries.push(msg)
    last = msg.seq
    batchCount++
    const ageMs = Math.abs(Date.now() + v.serverOffsetMs - msg.ts)
    const isFreshLive =
      !document.hidden && ageMs < 2200 && (Date.now() - wsOpenedAt > 350 || ageMs < 1200)
    latestAnim = batchCount === 1 && isFreshLive
    momentCandidate = batchCount === 1 && isFreshLive ? msg : null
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
          const pending = m.predictions.filter(p => p.points == null && p.status !== 'void')
          m.predictions = r.predictions
          redraw()
          const result = $('.live-pick .pick-result')
          if (motion() && result && pending.some(p =>
            result.dataset.settlement === [m.cycle, p.innings, p.over].join('-'))) {
            const points = result.querySelector('strong')
            points.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
              { duration: 240, easing: 'ease-out' })
            if (result.dataset.points === '10')
              result.animate([{ transform: 'scale(.98)' }, { transform: 'scale(1.015)' }, { transform: 'none' }],
                { duration: 300, easing: 'ease-out' })
          }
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
      wsOpenedAt = Date.now()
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
let dialogTrigger = null
modal.addEventListener('close', () => {
  if (!modal.open && $('.auth', modal)) modal.replaceChildren()
  const trigger = dialogTrigger
  dialogTrigger = null
  if (trigger?.isConnected) trigger.focus({ preventScroll: true })
})
function dialog(title, content) {
  if (!modal.open) dialogTrigger = document.activeElement
  modal.innerHTML =
    '<div class="row"><h2 id="modal-title">' +
    esc(title) +
    '</h2><button data-action="close" aria-label="Close">' +
    icon('x') +
    '</button></div>' +
    content
  if (!modal.open) modal.showModal()
  if (!modal.querySelector('form')) modal.querySelector('[data-action="close"]')?.focus({ preventScroll: true })
}
function auth(create) {
  const email = $('.auth [name=email]', modal)?.value || ''
  const field = (name, label, attrs) => `<div class="auth-field">
    <label for="auth-${name}">${label}</label>
    <div><input id="auth-${name}" name="${name}" ${attrs} required aria-describedby="auth-${name}-error">
      ${name === 'password' ? `<button type="button" data-action="reveal" aria-label="Show password"
        aria-controls="auth-password" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
          <path d="M2 12Q12-3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="eye-slash" d="m4 4 16 16"/>
        </svg></button>` : ''}
    </div>
    <small id="auth-${name}-error"></small>
  </div>`
  dialog(create ? 'Join Krikbuzz' : 'Welcome back', `
    <form class="auth" data-form="${create ? 'signup' : 'login'}" novalidate>
      <p>${create ? 'Make predictions and join the fan chat.' : 'Sign in to your Krikbuzz account.'}</p>
      ${create ? field('name', 'Display name', 'autocomplete="name" maxlength="40"') : ''}
      ${field('email', 'Email', 'type="email" autocomplete="email" autocapitalize="none" maxlength="254"')}
      ${field('password', 'Password', `type="password" autocomplete="${create ? 'new-password' : 'current-password'}"
        minlength="8" maxlength="256" placeholder="At least 8 characters"`)}
      <p class="error" role="alert"></p>
      <button class="primary" type="submit">${create ? 'Create account' : 'Sign in'}</button>
      <div class="auth-switch">${create ? 'Already have an account?' : 'New to Krikbuzz?'}
        <button type="button" data-action="${create ? 'login' : 'signup'}">${create ? 'Sign in' : 'Create account'}</button>
      </div>
    </form>`)
  modal.insertAdjacentHTML('afterbegin', `<div class="auth-brand"><img src="/k.svg" width="27" height="27" alt="">krikbuzz
    <img class="auth-helmet" src="/assets/helmet-india-160.webp" alt="" width="96" height="84"></div>`)
  $('#auth-email').value = email
  modal.querySelector('input').focus()
}

function validateAuth(input) {
  const value = input.value
  let error = ''
  if (input.name === 'name' && !value.trim()) error = 'Enter your display name.'
  if (input.name === 'email' && (!input.validity.valid || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)))
    error = 'Enter a valid email address.'
  if (input.name === 'password' && value.length < 8) error = 'Use at least 8 characters.'
  if (!error && !input.validity.valid) error = input.validationMessage
  input.setAttribute('aria-invalid', String(Boolean(error)))
  $('#' + input.id + '-error').textContent = error
  return !error
}
modal.addEventListener('focusout', e => {
  if (modal.open && e.target.matches('.auth input') && e.target.value) validateAuth(e.target)
})
modal.addEventListener('input', e => {
  if (!e.target.matches('.auth input')) return
  $('.error', e.target.form).textContent = ''
  if (e.target.getAttribute('aria-invalid') === 'true') validateAuth(e.target)
})
function authPending(form, pending) {
  const create = form.dataset.form === 'signup'
  form.setAttribute('aria-busy', String(pending))
  $('.auth-switch button', form).disabled = pending
  $('.primary', form).textContent = pending
    ? (create ? 'Creating account…' : 'Signing in…')
    : (create ? 'Create account' : 'Sign in')
  if (pending) $('.error', form).textContent = ''
}
function signed() {
  if (v.user) return true
  auth(false)
  return false
}
const profile = $('#profile')
const accountButton = $('#account')
function closeProfile(restore = false) {
  if (profile.inert) return
  profile.inert = true
  accountButton.setAttribute('aria-expanded', 'false')
  if (restore) accountButton.focus({ preventScroll: true })
}
function updateProfileStats() {
  const box = $('.profile-stats', profile)
  if (!box || profile.inert) return
  const standing = v.m?.leaderboard?.find(p => p.userId === v.user?.id)
  box.hidden = !standing
  if (!standing) return
  const stats = [['Rank', '#' + standing.rank], ['Points', standing.points], ['Correct', standing.exact]]
  const html = stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')
  if (box.innerHTML !== html) box.innerHTML = html
}
function accountModal() {
  if (!signed()) return
  if (!profile.inert) return closeProfile(true)
  $('#toast').textContent = ''
  profile.innerHTML = `<div class="profile-id">
    <span class="avatar" aria-hidden="true">${initials(v.user.name)}</span>
    <div><strong>${esc(v.user.name)}</strong><small>${esc(v.user.email)}</small></div></div>
    <dl class="profile-stats" hidden></dl>
    <div class="profile-actions">
      ${v.user.role === 'admin' ? `<button data-action="simulate">${icon('ball')}Simulate next ball</button>` : ''}
      <button data-action="logout">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
          <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m-1-8h12m-5-5 5 5-5 5"/></svg>
        Sign out</button>
      <small>${esc(v.user.role)}</small>
    </div>`
  profile.inert = false
  updateProfileStats()
  accountButton.setAttribute('aria-expanded', 'true')
  profile.querySelector('button').focus({ preventScroll: true })
}
function dismissProfile(e) {
  if (!profile.contains(e.target) && !accountButton.contains(e.target)) closeProfile()
}
document.addEventListener('pointerdown', dismissProfile)
document.addEventListener('focusin', dismissProfile)
profile.addEventListener('click', e => {
  if (e.target.closest('button')) closeProfile(true)
})
document.addEventListener('keydown', e => {
  if (profile.inert) return
  if (e.key === 'Escape') {
    e.stopImmediatePropagation()
    closeProfile(true)
  } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    const items = [...profile.querySelectorAll('button')]
    const delta = e.key === 'ArrowDown' ? 1 : -1
    items[(items.indexOf(document.activeElement) + delta + items.length) % items.length].focus()
  }
})
const mobileSheetQuery = matchMedia('(max-width: 900px)')
const isMobileSheet = () => mobileSheetQuery.matches
mobileSheetQuery.addEventListener('change', () => {
  if (v.replaySeq != null) renderReplay(false, false)
})
function renderReplay(restartAnim = true, focusHost = false, preserveAction = '') {
  const host = $('#replay-host'),
    shellEl = $('#main-shell')
  if (!host || !shellEl) return
  const r = v.replaySeq != null ? replayModel(v.m, v.replaySeq, v.replaySpeed) : null
  if (!r) return closeReplay(true)
  if (restartAnim) v.replayTick++
  const key = [r.d.seq, r.speed, v.replayTick, motion(), r.overDeliveries.length].join(':')
  host.hidden = false
  shellEl.classList.add('has-replay')
  liveIndicator()
  document.body.classList.add('is-replaying')
  const sheet = isMobileSheet()
  document.body.classList.toggle('sheet-open', sheet)
  host.setAttribute('aria-labelledby', 'replay-title')
  if (sheet) {
    host.setAttribute('role', 'dialog')
    host.setAttribute('aria-modal', 'true')
  } else {
    host.setAttribute('role', 'complementary')
    host.removeAttribute('aria-modal')
  }
  if (key !== lastReplayKey) {
    lastReplayKey = key
    host.innerHTML = renderReplayPanel(v, !motion())
    if (motion() && restartAnim) {
      requestAnimationFrame(() => host.querySelector('animateMotion')?.beginElement?.())
    }
  }
  if (preserveAction) {
    $('[data-action="' + preserveAction + '"]', host)?.focus({ preventScroll: true })
  } else if (focusHost) {
    ($('[data-action="replay-again"]', host) || host).focus({ preventScroll: true })
  }
}
function syncReplayFeedState(activeSeq) {
  for (const el of $$('.feed-item[data-seq]')) {
    const active = activeSeq != null && +el.dataset.seq === activeSeq
    el.setAttribute('aria-pressed', String(active))
    const copy = el.querySelector('.feed-copy')
    if (!copy) continue
    let tag = copy.querySelector('.replay-tag')
    if (active && !tag) {
      tag = document.createElement('em')
      tag.className = 'replay-tag'
      tag.textContent = 'Replaying'
      copy.querySelector('b')?.after(tag)
    } else if (!active && tag) {
      tag.remove()
    }
  }
}
function closeReplay(silent = false) {
  const host = $('#replay-host'),
    shellEl = $('#main-shell')
  v.replaySeq = null
  liveIndicator()
  lastReplayKey = ''
  if (host) {
    host.innerHTML = ''
    host.hidden = true
    host.removeAttribute('aria-modal')
    host.removeAttribute('aria-labelledby')
    host.setAttribute('role', 'complementary')
  }
  shellEl?.classList.remove('has-replay')
  document.body.classList.remove('sheet-open', 'is-replaying')
  syncReplayFeedState(null)
  if (!silent && replayTrigger?.isConnected) replayTrigger.focus({ preventScroll: true })
  replayTrigger = null
}
function replay(seq, trigger = null) {
  const d = v.m.deliveries.find((b) => b.seq === seq)
  if (!d) return toast('This delivery belongs to a previous round.')
  const insideHost = !!$('#replay-host')?.contains(trigger || document.activeElement)
  if (trigger && !$('#replay-host')?.contains(trigger)) replayTrigger = trigger
  const fromOutside = !insideHost
  v.replaySeq = seq
  renderReplay(true, fromOutside)
  if (trigger?.classList?.contains('r-chip'))
    $('#replay-host .r-chip[data-replay="' + seq + '"]')?.focus({ preventScroll: true })
  if (v.path === '/') syncReplayFeedState(seq)
}
function playerSheet(data) {
  dialog(
    data.playerName || 'Player',
    renderPlayerSheet(v.m, v.s, {
      id: data.playerId,
      name: data.playerName,
      teamCode: data.teamCode,
      teamIdx: data.teamIdx,
      role: data.role,
    }),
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
          (v.m.teams[d.innings - 1].code || v.m.teams[d.innings - 1].name) +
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
function sizeQuestion() {
  const field = $('.intel textarea')
  if (!field) return
  field.style.height = 'auto'
  field.style.height = field.scrollHeight + 'px'
}
container.addEventListener('input', e => {
  if (e.target.matches('.intel textarea')) sizeQuestion()
})
container.addEventListener('keydown', e => {
  if (e.target.matches('.intel textarea') && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    e.target.form.requestSubmit()
  }
})
window.visualViewport?.addEventListener('resize', () => {
  const panel = $('.intel')
  if (!panel) return
  panel.style.setProperty('--intel-height', window.visualViewport.height + 'px')
  sizeQuestion()
  if (document.activeElement === $('textarea', panel))
    $('.ask-form', panel).scrollIntoView({ block: 'nearest' })
})

async function ask(question, example = false) {
  if (!question.trim() || v.busy['/ask']) return
  const entry = { question, example },
    cycle = v.m.cycle
  v.questions.push(entry)
  v.busy['/ask'] = true
  v.drafts['/ask'] = ''
  if (v.path === '/ask' && $('#draft')) {
    $('#draft').value = ''
    sizeQuestion()
  }
  redraw(false, true)
  try {
    entry.reply = await api('/ask', { question, seq: last, cycle })
  } catch (e) {
    v.questions = v.questions.filter((x) => x !== entry)
    toast(e.message)
  } finally {
    v.busy['/ask'] = false
    if (v.path === '/ask') {
      redraw()
      const answer = $$('.intel-answer')[v.questions.indexOf(entry)]
      if (entry.reply && answer && motion()) answer.animate(
        [{ opacity: 0, transform: 'translateY(5px)' }, {}], { duration: 220, easing: 'ease-out' })
    }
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
  void ask(q, true)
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
    if (v.path === '/ask') {
      $('#draft').value = v.drafts['/ask'] = t.slice(0, 200)
      sizeQuestion()
    }
  }
  const resetVoice = () => {
    recognition = null
    const button = $('[data-action="voice"]')
    button?.classList.remove('listening')
    button?.setAttribute('aria-pressed', 'false')
    v.listening = false
  }
  sr.onerror = (e) => {
    if (e?.error === 'aborted') return
    if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed')
      toast('Microphone permission is denied. Type your question instead.')
    else if (e?.error === 'no-speech') toast('No speech detected. Try again or type your question.')
    else toast('Could not hear your question. Check microphone access.')
  }
  sr.onend = resetVoice
  try {
    sr.start()
  } catch {
    resetVoice()
    return toast('Voice input is unavailable. Type your question instead.')
  }
  recognition = sr
  v.listening = true
  const button = $('[data-action="voice"]')
  button?.classList.add('listening')
  button?.setAttribute('aria-pressed', 'true')
}
async function savePick(key) {
  if (!signed() || v.saving) return
  const p = pickState(v)
  if (p.saved) return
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
  if (data.action === 'reveal') {
    const password = $('#auth-password')
    const reveal = password.type === 'password'
    password.type = reveal ? 'text' : 'password'
    b.setAttribute('aria-pressed', String(reveal))
    b.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password')
    return
  }
  if (data.action === 'signup' || data.action === 'login') return auth(data.action === 'signup')
  if (!v.m) throw Error('Waiting for match data.')
  if (data.delivery) return showDelivery(b)
  if (data.replay) return replay(+data.replay, b)
  if (data.innings != null) {
    if (b.getAttribute('aria-pressed') === 'true') return
    v.innings = Number(data.innings)
    redraw()
    $('.book-tabs [data-innings="' + data.innings + '"]')?.focus({ preventScroll: true })
    return
  }
  if (data.range) {
    if (pickState(v).key !== data.target) return toast('The next over has changed.')
    v.choices[data.target] = data.range
    redraw()
    const tile = $('[data-range="' + data.range + '"]')
    tile?.focus({ preventScroll: true })
    if (motion() && tile?.matches('.pick-tile'))
      tile.querySelector('svg')?.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 220, easing: 'ease-out' })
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
  if (b.matches('.fan-new')) {
    const stream = $('.fan-window .stream')
    stream.scrollTo({ top: stream.scrollHeight, behavior: motion() ? 'smooth' : 'auto' })
    stream.focus({ preventScroll: true })
    return
  }
  if (data.insert) {
    const draft = $('#draft')
    if (draft.value.length - (draft.selectionEnd - draft.selectionStart) + data.insert.length <= draft.maxLength) {
      draft.setRangeText(data.insert, draft.selectionStart, draft.selectionEnd, 'end')
      v.drafts[v.path] = draft.value
    }
    emojiTray(false)
    draft.focus()
    return
  }
  if (data.like) {
    if (!signed() || pendingHearts.has(data.like)) return
    const cycle = v.m.cycle, user = v.user.id
    const liked = b.getAttribute('aria-pressed') !== 'true'
    pendingHearts.add(data.like)
    try {
      const o = await api('/like', { id: +data.like, cycle })
      if (cycle !== v.m.cycle || user !== v.user?.id) return
      const row = v.m.chat.find(m => m.id === o.id)
      if (row) Object.assign(row, { likes: o.likes, liked })
      if (v.path === '/chat') redraw()
    } catch (err) {
      fanFeedback(err.message)
    } finally {
      pendingHearts.delete(data.like)
    }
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
    case 'player':
      return playerSheet(data)
    case 'new-balls': {
      v.feedUntil = null
      if (v.reversed) v.shown = v.m.deliveries.length
      redraw()
      const rows = $$('.feed-item')
      const target = v.reversed ? rows[rows.length - 1] : rows[0]
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center', behavior: motion() ? 'smooth' : 'instant' })
      return
    }
    case 'filter':
      v.feedUntil = null
      v.filter = data.filter || 'all'
      v.shown = 12
      break
    case 'over-latest':
      scrollOverToLatest($('#strip .over-track'))
      return
    case 'replay-live':
      return closeReplay()
    case 'replay-prev': {
      const r = replayModel(v.m, v.replaySeq, v.replaySpeed)
      if (r?.prevSeq != null) {
        replay(r.prevSeq)
        $('[data-action="' + (replayModel(v.m, r.prevSeq, v.replaySpeed)?.prevSeq != null ? 'replay-prev' : 'replay-again') + '"]', $('#replay-host'))?.focus({ preventScroll: true })
      }
      return
    }
    case 'replay-next': {
      const r = replayModel(v.m, v.replaySeq, v.replaySpeed)
      if (r?.nextSeq != null) {
        replay(r.nextSeq)
        $('[data-action="' + (replayModel(v.m, r.nextSeq, v.replaySpeed)?.nextSeq != null ? 'replay-next' : 'replay-again') + '"]', $('#replay-host'))?.focus({ preventScroll: true })
      }
      return
    }
    case 'replay-again':
      return renderReplay(true, false, 'replay-again')
    case 'replay-speed':
      v.replaySpeed = Number(data.speed) || 1
      renderReplay(true, false)
      $('[data-action="replay-speed"][data-speed="' + v.replaySpeed + '"]', $('#replay-host'))?.focus({
        preventScroll: true,
      })
      return
    case 'more':
      v.shown += 18
      break
    case 'save':
      return savePick(data.target)
    case 'voice':
      return voice()
    case 'emoji':
      emojiTray($('#fan-emoji').hidden)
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
document.addEventListener('change', e => {
  if (!e.target.matches('.feed-sort select')) return
  v.reversed = e.target.value === 'oldest'
  v.feedUntil = null
  redraw()
  $('.feed-sort select')?.focus({ preventScroll: true })
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'draft') v.drafts[v.path] = e.target.value
  if (e.target.id === 'search') results(e.target.value)
  if (e.target.dataset.action === 'replay-scrub') {
    const r = v.replaySeq != null ? replayModel(v.m, v.replaySeq, v.replaySpeed) : null
    const picked = r?.overDeliveries[Number(e.target.value)]
    if (picked) {
      v.replaySeq = picked.seq
      renderReplay(true, false, 'replay-scrub')
    }
  }
})
document.addEventListener('keydown', (e) => {
  if (modal.open && e.key === 'Tab') {
    const focusables = [
      ...$$('button:not([disabled]), input:not([disabled]), a[href], select:not([disabled]), [tabindex]:not([tabindex="-1"])', modal),
    ].filter((el) => el.offsetParent !== null)
    if (focusables.length) {
      const idx = focusables.indexOf(document.activeElement)
      e.preventDefault()
      if (e.shiftKey) focusables[(idx <= 0 ? focusables.length : idx) - 1].focus()
      else focusables[idx < 0 || idx === focusables.length - 1 ? 0 : idx + 1].focus()
    }
    return
  }
  if (v.replaySeq == null || modal.open) return
  const host = $('#replay-host')
  if (!host || host.hidden) return
  if (e.key === 'Escape') {
    e.preventDefault()
    return closeReplay()
  }
  if (isMobileSheet() && e.key === 'Tab') {
    const focusables = [...$$('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])', host)].filter(
      (el) => el.offsetParent !== null,
    )
    if (focusables.length) {
      const idx = focusables.indexOf(document.activeElement)
      e.preventDefault()
      if (e.shiftKey) focusables[(idx <= 0 ? focusables.length : idx) - 1].focus()
      else focusables[idx < 0 || idx === focusables.length - 1 ? 0 : idx + 1].focus()
      return
    }
  }
  if (e.target.matches('input:not([type="range"]), textarea, select')) return
  const r = replayModel(v.m, v.replaySeq, v.replaySpeed)
  if (!r) return
  if (e.key === 'ArrowLeft' && !e.target.matches('[data-action="replay-scrub"]')) {
    e.preventDefault()
    if (r.prevSeq != null) replay(r.prevSeq)
  } else if (e.key === 'ArrowRight' && !e.target.matches('[data-action="replay-scrub"]')) {
    e.preventDefault()
    if (r.nextSeq != null) replay(r.nextSeq)
  } else if (e.code === 'Space' && (!e.target.matches('button') || host.contains(e.target) && e.target.dataset.action === 'replay-again')) {
    if (e.target.matches('button')) return
    e.preventDefault()
    renderReplay(true, false)
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && $('#moment')) {
    clearTimeout(momentTimer)
    $('#moment').innerHTML = ''
  }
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
  if (f.matches('.auth')) {
    const invalid = [...$$('input', f)].filter(input => !validateAuth(input))
    if (invalid.length) return invalid[0].focus()
    authPending(f, true)
  }
  btn.disabled = true
  try {
    if (kind === 'chat') {
      const cycle = v.m.cycle
      v.busy[current] = true
      const text = $('#draft').value
      fanFeedback('')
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
      toast((kind === 'signup' ? 'Account created. Welcome, ' : 'Signed in as ') + v.user.name)
      await sync()
    }
  } catch (err) {
    if (kind === 'chat' && v.path === current) fanFeedback(err.message)
    else if (f.querySelector('.error')) f.querySelector('.error').textContent = err.message
    else toast(err.message)
  } finally {
    if (f.matches('.auth')) authPending(f, false)
    btn.disabled = false
    v.busy[current] = false
  }
})
shell()
loadScore()
connect()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})

for (const img of $$('.helmet picture img')) {
  const pic = img.parentElement
  const done = () => {
    if (img.naturalWidth > 0) pic?.classList.add('loaded')
  }
  const fallback = () => {
    if (img.dataset.fallback) return
    img.dataset.fallback = '1'
    for (const s of $$('source[type="image/avif"]', pic)) s.remove()
  }
  if (img.complete) {
    if (img.naturalWidth > 0) done()
    else fallback()
  } else {
    img.addEventListener('load', done, { once: true })
    img.addEventListener('error', fallback, { once: true })
  }
}
