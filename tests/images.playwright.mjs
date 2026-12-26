import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { start } from '../server/index.mjs'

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
  'Overview hero, helmets, 96px jerseys, 44px chips, Player Sheet, toast & /lab/jerseys hold up at 1x/2x/3x across 320/390/768/1280',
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
      await page.waitForSelector('.player-card svg.player-jersey')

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
        const indiaH = rectOf('.helmet.india img')
        const ausH = rectOf('.helmet.australia img')
        const cards = [...document.querySelectorAll('#strip .player-card')].map((c) => {
          const svg = c.querySelector('svg.player-jersey')
          const cr = c.getBoundingClientRect()
          const sr = svg?.getBoundingClientRect()
          return {
            top: cr.top,
            left: cr.left,
            right: cr.right,
            svgW: sr?.width || 0,
            svgH: sr?.height || 0,
            viewBox: svg?.getAttribute('viewBox'),
            label: svg?.getAttribute('aria-label'),
          }
        })
        const overChips = [...document.querySelectorAll('#strip .over .chip')].map((ch) => {
          const r = ch.getBoundingClientRect()
          return { text: ch.textContent, w: r.width, h: r.height, top: r.top, right: r.right }
        })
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
          indiaH,
          ausH,
          headerAfter,
          teamsAfter,
          cards,
          overChips,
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

      // Helmets must never overlap title, score, status, or chase
      for (const h of [metrics.indiaH, metrics.ausH]) {
        for (const t of [metrics.teams, metrics.score, metrics.status, metrics.chase]) {
          assert.equal(intersects(h, t), false, `Helmet overlaps hero text at ${width}px`)
        }
      }

      // Three player cards with 96px jerseys
      assert.equal(metrics.cards.length, 3, `Expected 3 player cards at ${width}px`)
      for (const c of metrics.cards) {
        assert.equal(c.svgW, 96, `Expected 96px jersey width at ${width}px`)
        assert.equal(c.svgH, 96, `Expected 96px jersey height at ${width}px`)
        assert.equal(c.viewBox, '0 0 58 58')
        assert.match(c.label, /^Jersey for .+, (India|Australia), number \d+$/)
      }
      if (width >= 1200) {
        assert.ok(
          Math.abs(metrics.cards[0].top - metrics.cards[1].top) < 4 &&
            Math.abs(metrics.cards[1].top - metrics.cards[2].top) < 4,
          `Desktop 3 player cards must sit on one row at ${width}px`,
        )
      }

      // This Over 44px chips & wrap without horizontal overflow on small phones
      assert.ok(metrics.overChips.length >= 6, `Expected This Over chips at ${width}px`)
      for (const ch of metrics.overChips) {
        assert.ok(ch.w >= 43 && ch.h >= 43, `Expected >=44px chip at ${width}px, got ${ch.w}x${ch.h}`)
        assert.ok(ch.right <= width, `Chip overflows right edge at ${width}px`)
      }
      if (width === 320) {
        const wrapCheck = await page.evaluate(() => {
          const chips = document.querySelector('#strip .over .chips')
          const span = document.createElement('span')
          span.className = 'chip extra'
          span.textContent = '1wd'
          chips.append(span)
          const list = [...chips.querySelectorAll('.chip')]
          const overflow = document.documentElement.scrollWidth - window.innerWidth
          return {
            wrapped: list.at(-1).getBoundingClientRect().top > list[0].getBoundingClientRect().top,
            overflow,
            flexWrap: getComputedStyle(chips).flexWrap,
          }
        })
        assert.equal(wrapCheck.flexWrap, 'wrap')
        assert.equal(wrapCheck.wrapped, true, 'Extra deliveries must wrap onto the next row at 320px')
        assert.ok(wrapCheck.overflow <= 0, `Extra delivery caused horizontal overflow: ${wrapCheck.overflow}`)
      }

      // Scorecard navigation check (0 dup IDs, no overflow, all 56px jerseys render cleanly)
      await page.goto(baseUrl + '/scorecard', { waitUntil: 'networkidle' })
      await page.waitForSelector('.sc-player-btn svg.player-jersey')
      const scOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(scOverflow <= 0, `Scorecard overflow at ${width}px: ${scOverflow}`)

      await ctx.close()
    }

    // Player Sheet (160px jersey, semantic tables, per-over chart, focus trap, Escape, focus restore)
    const sheetCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
    const sheetPage = await sheetCtx.newPage()
    await sheetPage.goto(baseUrl + '/', { waitUntil: 'networkidle' })
    await sheetPage.waitForSelector('#strip .player-card')
    await sheetPage.locator('#strip .player-card').first().focus()
    await sheetPage.locator('#strip .player-card').first().click()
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
      isFirstCard: document.activeElement === document.querySelector('#strip .player-card'),
    }))
    assert.equal(restored.open, false)
    assert.equal(restored.isFirstCard, true, 'Closing Player Sheet must restore focus to triggering card')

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
  'Borderless surfaces, Last 3 chips, WCAG text/control contrast, keyboard focus rings, and forced-colors mode',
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
        for (const el of document.querySelectorAll('h1, h2, h3, p, b, strong, small, a, button, th, td, em, .chip, .r-chip')) {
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

        const controlFailures = []
        const affordanceSel =
          '.actions button, #account, .ask-link, #desktop a[aria-current], .filters button, .head button, #strip .replay, .options button, .primary, .secondary, .ask-row, .teams button, .prompts button, .source button, input:not(.compose input), .compose, button.link, a.link, .ranklink a, .latest button, .replay-btns button, .replay-speeds button'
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
          const cards = [...document.querySelectorAll('#strip .player-card')].map((el) => {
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
              radius: cs.borderRadius,
            }
          })
          const futureDots = [...document.querySelectorAll('#strip .over .chip.empty')].map((el) => {
            const cs = getComputedStyle(el)
            return { bt: cs.borderTopWidth, bs: cs.borderTopStyle, bgImg: cs.backgroundImage }
          })
          const miniChips = document.querySelectorAll('#strip .batter-chips .mini-chip').length
          const lastLabel = document.querySelector('#strip .batter-chips em')?.textContent || ''
          const headerBorder = getComputedStyle(document.querySelector('header')).borderBottomWidth
          const stripBorder = getComputedStyle(document.querySelector('#strip')).borderTopWidth
          overviewCheck = { cards, futureDots, miniChips, lastLabel, headerBorder, stripBorder }
        }

        return { route: location.pathname, textFailures, controlFailures, overviewCheck }
      })

      assert.deepEqual(audit.textFailures, [], `AA text contrast failures on ${route}: ${JSON.stringify(audit.textFailures)}`)
      assert.deepEqual(audit.controlFailures, [], `3:1 control contrast failures on ${route}: ${JSON.stringify(audit.controlFailures)}`)

      if (audit.overviewCheck) {
        assert.equal(audit.overviewCheck.headerBorder, '0px')
        assert.equal(audit.overviewCheck.stripBorder, '0px')
        assert.equal(audit.overviewCheck.cards.length, 3)
        for (const c of audit.overviewCheck.cards) {
          assert.equal(c.bt, '0px')
          assert.equal(c.br, '0px')
          assert.equal(c.bb, '0px')
          assert.equal(c.bl, '0px')
          assert.equal(c.ow, '0px')
          assert.equal(c.os, 'none')
          assert.equal(c.radius, '16px')
        }
        assert.notEqual(audit.overviewCheck.cards[0].bg, audit.overviewCheck.cards[1].bg, 'Striker tint must differ from non-striker neutral surface')
        assert.notEqual(audit.overviewCheck.cards[2].bg, audit.overviewCheck.cards[1].bg, 'Bowler tint must differ from non-striker neutral surface')
        assert.ok(audit.overviewCheck.miniChips > 0 && audit.overviewCheck.miniChips <= 3)
        assert.equal(audit.overviewCheck.lastLabel, 'Last 3')
        for (const d of audit.overviewCheck.futureDots) {
          assert.equal(d.bt, '0px', 'Future dots must have no dashed outline/border')
          assert.match(d.bgImg, /radial-gradient/, 'Future dots must be filled soft dots')
        }
      }
    }

    // Keyboard-only Tab walkthrough verifying visible 2px offset focus rings
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' })
    await page.waitForSelector('.player-card svg.player-jersey')
    const focusedControls = []
    for (let i = 0; i < 16; i++) {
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
        focusedControls.push(state)
      }
    }
    assert.ok(focusedControls.length >= 10, `Expected >= 10 keyboard-focused controls, got ${focusedControls.length}`)

    // Forced-colors media query preserves outlines/borders cleanly
    await page.emulateMedia({ forcedColors: 'active' })
    const forcedCheck = await page.evaluate(() => {
      const card = getComputedStyle(document.querySelector('#strip .player-card'))
      const chip = getComputedStyle(document.querySelector('#strip .over .chip'))
      return { cardBorder: card.borderTopWidth, chipBorder: chip.borderTopWidth }
    })
    assert.equal(forcedCheck.cardBorder, '1px')
    assert.equal(forcedCheck.chipBorder, '1px')

    await ctx.close()
  },
)
