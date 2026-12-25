// Separate from npm test because this check needs a populated npm cache.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { composeOverride } from '../scripts/docker-context.mjs'
import { listen } from './support/app.mjs'

test('Full Docker check keeps the production build and exposes only disposable Redis on loopback', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-full-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { services } = JSON.parse(readFileSync(composeOverride(dir, false)))
  assert.deepEqual(services, { redis: { ports: ['127.0.0.1:0:6379'] } })
})

test('Cached Docker context serves history and WebSocket replay without native or model packages', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-offline-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { services } = JSON.parse(readFileSync(composeOverride(dir, true)))
  assert.deepEqual(services.hub1, services.hub2)
  const { context, args } = services.hub1.build
  assert.equal(args.DEPENDENCIES, 'cached')
  for (const f of ['.env', '.npmrc', 'models', 'data', '.git', 'history', 'node_modules']) {
    assert.equal(existsSync(join(context, f)), false, f)
  }
  // Mirror the Dockerfile's COPY into the app root, using only the staged tree.
  renameSync(join(context, 'runtime-deps'), join(context, 'node_modules'))
  const fromApp = createRequire(join(context, 'package.json'))
  for (const name of ['node-llama-cpp', 'tripilot-model-qwen', 'prettier']) {
    assert.equal(existsSync(join(context, 'node_modules', name)), false)
  }
  for (const name of ['ws', 'web-push', 'redis']) {
    assert.ok(fromApp.resolve(name).startsWith(realpathSync(join(context, 'node_modules')) + '/'))
  }
  assert.equal(typeof fromApp('redis').createClient, 'function')
  const { start } = await import(pathToFileURL(join(context, 'server/index.mjs')))
  const app = await start({
    path: ':memory:',
    ai: 'off',
    redis: '',
    port: 0,
    host: '127.0.0.1',
    interval: 60000,
  })
  t.after(() => app.close())
  const host = '127.0.0.1:' + app.port
  const res = await fetch('http://' + host + '/api/matches/demo/balls?since=228')
  assert.equal(res.status, 200)
  const { balls } = await res.json()
  assert.deepEqual(
    balls.map((b) => b.seq),
    [229, 230],
  )
  const fan = await listen({ ws: 'ws://' + host + '/ws?matchId=' }, 228)
  await fan.until((rows) => rows.some((d) => d.seq === 230))
  assert.deepEqual(
    fan.messages.filter((m) => m.type === 'ball'),
    balls,
  )
  fan.socket.terminate()
})
