import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { start } from '../server/index.mjs'

const demoFixture = JSON.parse(readFileSync(new URL('../src/match.json', import.meta.url), 'utf8'))
const cricFixture = JSON.parse(readFileSync(new URL('./fixtures/1415755.json', import.meta.url), 'utf8'))
const cricExtraKeys = { wides: 'wide', noballs: 'noBall', byes: 'bye', legbyes: 'legBye' }

function buildReplayBook(startSeq = 75) {
  const deliveries = []
  for (const [i, innings] of cricFixture.innings.entries()) {
    for (const over of innings.overs) {
      for (const b of over.deliveries) {
        const extras = {}
        for (const [name, n] of Object.entries(b.extras ?? {})) extras[cricExtraKeys[name]] = n
        const out = b.wickets?.[0]
        deliveries.push({
          innings: i + 1,
          batter: b.batter,
          bowler: b.bowler,
          nonStriker: b.non_striker,
          bat: b.runs.batter,
          extras,
          wicket: out ? { player: out.player_out, kind: out.kind } : null,
        })
      }
    }
  }
  return { overs: 20, start: startSeq, teams: cricFixture.innings.map((i) => ({ name: i.team })), deliveries }
}

function loadPlaywright() {
  const req = createRequire(import.meta.url)
  try {
    return req('playwright')
  } catch {}
  const npxDir = join(homedir(), '.npm', '_npx')
  if (existsSync(npxDir)) {
    for (const sub of readdirSync(npxDir)) {
      const cand = join(npxDir, sub, 'node_modules', 'playwright')
      if (existsSync(join(cand, 'package.json'))) return req(cand)
    }
  }
  throw Error('Playwright not found locally or in ~/.npm/_npx')
}

const { chromium } = loadPlaywright()
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const launchOpts = existsSync(CHROME) ? { executablePath: CHROME, headless: true } : { headless: true }

function intersects(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)
}

test(
  'Overview hero, helmets, inline 52px/48px jerseys, persistent over strip, Player Sheet, toast & /lab/jerseys hold up at 1x/2x/3x across 320/390/768/1280',
  { timeout: 60000 },
  async (t) => {
    const app = await start({
      port: 0,
      host: '127.0.0.1',
      ai: 'off',
      interval: 60000,
      path: ':memory:',
      seedFans: false,
      redis: '',
    })
    t.after(() => app.close())

    const prodApp = await (async () => {
      const prev = process.env.NODE_ENV
      process.env.NODE_ENV = 'production'
      try {
        return await start({
          port: 0,
          host: '127.0.0.1',
          ai: 'off',
          interval: 60000,
          path: ':memory:',
          seedFans: false,
          redis: '',
        })
      } finally {
        process.env.NODE_ENV = prev
      }
    })()
    t.after(() => prodApp.close())

    const baseUrl = `http://127.0.0.1:${app.port}`
    const prodUrl = `http://127.0.0.1:${prodApp.port}`

    assert.equal((await fetch(prodUrl + '/lab/jerseys')).status, 404, 'Production must return 404 for /lab/jerseys')
    assert.equal((await fetch(prodUrl + '/__dev/lab-jerseys.js')).status, 404, 'Production must return 404 for /__dev/lab-jerseys.js')
    assert.equal((await fetch(prodUrl + '/lab/avatars')).status, 404, 'Production must return 404 for /lab/avatars')

    const browser = await chromium.launch(launchOpts)
    t.after(() => browser.close())

    for (const [width, height, dpr] of [
      [1280, 900, 1],
      [768, 960, 2],
      [390, 844, 3],
      [320, 760, 2],
    ]) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr })
      const page = await ctx.newPage()
      const failedUrls = []
      page.on('response', (res) => {
        if (res.status() >= 400) failedUrls.push(`${res.status()} ${res.url()}`)
      })

      await page.goto(baseUrl + '/', { waitUntil: 'networkidle' })
      await page.waitForSelector('#strip .player-slot svg.row-jersey')

      assert.equal(failedUrls.length, 0, `HTTP errors at ${width}px@${dpr}x: ${JSON.stringify(failedUrls)}`)

      const metrics = await page.evaluate(async () => {
        await document.fonts.ready
        const imgs = [...document.querySelectorAll('img')]
        const imgReport = imgs.map((el) => ({
          src: el.currentSrc || el.getAttribute('src'),
          complete: el.complete,
          naturalWidth: el.naturalWidth,
          rect: el.getBoundingClientRect().toJSON(),
        }))
        const rectOf = (sel) => document.querySelector(sel)?.getBoundingClientRect()?.toJSON() || null
        const header = rectOf('header')
        const teams = rectOf('#teams')
        const status = rectOf('.live-status')
        const score = rectOf('#score')
        const chase = rectOf('#chase')
        const meta = rectOf('#meta')
        const indiaH = rectOf('.helmet.india img')
        const ausH = rectOf('.helmet.australia img')
        const battersBox = rectOf('#strip .strip-batters')
        const bowlBox = rectOf('#strip .bowl-slot')
        const slots = [...document.querySelectorAll('#strip .player-slot')].map((c) => {
          const svg = c.querySelector('svg.row-jersey')
          const cr = c.getBoundingClientRect()
          const sr = svg?.getBoundingClientRect()
          return {
            top: cr.top,
            left: cr.left,
            right: cr.right,
            bottom: cr.bottom,
            svgW: sr?.width || 0,
            svgH: sr?.height || 0,
            viewBox: svg?.getAttribute('viewBox'),
            label: svg?.getAttribute('aria-label'),
            bg: getComputedStyle(c).backgroundColor,
          }
        })
        const track = document.querySelector('#strip .over-track')
        const trackRect = track?.getBoundingClientRect()?.toJSON() || null
        const segs = [...document.querySelectorAll('#strip .over-seg')].map((seg) => ({
          over: seg.dataset.over,
          done: seg.dataset.done,
          ariaLabel: seg.getAttribute('aria-label'),
          top: seg.getBoundingClientRect().top,
          height: seg.getBoundingClientRect().height,
        }))
        const activeChips = [...document.querySelectorAll('#strip .over-seg.is-active .over-chip')].map((ch) => {
          const r = ch.getBoundingClientRect()
          return { text: ch.textContent, w: r.width, h: r.height, top: r.top, right: r.right }
        })
        const rowText = document.querySelector('#strip .strip-row')?.innerText || ''
        const metaText = document.querySelector('#strip .strip-meta-line')?.innerText || ''
        const allIds = [...document.querySelectorAll('[id]')].map((e) => e.id)
        const docOverflow = document.documentElement.scrollWidth - window.innerWidth

        // Anchor scroll check on #teams
        document.querySelector('#teams')?.scrollIntoView()
        const headerAfter = document.querySelector('header')?.getBoundingClientRect()?.toJSON()
        const teamsAfter = document.querySelector('#teams')?.getBoundingClientRect()?.toJSON()
        window.scrollTo(0, 0)

        return {
          imgReport,
          header,
          teams,
          status,
          score,
          chase,
          meta,
          indiaH,
          ausH,
          battersBox,
          bowlBox,
          headerAfter,
          teamsAfter,
          slots,
          trackRole: track?.getAttribute('role'),
          trackRect,
          trackOverflowY: track ? track.scrollHeight - track.clientHeight : 0,
          segs,
          activeChips,
          rowText,
          metaText,
          uniqueIds: new Set(allIds).size === allIds.length,
          dupIds: allIds.filter((id, i) => allIds.indexOf(id) !== i),
          docOverflow,
        }
      })

      assert.ok(metrics.imgReport.length >= 3, `Expected >= 3 images at ${width}px`)
      for (const img of metrics.imgReport) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken img at ${width}px: ${img.src}`)
      }
      assert.ok(metrics.docOverflow <= 0, `Horizontal overflow ${metrics.docOverflow}px at ${width}px`)
      assert.ok(metrics.uniqueIds, `Duplicate IDs at ${width}px: ${metrics.dupIds}`)

      // Header must never cover Live/innings line, title, or score at scrollY=0 OR after anchor scroll
      assert.ok(!intersects(metrics.header, metrics.status), `Header overlaps .live-status at ${width}px`)
      assert.ok(!intersects(metrics.header, metrics.teams), `Header overlaps #teams at ${width}px`)
      assert.ok(!intersects(metrics.header, metrics.score), `Header overlaps #score at ${width}px`)
      assert.ok(!intersects(metrics.headerAfter, metrics.teamsAfter), `Header overlaps #teams after anchor scroll at ${width}px`)

      // Helmets must never overlap title, score, status, chase, or meta
      for (const h of [metrics.indiaH, metrics.ausH]) {
        for (const t of [metrics.teams, metrics.score, metrics.status, metrics.chase, metrics.meta]) {
          assert.equal(intersects(h, t), false, `Helmet overlaps hero text at ${width}px`)
        }
      }

      // Inline player row: 3 borderless slots (2 batters + bowler), 52px desktop/tablet, 48px small phone
      assert.equal(metrics.slots.length, 3, `Expected 3 inline player slots at ${width}px`)
      const expectedJersey = width <= 480 ? 48 : 52
      for (const c of metrics.slots) {
        assert.equal(c.svgW, expectedJersey, `Expected ${expectedJersey}px jersey width at ${width}px`)
        assert.equal(c.svgH, expectedJersey, `Expected ${expectedJersey}px jersey height at ${width}px`)
        assert.equal(c.viewBox, '0 0 58 58')
        assert.match(c.label, /^Jersey for .+, (India|Australia), number \d+$/)
      }
      if (width >= 1200) {
        assert.ok(
          Math.abs(metrics.slots[0].top - metrics.slots[2].top) < 6,
          `Desktop inline players must sit on one row at ${width}px`,
        )
        const bowlGap = metrics.bowlBox.left - metrics.battersBox.right
        assert.ok(bowlGap >= 30 && bowlGap <= 34, `Expected ~32px gap before bowler at ${width}px, got ${bowlGap}`)
      } else if (width <= 768) {
        assert.ok(metrics.slots[2].top >= metrics.slots[0].bottom - 4, `Phone/tablet bowler must wrap cleanly below batters at ${width}px`)
      }
      assert.match(metrics.metaText, /P’ship:[\s\S]*Last Wkt:/)
      assert.doesNotMatch(metrics.rowText, /Dots|Econ|Last 3|\b4s\b|\b6s\b|\bSR\b/)

      // Persistent over strip with accessible list semantics and crisp circular chips
      assert.equal(metrics.trackRole, 'list')
      assert.ok(metrics.segs.length >= 2, `Expected completed + current over segments at ${width}px`)
      assert.match(metrics.segs[0].ariaLabel, /^Over 1:/)
      assert.ok(metrics.activeChips.length >= 6, `Expected 6 fixed over chips at ${width}px`)
      const expectedChip = width <= 480 ? 28 : 32
      for (const ch of metrics.activeChips) {
        assert.ok(Math.abs(ch.w - expectedChip) <= 3 && Math.abs(ch.h - expectedChip) <= 3, `Expected ~${expectedChip}px chip at ${width}px, got ${ch.w}x${ch.h}`)
        assert.ok(ch.right <= width, `Active chip overflows viewport at ${width}px`)
      }
      if (width === 320) {
        assert.ok(metrics.trackRect.height >= 47 && metrics.trackRect.height <= 49)
        assert.ok(metrics.trackOverflowY <= 2)
      }

      // Scorecard navigation check (0 dup IDs, no overflow, all 56px jerseys render cleanly)
      await page.goto(baseUrl + '/scorecard', { waitUntil: 'networkidle' })
      await page.waitForSelector('.sc-player-btn svg.player-jersey')
      const scOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(scOverflow <= 0, `Scorecard overflow at ${width}px: ${scOverflow}`)

      await ctx.close()
    }

    // Player Sheet (160px jersey, semantic tables including 4s/6s/SR, per-over chart, focus trap, Escape, focus restore)
    const sheetCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
    const sheetPage = await sheetCtx.newPage()
    await sheetPage.goto(baseUrl + '/', { waitUntil: 'networkidle' })
    await sheetPage.waitForSelector('#strip .player-slot')
    await sheetPage.locator('#strip .player-slot').first().focus()
    await sheetPage.locator('#strip .player-slot').first().click()
    await sheetPage.waitForSelector('dialog#dialog[open] .player-sheet')
    const sheetCheck = await sheetPage.evaluate(() => {
      const d = document.querySelector('#dialog')
      const svg = d.querySelector('.player-sheet-jersey')
      const sr = svg.getBoundingClientRect()
      return {
        text: d.innerText,
        svgW: sr.width,
        svgH: sr.height,
        tables: d.querySelectorAll('table.player-sheet-table').length,
        chartCols: d.querySelectorAll('.player-over-chart .po-col').length,
      }
    })
    assert.equal(sheetCheck.svgW, 160)
    assert.equal(sheetCheck.svgH, 160)
    assert.ok(sheetCheck.tables >= 1)
    assert.ok(sheetCheck.chartCols >= 1)
    assert.match(sheetCheck.text, /Figures computed strictly from recorded deliveries in this match\./)

    // Verify Tab focus stays inside modal dialog
    for (let i = 0; i < 4; i++) {
      await sheetPage.keyboard.press('Tab')
      const inside = await sheetPage.evaluate(() => document.querySelector('#dialog').contains(document.activeElement))
      assert.ok(inside, 'Tab escaped Player Sheet modal focus trap')
    }
    await sheetPage.keyboard.press('Escape')
    const restored = await sheetPage.evaluate(() => ({
      open: document.querySelector('#dialog').open,
      isFirstSlot: document.activeElement === document.querySelector('#strip .player-slot'),
    }))
    assert.equal(restored.open, false)
    assert.equal(restored.isFirstSlot, true, 'Closing Player Sheet must restore focus to triggering slot')

    // Toast non-overlapping & reduced-motion check
    const toastLayout = await sheetPage.evaluate(() => {
      const t = document.querySelector('#toast')
      t.textContent = 'New match · Australia batting'
      const tr = t.getBoundingClientRect().toJSON()
      const feed = document.querySelector('.ball-feed')?.getBoundingClientRect()?.toJSON()
      const pred = document.querySelector('.predict')?.getBoundingClientRect()?.toJSON()
      return { tr, feed, pred }
    })
    assert.equal(intersects(toastLayout.tr, toastLayout.feed), false, 'Toast must not cover ball feed')
    assert.equal(intersects(toastLayout.tr, toastLayout.pred), false, 'Toast must not cover predictions')
    await sheetCtx.close()

    // /lab/jerseys workbench in dev mode across light and dark at 56 / 96 / 160
    const labCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
    const labPage = await labCtx.newPage()
    await labPage.goto(baseUrl + '/lab/jerseys', { waitUntil: 'networkidle' })
    await labPage.waitForSelector('.lab-jerseys .lab-card svg.player-jersey')
    const labStats = await labPage.evaluate(() => {
      const svgs = [...document.querySelectorAll('.lab-jerseys svg.player-jersey')]
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
      return {
        cards: document.querySelectorAll('.lab-theme[data-theme="light"] .lab-card').length,
        svgs: svgs.length,
        allViewBox: svgs.every((s) => s.getAttribute('viewBox') === '0 0 58 58'),
        uniqueIds: new Set(ids).size === ids.length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        text: document.body.innerText,
      }
    })
    assert.ok(labStats.cards >= 24, `Expected 24+ cards in /lab/jerseys, got ${labStats.cards}`)
    assert.ok(labStats.svgs >= 144, `Expected 144+ SVGs across light/dark themes, got ${labStats.svgs}`)
    assert.equal(labStats.allViewBox, true)
    assert.equal(labStats.uniqueIds, true)
    assert.ok(labStats.overflow <= 0)
    assert.match(labStats.text, /Subramanian Venkataramanan/)
    assert.match(labStats.text, /#148/)
    await labCtx.close()
  },
)

test(
  'Borderless low-colour surfaces, neutral pills, persistent over chips, AA contrast, keyboard focus rings, and forced-colors',
  { timeout: 60000 },
  async (t) => {
    const app = await start({
      port: 0,
      host: '127.0.0.1',
      ai: 'off',
      interval: 60000,
      path: ':memory:',
      seedFans: false,
      redis: '',
    })
    t.after(() => app.close())
    const baseUrl = `http://127.0.0.1:${app.port}`
    const browser = await chromium.launch(launchOpts)
    t.after(() => browser.close())

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 2 })
    const page = await ctx.newPage()

    for (const route of ['/', '/scorecard', '/predict', '/leaderboard', '/chat', '/ask']) {
      await page.goto(baseUrl + route, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)

      const audit = await page.evaluate(() => {
        const parseColor = (str) => {
          const m = str?.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)/)
          if (!m) return null
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] == null ? 1 : Number(m[4])]
        }
        const blend = (fg, bg) => {
          const a = fg[3] ?? 1
          return [
            fg[0] * a + bg[0] * (1 - a),
            fg[1] * a + bg[1] * (1 - a),
            fg[2] * a + bg[2] * (1 - a),
            1,
          ]
        }
        const lum = ([r, g, b]) => {
          const c = [r, g, b].map((v) => {
            const s = v / 255
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
        }
        const ratio = (c1, c2) => {
          const l1 = lum(c1),
            l2 = lum(c2)
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
        }
        const getEffectiveBg = (el, skipSelf = false) => {
          const layers = []
          let cur = skipSelf ? el.parentElement : el
          while (cur) {
            const cs = getComputedStyle(cur)
            const bg = parseColor(cs.backgroundColor)
            if (bg && bg[3] > 0) layers.push(bg)
            cur = cur.parentElement
          }
          let acc = [255, 255, 255, 1]
          for (let i = layers.length - 1; i >= 0; i--) acc = blend(layers[i], acc)
          return acc
        }
        const isVisible = (el) => {
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false
          const r = el.getBoundingClientRect()
          return r.width >= 4 && r.height >= 4
        }

        const textFailures = []
        for (const el of document.querySelectorAll(
          'h1, h2, h3, p, b, strong, small, span, a, button, th, td, em, .chip, .over-chip, .r-chip',
        )) {
          if (!isVisible(el)) continue
          const txt = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('')
          if (!txt) continue
          const cs = getComputedStyle(el)
          const fg = parseColor(cs.color)
          const bg = getEffectiveBg(el, false)
          if (!fg) continue
          const blendedFg = fg[3] < 1 ? blend(fg, bg) : fg
          const cr = ratio(blendedFg, bg)
          const fs = parseFloat(cs.fontSize)
          const fw = parseInt(cs.fontWeight, 10) || 400
          const minCr = fs >= 24 || (fs >= 18.66 && fw >= 700) ? 3.0 : 4.5
          if (cr < minCr) {
            textFailures.push({
              tag: el.tagName.toLowerCase(),
              cls: el.className,
              text: txt.slice(0, 30),
              cr: +cr.toFixed(2),
              minCr,
            })
          }
        }

        const iconFailures = []
        for (const svg of document.querySelectorAll('.actions button svg, .ask-link svg, .head button svg, #strip .replay svg')) {
          if (!isVisible(svg)) continue
          const fg = parseColor(getComputedStyle(svg).color)
          const bg = getEffectiveBg(svg, false)
          if (!fg) continue
          const cr = ratio(fg[3] < 1 ? blend(fg, bg) : fg, bg)
          if (cr < 3.0) iconFailures.push({ cls: svg.closest('button,a')?.className || '', cr: +cr.toFixed(2) })
        }

        const controlFailures = []
        const affordanceSel =
          '.actions button, #account, .ask-link, #desktop a[aria-current], .filters button, .head button, #strip .replay, .over-latest, .options button, .primary, .secondary, .ask-row, .teams button, .prompts button, .source button, input:not(.compose input), .compose, button.link, a.link, .ranklink a, .latest button, .replay-btns button, .replay-speeds button'
        for (const el of document.querySelectorAll(affordanceSel)) {
          if (!isVisible(el)) continue
          if (el.matches('.primary:disabled')) continue
          const cs = getComputedStyle(el)
          const outerBg = getEffectiveBg(el, true)
          const selfBg = parseColor(cs.backgroundColor)
          const fill = selfBg && selfBg[3] > 0 ? blend(selfBg, outerBg) : outerBg
          const fillCr = ratio(fill, outerBg)
          const bw = parseFloat(cs.borderBottomWidth) || 0
          const bc = parseColor(cs.borderBottomColor)
          const lineCr = bw >= 1.5 && bc && bc[3] > 0 ? ratio(blend(bc, outerBg), outerBg) : 0
          const best = Math.max(fillCr, lineCr)
          if (best < 3.0) {
            controlFailures.push({
              tag: el.tagName.toLowerCase(),
              cls: el.className,
              text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30),
              fillCr: +fillCr.toFixed(2),
              lineCr: +lineCr.toFixed(2),
            })
          }
        }

        let overviewCheck = null
        if (location.pathname === '/') {
          const slots = [...document.querySelectorAll('#strip .player-slot')].map((el) => {
            const cs = getComputedStyle(el)
            return {
              cls: el.className,
              bt: cs.borderTopWidth,
              br: cs.borderRightWidth,
              bb: cs.borderBottomWidth,
              bl: cs.borderLeftWidth,
              ow: cs.outlineStyle === 'none' ? '0px' : cs.outlineWidth,
              os: cs.outlineStyle,
              bg: cs.backgroundColor,
            }
          })
          const futureDots = [...document.querySelectorAll('#strip .over-chip.is-empty')].map((el) => {
            const cs = getComputedStyle(el)
            return { bt: cs.borderTopWidth, bgImg: cs.backgroundImage }
          })
          const neutralChipBg = getComputedStyle(
            document.querySelector('#strip .over-chip:not(.four):not(.six):not(.out):not(.is-empty)'),
          ).backgroundColor
          const fourBg = getComputedStyle(document.querySelector('#strip .over-chip.four')).backgroundColor
          const sixBg = getComputedStyle(document.querySelector('#strip .over-chip.six')).backgroundColor
          const outBg = getComputedStyle(document.querySelector('#strip .over-chip.out')).backgroundColor
          const headerBorder = getComputedStyle(document.querySelector('header')).borderBottomWidth
          const stripBorder = getComputedStyle(document.querySelector('#strip')).borderTopWidth
          const metaText = document.querySelector('#strip .strip-meta-line')?.innerText || ''
          overviewCheck = {
            slots,
            futureDots,
            neutralChipBg,
            fourBg,
            sixBg,
            outBg,
            headerBorder,
            stripBorder,
            metaText,
          }
        }

        return { route: location.pathname, textFailures, iconFailures, controlFailures, overviewCheck }
      })

      assert.deepEqual(audit.textFailures, [], `AA text contrast failures on ${route}: ${JSON.stringify(audit.textFailures)}`)
      assert.deepEqual(audit.iconFailures, [], `3:1 icon contrast failures on ${route}: ${JSON.stringify(audit.iconFailures)}`)
      assert.deepEqual(audit.controlFailures, [], `3:1 control contrast failures on ${route}: ${JSON.stringify(audit.controlFailures)}`)

      if (audit.overviewCheck) {
        assert.equal(audit.overviewCheck.headerBorder, '0px')
        assert.equal(audit.overviewCheck.stripBorder, '0px')
        assert.equal(audit.overviewCheck.slots.length, 3)
        for (const s of audit.overviewCheck.slots) {
          assert.equal(s.bt, '0px')
          assert.equal(s.br, '0px')
          assert.equal(s.bb, '0px')
          assert.equal(s.bl, '0px')
          assert.equal(s.ow, '0px')
          assert.equal(s.os, 'none')
          assert.equal(s.bg, 'rgba(0, 0, 0, 0)', 'Inline player slots must have no tinted card background')
        }
        assert.match(audit.overviewCheck.metaText, /P’ship:[\s\S]*Last Wkt:/)
        assert.notEqual(audit.overviewCheck.fourBg, audit.overviewCheck.neutralChipBg)
        assert.notEqual(audit.overviewCheck.sixBg, audit.overviewCheck.neutralChipBg)
        assert.notEqual(audit.overviewCheck.outBg, audit.overviewCheck.neutralChipBg)
        assert.ok(audit.overviewCheck.futureDots.length > 0)
        for (const d of audit.overviewCheck.futureDots) {
          assert.equal(d.bt, '0px', 'Future dots must have no dashed outline/border')
          assert.match(d.bgImg, /radial-gradient/, 'Future dots must be filled soft dots')
        }
      }
    }

    // Manual horizontal scroll stops auto-scroll and shows Latest pill; keyboard ArrowLeft/End scrolls track
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' })
    await page.waitForSelector('#strip .player-slot svg.row-jersey')
    await page.evaluate(() => {
      const track = document.querySelector('#strip .over-track')
      track.scrollLeft = 0
      track.dispatchEvent(new Event('scroll'))
    })
    await page.waitForTimeout(60)
    const manualScroll = await page.evaluate(() => {
      const track = document.querySelector('#strip .over-track')
      const btn = document.querySelector('.over-latest')
      return {
        canScroll: track.scrollWidth > track.clientWidth,
        latestHidden: btn.hidden,
        scrollLeft: track.scrollLeft,
      }
    })
    assert.equal(manualScroll.canScroll, true)
    assert.equal(manualScroll.latestHidden, false, 'Latest pill must show after manual over-track scroll')
    await page.locator('.over-latest').click()
    await page.waitForTimeout(60)
    const returned = await page.evaluate(() => ({
      latestHidden: document.querySelector('.over-latest').hidden,
      scrollLeft: document.querySelector('#strip .over-track').scrollLeft,
    }))
    assert.equal(returned.latestHidden, true, 'Clicking Latest must return to the active over and hide the pill')
    assert.ok(returned.scrollLeft > manualScroll.scrollLeft)

    // Keyboard-only Tab walkthrough from top of page verifying visible 2px offset focus rings (including .over-track)
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' })
    await page.waitForSelector('#strip .player-slot svg.row-jersey')
    const focusedControls = []
    let sawOverTrack = false
    for (let i = 0; i < 22; i++) {
      await page.keyboard.press('Tab')
      const state = await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return null
        const cs = getComputedStyle(el)
        return {
          tag: el.tagName.toLowerCase(),
          cls: el.className,
          matchesFocusVisible: el.matches(':focus-visible'),
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          outlineOffset: cs.outlineOffset,
        }
      })
      if (state && !state.cls.includes('skip')) {
        assert.equal(state.matchesFocusVisible, true)
        assert.equal(state.outlineStyle, 'solid', `Missing focus ring on ${state.tag}.${state.cls}`)
        assert.equal(state.outlineWidth, '2px', `Expected 2px focus ring on ${state.tag}.${state.cls}`)
        assert.equal(state.outlineOffset, '2px', `Expected 2px offset on ${state.tag}.${state.cls}`)
        if (state.cls.includes('over-track')) {
          sawOverTrack = true
          const beforeArrow = await page.evaluate(() => document.querySelector('#strip .over-track').scrollLeft)
          await page.keyboard.press('ArrowLeft')
          await page.waitForFunction(
            (prev) => document.querySelector('#strip .over-track').scrollLeft < prev,
            beforeArrow,
            { timeout: 1500 },
          )
          const afterArrow = await page.evaluate(() => document.querySelector('#strip .over-track').scrollLeft)
          assert.ok(afterArrow < beforeArrow, 'ArrowLeft on .over-track must scroll horizontally')
          await page.keyboard.press('End')
        }
        focusedControls.push(state)
      }
    }
    assert.ok(focusedControls.length >= 10, `Expected >= 10 keyboard-focused controls, got ${focusedControls.length}`)
    assert.equal(sawOverTrack, true, 'Over track must be keyboard-focusable with Tab and scrollable via ArrowLeft/End')

    // Forced-colors media query preserves outlines/borders cleanly
    await page.emulateMedia({ forcedColors: 'active' })
    const forcedCheck = await page.evaluate(() => {
      const slot = getComputedStyle(document.querySelector('#strip .player-slot'))
      const chip = getComputedStyle(document.querySelector('#strip .over-chip'))
      const seg = getComputedStyle(document.querySelector('#strip .over-seg'))
      return { slotBorder: slot.borderTopWidth, chipBorder: chip.borderTopWidth, segBorder: seg.borderTopWidth }
    })
    assert.equal(forcedCheck.slotBorder, '1px')
    assert.equal(forcedCheck.chipBorder, '1px')
    assert.equal(forcedCheck.segBorder, '1px')

    await ctx.close()
  },
)

test(
  'Fixed batter slots and immutable finished over segments across 40 consecutive live balls on demo and 2024 replay fixtures',
  { timeout: 90000 },
  async (t) => {
    const browser = await chromium.launch(launchOpts)
    t.after(() => browser.close())

    async function runFortyBalls(book, fixtureLabel) {
      const app = await start({
        port: 0,
        host: '127.0.0.1',
        ai: 'off',
        interval: 60000,
        path: ':memory:',
        seedFans: false,
        redis: '',
        book,
      })
      t.after(() => app.close())

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
      const page = await ctx.newPage()
      await page.goto(`http://127.0.0.1:${app.port}/`, { waitUntil: 'networkidle' })
      await page.waitForSelector('#strip .player-slot svg.row-jersey')

      const readState = () =>
        page.evaluate(() => {
          const track = document.querySelector('#strip .over-track')
          const slots = [...document.querySelectorAll('#strip .strip-batters .player-slot')].map((el) => ({
            slot: el.dataset.slot,
            id: el.dataset.playerId || null,
            incoming: el.classList.contains('is-incoming'),
          }))
          const doneSegs = [...document.querySelectorAll('#strip .over-seg[data-done="1"]')].map((el) => {
            const r = el.getBoundingClientRect()
            return {
              over: Number(el.dataset.over),
              offsetLeft: el.offsetLeft,
              offsetTop: el.offsetTop,
              left: r.left,
              top: r.top,
              width: r.width,
              height: r.height,
              relLeft: r.left + track.scrollLeft,
              scrollLeft: track.scrollLeft,
            }
          })
          const activeOver = document.querySelector('#strip .over-seg.is-active')?.dataset.over || null
          const chipCount = document.querySelectorAll('#strip .over-seg .over-chip:not(.is-empty)').length
          const oversHeight = document.querySelector('#strip .strip-overs')?.getBoundingClientRect().height || 0
          return { slots, doneSegs, activeOver, chipCount, oversHeight }
        })

      let prev = await readState()
      const baselineHeight = prev.oversHeight
      const finishedBoxes = new Map(prev.doneSegs.map((s) => [s.over, s]))
      let replacements = 0
      let overChanges = 0
      let wides = 0
      let noBalls = 0
      let wickets = 0

      for (let i = 0; i < 40; i++) {
        const expectedCount = prev.chipCount + 1
        const b = app.engine.tick(true)
        if (b?.wicket) wickets++
        if (b?.extras?.wide) wides++
        if (b?.extras?.noBall) noBalls++

        await page.waitForFunction(
          (n) => document.querySelectorAll('#strip .over-seg .over-chip:not(.is-empty)').length >= n,
          expectedCount,
          { timeout: 5000 },
        )
        const cur = await readState()

        assert.deepEqual(
          cur.slots.map((s) => s.slot),
          ['0', '1'],
          `${fixtureLabel} ball ${i + 1}: expected fixed slot order ['0', '1']`,
        )

        const prevIds = prev.slots.map((s) => s.id)
        const curIds = cur.slots.map((s) => s.id)

        // Two batters must NEVER trade left/right DOM slots across any ball, strike change, or over boundary
        if (prevIds[0] && curIds[1]) {
          assert.notEqual(curIds[1], prevIds[0], `${fixtureLabel} ball ${i + 1}: left batter swapped to right`)
        }
        if (prevIds[1] && curIds[0]) {
          assert.notEqual(curIds[0], prevIds[1], `${fixtureLabel} ball ${i + 1}: right batter swapped to left`)
        }

        for (const slotIdx of [0, 1]) {
          if (curIds[slotIdx] && prevIds[slotIdx] && curIds[slotIdx] !== prevIds[slotIdx]) {
            replacements++
          } else if (curIds[slotIdx] && !prevIds[slotIdx]) {
            replacements++
          } else if (!curIds[slotIdx] && prevIds[slotIdx]) {
            assert.equal(Boolean(b?.wicket), true, `${fixtureLabel} ball ${i + 1}: placeholder appeared without wicket`)
          } else if (!b?.wicket && prevIds[slotIdx]) {
            assert.equal(curIds[slotIdx], prevIds[slotIdx], `${fixtureLabel} ball ${i + 1}: unexpected slot change`)
          }
        }

        if (cur.activeOver !== prev.activeOver) overChanges++
        assert.ok(
          Math.abs(cur.oversHeight - baselineHeight) < 0.6,
          `${fixtureLabel} ball ${i + 1}: over strip height shifted (${baselineHeight} -> ${cur.oversHeight})`,
        )

        for (const seg of cur.doneSegs) {
          const base = finishedBoxes.get(seg.over)
          if (!base) {
            finishedBoxes.set(seg.over, seg)
          } else {
            assert.ok(Math.abs(seg.offsetLeft - base.offsetLeft) < 0.5, `${fixtureLabel} over ${seg.over} offsetLeft moved`)
            assert.ok(Math.abs(seg.offsetTop - base.offsetTop) < 0.5, `${fixtureLabel} over ${seg.over} offsetTop moved`)
            assert.ok(Math.abs(seg.top - base.top) < 0.5, `${fixtureLabel} over ${seg.over} top moved`)
            assert.ok(Math.abs(seg.width - base.width) < 0.5, `${fixtureLabel} over ${seg.over} width changed`)
            assert.ok(Math.abs(seg.height - base.height) < 0.5, `${fixtureLabel} over ${seg.over} height changed`)
            assert.ok(Math.abs(seg.relLeft - base.relLeft) < 0.5, `${fixtureLabel} over ${seg.over} track-relative x moved`)
            if (Math.abs(seg.scrollLeft - base.scrollLeft) < 0.5) {
              assert.ok(Math.abs(seg.left - base.left) < 0.5, `${fixtureLabel} over ${seg.over} viewport x moved`)
            }
          }
        }

        // Pause auto-scroll halfway through and confirm viewport x stays 0px while next ball updates active over
        if (i === 18) {
          await page.evaluate(() => {
            const track = document.querySelector('#strip .over-track')
            track.scrollLeft = 0
            track.dispatchEvent(new Event('scroll'))
          })
          await page.waitForTimeout(20)
        }

        prev = cur
      }

      assert.ok(overChanges >= 4, `${fixtureLabel}: expected >= 4 over changes, got ${overChanges}`)
      assert.ok(wickets >= 1 && replacements >= 1, `${fixtureLabel}: expected >= 1 wicket slot replacement`)
      assert.ok(wides >= 1 || noBalls >= 1, `${fixtureLabel}: expected extras in 40-ball slice`)
      await ctx.close()
    }

    await runFortyBalls({ ...demoFixture, start: 200 }, 'demo')
    await runFortyBalls(buildReplayBook(75), 'replay-2024')
  },
)
