import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import {
  esc,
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
  PlayerJersey,
  jerseyMark,
  batterRecentBalls,
  bowlerOverStats,
  feedMeta,
} from '../public/views.js'
import { labJerseys } from '../dev/lab-jerseys.js'
import { canonicalPlayerId, playerInitials, pickNumberColor, contrastRatio } from '../public/icons.js'
import { getMatch, partnership } from '../public/score.mjs'
import { start } from '../server/index.mjs'
import match from '../src/match.json' with { type: 'json' }
import record from './fixtures/1415755.json' with { type: 'json' }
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
    for (const mobile of [true, false]) {
      assert.equal(nav(mobile).includes('href="' + p + '"'), mobile || p !== '/ask')
    }
    if (p === '/ask') assert.match(file('index.html'), /href="\/ask" class="ask-link"/)
    assert.equal(await (await get(p)).text(), file('index.html'))
  }
  assert.equal(await (await get('/lab/jerseys')).text(), file('index.html'))
  assert.equal((await get('/lab/avatars')).status, 404)
  const m = await (await get('/api/matches/demo')).json()
  const v = { m, s: getMatch(m), shown: 12, choices: {}, drafts: {}, busy: {}, questions: [] }
  assert.equal(hero(v.s).score, '156/4')
  assert.equal(hero(v.s).chase, 'India need 26 off 15')
  assert.match(strip(v.s, v.m), /is-striker[\s\S]*?D\. Rao/)
  assert.match(strip(v.s, v.m), /On strike/)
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
    file('sw.js').matchAll(/['"](\/[a-z0-9._/-]+\.(?:js|mjs|css|webp|avif|png|woff2|ttf|svg|webmanifest))['"]/gi),
    (v) => v[1],
  )
  assert.ok(urls.includes('/assets/helmets.webp'))
  assert.ok(urls.includes('/jersey.js'))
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
  const stripHtml = strip(sLive, liveM)
  assert.match(stripHtml, /class="strip-row"/)
  assert.match(stripHtml, /svg[^>]*class="player-jersey[^"]*row-jersey"/)
  assert.match(stripHtml, /width="64" height="64"/)
  assert.match(stripHtml, /SR 165\.85/)
  assert.match(stripHtml, /SR 161\.54/)
  assert.match(stripHtml, /ECON 9\.71/)
  assert.doesNotMatch(stripHtml, /Jersey for [^"]+, number/)
  assert.match(stripHtml, /On strike/)
  assert.match(stripHtml, /J\. Hart/)
  assert.match(stripHtml, /1\/34/)
  assert.match(stripHtml, /\(3\.3\)/)
  assert.match(stripHtml, /over-track" role="list"/)
  assert.match(stripHtml, /Over 18/)
  assert.match(stripHtml, /over-chip [^"]*is-current" aria-current="true"/)
  assert.match(stripHtml, /class="over-latest"/)
  assert.match(stripHtml, /id="over-live"/)
  assert.match(stripHtml, /Partnership/)
  assert.match(stripHtml, /Last wicket/)
  assert.doesNotMatch(stripHtml, /Dots <b>|Econ |Last 3/)
  assert.ok(sLive.active.groups.every((g) => stripHtml.includes('Over ' + g.number)))

  const recentRao = batterRecentBalls(sLive.active.groups.flatMap((g) => g.deliveries), 'D. Rao')
  assert.ok(recentRao.length > 0 && recentRao.length <= 3)
  assert.ok(recentRao.every((d) => d.batter === 'D. Rao' && !d.extras?.wide))
  const hartOver = bowlerOverStats(sLive.active.current, 'J. Hart')
  assert.ok(hartOver.balls > 0)

  const indJersey = PlayerJersey({ id: 'ind:d-rao', player: 'D. Rao', team: 'IND', size: 56 })
  const indJersey2 = PlayerJersey({ id: 'ind:d-rao', player: 'D. Rao', team: 'IND', size: 56 })
  assert.equal(indJersey, indJersey2)
  assert.match(indJersey, /viewBox="0 0 58 58"/)
  assert.match(indJersey, /width="56" height="56"/)
  assert.match(indJersey, /--kit-primary:#1D4FD8;--kit-secondary:#FF9933;--kit-number:#FFFFFF/)
  assert.match(indJersey, /x="29" y="38" text-anchor="middle"[^>]*font-weight="800" font-size="16"/)
  assert.match(indJersey, /aria-label="Jersey for D\. Rao, India, number \d+"/)
  assert.doesNotMatch(indJersey, /<img\b|<\?xml|Capa_1/)

  const ausJersey = PlayerJersey({ id: 'aus:j-hart', player: 'J. Hart', team: 'AUS', size: 96 })
  assert.match(ausJersey, /--kit-primary:#F0C419;--kit-secondary:#2E7D32;--kit-number:#1B3A12/)
  assert.match(ausJersey, /aria-label="Jersey for J\. Hart, Australia, number \d+"/)

  const threeDigit = PlayerJersey({ player: 'Subramanian Venkataramanan', team: 'IND', number: 148, fictional: true, size: 160 })
  assert.match(threeDigit, /font-size="12"[^>]*>148<\/text>/)
  assert.match(threeDigit, /aria-label="Jersey for Subramanian Venkataramanan, India, number 148"/)

  const replayJersey = PlayerJersey({ player: 'RG Sharma', team: 'IND', size: 96 })
  assert.match(replayJersey, /font-size="16"[^>]*>RS<\/text>/)
  assert.match(replayJersey, /aria-label="Jersey for RG Sharma, India, initials RS"/)
  assert.doesNotMatch(replayJersey, /number \d+/)

  assert.equal(pickNumberColor('#F0C419', '#FFFFFF'), '#081731')
  assert.ok(contrastRatio('#F0C419', '#1B3A12') >= 4.5)
  assert.ok(contrastRatio('#1D4FD8', '#FFFFFF') >= 4.5)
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
  assert.match(sheetHtml, /<table class="player-sheet-table">/)
  assert.match(sheetHtml, /player-over-chart/)
  assert.match(sheetHtml, /Figures computed strictly from recorded deliveries in this match\./)
  assert.match(sheetHtml, /3\.3/)
  assert.match(sheetHtml, /9\.71/)

  const htmlIndex = file('index.html')
  assert.match(htmlIndex, /type="image\/avif"/)
  assert.match(htmlIndex, /\.webp 400w/)
  assert.match(htmlIndex, /srcset="/)
  assert.match(htmlIndex, /width="991"\s+height="793"/)
  assert.match(htmlIndex, /<img src="\/k\.svg" alt="" width="34" height="34"/)
  assert.match(htmlIndex, /<nav id="desktop" aria-label="Main">/)
  assert.doesNotMatch(htmlIndex, /site-footer|<footer|Match replay dataset|Cricsheet|Ashley Seo|DiceBear|SVG Repo|\/lab\//i)
  const creditsDoc = readFileSync(new URL('../docs/credits.md', import.meta.url), 'utf8')
  const readmeDoc = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  assert.match(creditsDoc, /Cricsheet[\s\S]*opendatacommons\.org\/licenses\/by\/1-0\//i)
  assert.match(readmeDoc, /Cricsheet[\s\S]*opendatacommons\.org\/licenses\/by\/1-0\//i)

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
  assert.match(scHtml, /width="56" height="56"/)
  assert.doesNotMatch(scHtml, /win probability|through cover|long-on/i)

  const labHtml = labJerseys(baseState, { PlayerJersey, canonicalPlayerId, jerseyMark, esc })
  assert.match(labHtml, /Light theme/)
  assert.match(labHtml, /Dark theme/)
  assert.match(labHtml, /Subramanian Venkataramanan/)
  assert.match(labHtml, /#148/)
  assert.match(labHtml, /width="56" height="56"/)
  assert.match(labHtml, /width="96" height="96"/)
  assert.match(labHtml, /width="160" height="160"/)
  const labIds = [...labHtml.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
  assert.equal(new Set(labIds).size, labIds.length, 'No clashing SVG IDs in /lab/jerseys')
  const labPlayers = [...labHtml.matchAll(/data-jersey-card="([^"]+)"/g)].map((m) => m[1])
  assert.ok(new Set(labPlayers).size >= 24, `expected 24+ unique players in /lab/jerseys`)
  assert.doesNotMatch(labHtml, /<img\b|dicebear/i)

  const indNums = [...labHtml.matchAll(/<span>IND · #(\d+)<\/span>/g)].map((m) => m[1])
  const ausNums = [...labHtml.matchAll(/<span>AUS · #(\d+)<\/span>/g)].map((m) => m[1])
  assert.equal(new Set(indNums).size, 13, 'All 12 IND squad + #148 have unique numbers')
  assert.equal(new Set(ausNums).size, 13, 'All 12 AUS squad + #204 have unique numbers')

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

test('Team names and chase states are derived cleanly across demo, 2024 replay, innings break, chase finish, and tie', () => {
  const extraKeys = { wides: 'wide', noballs: 'noBall', byes: 'bye', legbyes: 'legBye' }
  const deliveries2024 = []
  let seq = 0
  const totals = [0, 0]
  const wkts = [0, 0]
  const legals = [0, 0]
  for (const [i, innings] of record.innings.entries()) {
    const inn = i + 1
    for (const over of innings.overs) {
      for (const b of over.deliveries) {
        seq++
        const extras = {}
        for (const [k, v] of Object.entries(b.extras ?? {})) extras[extraKeys[k]] = v
        totals[i] += b.runs.total
        wkts[i] += b.wickets?.length ?? 0
        if (!b.extras?.wides && !b.extras?.noballs) legals[i]++
        deliveries2024.push({
          seq,
          innings: inn,
          over: over.over + 1,
          batter: b.batter,
          bowler: b.bowler,
          nonStriker: b.non_striker,
          bat: b.runs.batter,
          extras,
          total: totals[i],
          wickets: wkts[i],
          label: `${over.over}.${((legals[i] - 1) % 6) + 1}`,
          overs: `${Math.floor(legals[i] / 6)}.${legals[i] % 6}`,
          wicket: b.wickets?.[0] ? { player: b.wickets[0].player_out, kind: b.wickets[0].kind } : null,
          commentary: `${b.bowler} to ${b.batter}.`,
        })
      }
    }
  }
  const replayM = {
    id: 'wc2024',
    overs: 20,
    start: 1,
    teams: record.innings.map((i) => ({ name: i.team })),
    deliveries: deliveries2024,
    cycle: 1,
    counts: [0, 0],
    chat: [],
    predictions: [],
    leaderboard: [],
    summaries: [],
  }
  const inn1Count = deliveries2024.filter((d) => d.innings === 1).length

  // 1st innings active on both fixtures
  const demo1 = hero(getMatch(match, 10))
  assert.equal(demo1.innings, '1st innings')
  assert.equal(demo1.chase, 'Australia batting')
  const wc1 = hero(getMatch(replayM, 10))
  assert.equal(wc1.innings, '1st innings')
  assert.equal(wc1.chase, 'India batting')

  // Exact innings break (after 1st innings ends, before ball 1 of 2nd innings)
  const demoBreak = hero(getMatch(match, match.deliveries.filter((d) => d.innings === 1).length))
  assert.equal(demoBreak.innings, '2nd innings')
  assert.equal(demoBreak.chase, 'India need 182 off 120')
  const wcBreak = hero(getMatch(replayM, inn1Count))
  assert.equal(wcBreak.innings, '2nd innings')
  assert.equal(wcBreak.chase, 'South Africa need 177 off 120')

  // Mid-chase 2024 boundary renders chasing team name ("South Africa need X more"), never hardcoded India
  const saFourSeq = deliveries2024.find((d) => d.innings === 2 && d.bat === 4).seq
  const wcMid = { ...replayM, deliveries: deliveries2024.slice(0, saFourSeq) }
  const wcOverview = view({
    path: '/',
    m: wcMid,
    s: getMatch(wcMid),
    shown: 20,
    choices: {},
    drafts: {},
    busy: {},
    questions: [],
    serverOffsetMs: 0,
  })
  assert.match(wcOverview, /South Africa need \d+ more\./)
  assert.doesNotMatch(wcOverview, /India need \d+/)

  // Chase finished on both fixtures
  const demoDone = hero(getMatch(match))
  assert.equal(demoDone.innings, 'Result')
  assert.equal(demoDone.chase, 'Australia won by 2 runs')
  const wcDone = hero(getMatch(replayM))
  assert.equal(wcDone.innings, 'Result')
  assert.equal(wcDone.chase, 'India won by 7 runs')

  // Constructed tie scenario with custom team names
  const tieMatch = {
    id: 'tie-test',
    overs: 1,
    teams: [{ name: 'Team Alpha', code: 'ALP' }, { name: 'Team Beta', code: 'BET' }],
    deliveries: [
      ...Array.from({ length: 6 }, (_, i) => ({
        seq: i + 1,
        innings: 1,
        over: 1,
        batter: 'A1',
        nonStriker: 'A2',
        bowler: 'B1',
        bat: i === 0 ? 4 : 0,
        extras: {},
        total: 4,
        label: `0.${i + 1}`,
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        seq: i + 7,
        innings: 2,
        over: 1,
        batter: 'B2',
        nonStriker: 'B3',
        bowler: 'A3',
        bat: i === 0 ? 4 : 0,
        extras: {},
        total: 4,
        label: `0.${i + 1}`,
      })),
    ],
  }
  const tieHero = hero(getMatch(tieMatch))
  assert.equal(tieHero.innings, 'Result')
  assert.equal(tieHero.chase, 'Match tied')
})
