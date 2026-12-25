// Install the locked portable runtime in a staging folder. Avoid fetching
// the desktop model weights or changing the developer's package manifest.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, cpSync, rmSync } from 'node:fs'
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
  cpSync(stage + '/node_modules', 'node_modules', { recursive: true })
} finally {
  rmSync(stage, { recursive: true, force: true })
}
execFileSync('npm', ['ci', '--prefix', 'cloud', '--ignore-scripts', '--no-audit', '--no-fund'], {
  stdio: 'inherit',
})
