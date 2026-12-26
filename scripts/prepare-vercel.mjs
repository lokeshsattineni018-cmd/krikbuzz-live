import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import pkg from '../package-lock.json' with { type: 'json' }

export function prepare(backend, seconds = 300, dir = 'vercel-site') {
  const url = new URL(backend)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw Error('Supply a dedicated HTTPS backend origin with no credentials or path.')
  if (![300, 600].includes(seconds)) throw Error('Choose 300 or 600 seconds.')
  const origin = url.origin
  mkdirSync(join(dir, 'api'), { recursive: true })
  cpSync('public', join(dir, 'public'), {
    recursive: true,
    filter: (p) => !/^public\/lab-/.test(p),
  })
  for (const name of ['app.js', 'styles.css', 'views.js']) {
    const file = join(dir, 'public', name)
    if (!existsSync(file)) continue
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(/\/\* dev-lab-start \*\/[\s\S]*?\/\* dev-lab-end \*\//g, ''),
    )
  }
  function json(file, data) {
    writeFileSync(join(dir, file), JSON.stringify(data, null, 2) + '\n')
  }
  json('package.json', {
    name: 'krikbuzz-web',
    private: true,
    type: 'module',
    engines: { node: '24.x' },
    dependencies: { ws: pkg.packages['node_modules/ws'].version },
  })
  json('vercel.json', {
    framework: null,
    outputDirectory: 'public',
    buildCommand: null,
    functions: { 'api/socket.js': { maxDuration: seconds } },
    rewrites: [
      { source: '/ws', destination: '/api/socket' },
      ...['health', 'auth/:path*', 'matches/:path*', 'admin/:path*'].map((path) => ({
        source: '/api/' + path,
        destination: origin + '/api/' + path,
      })),
      ...['live', 'scorecard', 'predict', 'leaderboard', 'chat', 'ask'].map((name) => ({
        source: '/' + name,
        destination: '/index.html',
      })),
    ],
    headers: [
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' wss:; img-src 'self' data:",
          },
        ],
      },
    ],
  })
  writeFileSync(
    join(dir, 'api/socket.js'),
    readFileSync('deploy/gateway.mjs', 'utf8') + '\nexport default gateway(' + JSON.stringify(origin) + ')\n',
  )
}
if (import.meta.main) {
  prepare(process.argv[2], Number(process.argv[3] || 300))
  console.log('Prepared vercel-site/. No deployment was made.')
}
