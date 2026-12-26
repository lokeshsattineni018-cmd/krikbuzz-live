import { createAvatar } from '@dicebear/core'
import * as bigSmile from '@dicebear/big-smile'
import * as bigEars from '@dicebear/big-ears'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const RECOMMENDED_STYLE = 'big-smile'

export const KITS = {
  IND: {
    name: 'India',
    bg0: '#edf4ff',
    bg1: '#d2e2fc',
    hi: '#2e71eb',
    base: '#1254d4',
    shade: '#0a338a',
    collar: '#ea580c',
    trim: '#fb923c',
    cap: '#0e47b5',
    capHi: '#3b82f6',
    capShade: '#082c75',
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
    cap: '#0f6d43',
    capHi: '#22a06b',
    capShade: '#08472b',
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
    cap: '#0b6d42',
    capHi: '#22a06b',
    capShade: '#053b23',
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
  cap: '#1e293b',
  capHi: '#64748b',
  capShade: '#0f172a',
  ring: '#475569',
  ink: '#ffffff',
}

export function hashId(id = '') {
  let h = 2166136261
  const s = String(id).trim().toLowerCase()
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function stableSeed(canonical = '') {
  const s = String(canonical).trim().toLowerCase()
  return hashId(s + ':1').toString(16).padStart(8, '0') + hashId(s + ':2').toString(16).padStart(8, '0')
}

export function playerSlug(canonical = '') {
  return String(canonical)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function canonicalId(name = '', team = '') {
  return [team, name]
    .filter(Boolean)
    .join(':')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:]+/g, '-')
}

export function shirtNumberFor(canonical = '', usedByTeam = null) {
  let num = (hashId(canonical + ':num') % 98) + 1
  if (usedByTeam) {
    while (usedByTeam.has(num)) num = (num % 99) + 1
    usedByTeam.add(num)
  }
  return String(num).padStart(2, '0')
}

// Measured SVG root skull/eye anchors per style & face variant
const BIG_SMILE_ANCHOR = {
  face: { x: 62.9, y: 75.4, w: 355.9, h: 331.8 },
  eyes: { x: 267.9, y: 188.1, w: 117.4, h: 68.7 },
  turn: 0.25, // 3/4 rightward turn
}

const BIG_EARS_FACES = {
  variant01: { x: 132.7, y: 167.9, w: 171.7, h: 249.3 },
  variant02: { x: 126.9, y: 179.6, w: 183.9, h: 232.3 },
  variant03: { x: 132.0, y: 188.1, w: 172.0, h: 214.6 },
  variant04: { x: 131.3, y: 183.8, w: 174.2, h: 222.8 },
  variant05: { x: 131.3, y: 209.6, w: 175.3, h: 215.6 },
  variant06: { x: 127.6, y: 178.7, w: 181.9, h: 231.4 },
  variant07: { x: 121.2, y: 190.2, w: 194.0, h: 207.7 },
  variant08: { x: 121.9, y: 198.1, w: 192.2, h: 191.9 },
  variant09: { x: 127.7, y: 177.3, w: 181.8, h: 232.8 },
  variant10: { x: 123.4, y: 183.8, w: 189.8, h: 219.2 },
}
const BIG_EARS_EYES = { x: 165.0, y: 253.2, w: 106.6, h: 45.2 }

export function headwearKind(canonical = '') {
  const m = hashId(canonical + ':wear') % 4
  if (m === 2) return 'cap'
  if (m === 3) return 'helmet'
  return 'none'
}

function stripAndNamespace(svgString, uid) {
  return svgString
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>$/, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/g, '')
    .replace(/\bviewboxMask\b/g, `${uid}_vm`)
    .replace(/id="([^"]+)"/g, (_, id) => (id.startsWith(`${uid}_`) ? `id="${id}"` : `id="${uid}_${id}"`))
    .replace(/url\(#([^)]+)\)/g, (_, id) => (id.startsWith(`${uid}_`) ? `url(#${id})` : `url(#${uid}_${id})`))
    .trim()
}

// Bobblehead small shoulders + kit jersey (y=114..160, narrower width ~86px vs 104px head)
function bobbleShirtMarkup(kit, uid, numberStr, neckX = 80) {
  return (
    `<g class="bb-shirt">` +
    // Small rounded cricket shoulders tucked cleanly under the oversized bobblehead
    `<path fill="url(#${uid}_jr)" d="M36 160c2-21 10-37 26-44l18 6 18-6c16 7 24 23 26 44Z"/>` +
    // Subtle shoulder shade (upper-left light -> bottom-right shade)
    `<path fill="#000000" opacity=".13" d="M88 119l11 41h25c-2-20-10-36-36-41Z"/>` +
    // Raglan shoulder seam lines + team piping
    `<path fill="none" stroke="${kit.shade}" stroke-width="1.4" opacity=".65" d="M51 122q6 14 7 38M109 122q-6 14-7 38"/>` +
    `<path fill="none" stroke="${kit.trim}" stroke-width="1.6" opacity=".88" d="M47 125q6 14 7 35M113 125q-6 14-7 35"/>` +
    // Center placket seam
    `<path fill="none" stroke="${kit.shade}" stroke-width="1.5" opacity=".7" d="M80 129v31"/>` +
    // Cricket collar & inner V-neck piping
    `<path fill="${kit.collar}" d="M62 115l18 15 18-15-5-4-13 10-13-10Z"/>` +
    `<path fill="none" stroke="${kit.trim}" stroke-width="1.7" d="M64 116l16 14 16-14"/>` +
    // Bold crisp 2-digit player squad number cleanly on the chest panel (away from V-collar & hair locks)
    `<text x="58" y="143" fill="${kit.ink}" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="800" letter-spacing="-0.03em" text-anchor="middle">${numberStr}</text>` +
    `</g>` +
    // Soft bobblehead drop shadow cast beneath the chin onto the collar & upper shirt
    `<ellipse cx="${neckX.toFixed(1)}" cy="115" rx="29" ry="7" fill="url(#${uid}_sh)"/>`
  )
}

// Tailored cricket cap & helmet mapped mathematically to ANY seed's measured skull & eye box
function headwearOverlay(wear, anchor, kit, uid) {
  if (wear === 'none') return ''
  const { sx, sy, sw, sh, eyT, eyB, eyCx, chinY, turn } = anchor
  const skullCx = sx + sw / 2

  // Seat brim consistently right above eyT (zero floating gap across all face variants)
  const brimY = turn > 0 ? eyT - 1.5 : eyT - 2.5
  const crownTopY = Math.max(4.5, Math.min(sy - 3.5, brimY - sh * 0.34))

  if (wear === 'cap') {
    const domeL = +(sx + (turn > 0 ? 1.5 : -2)).toFixed(1)
    const domeR = +(sx + sw + (turn > 0 ? 1 : 2)).toFixed(1)
    const domeMid = +((domeL + domeR) / 2).toFixed(1)
    const btnX = +(skullCx + turn * 18).toFixed(1)
    // Project 3/4 cap visor strictly from forehead center-left out over the brow (no protruding temple wing)
    const visorL = +(turn > 0 ? skullCx - sw * 0.14 : domeL - 1).toFixed(1)
    const visorR = +(turn > 0 ? Math.min(149, sx + sw + 9) : domeR + 1).toFixed(1)
    const visorMid = +((visorL + visorR) / 2).toFixed(1)
    const brimDip = brimY + 1.2

    return (
      `<g class="bb-headwear bb-cap" data-wear="cap">` +
      `<path fill="#0f172a" opacity=".22" d="M${visorL} ${brimDip.toFixed(1)} Q${visorMid} ${(brimDip - 4).toFixed(1)} ${visorR} ${brimDip.toFixed(1)} l-2 3 Q${visorMid} ${(brimDip - 1.2).toFixed(1)} ${(visorL + 2).toFixed(1)} ${(brimDip + 2.8).toFixed(1)}Z"/>` +
      `<path fill="${kit.cap}" stroke="${kit.capShade}" stroke-width="1.4" d="M${domeL} ${brimY.toFixed(1)} C${domeL} ${crownTopY.toFixed(1)} ${domeR} ${crownTopY.toFixed(1)} ${domeR} ${brimY.toFixed(1)} Q${domeMid} ${(brimY - 4).toFixed(1)} ${domeL} ${brimY.toFixed(1)}Z"/>` +
      `<path fill="${kit.capHi}" opacity=".26" d="M${(domeL + 6).toFixed(1)} ${(brimY - 5).toFixed(1)} C${(domeL + 10).toFixed(1)} ${(crownTopY + 3).toFixed(1)} ${btnX} ${(crownTopY + 2).toFixed(1)} ${(btnX + 8).toFixed(1)} ${(crownTopY + 4).toFixed(1)} Q${domeMid} ${(brimY - 8).toFixed(1)} ${(domeL + 6).toFixed(1)} ${(brimY - 5).toFixed(1)}Z"/>` +
      `<path fill="none" stroke="${kit.capHi}" stroke-width="1" opacity=".42" d="M${btnX} ${crownTopY.toFixed(1)} Q${(btnX + turn * 6).toFixed(1)} ${((crownTopY + brimY) / 2).toFixed(1)} ${eyCx.toFixed(1)} ${(brimY - 3).toFixed(1)}"/>` +
      `<circle cx="${btnX}" cy="${crownTopY.toFixed(1)}" r="2.2" fill="${kit.collar}" stroke="${kit.capShade}" stroke-width=".8"/>` +
      // Curved woven bill peak
      `<path fill="${kit.capShade}" stroke="${kit.cap}" stroke-width="1.2" d="M${visorL} ${brimDip.toFixed(1)} Q${visorMid} ${(brimDip - 8.5).toFixed(1)} ${visorR} ${brimDip.toFixed(1)} Q${visorMid} ${(brimDip - 2).toFixed(1)} ${visorL} ${brimDip.toFixed(1)}Z"/>` +
      `<path fill="${kit.capHi}" opacity=".45" d="M${(+visorL + 4).toFixed(1)} ${(brimDip - 1.2).toFixed(1)} Q${visorMid} ${(brimDip - 6).toFixed(1)} ${(+visorR - 4).toFixed(1)} ${(brimDip - 1.2).toFixed(1)} l-1 1 Q${visorMid} ${(brimDip - 4.2).toFixed(1)} ${(+visorL + 5).toFixed(1)} ${(brimDip - 0.2).toFixed(1)}Z"/>` +
      `</g>`
    )
  }

  // Helmet + protective ear pads + wire grille anchored cleanly at both sides
  const shellL = +(sx - (turn > 0 ? 1.5 : 4)).toFixed(1)
  const shellR = +(sx + sw + (turn > 0 ? 1.5 : 4)).toFixed(1)
  const hTopY = Math.max(4, Math.min(sy - 4.5, brimY - sh * 0.37))
  const gTopY = Math.max(eyB + 5.5, brimY + (chinY - brimY) * 0.43)
  const gMidY = +(gTopY + (chinY - gTopY) * 0.48).toFixed(1)
  const gBotY = +(chinY + 2).toFixed(1)
  const earX = +(shellL - 1.5).toFixed(1)
  const earY = +(brimY + 5).toFixed(1)
  const gLeft = +(turn > 0 ? +earX + 8 : +shellL + 5).toFixed(1)
  const gRight = +(turn > 0 ? Math.min(sx + sw + 2, eyCx + sw * 0.28) : +shellR - 5).toFixed(1)
  const strutL = +(eyCx - sw * 0.16).toFixed(1)
  const strutR = +(Math.min(+gRight - 4, eyCx + sw * 0.15)).toFixed(1)
  const peakL = +(turn > 0 ? skullCx - sw * 0.15 : shellL + 1).toFixed(1)
  const peakR = +(turn > 0 ? Math.min(149, sx + sw + 8) : shellR - 1).toFixed(1)

  return (
    `<g class="bb-headwear bb-helmet" data-wear="helmet">` +
    `<path fill="#1e293b" d="M${(+earX + 2).toFixed(1)} ${earY} h9 v23 c-5-2-8-6-9-10Z"/>` +
    `<path fill="url(#${uid}_jr)" stroke="${kit.shade}" stroke-width="1.4" d="M${shellL} ${(earY + 8).toFixed(1)} C${shellL} ${hTopY.toFixed(1)} ${shellR} ${hTopY.toFixed(1)} ${shellR} ${earY.toFixed(1)} l-5 -1.5 C${(sx + sw - 2).toFixed(1)} ${(brimY - 3).toFixed(1)} ${(sx + 5).toFixed(1)} ${(brimY - 3).toFixed(1)} ${(sx + 3).toFixed(1)} ${(brimY + 4).toFixed(1)}Z"/>` +
    `<path fill="#ffffff" opacity=".2" d="M${(sx + 6).toFixed(1)} ${(brimY - 6).toFixed(1)} C${(sx + 10).toFixed(1)} ${(hTopY + 3).toFixed(1)} ${(skullCx + 8).toFixed(1)} ${(hTopY + 3).toFixed(1)} ${(skullCx + 15).toFixed(1)} ${(hTopY + 6).toFixed(1)} Q${(sx + sw * 0.45).toFixed(1)} ${(hTopY + 12).toFixed(1)} ${(sx + 6).toFixed(1)} ${(brimY - 6).toFixed(1)}Z"/>` +
    `<path fill="${kit.shade}" d="M${peakL} ${brimY.toFixed(1)} Q${((+peakL + +peakR) / 2).toFixed(1)} ${(brimY - 7).toFixed(1)} ${peakR} ${brimY.toFixed(1)} Q${((+peakL + +peakR) / 2).toFixed(1)} ${(brimY - 2).toFixed(1)} ${peakL} ${brimY.toFixed(1)}Z"/>` +
    `<rect x="${earX}" y="${(earY + 2).toFixed(1)}" width="10" height="15" rx="4" fill="${kit.collar}" stroke="${kit.shade}" stroke-width="1"/>` +
    `<circle cx="${(+earX + 5).toFixed(1)}" cy="${(earY + 7).toFixed(1)}" r="1.6" fill="#e2e8f0" stroke="#475569" stroke-width=".75"/>` +
    `<path fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round" d="M${(+earX + 4).toFixed(1)} ${(earY + 16).toFixed(1)} Q${eyCx.toFixed(1)} ${(chinY + 4).toFixed(1)} ${shellR} ${(earY + 15).toFixed(1)}"/>` +
    // Titanium wire grille anchoring cleanly from ear hinge across cheek to far temple/jaw
    `<g fill="none" stroke-linecap="round">` +
    `<path stroke="#334155" stroke-width="2.2" d="M${gLeft} ${(gTopY - 2).toFixed(1)} Q${eyCx.toFixed(1)} ${(gTopY + 6).toFixed(1)} ${gRight} ${(gTopY - 1).toFixed(1)} M${(+gLeft + 2).toFixed(1)} ${gMidY} Q${eyCx.toFixed(1)} ${(gMidY + 7).toFixed(1)} ${(+gRight - 1).toFixed(1)} ${gMidY} M${(+gLeft + 7).toFixed(1)} ${gBotY} Q${eyCx.toFixed(1)} ${(gBotY + 5).toFixed(1)} ${(+gRight - 5).toFixed(1)} ${gBotY}"/>` +
    `<path stroke="#e2e8f0" stroke-width="1.15" d="M${gLeft} ${(gTopY - 2).toFixed(1)} Q${eyCx.toFixed(1)} ${(gTopY + 6).toFixed(1)} ${gRight} ${(gTopY - 1).toFixed(1)} M${(+gLeft + 2).toFixed(1)} ${gMidY} Q${eyCx.toFixed(1)} ${(gMidY + 7).toFixed(1)} ${(+gRight - 1).toFixed(1)} ${gMidY} M${(+gLeft + 7).toFixed(1)} ${gBotY} Q${eyCx.toFixed(1)} ${(gBotY + 5).toFixed(1)} ${(+gRight - 5).toFixed(1)} ${gBotY}"/>` +
    `<path stroke="#475569" stroke-width="1.9" d="M${strutL} ${gTopY.toFixed(1)} L${(+strutL + 2).toFixed(1)} ${gBotY} M${strutR} ${gTopY.toFixed(1)} L${(+strutR - 2).toFixed(1)} ${gBotY}"/>` +
    `<path stroke="#f1f5f9" stroke-width=".95" d="M${strutL} ${gTopY.toFixed(1)} L${(+strutL + 2).toFixed(1)} ${gBotY} M${strutR} ${gTopY.toFixed(1)} L${(+strutR - 2).toFixed(1)} ${gBotY}"/>` +
    `</g>` +
    `</g>`
  )
}

export function renderBobblehead({ id, name, team, style = RECOMMENDED_STYLE, numberStr = null }) {
  const teamCode = String(team || '').trim().toUpperCase()
  const kit = KITS[teamCode] || DEFAULT_KIT
  const canonical = id || canonicalId(name, teamCode)
  const seed = stableSeed(canonical)
  const slug = playerSlug(canonical)
  const uid = `b_${slug}_${style === 'big-ears' ? 'e' : 's'}`
  const wear = headwearKind(canonical)
  const jerseyNo = numberStr || shirtNumberFor(canonical)

  let rawSvg, scale, dx, dy, anchor

  if (style === 'big-ears') {
    const underHatHair = ['variant01', 'variant02', 'variant03', 'variant04', 'variant05', 'variant06', 'variant07', 'variant08']
    const opts = {
      seed,
      skinColor: ['f8c9a8', 'f0b78e', 'da9969', 'c07f50', 'a2653b'],
      hairColor: ['181c24', '2c1e16', '4a2e1d', '644226', '7a4b2a', '3d4654'],
      ...(wear !== 'none'
        ? {
            hair: underHatHair,
            frontHair: ['variant01', 'variant02', 'variant03'],
          }
        : {}),
    }
    const created = createAvatar(bigEars, opts)
    rawSvg = created.toString()
    const extra = created.toJson().extra || {}
    const fb = BIG_EARS_FACES[extra.face] || BIG_EARS_FACES.variant01
    // Enlarge head ~65% of 160px height (~104px crown-to-chin), anchoring chin cleanly at y=114
    scale = Math.min(0.41, Math.max(0.35, 92 / fb.h))
    const targetChinY = 114
    const eyCx = BIG_EARS_EYES.x + BIG_EARS_EYES.w / 2
    dx = 80 - eyCx * scale
    dy = targetChinY - (fb.y + fb.h) * scale
    anchor = {
      sx: dx + fb.x * scale,
      sy: dy + fb.y * scale,
      sw: fb.w * scale,
      sh: fb.h * scale,
      eyT: dy + BIG_EARS_EYES.y * scale,
      eyB: dy + (BIG_EARS_EYES.y + BIG_EARS_EYES.h) * scale,
      eyCx: 80,
      chinY: targetChinY,
      turn: 0,
    }
  } else {
    // big-smile (CC BY 4.0 · Ashley Seo) — friendly expressive cricket bobblehead
    const underHatHair = ['shavedHead', 'bowlCutHair']
    const opts = {
      seed,
      skinColor: ['ffe4c0', 'f5d7b1', 'efcc9f', 'e2ba87', 'c99c62', 'a47539'],
      hairColor: ['181c24', '2c1e16', '4a2e1d', '644226', '523020', '3d4654'],
      eyes: ['cheery', 'normal', 'winking'],
      mouth: ['openedSmile', 'gapSmile', 'teethSmile', 'kawaii'],
      accessories: ['glasses', 'mustache'],
      accessoriesProbability: 16,
      ...(wear !== 'none' ? { hair: underHatHair } : {}),
    }
    rawSvg = createAvatar(bigSmile, opts).toString()
    const fb = BIG_SMILE_ANCHOR.face
    const eb = BIG_SMILE_ANCHOR.eyes
    scale = 0.286 // face.h (331.8) * 0.286 = 94.9px skull + ~10px crown hair = ~104px (~65% height)
    const targetChinY = 114
    dx = 80 - (fb.x + fb.w / 2) * scale
    dy = targetChinY - (fb.y + fb.h) * scale
    anchor = {
      sx: dx + fb.x * scale,
      sy: dy + fb.y * scale,
      sw: fb.w * scale,
      sh: fb.h * scale,
      eyT: dy + eb.y * scale,
      eyB: dy + (eb.y + eb.h) * scale,
      eyCx: dx + (eb.x + eb.w / 2) * scale,
      chinY: targetChinY,
      turn: BIG_SMILE_ANCHOR.turn,
    }
  }

  const headInner = stripAndNamespace(rawSvg, uid)
  const defs =
    `<defs>` +
    `<clipPath id="${uid}_bg"><circle cx="80" cy="80" r="76"/></clipPath>` +
    `<linearGradient id="${uid}_bgG" x1="15%" y1="10%" x2="85%" y2="95%"><stop offset="0%" stop-color="${kit.bg0}"/><stop offset="100%" stop-color="${kit.bg1}"/></linearGradient>` +
    `<linearGradient id="${uid}_jr" x1="12%" y1="0%" x2="88%" y2="100%"><stop offset="0%" stop-color="${kit.hi}"/><stop offset="55%" stop-color="${kit.base}"/><stop offset="100%" stop-color="${kit.shade}"/></linearGradient>` +
    `<radialGradient id="${uid}_sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0f172a" stop-opacity=".44"/><stop offset="62%" stop-color="#0f172a" stop-opacity=".16"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0"/></radialGradient>` +
    `</defs>`

  const hatSvg = headwearOverlay(wear, anchor, kit, uid)
  const shirtSvg = bobbleShirtMarkup(kit, uid, jerseyNo, 80)

  // If wearing headwear, clip tall upper stray hair smoothly at brimY behind hat dome while keeping sides/face uncut
  const headLayer = `<g class="bb-head" data-style="${style}" transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${scale.toFixed(4)})">${headInner}</g>`

  return {
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">` +
      `<title>Avatar for ${name}, ${kit.name}</title>` +
      defs +
      `<circle cx="80" cy="80" r="76" fill="url(#${uid}_bgG)"/>` +
      `<g clip-path="url(#${uid}_bg)">` +
      shirtSvg +
      headLayer +
      hatSvg +
      `</g>` +
      `<circle cx="80" cy="80" r="76" fill="none" stroke="${kit.ring}" stroke-opacity=".8" stroke-width="2.4"/>` +
      `</svg>`,
    anchor: {
      id: canonical,
      name,
      team: teamCode,
      slug,
      style,
      wear,
      jerseyNo,
      ...Object.fromEntries(Object.entries(anchor).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v])),
    },
  }
}

export function collectRosters() {
  const map = new Map()
  const usedNumbers = new Map()
  const add = (team, name, source) => {
    if (!team || !name) return
    const code = team.toUpperCase()
    const id = canonicalId(name, code)
    if (!map.has(id)) {
      if (!usedNumbers.has(code)) usedNumbers.set(code, new Set())
      const numberStr = shirtNumberFor(id, usedNumbers.get(code))
      map.set(id, { id, name, team: code, slug: playerSlug(id), numberStr, demo: false, replay: false })
    }
    const entry = map.get(id)
    if (source === 'demo') entry.demo = true
    if (source === 'replay') entry.replay = true
  }

  const demo = JSON.parse(readFileSync('src/match.json', 'utf8'))
  const demoTeams = demo.teams.map((t) => t.code)
  for (const d of demo.deliveries) {
    const batTeam = d.innings === 1 ? demoTeams[0] : demoTeams[1]
    const bowlTeam = d.innings === 1 ? demoTeams[1] : demoTeams[0]
    add(batTeam, d.batter, 'demo')
    add(batTeam, d.nonStriker, 'demo')
    add(bowlTeam, d.bowler, 'demo')
    if (d.wicket?.fielder) add(bowlTeam, d.wicket.fielder, 'demo')
    if (d.wicket?.batter) add(batTeam, d.wicket.batter, 'demo')
  }

  const fx = JSON.parse(readFileSync('tests/fixtures/1415755.json', 'utf8'))
  const codeMap = { India: 'IND', 'South Africa': 'SA' }
  for (const [teamName, names] of Object.entries(fx.info?.players || {})) {
    const code = codeMap[teamName] || teamName.slice(0, 3).toUpperCase()
    for (const p of names) add(code, p, 'replay')
  }

  return [...map.values()]
}

export function generateAll({ activeStyle = RECOMMENDED_STYLE } = {}) {
  const roster = collectRosters()
  const outActive = join('public', 'avatars')
  const outCompare = join(outActive, 'compare')
  rmSync(outActive, { recursive: true, force: true })
  mkdirSync(outActive, { recursive: true })

  let activeBytes = 0
  let compareBytes = 0
  const perStyleDemoBytes = { 'big-smile': 0, 'big-ears': 0 }
  const anchors = []

  for (const p of roster) {
    const activeRes = renderBobblehead({
      id: p.id,
      name: p.name,
      team: p.team,
      style: activeStyle,
      numberStr: p.numberStr,
    })
    writeFileSync(join(outActive, `${p.slug}.svg`), activeRes.svg)
    activeBytes += Buffer.byteLength(activeRes.svg)
    if (p.demo) anchors.push(activeRes.anchor)

    if (p.demo) {
      for (const st of ['big-smile', 'big-ears']) {
        const cmpDir = join(outCompare, st)
        mkdirSync(cmpDir, { recursive: true })
        const cmpRes = renderBobblehead({
          id: p.id,
          name: p.name,
          team: p.team,
          style: st,
          numberStr: p.numberStr,
        })
        writeFileSync(join(cmpDir, `${p.slug}.svg`), cmpRes.svg)
        const len = Buffer.byteLength(cmpRes.svg)
        compareBytes += len
        perStyleDemoBytes[st] += len
      }
    }
  }

  writeFileSync(join(outCompare, 'anchors.json'), JSON.stringify(anchors, null, 2) + '\n')

  const manifestJs =
    `// Auto-generated by scripts/generate-avatars.mjs (DiceBear CC BY 4.0 ${activeStyle})\n` +
    `export const AVATAR_STYLE = ${JSON.stringify(activeStyle)}\n` +
    `export const ROSTER_SLUGS = new Set(${JSON.stringify(roster.map((r) => r.slug))})\n`
  writeFileSync(join('public', 'avatar-roster.js'), manifestJs)

  return {
    totalPlayers: roster.length,
    demoPlayers: roster.filter((r) => r.demo).length,
    replayPlayers: roster.filter((r) => r.replay).length,
    activeStyle,
    activeBytes,
    compareBytes,
    perStyleDemoBytes,
    anchorsCount: anchors.length,
  }
}

if (import.meta.main) {
  const styleArg = process.argv.find((a) => a.startsWith('--style='))?.split('=')[1] || RECOMMENDED_STYLE
  const res = generateAll({ activeStyle: styleArg })
  console.log(JSON.stringify(res, null, 2))
}
