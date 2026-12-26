// Install the locked portable runtime in a staging folder. Avoid fetching
// the desktop model weights or changing the developer's package manifest.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, cpSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import pkg from '../package.json' with { type: 'json' }
const stage = mkdtempSync('.kb-build-')
try {
  const dependencies = { ...pkg.dependencies }
  delete dependencies['node-llama-cpp']
  delete dependencies['tripilot-model-qwen']
  writeFileSync(stage + '/package.json', JSON.stringify({ ...pkg, dependencies }))
  cpSync('package-lock.json', stage + '/package-lock.json')
  execFileSync('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: stage,
    stdio: 'inherit',
  })
  // Cached builds may already contain CLI links pointing at a previous stage.
  // The function imports packages directly and needs no command shims.
  cpSync(resolve(stage, 'node_modules'), resolve('node_modules'), {
    recursive: true,
    verbatimSymlinks: true,
    filter: path => !path.endsWith('/.bin'),
  })
} finally {
  rmSync(stage, { recursive: true, force: true })
}
execFileSync('npm', ['ci', '--prefix', 'cloud', '--ignore-scripts', '--no-audit', '--no-fund'], {
  stdio: 'inherit',
})
