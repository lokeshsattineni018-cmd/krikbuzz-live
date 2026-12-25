// Explicit non-network runner for environments where listen() is denied.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
process.env.KB_LOAD_STREAMS = '1'
await import('./streams.mjs')
const { measure } = await import('../../scripts/load-test.mjs')
const { start } = await import('../../server/index.mjs')
const dir = mkdtempSync(join(tmpdir(), 'kb-load-'))
const app = await start({
  path: join(dir, 'load.sqlite'),
  port: 0,
  host: '127.0.0.1',
  redis: '',
  ai: 'off',
  interval: 2500,
  seedFans: false,
})
try {
  console.log('Paired in-process streams only, no TCP or TLS.')
  await measure('ws://127.0.0.1:' + app.port + '/ws')
} finally {
  await app.close()
  rmSync(dir, { recursive: true, force: true })
}
