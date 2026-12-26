import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import {
  pages,
  view,
  nav,
  hero,
  strip,
  next,
  pickState,
  ballMoment,
  renderMomentBanner,
  shotSector,
  replayModel,
  renderReplayPanel,
  renderPlayerSheet,
  PlayerAvatar,
  feedMeta,
} from '../public/views.js'
import { canonicalPlayerId, playerInitials } from '../public/icons.js'
import { getMatch, partnership } from '../public/score.mjs'
import { start } from '../server/index.mjs'
import match from '../src/match.json' with { type: 'json' }
const file = (n) => readFileSync(new URL('../public/' + n, import.meta.url), 'utf8')
const css = file('styles.css')
function luminance(color) {
  const channels = color
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255)
  const [r, g, b] = channels.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}
test('Key text on white, icy blue and hero backgrounds meets AA contrast', () => {
  const color = (name) => css.match(new RegExp('--' + name + ':\\s*(#[0-9a-f]{6})'))[1]
  for (const bg of ['#ffffff', color('pale'), '#d7e9fa']) {
    for (const fg of ['ink', 'text', 'sub', 'blue']) {
      assert.ok((luminance(bg) + 0.05) / (luminance(color(fg)) + 0.05) >= 4.5, fg + ' on ' + bg)
    }
  }
  assert.ok(1.05 / (luminance(color('hi')) + 0.05) >= 4.5)
})
test('Motion can be disabled and the six arc completes within 1.2 seconds', () => {
  const motion = [...css.matchAll(/animation:\s*(draw|fly)\s+([.\d]+)s/g)]
  assert.equal(motion.length, 2)
  assert.ok(motion.every((m) => +m[2] <= 1.2))
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*animation:\s*none/)
  assert.match(file('app.js'), /prefers-reduced-motion/)
  assert.match(file('index.html'), /class="arc"/)
})
test('All six page routes and offline assets are locally served', async (t) => {
  const app = await start({
    port: 0,
    host: '127.0.0.1',
    ai: 'off',
    interval: 60000,
    path: ':memory:',
    seedFans: true,
    redis: '',
  })
  t.after(() => app.close())
  const get = (p) => fetch('http://127.0.0.1:' + app.port + p)
  assert.equal(pages.length, 6)
  for (const p of pages) {
    assert.ok(nav(true).includes('href="' + p + '"'))
    assert.equal(await (await get(p)).text(), file('index.html'))
  }
  assert.equal(await (await get('/lab/avatars')).text(), file('index.html'))
  const m = await (await get('/api/matches/demo')).json()
  const v = { m, s: getMatch(m), shown: 12, choices: {}, drafts: {}, busy: {}, questions: [] }
  assert.equal(hero(v.s).score, '156/4')
  assert.equal(hero(v.s).chase, 'India need 26 off 15')
  assert.match(strip(v.s), /D\. Rao\*/)
  for (const [i, path] of pages.entries()) {
    const html = view({ ...v, path })
    assert.ok(
      html.includes(
        ['Ball by ball', 'Fall of wickets', 'Predict over 19', 'Leaderboard', 'Fan chat', 'Ask the match'][i],
      ),
    )
    assert.doesNotMatch(html, /undefined|\bNaN\b|\[object Object\]/)
  }
  const urls = Array.from(
    file('sw.js').matchAll(/['"](\/[a-z0-9._/-]+\.(?:js|mjs|css|webp|avif|png|ttf|svg|webmanifest))['"]/gi),
    (v) => v[1],
  )
  assert.ok(urls.includes('/assets/helmets.webp'))
  assert.ok(urls.length >= 13)
  for (const u of urls) {
    assert.ok(existsSync('public' + u), u)
    const resp = await get(u)
    assert.ok(resp.ok, u)
    await resp.arrayBuffer()
  }
})
test('Scorecard, picks and ranks use the selected innings and actual over', () => {
  const s = getMatch(match, 230)
  assert.deepEqual(next(s), { innings: 2, over: 19 })
  const m = { ...match, cycle: 1, predictions: [{ innings: 2, over: 19, bucket: '11+' }], summaries: [] }
  assert.equal(pickState({ s, m, choices: {} }).choice, '11+')
  const page = view({ path: '/scorecard', s, m })
  assert.match(page, /D\. Rao\*/)
  assert.match(page, /108\/4/)
  assert.match(page, /165\.85/)
  assert.doesNotMatch(view({ path: '/scorecard', s, m, innings: 0 }), /D\. Rao\*/)
  assert.equal(next(getMatch(match)), null)
  const total = match.deliveries.filter((d) => d.innings === 1).length
  assert.deepEqual(next(getMatch(match, total)), { innings: 2, over: 1 })
})
test('Fan names, chat and drafts are escaped in dynamic HTML', () => {
  const malicious = '"><img src=x onerror=alert(1)>'
  const m = {
    ...match,
    cycle: 1,
    counts: [0, 0],
    chat: [{ name: malicious, text: malicious, likes: 0, ts: 0, seq: 1, id: 3 }],
    predictions: [],
  }
  const html = view({
    path: '/chat',
    s: getMatch(m),
    m,
    drafts: { '/chat': malicious },
    choices: {},
    busy: {},
  })
  assert.doesNotMatch(html, /<img src=x/)
  assert.match(html, /&lt;img src=x/)
})
test('The six views handle a fresh innings and an empty room', () => {
  for (const n of [1, match.deliveries.filter((d) => d.innings === 1).length, match.deliveries.length]) {
    const m = {
      ...match,
      deliveries: match.deliveries
        .slice(0, n)
        .map((d) => ({ ...d, label: '1.0', commentary: 'One run.', total: 1 })),
      cycle: 1,
      counts: [0, 0],
      chat: [],
      predictions: [],
      leaderboard: [],
      summaries: [],
    }
    for (const path of pages) {
      const html = view({
        path,
        s: getMatch(m),
        m,
        drafts: {},
        choices: {},
        busy: {},
        questions: [],
        shown: 10,
      })
      assert.doesNotMatch(html, /undefined|\bNaN\b|\[object Object\]/)
    }
  }
})

test('The moving ball follows the same curve as the six trail and starts only on demand', () => {
  const html = file('index.html')
  const line = html.match(/<path d="([^"]+)" pathLength="1"/)?.[1]
  assert.ok(line)
  assert.equal(html.match(/<animateMotion\s+path="([^"]+)"/)?.[1], line)
  assert.match(html, /begin="indefinite"/)
  assert.match(html, /dur="0.86s"/)
  assert.match(file('app.js'), /beginElement/)
})

test('Ball moment banner covers 4, 6, W, wide, no-ball only without invented distances', () => {
  const sample = (ov) => ({
    seq: 201,
    innings: 2,
    label: '16.4',
    batter: 'D. Rao',
    nonStriker: 'P. Hill',
    bowler: 'J. Hart',
    bat: 0,
    ...ov,
  })
  assert.equal(ballMoment(sample({ bat: 0 })), null)
  assert.equal(ballMoment(sample({ bat: 1 })), null)
  assert.equal(ballMoment(sample({ bat: 0, extras: { bye: 1 } })), null)
  assert.equal(ballMoment(sample({ bat: 4 }))?.kind, 'four')
  const six = sample({ bat: 6 })
  assert.equal(ballMoment(six)?.arc, true)
  const sixHtml = renderMomentBanner(six)
  assert.match(sixHtml, /moment-arc/)
  assert.doesNotMatch(sixHtml, /\b\d+\s*(m|metres|meters|yd|yards)\b/i)
  assert.equal(ballMoment(sample({ wicket: { player: 'D. Rao', kind: 'Bowled' } }))?.kind, 'wicket')
  assert.equal(ballMoment(sample({ extras: { wide: 1 } }))?.kind, 'wide')
  assert.equal(ballMoment(sample({ extras: { noBall: 1 } }))?.kind, 'noball')

  const bannerDur = [...css.matchAll(/animation:\s*(moment-pop|moment-ball-loft)\s+([.\d]+)s/g)]
  assert.ok(bannerDur.length >= 2)
  assert.ok(bannerDur.every((m) => +m[2] <= 1.2))
})

test('Feed renders over summaries, filters, wicket card, strip bowler, between-match countdown & scorecard extras', () => {
  const endOver = feedMeta(match)
  assert.equal(endOver.get(6), 'End of over 1: 7 runs, Australia 7/0')

  const liveM = {
    ...match,
    deliveries: match.deliveries.slice(0, match.start),
    cycle: 1,
    counts: [0, 0],
    chat: [],
    predictions: [],
    leaderboard: [],
    summaries: [],
  }
  const sLive = getMatch(liveM)
  const stripHtml = strip(sLive)
  assert.match(stripHtml, /svg[^>]*class="player-avatar"/)
  assert.match(stripHtml, /role-badge bat/)
  assert.match(stripHtml, /role-badge ball/)
  assert.match(stripHtml, /J\. Hart/)
  assert.match(stripHtml, /1–34/)
  assert.match(stripHtml, /3\.3–0–34–1/)
  assert.match(stripHtml, /P’ship:/)
  assert.match(stripHtml, /Last Wkt:/)
  assert.match(stripHtml, /Last ball/)

  const indAvatar = PlayerAvatar({ id: 'ind:d-rao', player: 'D. Rao', team: 'IND', role: 'batter', size: 56 })
  const indAvatar2 = PlayerAvatar({ id: 'ind:d-rao', player: 'D. Rao', team: 'IND', role: 'batter', size: 56 })
  assert.equal(indAvatar, indAvatar2)
  assert.match(indAvatar, /src="\/avatars\/ind-d-rao\.svg"/)
  assert.match(indAvatar, /width="56" height="56"/)
  assert.match(indAvatar, /alt="Avatar for D\. Rao, India"/)
  const replayAvatar = PlayerAvatar({ player: 'RG Sharma', team: 'IND', size: 96 })
  assert.match(replayAvatar, /src="\/avatars\/ind-rg-sharma\.svg"/)
  assert.match(replayAvatar, /width="96" height="96"/)
  const unseenAvatar = PlayerAvatar({ player: 'Z. Tester', team: 'SA', size: 160 })
  assert.match(unseenAvatar, /src="data:image\/svg\+xml/)
  assert.match(unseenAvatar, /alt="Avatar for Z\. Tester, South Africa"/)
  const generatedSvg = file('avatars/ind-d-rao.svg')
  assert.match(generatedSvg, /<svg[^>]+viewBox="0 0 160 160"/)
  assert.match(generatedSvg, /<title>Avatar for D\. Rao, India<\/title>/)
  assert.doesNotMatch(generatedSvg, /<image\b|api\.dicebear\.com/)
  assert.equal(playerInitials('D. Rao'), 'DR')
  assert.equal(canonicalPlayerId('D. Rao', 'IND'), 'ind:d-rao')

  const sheetHtml = renderPlayerSheet(liveM, sLive, {
    id: 'aus:j-hart',
    name: 'J. Hart',
    teamCode: 'AUS',
    teamIdx: 0,
    role: 'bowler',
  })
  assert.match(sheetHtml, /width="160" height="160"/)
  assert.match(sheetHtml, /3\.3/)
  assert.match(sheetHtml, /9\.71/)

  const htmlIndex = file('index.html')
  assert.match(htmlIndex, /type="image\/avif"/)
  assert.match(htmlIndex, /\.webp 400w/)
  assert.match(htmlIndex, /srcset="/)
  assert.match(htmlIndex, /width="991"\s+height="793"/)
  assert.match(htmlIndex, /<img src="\/k\.svg" alt="" width="39" height="38"/)
  assert.match(htmlIndex, /Ashley Seo/)
  assert.match(htmlIndex, /CC BY 4\.0/)

  const baseState = {
    m: liveM,
    s: sLive,
    shown: 245,
    reversed: false,
    choices: {},
    drafts: {},
    busy: {},
    questions: [],
    serverOffsetMs: 0,
  }
  const allHtml = view({ ...baseState, path: '/', filter: 'all' })
  assert.match(allHtml, /End of over 17:/)
  assert.match(allHtml, /wicket-card/)
  assert.match(allHtml, /All<\/button>/)
  assert.match(allHtml, /Boundaries<\/button>/)
  assert.match(allHtml, /Wickets<\/button>/)

  const bndHtml = view({ ...baseState, path: '/', filter: 'boundaries' })
  assert.match(bndHtml, /feed-item/)
  assert.doesNotMatch(bndHtml, /over-summary/)
  const wktHtml = view({ ...baseState, path: '/', filter: 'wickets' })
  assert.match(wktHtml, /wicket-card/)

  const scHtml = view({ ...baseState, path: '/scorecard' })
  assert.match(scHtml, /Current partnership/)
  assert.match(scHtml, /48 \(24b\)/)
  assert.match(scHtml, /Last wicket/)
  assert.match(scHtml, /sc-player-btn/)
  assert.match(scHtml, /width="36" height="36"/)
  assert.doesNotMatch(scHtml, /win probability|through cover|long-on/i)

  const labHtml = view({ ...baseState, path: '/lab/avatars' })
  assert.match(labHtml, /Light theme/)
  assert.match(labHtml, /Dark theme/)
  assert.match(labHtml, /Big Smile vs Big Ears/)
  assert.match(labHtml, /data-compare-style="big-smile"/)
  assert.match(labHtml, /data-compare-style="big-ears"/)
  assert.match(labHtml, /width="56" height="56"/)
  assert.match(labHtml, /width="96" height="96"/)
  assert.match(labHtml, /width="160" height="160"/)
  const labLabels = [...labHtml.matchAll(/alt="(Avatar for [^"]+)"/g)].map((m) => m[1])
  assert.ok(new Set(labLabels).size === 24, `expected 24 unique players in /lab/avatars, got ${new Set(labLabels).size}`)
  assert.doesNotMatch(labHtml, /<image\b|api\.dicebear\.com/)

  const doneM = { ...match, cycle: 1, counts: [0, 0], chat: [], predictions: [], leaderboard: [], summaries: [] }
  const doneHtml = view({
    path: '/',
    m: doneM,
    s: getMatch(doneM),
    shown: 12,
    choices: {},
    drafts: {},
    busy: {},
    questions: [],
    serverOffsetMs: 0,
  })
  assert.match(doneHtml, /Australia won by 2 runs/)
  assert.match(doneHtml, /Next match starting/)
  assert.match(doneHtml, /Predictions closed/)
})

test('Shot-to-sector mapping handles all fixture labels and no-label fallback honestly', () => {
  const uniqueShots = [...new Set(match.deliveries.map((d) => d.shot).filter(Boolean))]
  assert.deepEqual(uniqueShots.sort(), ['back to Hart', 'over long-on', 'through cover'])
  assert.equal(shotSector('through cover')?.id, 'cover')
  assert.equal(shotSector('back to Hart')?.id, 'straight')
  assert.equal(shotSector('over long-on')?.id, 'long-on')
  assert.equal(shotSector(undefined), null)
  assert.equal(shotSector(''), null)

  const seqWithShot = match.deliveries.find((d) => d.shot === 'over long-on').seq
  const seqWithoutShot = match.deliveries.find((d) => !d.shot && d.wicket).seq
  for (const speed of [0.5, 1, 2]) {
    const r = replayModel(match, seqWithShot, speed)
    assert.ok(r.durSec <= 1.5, 'durSec <= 1.5 at ' + speed + 'x')
  }
  const panelShot = renderReplayPanel({ m: match, replaySeq: seqWithShot, replaySpeed: 1, replayTick: 1 }, false)
  assert.match(panelShot, /Animated replay, not tracking data/)
  assert.match(panelShot, /Sector: Long-on/)
  assert.match(panelShot, /is-dir/)
  assert.match(panelShot, /animateMotion/)
  assert.doesNotMatch(panelShot, /\b\d+\s*(m|metres|meters|km\/h|mph)\b/i)

  const r17 = replayModel(match, match.start, 1)
  assert.match(r17.headline, /^17\.3 J\. Hart to D\. Rao/)
  const neutralPanel = renderReplayPanel({ m: match, replaySeq: seqWithoutShot, replaySpeed: 0.5, replayTick: 2 }, false)
  assert.match(neutralPanel, /Neutral animation \(no shot sector stored\)/)
  assert.match(neutralPanel, /is-neutral/)
  assert.doesNotMatch(neutralPanel, /is-dir/)

  const reducedPanel = renderReplayPanel({ m: match, replaySeq: seqWithShot, replaySpeed: 1, replayTick: 3 }, true)
  assert.match(reducedPanel, /Still frame \(reduced motion\)/)
  assert.doesNotMatch(reducedPanel, /animateMotion/)
})
