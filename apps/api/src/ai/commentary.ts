import type { Redis } from 'ioredis';
import type { Ball, Outcome } from '../../../../packages/shared';
import type { Policy, Provider } from './policy';

type Item = { seq: number; outcome: Outcome };
type Pattern = Item & { template: string };
export type Commentary = Provider<readonly Item[], readonly Pattern[]>;
// A later adapter supplies validated model-generated templates. Only trusted facts
// from the current delivery can fill the placeholders. No arbitrary scores.
const phrases: Record<Outcome, string[]> = {
  dot: ['no run', 'a dot ball'],
  one: ['a single', 'one run'],
  two: ['two runs'],
  three: ['three runs'],
  four: ['four', 'a boundary for four'],
  six: ['six', 'over the rope for six'],
  wicket: ['bowled', 'a wicket'],
  wide: ['wide', 'a wide'],
  noBall: ['no-ball'],
  noBallFour: ['four off a no-ball'],
};
function valid(item: Pattern) {
  return phrases[item.outcome]?.some(
    (p) =>
      item.template === '{bowler} to {batter} — ' + p + '.' ||
      item.template === '{batter} faces {bowler} — ' + p + '!',
  );
}
export class Patterns {
  constructor(
    private redis: Redis,
    private policy: Policy,
    private provider: Commentary,
    private namespace: string,
    private batchSize: number,
  ) {}
  private key(outcome: Outcome) {
    return this.namespace + ':pattern:v1:' + outcome;
  }
  async lines(recent: readonly Ball[]) {
    // The caller chooses the active window. Never drain the full unattended history.
    const balls = recent.slice(-this.batchSize);
    const result = new Map<number, string>();
    if (!balls.length) return result;
    const unique = new Map<Outcome, Item>();
    for (const b of balls) unique.set(b.outcome, { seq: b.seq, outcome: b.outcome });
    const all = [...unique.values()];
    const cache = await this.redis.mget(...all.map((i) => this.key(i.outcome)));
    const templates = new Map<Outcome, string>();
    const work = all.filter((i, k) => {
      const template = cache[k];
      if (!template || !valid({ ...i, template })) return true;
      templates.set(i.outcome, template);
      return false;
    });
    if (work.length) {
      const lock = this.namespace + ':pattern-flight';
      const ticket = crypto.randomUUID();
      if (await this.redis.set(lock, ticket, 'PX', 30000, 'NX')) {
        try {
          const missing: Item[] = [];
          for (const item of work) {
            const template = await this.redis.get(this.key(item.outcome));
            if (template && valid({ ...item, template })) templates.set(item.outcome, template);
            else missing.push(item);
          }
          if (missing.length) {
            const rows = await this.policy.execute(
              'commentary',
              this.provider,
              missing,
              300 + 110 * missing.length,
            );
            if (
              !Array.isArray(rows) ||
              rows.length !== missing.length ||
              !missing.every((i) =>
                rows.some((r) => r.seq === i.seq && r.outcome === i.outcome && valid(r)),
              )
            )
              throw Error('Invalid commentary batch');
            for (const row of rows) {
              templates.set(row.outcome, row.template);
              await this.redis.set(this.key(row.outcome), row.template, 'EX', 604800);
            }
          }
        } finally {
          await this.redis.eval(
            "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
            1,
            lock,
            ticket,
          );
        }
      }
    }
    for (const b of balls) {
      const t = templates.get(b.outcome);
      if (t) result.set(b.seq, t.replace('{bowler}', b.bowler).replace('{batter}', b.batter));
    }
    return result;
  }
}
