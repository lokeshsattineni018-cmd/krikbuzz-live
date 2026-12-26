// Direct-origin post-deploy verification: health, auth, contracts, PWA, WSS replay, and 50-client load.
import assert from 'node:assert/strict'
import { check } from './post-deploy.mjs'
import { verify } from './live-check.mjs'
import { measure } from './load-test.mjs'

export async function verifyDirect(
  input,
  {
    durationMs = 300000,
    admin = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD),
    skipLoad = false,
    strict = true,
    report = console.log,
  } = {},
) {
  if (!input) throw Error('Supply the HTTPS origin of the direct host (e.g. https://match.example.org).')
  await check(input, report)
  await verify(input, { fan: true, admin, report })
  if (skipLoad) return null
  const result = await measure(input, report, durationMs)
  if (strict) {
    assert.ok(result.live.maxMs < 800, 'Live max latency exceeded 800 ms: ' + result.live.maxMs)
    assert.ok(result.maxGapMs < 2500, 'Stored interval exceeded 2500 ms: ' + result.maxGapMs)
    assert.ok(result.maxArrivalGapMs < 2500, 'Arrival gap exceeded 2500 ms: ' + result.maxArrivalGapMs)
  }
  return result
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const url = args.find((a) => !a.startsWith('-'))
  try {
    await verifyDirect(url, {
      durationMs: args.includes('--quick') ? 60000 : 300000,
      skipLoad: args.includes('--skip-load'),
      strict: !args.includes('--no-strict'),
    })
  } catch (e) {
    console.error('Direct origin verification failed:', e.message)
    process.exitCode = 1
  }
}
