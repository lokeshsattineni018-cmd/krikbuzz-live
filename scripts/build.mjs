import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const stripLabBlocks = (src) =>
  src.replace(/\/\* dev-lab-start \*\/[\s\S]*?\/\* dev-lab-end \*\//g, '')

const stripDirLab = (publicDir) => {
  for (const name of ['app.js', 'styles.css', 'views.js']) {
    const file = join(publicDir, name)
    if (!existsSync(file)) continue
    const clean = stripLabBlocks(readFileSync(file, 'utf8'))
    writeFileSync(file, clean)
  }
}

const roots = ['public', 'src', 'scripts', 'server', 'tests', 'deploy', 'api', 'cloud']
for (const dir of roots) {
  for (const file of readdirSync(dir, { recursive: true })) {
    if (file.startsWith('node_modules/')) continue
    if (/\.m?js$/.test(file)) execFileSync(process.execPath, ['--check', join(dir, file)])
  }
}

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
for (const icon of manifest.icons) assert.ok(existsSync('public' + icon.src), icon.src)

// Build check: verify every shipped runtime dependency and public asset has a matching entry in docs/credits.md.
const credits = readFileSync('docs/credits.md', 'utf8')
const readme = readFileSync('README.md', 'utf8')
const indexHtml = readFileSync('public/index.html', 'utf8')
const rootPkg = JSON.parse(readFileSync('package.json', 'utf8'))
const cloudPkg = JSON.parse(readFileSync('cloud/package.json', 'utf8'))
const allDeps = { ...rootPkg.dependencies, ...rootPkg.devDependencies }

assert.equal(
  Object.keys(allDeps).some((name) => name.includes('dicebear')),
  false,
  'Remove @dicebear packages once nothing ships DiceBear.',
)
assert.equal(existsSync('public/avatars'), false, 'Remove unused public/avatars directory.')
for (const doc of [credits, readme, indexHtml]) {
  assert.equal(/dicebear|\/lab\/avatars/i.test(doc), false, 'Remove stale DiceBear attribution after switching to jerseys.')
}

for (const dep of [...Object.keys(rootPkg.dependencies || {}), ...Object.keys(cloudPkg.dependencies || {})]) {
  assert.ok(credits.includes('`' + dep + '`'), `Shipped dependency missing from docs/credits.md: ${dep}`)
}

const shippedPublic = readdirSync('public', { recursive: true }).filter(
  (p) => !/^lab-/.test(p) && !/(^|\/)\./.test(p),
)
for (const file of shippedPublic) {
  if (/\.(?:ttf|woff2)$/i.test(file)) {
    const family = /inter/i.test(file) ? 'Inter' : /dmsans/i.test(file) ? 'DM Sans' : file
    assert.ok(credits.includes(family), `Shipped font missing from docs/credits.md: ${file}`)
  }
  if (/^assets\/|\.(?:webp|avif|png)$/i.test(file) || file === 'k.svg') {
    const base = file.split('/').pop()
    const family = base.startsWith('helmet-') ? 'helmet-' : base
    assert.ok(credits.includes(family), `Shipped asset missing from docs/credits.md: ${file}`)
  }
}
assert.ok(credits.includes('public/jersey.js'), 'Jersey provenance missing from docs/credits.md')
assert.ok(credits.includes('1415755.json'), 'Cricsheet fixture missing from docs/credits.md')
assert.ok(
  /cricsheet\.org/i.test(readme) && /opendatacommons\.org\/licenses\/by\/1-0/i.test(readme),
  'Cricsheet ODC-By 1.0 attribution missing from README.md',
)
assert.ok(
  /opendatacommons\.org\/licenses\/by\/1-0/i.test(credits),
  'Cricsheet ODC-By 1.0 license link missing from docs/credits.md',
)
assert.equal(
  /site-footer|Match replay dataset|<footer[^>]*>\s*<span>\s*Match replay/i.test(indexHtml),
  false,
  'Removed site-footer leaked back into public/index.html',
)

rmSync('dist', { recursive: true, force: true })
for (const f of [
  ...roots,
  'assets',
  'vercel.json',
  'package.json',
  'package-lock.json',
  'README.md',
  '.env.example',
  '.nvmrc',
  'Dockerfile',
  '.dockerignore',
  'compose.yaml',
  '.gitignore',
  '.npmrc',
]) {
  if (existsSync(f))
    cpSync(f, join('dist', f), {
      recursive: true,
      filter: (path) =>
        !path.includes('node_modules') &&
        !path.includes('third-party') &&
        !/(^|\/)\.env(?!\.example$)/.test(path) &&
        !(f === 'public' && /^public\/lab-/.test(path)),
    })
}
// Exclude every /lab/* route from docs and production dist output.
cpSync('docs', join('dist', 'docs'), { recursive: true })
stripDirLab(join('dist', 'public'))
for (const file of readdirSync('public', { recursive: true })) {
  assert.equal(/^lab-/.test(file), false, `Keep dev lab files outside public/: ${file}`)
}
for (const file of readdirSync(join('dist', 'public'), { recursive: true })) {
  assert.equal(/^lab-/.test(file), false, `Lab file shipped in dist/public: ${file}`)
  if (/\.(?:html|js|mjs|css)$/i.test(file)) {
    const body = readFileSync(join('dist', 'public', file), 'utf8')
    assert.equal(/\/lab\//.test(body), false, `/lab/* reference leaked into dist/public/${file}`)
  }
}
assert.equal(existsSync(join('dist', 'dev')), false, 'Dev lab directory must stay excluded from production dist/')
assert.equal(existsSync(join('dist', 'assets', 'third-party')), false, 'Unverified third-party jersey assets must stay excluded from dist/')
for (const file of readdirSync(join('dist', 'public'), { recursive: true })) {
  if (/\.(?:html|js|mjs|css)$/i.test(file)) {
    const body = readFileSync(join('dist', 'public', file), 'utf8')
    assert.equal(/svgrepo|soccer-jersey/i.test(body), false, `Third-party jersey reference leaked into dist/public/${file}`)
  }
}
const distVercel = readFileSync(join('dist', 'vercel.json'), 'utf8')
assert.equal(/\/lab\//.test(distVercel), false, '/lab/* route leaked into vercel.json')
assert.equal(/\/lab\//.test(readFileSync('public/sw.js', 'utf8')), false, '/lab/* route leaked into public/sw.js')
for (const file of readdirSync(join('dist', 'public'), { recursive: true })) {
  if (/\.m?js$/.test(file)) execFileSync(process.execPath, ['--check', join('dist', 'public', file)])
}

console.log('Node release is in dist/. Install dependencies with npm ci, then run npm start.')
