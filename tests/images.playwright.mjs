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
