const I = {
  bell: '<path d="M18.7 10a6.7 6.7 0 0 0-13.4 0c0 5.4-2.3 5.6-2.3 7a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1c0-1.4-2.3-1.6-2.3-7Z M10 21a3 3 0 0 0 4 0M12 2v1"/>',
  live: '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M7.8 7.7a6 6 0 0 0 0 8.6m8.4-8.6a6 6 0 0 1 0 8.6M5 4.8a10 10 0 0 0 0 14.4M19 4.8a10 10 0 0 1 0 14.4"/>',
  score:
    '<rect x="3.3" y="4" rx="3" width="17.4" height="16.6"/><path d="M3.5 9.6h17M9 10v10M12.8 13.4h4.4M12.8 16.9h4.4"/>',
  target:
    '<path d="M20.65 10a9 9 0 1 1-6.6-6.7M16.9 11.5a5 5 0 1 1-4.3-4.44M12 12l5.6-5.6M17 7l.35-3.1L20 1.4l.2 2.45 2.5.18L20 6.7Z"/>',
  cup: '<path d="M6 3h12v5c0 4.8-2.5 8-6 8s-6-3.2-6-8ZM6 5H2c0 4.3 1.6 6.4 5 7m11-7h4c0 4.3-1.6 6.4-5 7m-5 4v5m-4 0h8"/>',
  chat: '<path d="M21 11.8a9 9 0 0 1-9.4 8.8c-1.6 0-2.9-.4-4.3-1L2.8 21l1.5-4.4A8.2 8.2 0 0 1 3 12a9 9 0 0 1 18-.2Z M7.8 12h.1m4.1 0h.1m4.1 0h.1"/>',
  ask: '<path d="M3 10v4m4.5-8v12M12 2.5v19M16.5 7v10M21 10v4"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  arrow: '<path d="M3.8 12h16M13 5l7 7-7 7"/>',
  bat: '<path d="M15.5 5.3l3.4 3.4-12.7 13a1 1 0 0 1-1.6 0l-2.5-2.5a1 1 0 0 1 .2-1.6L15.5 5.3z" fill="currentColor"/><path d="M17 7l5-5"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M3.2 13.3c3-3.9 6.1-6.7 10.1-10.1m-7 16.3c3.4-5.3 7.4-9.3 13.2-13.2M10 20.7c3.7-4 6.7-7.4 10.7-10.7"/>',
  mic: '<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 11.5a7 7 0 0 0 14 0M12 19v3M9 22h6"/>',
  send: '<path d="m21 3-7 18-3.4-7.6L3 10Z M10.6 13.4 21 3"/>',
  sync: '<path d="M4 9a8.5 8.5 0 0 1 14-3l2.4 3m.2-5v5h-5M20 15a8.5 8.5 0 0 1-14 3l-2.4-3M3.4 20v-5h5"/>',
  pin: '<path d="m3 21 6-6m-5-5 10 10c-.3-2.5.3-4.8 1.5-6.3l3.8-3.8 1.7.2L14 3l.1 1.7-3.8 3.8C8.9 9.6 6.3 10.5 4 10Z"/>',
  shield: '<path d="m12 2 8 3v6c0 5-3 8.4-8 11-5-2.6-8-6-8-11V5z M8.5 11.7l2.4 2.3 4.8-5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  reply: '<path d="M3 10h10a7 7 0 0 1 7 7v2M9 4l-6 6 6 6"/>',
}
I.x = '<path d="m6 6 12 12M6 18 18 6"/>'
I.play = '<path d="M7.5 4.3 20 12 7.5 19.7Z" fill="currentColor" stroke="none"/>'
I.pause = '<path d="M8 5v14M16 5v14"/>'
I.restart = '<path d="M4 5v6h6M5 11a8 8 0 1 1 1 5"/>'
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`
Object.assign(I, {
  search: '<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5 5"/>',
  bars: '<path d="M4 19v-5m8 5V9m8 10V3"/>',
  circlePlay: '<circle cx="12" cy="12" r="10.4"/><path d="M10 7.8 16 12l-6 4.2Z"/>',
  people:
    '<circle cx="9" cy="8" r="3.25"/><path d="M15 5a3.2 3.2 0 0 1 0 6M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1m1-6a5 5 0 0 1 5 5v1"/>',
  heart:
    '<path d="M20.6 5.7A5.3 5.3 0 0 0 12 6.9 5.3 5.3 0 0 0 3.4 5.7c-2 2.2-1.7 5.6.3 7.8l8.3 7.9 8.3-7.9c2-2.2 2.3-5.6.3-7.8Z"/>',
  smile: '<circle cx="12" cy="12" r="9.5"/><path d="M8 14q4 5 8 0M9 9v.55M15 9v.55"/>',
  sendup: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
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
export { flag, icon }
export { PlayerJersey, jerseyPlayerId as canonicalPlayerId, playerInitials, jerseyMark, resolveKit, pickNumberColor, contrastRatio } from './jersey.js'
