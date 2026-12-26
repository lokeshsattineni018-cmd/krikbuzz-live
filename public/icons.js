const I = {
  bell: '<path d="M18.7 10a6.7 6.7 0 0 0-13.4 0c0 5.4-2.3 5.6-2.3 7a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1c0-1.4-2.3-1.6-2.3-7Z M10 21a3 3 0 0 0 4 0M12 2v1"/>',
  live: '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M7.8 7.7a6 6 0 0 0 0 8.6m8.4-8.6a6 6 0 0 1 0 8.6M5 4.8a10 10 0 0 0 0 14.4M19 4.8a10 10 0 0 1 0 14.4"/>',
  score:
    '<rect x="3.3" y="4" rx="3" width="17.4" height="16.6"/><path d="M3.5 9.6h17M9 10v10M12.8 13.4h4.4M12.8 16.9h4.4"/>',
  target:
    '<path d="M20.65 10a9 9 0 1 1-6.6-6.7M16.9 11.5a5 5 0 1 1-4.3-4.44M12 12l5.6-5.6M17 7l.35-3.1L20 1.4l.2 2.45 2.5.18L20 6.7Z"/>',
  cup: '<path d="M6 3h12v5c0 4.8-2.5 8-6 8s-6-3.2-6-8ZM6 5H2c0 4.3 1.6 6.4 5 7m11-7h4c0 4.3-1.6 6.4-5 7m-5 4v5m-4 0h8"/>',
  chat: '<path d="M21 11.8a9 9 0 0 1-9.4 8.8c-1.6 0-2.9-.4-4.3-1L2.8 21l1.5-4.4A8.2 8.2 0 0 1 3 12a9 9 0 0 1 18-.2Z M7.8 12h.1m4.1 0h.1m4.1 0h.1"/>',
  ask: '<path stroke-width="2.35" d="M3 10v4m4.5-8v12M12 2.5v19M16.5 7v10M21 10v4"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  check: '<path stroke-width="2.6" d="m4 13 5 5L20 6"/>',
  arrow: '<path d="M3.8 12h16M13 5l7 7-7 7"/>',
  bat: '<path d="M15.5 5.3l3.4 3.4-12.7 13a1 1 0 0 1-1.6 0l-2.5-2.5a1 1 0 0 1 .2-1.6L15.5 5.3z" fill="currentColor"/><path stroke-width="2.75" d="M17 7l5-5"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M3.2 13.3c3-3.9 6.1-6.7 10.1-10.1m-7 16.3c3.4-5.3 7.4-9.3 13.2-13.2M10 20.7c3.7-4 6.7-7.4 10.7-10.7"/>',
  mic: '<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 11.5a7 7 0 0 0 14 0M12 19v3M9 22h6"/>',
  send: '<path d="m21 3-7 18-3.4-7.6L3 10Z M10.6 13.4 21 3"/>',
  sync: '<path d="M4 9a8.5 8.5 0 0 1 14-3l2.4 3m.2-5v5h-5M20 15a8.5 8.5 0 0 1-14 3l-2.4-3M3.4 20v-5h5"/>',
  pin: '<path d="m3 21 6-6m-5-5 10 10c-.3-2.5.3-4.8 1.5-6.3l3.8-3.8 1.7.2L14 3l.1 1.7-3.8 3.8C8.9 9.6 6.3 10.5 4 10Z"/>',
  shield: '<path d="m12 2 8 3v6c0 5-3 8.4-8 11-5-2.6-8-6-8-11V5z M8.5 11.7l2.4 2.3 4.8-5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  dots: '<path stroke-width="3" d="M5 12h.05M12 12h.05M19 12h.05"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  reply: '<path d="M3 10h10a7 7 0 0 1 7 7v2M9 4l-6 6 6 6"/>',
}
I.x = '<path d="m6 6 12 12M6 18 18 6"/>'
I.play = '<path d="M7.5 4.3 20 12 7.5 19.7Z" fill="currentColor" stroke-width="1"/>'
I.pause = '<path d="M8 5v14M16 5v14" stroke-width="3.5"/>'
I.restart = '<path d="M4 5v6h6M5 11a8 8 0 1 1 1 5"/>'
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`
Object.assign(I, {
  search: '<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5 5"/>',
  bars: '<path stroke-width="3.4" d="M4 19v-5m8 5V9m8 10V3"/>',
  circlePlay: '<circle cx="12" cy="12" r="10.4"/><path d="M10 7.8 16 12l-6 4.2Z"/>',
  people:
    '<circle cx="9" cy="8" r="3.25"/><path d="M15 5a3.2 3.2 0 0 1 0 6M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1m1-6a5 5 0 0 1 5 5v1"/>',
  heart:
    '<path d="M20.6 5.7A5.3 5.3 0 0 0 12 6.9 5.3 5.3 0 0 0 3.4 5.7c-2 2.2-1.7 5.6.3 7.8l8.3 7.9 8.3-7.9c2-2.2 2.3-5.6.3-7.8Z"/>',
  smile: '<circle cx="12" cy="12" r="9.5"/><path d="M8 14q4 5 8 0M9 9v.55M15 9v.55"/>',
  sendup: '<path stroke-width="2.25" d="M12 20V4m-7 7 7-7 7 7"/>',
  trend: '<path d="m2 17 7-7 4 4 8-8m-6 0h6v6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2"/>',
  crown: '<path d="m3 6 5 4 4-7 4 7 5-4-2 11H5zM5 20h14"/>',
  star: '<path d="M12 2c0 6.6 3.4 10 10 10-6.6 0-10 3.4-10 10 0-6.6-3.4-10-10-10 6.6 0 10-3.4 10-10Z" fill="currentColor"/>',
  filter: '<path d="M3 6h18M6 12h12m-9 6h6"/>',
  board: '<path d="M4 20V10h5v10m0-10V4h6v16m0-7h5v7M2 20h20"/>',
  headphones:
    '<path d="M3 13V11a9 9 0 0 1 18 0v2"/><rect x="3" y="12" width="5" height="8" rx="1.5"/><rect x="16" y="12" width="5" height="8" rx="1.5"/>',
  bookmark: '<path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5Z"/>',
  cross: '<path d="m6 6 12 12M6 18 18 6"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M5 11H3v10h18V11h-2"/>',
  flash: '<path d="M13.5 2 4 14h7L10 22l10-13h-7Z" fill="currentColor"/>',
})
const flag = (ind = true) =>
  `<svg viewBox="0 0 28 20" class="flag">${
    ind
      ? `<path fill="#fc9239" d="M0 0H28V20H0Z"/><path fill="#fff" d="M0 6.67H28V14H0Z"/><path fill="#17a562" d="M0 13.4H28V20H0Z"/><circle cx="14" cy="10" r="2.8" fill="none" stroke="#194697" stroke-width=".7"/><path d="M11 10h6m-3-3v6m-2-5 4 4m0-4-4 4" stroke="#194697" stroke-width=".6"/>`
      : `<rect width="28" height="20" fill="#0a3893"/><path d="m0 0 13 10M13 0 0 10" stroke="#fff" stroke-width="2"/><path d="m0 0 13 10M13 0 0 10" stroke="#e5354f" stroke-width=".8"/><path d="M6.5 0v10M0 5h13" stroke="white" stroke-width="3.3"/><path d="M6.5 0v10M0 5h13" stroke="#de1645" stroke-width="2"/>${[
          [6, 15, 1.8],
          [20, 4, 1.2],
          [17, 9, 1],
          [21, 16, 1.2],
          [24, 7, 1.1],
          [23, 11, 0.7],
        ]
          .map(
            ([x, y, r]) =>
              `<path fill="white" transform="translate(${x} ${y}) scale(${r * 0.5})" d="M0-3 1-1 2-2 1.5-.2 3 .8 1 1 .9 3 0 1.7-1.4 3-1 1-3 .5-1-.4-2-2-.7-1Z"/>`,
          )
          .join('')}`
  }</svg>`
const escSvg = (s = '') =>
  String(s).replace(/[&<>"']/g, (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v])

const stableHash = (id = '') => {
  let h = 2166136261
  const s = String(id).trim().toLowerCase()
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export const playerInitials = (name = '') => {
  const parts = String(name)
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return 'P'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts.at(-1)[0]).toUpperCase()
}

export const canonicalPlayerId = (name = '', team = '') =>
  [team, name]
    .filter(Boolean)
    .join(':')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:]+/g, '-')

const KIT_THEMES = {
  IND: { bg: '#e8f1ff', ring: '#bfd5fc', jersey: '#1254d4', trim: '#f97316', hat: '#0e47b5', ink: '#ffffff' },
  AUS: { bg: '#fbf6dc', ring: '#e4d692', jersey: '#ecc018', trim: '#0f6d43', hat: '#0f6d43', ink: '#0b3522' },
}
const DEFAULT_KIT = {
  bg: '#eef2f7',
  ring: '#cbd5e1',
  jersey: '#334155',
  trim: '#0284c7',
  hat: '#1e293b',
  ink: '#ffffff',
}

const SKIN_TONES = [
  ['#f4c7a6', '#e2ad87'],
  ['#eab28b', '#d49870'],
  ['#d8976e', '#be7d55'],
  ['#f8d3b8', '#e3b899'],
  ['#c5845d', '#a96b47'],
]
const HAIR_INK = ['#182234', '#2d231e', '#463329', '#1e293b']
const HAIR_PATHS = [
  'M23 24c0-6.8 4-9.5 9-9.5s9 2.7 9 9.5c-2.3-3-5.2-4.4-9-4.4s-6.7 1.4-9 4.4z',
  'M22.5 23.5c0-6 4.1-9 9.5-9 5.5 0 9.5 3.1 9.5 9-2-2.2-4.5-3.4-7-3.4-3.1 0-6.8-1-12 3.4z',
  'M22.5 24.2c-.3-5.9 2.9-9.7 8.4-10.2 6.2-.6 10.7 3 10.6 10.2-2.2-2.9-4.6-4.1-9.5-4.1-3.8 0-6.9 1.4-9.5 4.1z',
  'M22.5 24c0-4.9 2-8.2 5-9.2 1.8-.6 6.2-.7 8.6.2 3.4 1.3 5.4 4.3 5.4 9-1.9-2.8-5.2-4.2-9.5-4.2s-7.6 1.4-9.5 4.2z',
  'M22.8 23.6c.4-5.7 3.7-9.1 9.2-9.1 5.6 0 8.9 3.4 9.2 9.1-1.6-2.4-4-3.9-6.6-3.9-2.2 0-3.4 1.2-5.4 1.2-2.3 0-4.4-1-6.4 2.7z',
]
const HEADWEAR = ['none', 'cap', 'visor', 'sunhat']

function headwearMarkup(kind, kit) {
  if (kind === 'cap') {
    return (
      `<path fill="${kit.hat}" stroke="#0b1b34" stroke-width="1.8" d="M21.5 21.2C23 15 27 12.2 32 12.2s9 2.8 10.5 9Z"/>` +
      `<path fill="${kit.trim}" stroke="#0b1b34" stroke-width="1.8" d="M21 21.2h23.5c0 1.4-1.3 2.3-3 2.3H21Z"/>` +
      `<circle cx="32" cy="17" r="1.4" fill="${kit.trim}"/>`
    )
  }
  if (kind === 'visor') {
    return (
      `<path fill="${kit.hat}" stroke="#0b1b34" stroke-width="1.8" d="M22.5 19.5h19v3h-19z"/>` +
      `<path stroke="#0b1b34" stroke-width="1.8" d="M21 22.5h23.5"/>` +
      `<path stroke="${kit.trim}" stroke-width="1.8" d="M26 21h12"/>`
    )
  }
  if (kind === 'sunhat') {
    return (
      `<path fill="#f8fafc" stroke="#0b1b34" stroke-width="1.8" d="M23.5 20.5c1-5.2 4-7.8 8.5-7.8s7.5 2.6 8.5 7.8Z"/>` +
      `<path stroke="${kit.hat}" stroke-width="2.2" d="M24 19.2h16"/>` +
      `<ellipse cx="32" cy="21" rx="14" ry="2.2" fill="#f8fafc" stroke="#0b1b34" stroke-width="1.8"/>`
    )
  }
  return ''
}

export function PlayerAvatar({
  id,
  name = '',
  team = '',
  role = '',
  size = 64,
  decorative = false,
  className = '',
} = {}) {
  const key = id || canonicalPlayerId(name, team)
  const h = stableHash(key)
  const teamKey = String(team).trim().toUpperCase()
  const kit =
    teamKey === 'IND' || teamKey === 'INDIA'
      ? KIT_THEMES.IND
      : teamKey === 'AUS' || teamKey === 'AUSTRALIA'
        ? KIT_THEMES.AUS
        : DEFAULT_KIT
  const [skin, shade] = SKIN_TONES[h % SKIN_TONES.length]
  const hairInk = HAIR_INK[(h >>> 3) % HAIR_INK.length]
  const hairPath = HAIR_PATHS[(h >>> 5) % HAIR_PATHS.length]
  const wear = HEADWEAR[(h >>> 8) % HEADWEAR.length]
  const initials = playerInitials(name)
  const a11y = [name || 'Player', team ? `(${teamKey})` : '', role].filter(Boolean).join(' ')
  const cls = ['player-avatar', className].filter(Boolean).join(' ')
  const labelAttrs = decorative
    ? 'aria-hidden="true"'
    : `role="img" aria-label="${escSvg(a11y)}"`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" class="${escSvg(cls)}" ${labelAttrs} fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    (decorative ? '' : `<title>${escSvg(a11y)}</title>`) +
    `<circle cx="32" cy="32" r="29" fill="${kit.bg}" stroke="${kit.ring}" stroke-width="1.8"/>` +
    `<path fill="${kit.jersey}" stroke="#0b1b34" stroke-width="1.8" d="M12 53a29 29 0 0 0 40 0c-2-9.5-10-13.5-20-13.5S14 43.5 12 53"/>` +
    `<path stroke="${kit.trim}" stroke-width="2" d="M25.5 40.2 32 45l6.5-4.8"/>` +
    `<rect x="28" y="34" width="8" height="7" rx="3" fill="${shade}" stroke="#0b1b34" stroke-width="1.8"/>` +
    `<circle cx="22.5" cy="27" r="2.2" fill="${skin}" stroke="#0b1b34" stroke-width="1.8"/>` +
    `<circle cx="41.5" cy="27" r="2.2" fill="${skin}" stroke="#0b1b34" stroke-width="1.8"/>` +
    `<rect x="23" y="16" width="18" height="20" rx="9" fill="${skin}" stroke="#0b1b34" stroke-width="1.8"/>` +
    (wear === 'cap' || wear === 'sunhat'
      ? ''
      : `<path fill="${hairInk}" stroke="#0b1b34" stroke-width="1.8" d="${hairPath}"/>`) +
    `<circle cx="28" cy="25.8" r="1.15" fill="#0b1b34"/>` +
    `<circle cx="36" cy="25.8" r="1.15" fill="#0b1b34"/>` +
    `<path stroke="#0b1b34" stroke-width="1.8" d="M26.5 23.2h2.8m5.4 0h2.8m-8.1 7.3q2.6 1.8 5.2 0"/>` +
    headwearMarkup(wear, kit) +
    `<circle cx="32" cy="32" r="29" stroke="#0b1b34" stroke-width="1.8"/>` +
    `<text x="32" y="54.2" fill="${kit.ink}" font-family="Inter,system-ui,sans-serif" font-size="8.2" font-weight="700" text-anchor="middle">${escSvg(initials)}</text>` +
    `</svg>`
  )
}
export { flag, icon }
