const KITS = {
  IND: { code: 'IND', name: 'India', primary: '#1D4FD8', secondary: '#FF9933', number: '#FFFFFF' },
  AUS: { code: 'AUS', name: 'Australia', primary: '#F0C419', secondary: '#2E7D32', number: '#1B3A12' },
  SA: { code: 'SA', name: 'South Africa', primary: '#0B6E4F', secondary: '#F59E0B', number: '#FFFFFF' },
}

const TEAM_ALIAS = {
  INDIA: 'IND',
  AUSTRALIA: 'AUS',
  'SOUTH AFRICA': 'SA',
}

export const DEMO_SQUAD_IDS = new Set([
  'ind:d-rao',
  'ind:k-shah',
  'ind:r-nair',
  'ind:a-verma',
  'ind:s-patel',
  'ind:m-dev',
  'ind:a-bose',
  'ind:a-kumar',
  'ind:d-roy',
  'ind:k-iyer',
  'ind:j-lal',
  'ind:s-shah',
  'aus:t-hayes',
  'aus:p-hill',
  'aus:n-wade',
  'aus:j-hart',
  'aus:b-reed',
  'aus:j-ward',
  'aus:c-kent',
  'aus:s-cole',
  'aus:e-lane',
  'aus:a-cole',
  'aus:m-lee',
  'aus:b-jones',
])

const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v],
  )

// Independently authored 58x58 cricket kit silhouette matching stripJersey() proportions.
const JERSEY_BODY_PATH =
  'M21 3Q29 5 37 3L47 7Q50 8 51 11L57 23 48 28 44 21 45 53Q29 57 13 53L14 21 10 28 1 23 7 11Q8 8 11 7Z'

const JERSEY_TRIM_MARKUP =
  '<path fill="#081831" opacity=".16" d="M14 21 10 28 1 23 11 22 14 14 16 27 23 31 17 30 19 44 14 52 25 49 19 54 13 53ZM44 21 48 28 57 23 47 22 44 14 42 29 36 37 42 33 41 46 33 50 45 53Z"/>' +
  '<path fill="#ffffff" opacity=".14" d="M3 20 10 8 22 4 17 8 11 10ZM37 4 48 8 54 18 47 11 39 9Z"/>' +
  '<path fill="var(--kit-secondary,#FF9933)" d="M1 23 2.4 20.2 11.6 25.1 10 28ZM57 23 55.6 20.2 46.4 25.1 48 28ZM21 3Q29 5 37 3Q36 10 29 13Q22 10 21 3"/>' +
  '<path fill="#101828" opacity=".78" d="M23 4Q29 6 35 4Q34 8 29 10Q24 8 23 4"/>' +
  '<path fill="var(--kit-secondary,#FF9933)" d="M14 47.5Q29 50 44 47.5L44.2 50.5Q29 53 13.8 50.5Z"/>' +
  '<path fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="0.9" d="M20 6 12 10 8 16M38 6 46 10 50 16"/>'

function hexLuminance(hex) {
  const raw = String(hex || '').trim()
  const match = raw.match(/^#([0-9a-f]{6})$/i)
  if (!match) return null
  const [r, g, b] = match[1].match(/../g).map((c) => {
    const s = parseInt(c, 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}

export function contrastRatio(hexA, hexB) {
  const la = hexLuminance(hexA)
  const lb = hexLuminance(hexB)
  if (la == null || lb == null) return 0
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export function pickNumberColor(primaryHex, preferredHex = '#FFFFFF') {
  if (contrastRatio(primaryHex, preferredHex) >= 4.5) return preferredHex
  return contrastRatio(primaryHex, '#FFFFFF') >= contrastRatio(primaryHex, '#081731') ? '#FFFFFF' : '#081731'
}

function teamMeta(team) {
  if (team && typeof team === 'object') {
    const code = String(team.code || TEAM_ALIAS[String(team.name || '').toUpperCase()] || 'TM').toUpperCase()
    const base = KITS[code] || { code, name: team.name || code, primary: '#334155', secondary: '#94A3B8', number: '#FFFFFF' }
    const primary = team.primary || base.primary
    const secondary = team.secondary || base.secondary
    const number = pickNumberColor(primary, team.number || base.number)
    return { code, name: team.name || base.name, primary, secondary, number }
  }
  const key = String(team || 'IND').trim().toUpperCase()
  const code = KITS[key] ? key : TEAM_ALIAS[key] || key
  const base = KITS[code] || { code, name: String(team || code), primary: '#334155', secondary: '#94A3B8', number: '#FFFFFF' }
  return { ...base, number: pickNumberColor(base.primary, base.number) }
}

export function jerseyPlayerId(name = '', team = '') {
  const code = teamMeta(team).code.toLowerCase()
  const slug = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return (code || 'tm') + ':' + (slug || 'player')
}

export function playerInitials(name = '') {
  const parts = String(name)
    .replace(/\./g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return 'PL'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts.at(-1)[0]).toUpperCase()
}

function fnv1a(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

export function jerseyMark({ id, player, name, team = 'IND', number, initials, fictional, real = false } = {}) {
  const displayName = String(player ?? name ?? 'Player').trim()
  const pid = id || jerseyPlayerId(displayName, team)
  if (real || initials) {
    return { id: pid, text: String(initials || playerInitials(displayName)).toUpperCase().slice(0, 3), isNumber: false }
  }
  if (number != null && String(number).trim() !== '') {
    return { id: pid, text: String(number).trim().slice(0, 3), isNumber: true }
  }
  if (fictional === true || DEMO_SQUAD_IDS.has(pid)) {
    const n = (fnv1a('1:' + pid) % 99) + 1
    return { id: pid, text: String(n), isNumber: true }
  }
  return { id: pid, text: playerInitials(displayName), isNumber: false }
}

export function resolveKit(team = 'IND', kitOverride = null) {
  const meta = teamMeta(kitOverride ? { ...teamMeta(team), ...kitOverride } : team)
  return meta
}

const CACHE = new Map()

export function PlayerJersey({
  id,
  player,
  name,
  team = 'IND',
  size = 56,
  number,
  initials,
  fictional,
  real = false,
  kit: kitOverride,
  slot,
  className = '',
} = {}) {
  const displayName = String(player ?? name ?? 'Player').trim()
  const px = Number(size) || 56
  const kit = resolveKit(team, kitOverride)
  const mark = jerseyMark({ id, player: displayName, team: kit.code, number, initials, fictional, real })
  const aria = mark.isNumber
    ? `Jersey for ${displayName}, ${kit.name}, number ${mark.text}`
    : `Jersey for ${displayName}, ${kit.name}, initials ${mark.text}`
  const uidBase = String(slot || `${mark.id}-${px}`).replace(/[^a-z0-9_-]/gi, '-')
  const cacheKey = `${uidBase}|${displayName}|${kit.code}|${kit.primary}|${kit.secondary}|${kit.number}|${px}|${mark.text}|${mark.isNumber}|${className}`
  const hit = CACHE.get(cacheKey)
  if (hit) return hit

  const clipId = `kj-c-${uidBase}`
  const gradId = `kj-g-${uidBase}`
  const fontSize = mark.text.length >= 3 ? 12 : 16
  const cls = ['player-jersey', `team-${kit.code.toLowerCase()}`, className].filter(Boolean).join(' ')
  const svg =
    `<svg viewBox="0 0 58 58" width="${px}" height="${px}" class="${esc(cls)}" role="img" aria-label="${esc(aria)}" ` +
    `style="--kit-primary:${kit.primary};--kit-secondary:${kit.secondary};--kit-number:${kit.number}">` +
    `<defs>` +
    `<clipPath id="${esc(clipId)}"><path d="${JERSEY_BODY_PATH}"/></clipPath>` +
    `<linearGradient id="${esc(gradId)}" x1="12%" y1="4%" x2="88%" y2="96%">` +
    `<stop offset="0%" stop-color="#ffffff" stop-opacity="0.20"/>` +
    `<stop offset="48%" stop-color="#ffffff" stop-opacity="0.02"/>` +
    `<stop offset="100%" stop-color="#081731" stop-opacity="0.16"/>` +
    `</linearGradient>` +
    `</defs>` +
    `<ellipse class="jersey-shadow" cx="29" cy="56.6" rx="15" ry="1.2" fill="rgba(8,23,49,0.18)"/>` +
    `<path d="${JERSEY_BODY_PATH}" fill="var(--kit-primary,#F0C419)"/>` +
    `<path d="${JERSEY_BODY_PATH}" clip-path="url(#${esc(clipId)})" fill="url(#${esc(gradId)})"/>` +
    JERSEY_TRIM_MARKUP +
    `<text x="29" y="38" text-anchor="middle" fill="var(--kit-number,#FFFFFF)" font-family="Inter,system-ui,sans-serif" font-weight="800" font-size="${fontSize}" style="font-variant-numeric:tabular-nums">${esc(mark.text)}</text>` +
    `</svg>`

  CACHE.set(cacheKey, svg)
  return svg
}

// The live feed supplies team identity but no verified shirt numbers.
export function stripJersey(player, team, size = 64) {
  const kit = resolveKit(team)
  const india = kit.code === 'IND'
  const trim = kit.secondary
  const label = esc(kit.name.toUpperCase())
  return `<svg class="player-jersey row-jersey" width="${size}" height="${size}" viewBox="0 0 58 58"
    role="img" aria-label="Jersey for ${esc(player)}, ${esc(kit.name)}" fill="${kit.primary}">
    <path d="M21 3Q29 5 37 3L47 7Q50 8 51 11L57 23 48 28 44 21 45 53Q29 57 13 53L14 21 10 28 1 23 7 11Q8 8 11 7Z"/>
    <path fill="#081831" opacity=".18" d="M14 21 10 28 1 23 11 22 14 14 16 27 23 31 17 30 19 44 14 52 25 49 19 54 13 53ZM44 21 48 28 57 23 47 22 44 14 42 29 36 37 42 33 41 46 33 50 45 53Z"/>
    <path fill="#fff" opacity=".17" d="M3 20 10 8 22 4 17 8 11 10ZM37 4 48 8 54 18 47 11 39 9ZM18 14 21 34 17 24ZM23 50 38 40 35 45ZM21 35 28 39 19 37Z"/>
    <path fill="${trim}" d="M1 23 2.4 20.2 11.6 25.1 10 28ZM57 23 55.6 20.2 46.4 25.1 48 28ZM21 3Q29 5 37 3Q36 10 29 13Q22 10 21 3"/>
    <path fill="#101828" opacity=".8" d="M23 4Q29 6 35 4Q34 8 29 10Q24 8 23 4"/>
    <path fill="none" stroke="${trim}" stroke-width="1.6" d="${india ? 'M21 4 10 9 6 16M37 4 48 9 52 16' : 'M21 4 14 16 17 45 14 53M37 4 44 16 41 45 44 53'}"/>
    <path fill="none" stroke="#fff" stroke-opacity=".45" d="M20 6 12 10 8 16M38 6 46 10 50 16M14 51Q29 54 44 51"/>
    <path fill="${trim}" d="M34 16h5v3l-2.5 2-2.5-2Z"/>
    <path fill="${kit.number}" d="M19 18l5-2-1 2-5 2Z"/>
    <text x="29" y="30" text-anchor="middle" fill="${kit.number}" font-size="${india ? 7 : 4.6}" font-weight="700" textLength="${india ? 21 : 24}" lengthAdjust="spacingAndGlyphs">${label}</text>
  </svg>`
}
