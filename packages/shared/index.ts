export const OVERS = 5;
// Keep headroom for a delayed scheduler tick within the three-second delivery deadline.
export const INTERVAL = 1600;
export type Outcome =
  'dot' | 'one' | 'two' | 'three' | 'four' | 'six' | 'wicket' | 'wide' | 'noBall' | 'noBallFour';
export type Batter = {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
};
export type Bowler = { name: string; runs: number; legal: number; wickets: number };
export type State = {
  id: 'demo';
  cycle: number;
  seq: number;
  innings: 1 | 2;
  status: 'playing' | 'break' | 'finished';
  teams: string[];
  batting: string;
  bowling: string;
  maxOvers: 5;
  runs: number;
  wickets: number;
  extras: number;
  legal: number;
  overs: string;
  openedOver: number;
  overRuns: number;
  boardRevision: number;
  striker: number;
  nonStriker: number;
  bowler: number;
  batters: Batter[];
  bowlers: Bowler[];
  target: number | null;
  remainingRuns: number | null;
  remainingBalls: number;
  result: string | null;
  rate: number;
  requiredRate: number | null;
  freeHit: boolean;
  createdAt: number;
  updatedAt: number;
};
export type Ball = {
  type: 'ball';
  matchId: 'demo';
  cycle: number;
  seq: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: 'wide' | 'noBall' | null;
  totalRuns: number;
  wicket: boolean;
  dismissal: 'bowled' | null;
  legal: boolean;
  outcome: Outcome;
  commentaryStatus: 'pending' | 'ready';
  timestamp: number;
  score: State;
};

export type User = { id: string; name: string; email: string; role: 'fan' | 'admin' };
export const buckets = ['0-5', '6-10', '11+'] as const;
export type Bucket = (typeof buckets)[number];
export type PredictionWindow = { cycle: number; innings: 1 | 2; over: number };
export type Standing = {
  rank: number;
  userId: string;
  name: string;
  points: number;
  correct: number;
  played: number;
};
export type Leaderboard = { matchId: 'demo'; cycle: number; seq: number; leaderboard: Standing[] };
export type PickRecord = PredictionWindow & {
  bucket: Bucket;
  status: 'pending' | 'scored' | 'void';
  points: number | null;
  runs: number | null;
};

/** Public chat shape. Private account fields and idempotency keys never leave the API. */
export type ChatMessage = {
  id: string;
  matchId: 'demo';
  cycle: number;
  cursor: number;
  author: { id: string; name: string };
  text: string;
  timestamp: string;
};
export type ChatFrame = { type: 'chat'; message: ChatMessage };
export type ChatReadyFrame = { type: 'chat-ready'; cursor: number };

// An attempted delivery opens the over, including a wide before its first legal ball.
export function nextWindow(s: State): PredictionWindow {
  if (s.status === 'playing' && s.openedOver < s.maxOvers)
    return { cycle: s.cycle, innings: s.innings, over: s.openedOver + 1 };
  if (s.innings === 1) return { cycle: s.cycle, innings: 2, over: 1 };
  return { cycle: s.cycle + 1, innings: 1, over: 1 };
}
