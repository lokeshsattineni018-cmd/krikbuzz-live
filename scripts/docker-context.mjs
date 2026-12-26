import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Create a fresh, portable tree from the lockfile. Never send the developer's
// node_modules, npm cache, credentials, database or model weights to Docker.
export function cachedContext(dir) {
  const context = join(dir, 'context')
  mkdirSync(context)
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  delete pkg.dependencies['node-llama-cpp']
  delete pkg.dependencies['tripilot-model-qwen']
  writeFileSync(join(context, 'package.json'), JSON.stringify(pkg))
  cpSync('package-lock.json', join(context, 'package-lock.json'))
  execFileSync(
    'npm',
    [
      'ci',
      '--offline',
      '--ignore-scripts',
      '--omit=dev',
      '--no-fund',
      '--no-audit',
      '--userconfig=/dev/null',
    ],
    { cwd: context, stdio: 'inherit' },
  )
  const modules = join(context, 'node_modules')
  const native = readdirSync(modules, { recursive: true }).find((name) => name.endsWith('.node'))
  if (native) throw Error('Cannot use a native module in a portable Docker check: ' + native)
  renameSync(modules, join(context, 'runtime-deps'))
  for (const file of ['Dockerfile', 'public', 'src', 'server', 'scripts']) {
    cpSync(file, join(context, file), {
      recursive: true,
      verbatimSymlinks: true,
      filter: (p) =>
        !/(^|\/)(\.env[^/]*|\.npmrc|[^/]*\.sqlite[^/]*|[^/]*\.log)$/.test(p) &&
        !/(^|\/)public\/lab-/.test(p),
    })
  }
  return context
}

export function composeOverride(dir, cached) {
  const services = { redis: { ports: ['127.0.0.1:0:6379'] } }
  if (cached) {
    const build = { context: cachedContext(dir), args: { DEPENDENCIES: 'cached' } }
    services.hub1 = { build }
    services.hub2 = { build }
  }
  const file = join(dir, 'check.json')
  writeFileSync(file, JSON.stringify({ services }))
  return file
}
