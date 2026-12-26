// Run after the portable install in a disposable checkout. A real PostgreSQL
// connection is mandatory here, and the smoke writes must stay local.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { check } from '../scripts/post-deploy.mjs'
import config from '../vercel.json' with { type: 'json' }

test('Portable Vercel entry serves the contract without desktop dependencies', async (t) => {
  const url = new URL(process.env.KB_TEST_POSTGRES)
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname))
  assert.equal(existsSync('node_modules/node-llama-cpp'), false)
  assert.equal(existsSync('node_modules/tripilot-model-qwen'), false)
  assert.equal(config.functions['api/server.js'].maxDuration, 300)
  assert.equal(config.outputDirectory, 'public')
  process.env.DATABASE_URL = url.href
  process.env.NODE_ENV = 'production'
  delete process.env.GEMINI_API_KEY
  delete process.env.APP_ORIGIN
  const { default: server } = await import('../api/server.js')
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  await check(base, t.diagnostic.bind(t))
  const matches = await fetch(base + '/api/server?kbroute=api%2Fmatches&path=matches')
  assert.equal((await matches.json()).matches[0].id, 'demo')
  const oversize = await fetch(base + '/api/server?kbroute=api%2Fauth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'a'.repeat(9000) }),
  })
  assert.equal(oversize.status, 413)
})
