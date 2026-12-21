import { OVERS, type Ball, type Outcome, type State } from '../../../../packages/shared';

const teams = ['India', 'Australia'];
const squads = [
  [
    'A. Dev',
    'N. Kumar',
    'K. Singh',
    'S. Sharma',
    'V. Reddy',
    'P. Iyer',
    'R. Shah',
    'D. Das',
    'H. Rao',
    'M. Khan',
    'T. Gill',
  ],
  [
    'C. Brown',
    'J. Baker',
    'M. Clark',
    'T. Hill',
    'L. Morgan',
    'P. Young',
    'B. Miller',
    'N. Gray',
    'O. Bell',
    'G. Taylor',
    'D. Scott',
  ],
];
export function fresh(now = Date.now(), cycle = 1, seq = 0, target: number | null = null): State {
  const a = target === null ? 0 : 1;
  return {
    id: 'demo',
    cycle,
    seq,
    innings: a === 0 ? 1 : 2,
    status: 'playing',
    teams: [...teams],
    batting: teams[a],
    bowling: teams[1 - a],
    maxOvers: OVERS,
    runs: 0,
    wickets: 0,
    extras: 0,
    legal: 0,
    overs: '0.0',
    openedOver: 0,
    overRuns: 0,
    boardRevision: 0,
    striker: 0,
    nonStriker: 1,
    bowler: 0,
    batters: squads[a].map((name) => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false })),
    bowlers: squads[1 - a].slice(-OVERS).map((name) => ({ name, runs: 0, legal: 0, wickets: 0 })),
    target,
    remainingRuns: target,
    remainingBalls: OVERS * 6,
    result: null,
    rate: 0,
    requiredRate: target === null ? null : perOver(target, OVERS * 6),
    freeHit: false,
    createdAt: now,
    updatedAt: now,
  };
}
const perOver = (runs: number, balls: number) => (balls ? Math.round((runs * 600) / balls) / 100 : 0);
const batRuns: Record<Outcome, number> = {
  dot: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  six: 6,
  wide: 0,
  noBall: 0,
  noBallFour: 4,
  wicket: 0,
};
function swap(s: State) {
  [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
}

// A break/result stays visible until the next delivery. No extra timer or synthetic ball.
function beforeNext(prev: State) {
  if (prev.status === 'finished') return fresh(prev.createdAt, prev.cycle + 1, prev.seq);
  if (prev.status === 'break') return fresh(prev.createdAt, prev.cycle, prev.seq, prev.runs + 1);
  return structuredClone(prev);
}
export function deliver(prev: State, input: Outcome, timestamp: number): Ball {
  const s = beforeNext(prev);
  // Only bowled dismissals are simulated. A free hit cannot be bowled.
  const outcome = s.freeHit && input === 'wicket' ? 'dot' : input;
  const extraType = outcome === 'wide' ? 'wide' : outcome.startsWith('noBall') ? 'noBall' : null;
  const legal = extraType === null,
    wicket = outcome === 'wicket',
    runs = batRuns[outcome],
    extras = legal ? 0 : 1;
  const over = Math.floor(s.legal / 6) + 1,
    ball = (s.legal % 6) + 1;
  s.overRuns = (s.openedOver === over ? s.overRuns : 0) + runs + extras;
  s.openedOver = over;
  const bat = s.batters[s.striker],
    bowl = s.bowlers[s.bowler];
  bat.runs += runs;
  if (extraType !== 'wide') bat.balls++;
  if (runs === 4) bat.fours++;
  if (runs === 6) bat.sixes++;
  bowl.runs += runs + extras;
  s.runs += runs + extras;
  s.extras += extras;
  if (legal) {
    s.legal++;
    bowl.legal++;
    s.freeHit = false;
  }
  if (extraType === 'noBall') s.freeHit = true;
  if (wicket) {
    s.wickets++;
    bowl.wickets++;
    bat.out = true;
    if (s.wickets < 10) s.striker = s.wickets + 1;
  }
  if (runs % 2) swap(s);
  s.overs = Math.floor(s.legal / 6) + '.' + (s.legal % 6);
  s.remainingBalls = OVERS * 6 - s.legal;
  s.rate = perOver(s.runs, s.legal);
  if (s.target !== null) {
    s.remainingRuns = Math.max(0, s.target - s.runs);
    s.requiredRate = s.remainingBalls ? perOver(s.remainingRuns, s.remainingBalls) : null;
  }
  const won = s.remainingRuns === 0;
  if (s.remainingBalls === 0 || s.wickets === 10 || won) {
    s.status = s.innings === 1 ? 'break' : 'finished';
    if (s.target !== null) s.result = won ? s.batting : s.runs === s.target - 1 ? 'Tie' : s.bowling;
  } else if (legal && s.legal % 6 === 0) {
    swap(s);
    s.bowler++;
  }
  s.seq++;
  s.updatedAt = timestamp;
  s.boardRevision =
    s.cycle !== prev.cycle || s.status !== 'playing' || (legal && ball === 6)
      ? s.seq
      : prev.boardRevision;
  return {
    type: 'ball',
    matchId: s.id,
    cycle: s.cycle,
    seq: s.seq,
    innings: s.innings,
    over,
    ball,
    batter: bat.name,
    bowler: bowl.name,
    runs,
    extras,
    extraType,
    totalRuns: runs + extras,
    wicket,
    dismissal: wicket ? 'bowled' : null,
    legal,
    outcome,
    commentaryStatus: 'pending',
    timestamp,
    score: s,
  };
}
