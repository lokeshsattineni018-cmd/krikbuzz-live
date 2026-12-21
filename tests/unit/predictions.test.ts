import { it, expect } from 'vitest';
import { fresh, deliver } from '../../apps/api/src/scoreboard/engine';
import { points, bucketFor } from '../../apps/api/src/predictions/service';
import { buckets, nextWindow, type Outcome } from '../../packages/shared';
it.each([
  [0, '0-5'],
  [5, '0-5'],
  [6, '6-10'],
  [10, '6-10'],
  [11, '11+'],
  [36, '11+'],
] as const)('%i maps to %s', (runs, bucket) => expect(bucketFor(runs)).toBe(bucket));
it('awards 10 for exact, 3 for adjacent and 0 for distant buckets', () => {
  expect(buckets.map((bucket) => [5, 7, 12].map((runs) => points(bucket, runs)))).toEqual([
    [10, 3, 0],
    [3, 10, 3],
    [0, 3, 10],
  ]);
});
it.each(['wide', 'noBall', 'noBallFour'] as const)(
  'locks immediately on %s and includes extras',
  (outcome) => {
    const s = fresh(0);
    expect(nextWindow(s)).toEqual({ cycle: 1, innings: 1, over: 1 });
    const b = deliver(s, outcome, 1);
    expect(b.legal).toBe(false);
    expect(b.score.overRuns).toBe(b.totalRuns);
    expect(nextWindow(b.score)).toEqual({ cycle: 1, innings: 1, over: 2 });
  },
);
it('opens the next innings and cycle in time to pick the first over', () => {
  let s = fresh(0);
  const step = (e: Outcome = 'dot') => {
    s = deliver(s, e, s.seq + 1).score;
  };
  for (let i = 0; i < 24; i++) step();
  expect(nextWindow(s).over).toBe(5);
  step('wide');
  expect(nextWindow(s)).toEqual({ cycle: 1, innings: 2, over: 1 });
  for (let i = 0; i < 6; i++) step();
  expect(s.status).toBe('break');
  expect(nextWindow(s)).toEqual({ cycle: 1, innings: 2, over: 1 });
  step('two');
  expect(s.status).toBe('finished');
  expect(nextWindow(s)).toEqual({ cycle: 2, innings: 1, over: 1 });
  step('one');
  expect(s.overRuns).toBe(1);
  expect(s.boardRevision).toBe(s.seq);
});
