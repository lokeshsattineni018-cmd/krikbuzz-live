import { describe, it, expect } from 'vitest';
import { fresh, deliver } from '../../apps/api/src/scoreboard/engine';
import { choose, weights } from '../../apps/api/src/simulator/outcome';
import type { State, Outcome } from '../../packages/shared';
function play(events: Outcome[], base = fresh(0)) {
  return events.reduce((s, event) => deliver(s, event, s.updatedAt + 2500).score, base);
}
function many(n: number, outcome: Outcome = 'dot', s = fresh(0)) {
  return play(Array(n).fill(outcome), s);
}
describe('Five-over scoring', () => {
  it.each([
    ['dot', 0],
    ['one', 1],
    ['two', 2],
    ['three', 3],
    ['four', 4],
    ['six', 6],
  ] as const)('A01–05 %s', (event, runs) => {
    const s = play([event]);
    expect(s).toMatchObject({ runs, legal: 1, striker: runs % 2 });
    expect(s.batters[0].runs).toBe(runs);
    expect(s.bowlers[0].runs).toBe(runs);
  });
  it('A06 a bowled batter leaves once', () =>
    expect(play(['wicket'])).toMatchObject({ striker: 2, wickets: 1 }));
  it('A07 wide does not count', () =>
    expect(play(['wide'])).toMatchObject({ runs: 1, extras: 1, legal: 0 }));
  it('A08 no-ball plus four and a free hit through a wide', () => {
    const s = play(['noBallFour', 'wide', 'wicket']);
    expect(s).toMatchObject({ runs: 6, wickets: 0, extras: 2, legal: 1, freeHit: false });
    expect(s.batters[0]).toMatchObject({ runs: 4, balls: 2 });
  });
  it('A09 six balls', () => expect(many(6).overs).toBe('1.0'));
  it('A10–11 partial overs use legal balls', () =>
    expect(play([...Array(5).fill('six'), 'two', ...Array(9).fill('dot')])).toMatchObject({
      runs: 32,
      overs: '2.3',
      rate: 12.8,
    }));
  it('A12 handles no legal deliveries', () => expect(play(['wide']).rate).toBe(0));
  it('A13 innings boundary', () => expect(many(30)).toMatchObject({ status: 'break', overs: '5.0' }));
  it('A14 all out', () =>
    expect(many(10, 'wicket')).toMatchObject({ status: 'break', legal: 10, wickets: 10 }));
  it('A15 chase ends on wide', () =>
    expect(play(['wide'], many(30))).toMatchObject({
      status: 'finished',
      legal: 0,
      result: 'Australia',
    }));
  it('A16 tie', () => expect(many(60).result).toBe('Tie'));
  it('A17 completed-over rotation', () => {
    expect(many(6).striker).toBe(1);
    expect(play(['one'], many(5)).striker).toBe(0);
  });
  it('A18 extras extend over', () =>
    expect(play(['wide', 'noBall', 'dot'], many(5))).toMatchObject({ overs: '1.0', legal: 6, seq: 8 }));
  it('A19 target', () =>
    expect(play(['two'], many(30, 'one'))).toMatchObject({
      innings: 2,
      target: 31,
      remainingRuns: 29,
      remainingBalls: 29,
    }));
  it('A20 next cycle retains seq', () =>
    expect(many(61)).toMatchObject({ seq: 61, cycle: 2, innings: 1, overs: '0.1' }));
  it('deterministic across hundreds of innings', () => {
    let s: State = fresh(0);
    for (let i = 1; i <= 9000; i++) {
      const e = choose(42, i);
      const ball = deliver(s, e, i);
      s = ball.score;
      if (
        s.runs !== s.extras + s.batters.reduce((a, b) => a + b.runs, 0) ||
        s.legal > 30 ||
        s.wickets > 10 ||
        s.seq !== i ||
        s.legal !== s.bowlers.reduce((a, b) => a + b.legal, 0)
      )
        throw Error('conservation failed at ' + i);
    }
    expect(s.cycle).toBeGreaterThan(100);
    expect(
      choose(1, 2, {
        ...(Object.fromEntries(Object.keys(weights).map((k) => [k, 0])) as typeof weights),
        six: 1,
      }),
    ).toBe('six');
  });
});
