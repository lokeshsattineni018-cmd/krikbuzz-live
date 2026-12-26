import { AVATAR_STYLE, ROSTER_SLUGS } from './avatar-roster.js'

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v])

export function hashId(id = '') {
  let h = 2166136261
  const s = String(id).trim().toLowerCase()
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function stableSeed(id = '') {
  const s = String(id).trim().toLowerCase()
  return hashId(s + ':1').toString(16).padStart(8, '0') + hashId(s + ':2').toString(16).padStart(8, '0')
}

export function avatarInitials(name = '') {
  const parts = String(name)
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return 'PL'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts.at(-1)[0]).toUpperCase()
}

export function avatarPlayerId(name = '', team = '') {
  return [team, name]
    .filter(Boolean)
    .join(':')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:]+/g, '-')
}

export function playerSlug(canonical = '') {
  return String(canonical)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const KITS = {
  IND: {
    name: 'India',
    bg0: '#edf4ff',
    bg1: '#d2e2fc',
    hi: '#2f72eb',
    base: '#1254d4',
    shade: '#0a338a',
    collar: '#ea580c',
    trim: '#fb923c',
    ring: '#1d62e6',
    ink: '#ffffff',
  },
  AUS: {
    name: 'Australia',
    bg0: '#fef9e6',
    bg1: '#efe1a4',
    hi: '#f7d54a',
    base: '#e4b714',
    shade: '#b08708',
    collar: '#0f6d43',
    trim: '#168755',
    ring: '#c89b09',
    ink: '#082c1b',
  },
  SA: {
    name: 'South Africa',
    bg0: '#e9f7f0',
    bg1: '#c6e5d5',
    hi: '#17915b',
    base: '#0b6d42',
    shade: '#06482b',
    collar: '#eab308',
    trim: '#facc15',
    ring: '#0d7a4a',
    ink: '#ffffff',
  },
}

const DEFAULT_KIT = {
  name: 'Squad',
  bg0: '#eef2f6',
  bg1: '#d4dde8',
  hi: '#475569',
  base: '#334155',
  shade: '#1e293b',
  collar: '#0284c7',
  trim: '#38bdf8',
  ring: '#475569',
  ink: '#ffffff',
}

const FALLBACK_SKINS = [
  ['#fde4d3', '#f0c4a6', '#ce9572'],
  ['#f6d5bc', '#e2ae88', '#bc8159'],
  ['#ecc2a1', '#d3986e', '#a76c44'],
  ['#d6a47e', '#ba7e54', '#8d5530'],
  ['#b8825d', '#99623e', '#6f4022'],
  ['#8e5c3e', '#6f4128', '#4c2915'],
]

function fallbackVectorUri(seed, kit, playerName, canonical) {
  const h = hashId(seed)
  const [skHi, skBase, skShade] = FALLBACK_SKINS[h % FALLBACK_SKINS.length]
  const jerseyNo = String((hashId(canonical + ':num') % 98) + 1).padStart(2, '0')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">` +
    `<defs><clipPath id="c"><circle cx="80" cy="80" r="76"/></clipPath></defs>` +
    `<circle cx="80" cy="80" r="76" fill="${kit.bg0}"/>` +
    `<g clip-path="url(#c)">` +
    `<path fill="${kit.base}" d="M36 160c2-21 10-37 26-44l18 6 18-6c16 7 24 23 26 44Z"/>` +
    `<path fill="${kit.collar}" d="M62 115l18 15 18-15-5-4-13 10-13-10Z"/>` +
    `<ellipse cx="80" cy="116" rx="30" ry="7" fill="#0f172a" opacity=".2"/>` +
    `<circle cx="80" cy="64" r="46" fill="${skBase}" stroke="${skShade}" stroke-width="1.2"/>` +
    `<ellipse cx="66" cy="54" rx="22" ry="18" fill="${skHi}" opacity=".32"/>` +
    `<path fill="#1e293b" d="M34 55c0-26 19-41 46-41s46 15 46 41h-8c-4-14-14-21-38-21s-34 7-38 21Z"/>` +
    `<circle cx="65" cy="68" r="4" fill="#0f172a"/><circle cx="95" cy="68" r="4" fill="#0f172a"/>` +
    `<path fill="none" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round" d="M69 86q11 8 22 0"/>` +
    `<text x="64" y="147" fill="${kit.ink}" font-family="Inter,system-ui,sans-serif" font-size="14" font-weight="800" text-anchor="middle">${jerseyNo}</text>` +
    `</g>` +
    `<circle cx="80" cy="80" r="76" fill="none" stroke="${kit.ring}" stroke-opacity=".8" stroke-width="2.4"/>` +
    `</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

const COMPARE_STYLES = new Set(['big-smile', 'big-ears'])
const SEED_SRC_CACHE = new Map()
const AVATAR_CACHE = new Map()

/**
 * Reusable vector avatar component backed by pre-generated local DiceBear CC0 SVGs
 * (and a deterministic offline vector fallback for unseen seeds).
 */
export function PlayerAvatar({
  id,
  player,
  name = '',
  team = '',
  role = '',
  size = 64,
  badge,
  className = '',
  decorative = false,
  style = '',
} = {}) {
  const playerName = player || name || 'Player'
  const teamCode = String(team).trim().toUpperCase()
  const kitKey = KITS[teamCode] ? teamCode : 'DEFAULT'
  const kit = KITS[kitKey] || DEFAULT_KIT
  const px = Math.max(24, Number(size) || 64)
  const canonical = id || avatarPlayerId(playerName, teamCode)
  const seed = stableSeed(canonical)
  const slug = playerSlug(canonical)
  const shirtText = badge ?? avatarInitials(playerName)
  const styleKey = COMPARE_STYLES.has(style) ? style : ''
  const cacheKey = `${seed}|${kitKey}|${px}|${shirtText}|${styleKey}|${className}|${decorative ? 1 : 0}`

  const cached = AVATAR_CACHE.get(cacheKey)
  if (cached) return cached

  const srcKey = `${seed}|${kitKey}|${shirtText}|${styleKey}`
  let src = SEED_SRC_CACHE.get(srcKey)
  if (!src) {
    if (styleKey && ROSTER_SLUGS.has(slug)) {
      src = `/avatars/compare/${styleKey}/${slug}.svg`
    } else if (ROSTER_SLUGS.has(slug)) {
      src = `/avatars/${slug}.svg`
    } else {
      src = fallbackVectorUri(seed, kit, playerName, canonical)
    }
    SEED_SRC_CACHE.set(srcKey, src)
  }

  const label = `Avatar for ${playerName}, ${teamCode ? kit.name : 'Match'}`
  const cls = ['player-avatar', className].filter(Boolean).join(' ')
  const a11yAttrs = decorative ? 'alt="" aria-hidden="true"' : `alt="${esc(label)}"`
  const out = `<img src="${esc(src)}" width="${px}" height="${px}" class="${esc(cls)}" ${a11yAttrs} decoding="sync" style="--kit-ring:${kit.ring}" />`

  AVATAR_CACHE.set(cacheKey, out)
  return out
}

export { KITS, AVATAR_STYLE, ROSTER_SLUGS }
