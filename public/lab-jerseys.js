import { PlayerJersey, canonicalPlayerId, jerseyMark } from './icons.js'
import { esc } from './views.js'

const DEFAULT_LAB_SQUAD = [
  ['IND', 1, 'D. Rao'],
  ['IND', 1, 'K. Shah'],
  ['IND', 1, 'R. Nair'],
  ['IND', 1, 'A. Verma'],
  ['IND', 1, 'S. Patel'],
  ['IND', 1, 'M. Dev'],
  ['IND', 1, 'A. Bose'],
  ['IND', 1, 'A. Kumar'],
  ['IND', 1, 'D. Roy'],
  ['IND', 1, 'K. Iyer'],
  ['IND', 1, 'J. Lal'],
  ['IND', 1, 'S. Shah'],
  ['AUS', 0, 'T. Hayes'],
  ['AUS', 0, 'P. Hill'],
  ['AUS', 0, 'N. Wade'],
  ['AUS', 0, 'J. Hart'],
  ['AUS', 0, 'B. Reed'],
  ['AUS', 0, 'J. Ward'],
  ['AUS', 0, 'C. Kent'],
  ['AUS', 0, 'S. Cole'],
  ['AUS', 0, 'E. Lane'],
  ['AUS', 0, 'A. Cole'],
  ['AUS', 0, 'M. Lee'],
  ['AUS', 0, 'B. Jones'],
]

function buildRoster(m) {
  const seen = new Map()
  const add = (teamCode, teamIdx, name) => {
    if (!name) return
    const key = canonicalPlayerId(name, teamCode)
    if (!seen.has(key)) seen.set(key, { id: key, teamCode, teamIdx, name, fictional: true })
  }
  for (const row of DEFAULT_LAB_SQUAD) add(row[0], row[1], row[2])
  for (const d of m?.deliveries || []) {
    if (seen.size >= 24) break
    const batIdx = d.innings - 1,
      bowlIdx = d.innings === 1 ? 1 : 0
    const batCode = m.teams[batIdx]?.code || (batIdx === 1 ? 'IND' : 'AUS')
    const bowlCode = m.teams[bowlIdx]?.code || (bowlIdx === 1 ? 'IND' : 'AUS')
    add(batCode, batIdx, d.batter)
    add(batCode, batIdx, d.nonStriker)
    add(bowlCode, bowlIdx, d.bowler)
  }
  return [...seen.values()].slice(0, 24)
}

export function labJerseys(v) {
  const roster = buildRoster(v?.m)
  const stressCases = [
    {
      id: 'ind:subramanian-venkataramanan',
      teamCode: 'IND',
      teamIdx: 1,
      name: 'Subramanian Venkataramanan',
      number: '148',
      fictional: true,
      note: 'Long name + 3-digit #148',
    },
    {
      id: 'aus:christopher-bartholomew-west',
      teamCode: 'AUS',
      teamIdx: 0,
      name: 'Christopher Bartholomew-West',
      number: '204',
      fictional: true,
      note: 'Long name + 3-digit #204',
    },
    {
      id: 'ind:v-kohli',
      teamCode: 'IND',
      teamIdx: 1,
      name: 'V Kohli',
      real: true,
      note: 'Real replay initials only',
    },
  ]
  const allCases = [...roster, ...stressCases]

  const renderTheme = (theme) =>
    '<div class="lab-theme lab-' +
    theme +
    '" data-theme="' +
    theme +
    '"><h3>' +
    (theme === 'light' ? 'Light theme' : 'Dark theme') +
    ' · 24 squad jerseys + long-name / 3-digit checks (56 / 96 / 160 px)</h3>' +
    '<div class="lab-grid">' +
    allCases
      .map((item, i) => {
        const mark = jerseyMark({
          id: item.id,
          player: item.name,
          team: item.teamCode,
          number: item.number,
          fictional: item.fictional,
          real: item.real,
        })
        return (
          '<article class="lab-card" data-jersey-card="' +
          esc(item.id) +
          '">' +
          '<div class="lab-card-head"><b>' +
          esc(item.name) +
          '</b><span>' +
          esc(item.teamCode) +
          ' · ' +
          (mark.isNumber ? '#' + esc(mark.text) : esc(mark.text)) +
          '</span></div>' +
          (item.note ? '<p class="lab-card-note">' + esc(item.note) + '</p>' : '') +
          '<div class="lab-sizes">' +
          [56, 96, 160]
            .map((sz) => {
              const slot = 'lab-' + theme + '-' + i + '-' + sz
              const svg = PlayerJersey({
                id: item.id,
                player: item.name,
                team: item.teamCode,
                number: item.number,
                fictional: item.fictional,
                real: item.real,
                size: sz,
                slot,
                className: 'lab-jersey-' + sz,
              })
              return (
                '<button type="button" class="lab-swatch" data-action="player" data-player-id="' +
                esc(item.id) +
                '" data-player-name="' +
                esc(item.name) +
                '" data-team-code="' +
                esc(item.teamCode) +
                '" data-team-idx="' +
                item.teamIdx +
                '" data-role="squad player">' +
                svg +
                '<small>' +
                sz +
                'px</small></button>'
              )
            })
            .join('') +
          '</div></article>'
        )
      })
      .join('') +
    '</div></div>'

  return (
    '<section class="lab-jerseys"><div class="row head"><div><h2>Jersey workbench (dev only)</h2>' +
    '<p class="lab-sub">Inline 58×58 kit vector template for 24 squad players (12 IND, 12 AUS) plus long-name and 3-digit stress tests across 56, 96, and 160 px in light and dark surfaces.</p></div></div>' +
    renderTheme('light') +
    renderTheme('dark') +
    '</section>'
  )
}
