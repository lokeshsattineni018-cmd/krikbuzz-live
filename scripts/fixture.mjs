// The source scorebook. Each entry is one over in delivery order.
// w = wicket, + = wide, n = no-ball, b = bye, l = leg bye.
import { writeFileSync } from 'node:fs'
const innings = [
  [
    '104101',
    '211004',
    '14+0141',
    '1w2102',
    '011412',
    '610111',
    '011w22',
    '101401',
    '2014l0',
    '10w211',
    '416110',
    '1+12040',
    '011w22',
    '410106',
    '141211',
    'l24w10',
    '111400',
    '11416w',
    '602141',
    '411104',
  ],
  [
    '141224',
    '100+012',
    '414101',
    '4200w6',
    '140004',
    '000w04',
    '011124',
    '+611111',
    '4l1004',
    '111111',
    '101bw0',
    '111411',
    '011110',
    '00w244',
    '1141+12',
    '001601',
    '410601',
    '106w41',
    '111402',
    '101610',
  ],
]
// Match has two complete recorded innings. The initial view stops at the first six of over 18.
const clubs = [
  {
    name: 'Australia',
    code: 'AUS',
    bat: ['B. Reed', 'J. Ward', 'C. Kent', 'T. Hayes', 'S. Cole', 'E. Lane', 'P. Hill', 'N. Wade'],
    bowl: ['J. Hart', 'A. Cole', 'M. Lee', 'N. Wade', 'B. Jones'],
  },
  {
    name: 'India',
    code: 'IND',
    bat: ['R. Nair', 'A. Verma', 'D. Rao', 'S. Patel', 'M. Dev', 'K. Shah', 'A. Bose'],
    bowl: ['A. Kumar', 'D. Roy', 'K. Iyer', 'J. Lal', 'S. Shah'],
  },
]
const deliveries = []
for (let k = 0; k < 2; k++) {
  let a = 0,
    b = 1,
    next = 2
  let order = k
    ? [0, 1, 3, 2, 1, 4, 2, 4, 3, 1, 0, 2, 4, 3, 0, 1, 4, 0, 2, 3]
    : [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4]
  for (const [i, over] of innings[k].entries()) {
    if (over.replace(/[+n]/g, '').length !== 6) throw Error('Bad over ' + over)
    for (let s of over) {
      const type = { '+': 'wide', n: 'noBall', b: 'bye', l: 'legBye' }[s]
      const d = {
        seq: deliveries.length + 1,
        innings: k + 1,
        batter: clubs[k].bat[a],
        nonStriker: clubs[k].bat[b],
        bowler: clubs[1 - k].bowl[order[i]],
        bat: Number(s) || 0,
      }
      if (type) d.extras = { [type]: 1 }
      if (s === 'w') {
        d.wicket = {
          kind: k === 1 ? ['Bowled', 'Caught', 'Bowled', 'LBW', 'Bowled'][next - 2] : 'Bowled',
          player: d.batter,
        }
        if (d.wicket.kind === 'Caught') d.wicket.fielder = 'B. Reed'
        a = next++
      }
      if (k === 1 && i === 17 && s === '6') {
        d.shot = 'over long-on'
        d.comment = 'Six over long-on!'
      }
      if (k === 1 && i === 17 && s === '0') d.shot = 'back to Hart'
      if (k === 1 && i === 17 && s === '1') d.shot = 'through cover'
      deliveries.push(d)
      if ((d.bat + Number(s === 'b' || s === 'l')) % 2) [a, b] = [b, a]
    }
    ;[a, b] = [b, a]
  }
}
const start = deliveries.find((d) => d.comment).seq
const match = {
  id: 'demo',
  overs: 20,
  teams: clubs.map(({ name, code }) => ({ name, code })),
  start,
  deliveries,
}
writeFileSync('src/match.json', JSON.stringify(match, null, 2) + '\n')
