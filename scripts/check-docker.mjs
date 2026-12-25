// Keep the user's Compose stack, ports, SQLite database and Gemini quota separate.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { measure } from './load-test.mjs'

const project = 'kbcheck-' + randomUUID()
const env = {
  ...process.env,
  AI_MODE: 'off',
  GEMINI_API_KEY: '',
  NODE_ENV: 'development',
  APP_ORIGIN: '',
  BALL_MS: '2500',
  DEMO_FANS: '0',
  HUB1_PORT: '0',
  HUB2_PORT: '0',
}
function compose(...args) {
  return execFileSync(
    'docker',
    ['compose', '-f', 'compose.yaml', '--env-file', '/dev/null', '-p', project, ...args],
    {
      env,
      encoding: 'utf8',
      stdio: ['ignore', args[0] === 'port' ? 'pipe' : 'inherit', 'inherit'],
    },
  )?.trim()
}
const origin = (hub) => 'http://' + compose('port', hub, '3000')
async function cursor(url) {
  const r = await fetch(url + '/api/matches', { signal: AbortSignal.timeout(5000) })
  assert.ok(r.ok)
  const seq = (await r.json()).matches[0].seq
  assert.ok(Number.isSafeInteger(seq))
  return seq
}

compose('config', '--quiet')
try {
  execFileSync('docker', ['info'], { stdio: 'ignore' })
} catch {
  console.error('Docker Engine is unavailable. Start Docker Desktop and wait for docker info to succeed.')
  process.exit(1)
}
try {
  compose('up', '--build', '--wait', '--wait-timeout', '180')
  const a = origin('hub1'),
    b = origin('hub2')
  const before = await cursor(a)
  assert.ok(Math.abs((await cursor(b)) - before) <= 1, 'Hubs have diverged')
  await measure(b)
  const saved = await cursor(a)
  assert.ok(saved > before)
  compose('down')
  compose('up', '--wait', '--wait-timeout', '180')
  const restored = await cursor(origin('hub1'))
  assert.ok(restored >= saved, 'Lost persisted deliveries')
  await wait(3500)
  assert.ok((await cursor(origin('hub2'))) > restored, 'Shared clock stopped after restart')
  console.log('Both hubs resumed the persisted stream after recreation.')
} finally {
  // Only this randomly named test stack ever receives --volumes.
  compose('down', '--volumes')
}
