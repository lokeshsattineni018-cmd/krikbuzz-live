import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setup, listen } from './support/app.mjs'
import { gateway } from '../deploy/gateway.mjs'
import { prepare } from '../scripts/prepare-vercel.mjs'
import { check } from '../scripts/post-deploy.mjs'

test('Post-deploy smoke runs locally using disposable data and revokes both sessions', async (t) => {
  const a = await setup(t)
  await check(a.url, () => {})
  assert.equal(a.db.get('SELECT count(*) n FROM sessions').n, 0)
  assert.equal(a.db.get('SELECT count(*) n FROM picks').n, 1)
})
test('Vercel bundle contains only public UI, constrained relay and routing metadata', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-web-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  assert.throws(() => prepare('http://example.org', 300, dir))
  prepare('https://match.example.org', 600, dir)
  assert.deepEqual(readdirSync(dir).sort(), ['api', 'package.json', 'public', 'vercel.json'])
  const { rewrites, functions } = JSON.parse(readFileSync(join(dir, 'vercel.json')))
  assert.equal(functions['api/socket.js'].maxDuration, 600)
  assert.ok(rewrites.find((r) => r.source === '/ws' && r.destination === '/api/socket'))
  assert.ok(
    rewrites.find(
      (r) =>
        r.source === '/api/matches/:path*' &&
        r.destination === 'https://match.example.org/api/matches/:path*',
    ),
  )
  assert.equal(
    readFileSync(join(dir, 'public/index.html'), 'utf8'),
    readFileSync('public/index.html', 'utf8'),
  )
  assert.equal(existsSync(join(dir, 'public/lab-jerseys.js')), false)
  assert.equal(/\/lab\//.test(readFileSync(join(dir, 'vercel.json'), 'utf8')), false)
  assert.equal(/\/lab\//.test(readFileSync(join(dir, 'public/app.js'), 'utf8')), false)
})

test('Credits doc covers every runtime dependency and shipped asset group', () => {
  const credits = readFileSync('docs/credits.md', 'utf8')
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const cloudPkg = JSON.parse(readFileSync('cloud/package.json', 'utf8'))
  for (const dep of [...Object.keys(pkg.dependencies), ...Object.keys(cloudPkg.dependencies)]) {
    assert.ok(credits.includes('`' + dep + '`'), `Missing dependency credit: ${dep}`)
  }
  assert.ok(credits.includes('soccer-jersey-svgrepo-com.svg'))
  assert.ok(credits.includes('sleeves-navy-orange-football-shirt-svgrepo-com.svg'))
})
test('Relay forwards originless cursor, browser origin, ordered replay and live data', async (t) => {
  const a = await setup(t)
  const server = gateway(a.url)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const relay = { ws: 'ws://127.0.0.1:' + server.address().port + '/ws?matchId=' }
  for (const origin of [undefined, a.url]) {
    const seq = a.engine.head().seq
    const c = await listen(relay, seq - 2, origin)
    a.engine.tick(true)
    await c.until((rows) => rows.some((d) => d.seq === seq + 1))
    assert.deepEqual(
      c.messages.filter((d) => d.type === 'ball').map((d) => d.seq),
      [seq - 1, seq, seq + 1],
    )
    c.socket.terminate()
  }
  await assert.rejects(listen(relay, 0, 'https://other.example'), /403/)
  await assert.rejects(listen(relay, -1), /400/)
})
