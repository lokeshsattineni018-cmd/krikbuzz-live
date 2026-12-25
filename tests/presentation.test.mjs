import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { pages, view, nav, hero, strip, next, pickState } from '../public/views.js'
import { getMatch } from '../public/score.mjs'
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
    file('sw.js').matchAll(/['"](\/[a-z0-9._/-]+\.(?:js|mjs|css|webp|png|ttf|svg|webmanifest))['"]/gi),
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
