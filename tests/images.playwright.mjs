import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { start } from '../server/index.mjs'

function loadPlaywright() {
  const req = createRequire(import.meta.url)
  try {
    return req('playwright')
  } catch {
    const npxRoot = join(homedir(), '.npm', '_npx')
    if (existsSync(npxRoot)) {
      for (const dir of ['31e32ef8478fbf80']) {
        const pkg = join(npxRoot, dir, 'package.json')
        if (existsSync(pkg)) return createRequire(pkg)('playwright')
      }
    }
  }
  return null
}

const pw = loadPlaywright()
const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const skipReason = !pw
  ? 'playwright package not installed locally'
  : !existsSync(chromePath)
    ? 'Chrome executable not found'
    : false

test('All Overview <img> elements load cleanly (naturalWidth > 0, no 404) at 1x, 2x and 3x DPR', { skip: skipReason }, async (t) => {
  const srv = await start({
    port: 0,
    host: '127.0.0.1',
    ai: 'off',
    interval: 60000,
    path: ':memory:',
    seedFans: false,
    redis: '',
  })
  t.after(() => srv.close())
  const baseUrl = 'http://127.0.0.1:' + srv.port
  const browser = await pw.chromium.launch({ executablePath: chromePath, headless: true })
  t.after(() => browser.close())

  for (const dsf of [1, 2, 3]) {
    for (const [width, height] of [
      [1280, 900],
      [390, 844],
      [320, 700],
    ]) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf })
      const page = await ctx.newPage()
      const failedResponses = []
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().includes('/favicon')) {
          failedResponses.push({ url: res.url(), status: res.status() })
        }
      })
      await page.goto(baseUrl + '/', { waitUntil: 'networkidle' })
      await page.waitForSelector('.helmet img', { timeout: 10000 })
      await page.waitForSelector('#strip img.player-avatar', { timeout: 10000 })
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0))
      const imgs = await page.evaluate(() =>
        [...document.querySelectorAll('img')].map((el) => ({
          src: el.currentSrc || el.getAttribute('src'),
          complete: el.complete,
          naturalWidth: el.naturalWidth,
          naturalHeight: el.naturalHeight,
        })),
      )
      assert.equal(failedResponses.length, 0, `HTTP errors at ${width}@${dsf}x: ${JSON.stringify(failedResponses)}`)
      assert.ok(imgs.length >= 5, `Expected brand + 2 helmets + strip avatars at ${width}@${dsf}x, got ${imgs.length}`)
      for (const img of imgs) {
        assert.ok(img.complete, `Image incomplete at ${width}@${dsf}x: ${img.src}`)
        assert.ok(img.naturalWidth > 0, `Broken image (naturalWidth=0) at ${width}@${dsf}x: ${img.src}`)
        assert.ok(img.naturalHeight > 0, `Broken image (naturalHeight=0) at ${width}@${dsf}x: ${img.src}`)
      }
      await ctx.close()
    }
  }

  const labCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
  const labPage = await labCtx.newPage()
  const labFailed = []
  labPage.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/favicon')) labFailed.push({ url: res.url(), status: res.status() })
  })
  await labPage.goto(baseUrl + '/lab/avatars', { waitUntil: 'networkidle' })
  await labPage.waitForSelector('.lab-card img.player-avatar', { timeout: 10000 })
  await labPage.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0))
  const labImgs = await labPage.evaluate(() =>
    [...document.querySelectorAll('img')].map((el) => ({
      src: el.currentSrc || el.getAttribute('src'),
      complete: el.complete,
      naturalWidth: el.naturalWidth,
    })),
  )
  assert.equal(labFailed.length, 0, `HTTP errors on /lab/avatars: ${JSON.stringify(labFailed)}`)
  assert.ok(labImgs.length >= 190, `Expected 190+ avatar/helmet imgs on /lab/avatars, got ${labImgs.length}`)
  for (const img of labImgs) assert.ok(img.complete && img.naturalWidth > 0, `Broken img on /lab/avatars: ${img.src}`)
  await labCtx.close()
})

test('All 24 bobblehead SVGs align head (~65%), small shirt and optional cap/helmet across Chrome boxes', { skip: skipReason }, async (t) => {
  const anchors = JSON.parse(readFileSync('public/avatars/compare/anchors.json', 'utf8'))
  assert.equal(anchors.length, 24)
  const browser = await pw.chromium.launch({ executablePath: chromePath, headless: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 320, height: 320 } })

  for (const a of anchors) {
    const svg = readFileSync(join('public/avatars', `${a.slug}.svg`), 'utf8')
    await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`)
    const box = await page.evaluate(() => {
      const s = document.querySelector('svg')
      const m = (el) => {
        if (!el) return null
        const b = el.getBBox()
        const sctm = s.getScreenCTM().inverse().multiply(el.getScreenCTM())
        const p1 = new DOMPoint(b.x, b.y).matrixTransform(sctm)
        const p2 = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(sctm)
        return {
          x: Math.min(p1.x, p2.x),
          y: Math.min(p1.y, p2.y),
          w: Math.abs(p2.x - p1.x),
          h: Math.abs(p2.y - p1.y),
        }
      }
      return {
        head: m(s.querySelector('.bb-head')),
        shirt: m(s.querySelector('.bb-shirt')),
        wear: m(s.querySelector('.bb-headwear')),
        wearKind: s.querySelector('.bb-headwear')?.dataset.wear || 'none',
      }
    })
    assert.ok(box.head && box.head.h / 160 >= 0.55 && box.head.h / 160 <= 0.78, `${a.id} head ratio out of ~65% range: ${(box.head?.h / 160).toFixed(2)}`)
    assert.ok(box.shirt && box.shirt.w <= 96, `${a.id} shirt not smaller than head: ${box.shirt?.w}`)
    assert.equal(box.wearKind, a.wear, `${a.id} wear mismatch`)
    if (box.wear) {
      assert.ok(box.wear.y >= 1 && box.wear.y < a.eyT, `${a.id} headwear top ${box.wear.y} misaligned with eyes ${a.eyT}`)
      const wearCx = box.wear.x + box.wear.w / 2
      const skullCx = a.sx + a.sw / 2
      assert.ok(Math.abs(wearCx - skullCx) <= 18, `${a.id} headwear horizontal offset too large: ${wearCx} vs ${skullCx}`)
    }
  }
})
