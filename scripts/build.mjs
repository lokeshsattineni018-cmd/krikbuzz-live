import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import assert from 'node:assert/strict'

if (existsSync('node_modules/@dicebear/core')) {
  const { generateAll } = await import('./generate-avatars.mjs')
  generateAll()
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
rmSync('dist', { recursive: true, force: true })
for (const f of [
  ...roots,
  'docs',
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
      filter: (path) => !path.includes('node_modules') && !/(^|\/)\.env(?!\.example$)/.test(path),
    })
}
console.log('Node release is in dist/. Install dependencies with npm ci, then run npm start.')
