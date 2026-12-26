import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './support/app.mjs'
import { verify } from '../scripts/live-check.mjs'

test('A protected deployment or HTML shell never gets writes', async (t) => {
  const seen = []
  for (const response of [
    new Response(null, { status: 302, headers: { location: 'https://example.org/login' } }),
    new Response('<html>Login</html>'),
    Response.json({ status: 'ok', extra: true }),
  ]) {
    const original = global.fetch
    global.fetch = async (url, init) => {
      seen.push([url, init.method, init.redirect])
      return response
    }
    try {
      await assert.rejects(
        verify('https://example.org', { fan: true }),
        /HTTP 302|expected JSON|Health response mismatch/,
      )
    } finally {
      global.fetch = original
    }
  }
  assert.deepEqual(seen, Array(3).fill(['https://example.org/api/health', 'GET', 'manual']))
})
test('Anonymous gates precede the opt-in live fan contract', { timeout: 30000 }, async (t) => {
  const app = await setup(t, { interval: 130, seedFans: false })
  await verify(app.url, { fan: true, report: (s) => t.diagnostic(s) })
})
