import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

// Exercise the overridden dependency through the actual cmake-js downloader.
// Only the response is simulated, using two harmless files built for this test.
test('cmake-js extracts only the requested headers with the patched tar dependency', async (t) => {
  const llama = createRequire(import.meta.resolve('node-llama-cpp'))
  const downloader = llama.resolve('cmake-js/lib/downloader.js')
  const cmake = createRequire(downloader)
  const Downloader = llama(downloader)
  const tar = cmake('tar')
  const [major, minor, patch] = cmake('tar/package.json').version.split('.').map(Number)
  assert.ok(major > 8 || (major === 8 && (minor > 0 || patch >= 2)), 'tar must be >= 8.0.2')
  const tmp = await mkdtemp(join(tmpdir(), 'kb-headers-'))
  t.after(() => rm(tmp, { recursive: true, force: true }))
  const cwd = join(tmp, 'out')
  const file = join(tmp, 'headers.tar.gz')
  await mkdir(cwd)
  await mkdir(join(tmp, 'node'))
  await writeFile(join(tmp, 'node', 'sample.h'), '#define SAMPLE 1\n')
  await writeFile(join(tmp, 'node', 'other.txt'), 'skip')
  await tar.create({ file, cwd: tmp, gzip: true }, ['node/sample.h', 'node/other.txt'])
  const data = await readFile(file)
  t.mock.method(globalThis, 'fetch', async () => new Response(data))
  const sum = createHash('sha256').update(data).digest('hex')
  const result = await new Downloader().downloadTgz('https://example.invalid/headers.tar.gz', {
    hash: 'sha256',
    sum,
    cwd,
    strip: 1,
    filter: (path) => path.endsWith('.h'),
  })
  assert.equal(result, sum)
  assert.deepEqual(await readdir(cwd), ['sample.h'])
  assert.equal(await readFile(join(cwd, 'sample.h'), 'utf8'), '#define SAMPLE 1\n')
})
