import { it, expect, vi, afterAll } from 'vitest';
import Redis from 'ioredis';
import { env, prefix } from './stack';
import { Quota, Limited, ProviderBusy } from '../../apps/api/src/ai/quota';
import { Policy } from '../../apps/api/src/ai/policy';
import { Patterns } from '../../apps/api/src/ai/commentary';
import { fresh, deliver } from '../../apps/api/src/scoreboard/engine';
const cfg = env(4372, prefix());
const redis = new Redis(cfg.REDIS_URL),
  other = redis.duplicate();
const scope = prefix();
afterAll(async () => {
  const keys = await redis.keys('*' + scope + '*');
  if (keys.length) await redis.del(...keys);
  redis.disconnect();
  other.disconnect();
});
const ball1 = deliver(fresh(0), 'four', 1);
const ball2 = deliver(ball1.score, 'six', 2);
const ball3 = deliver(ball2.score, 'four', 3);
const mock = vi.fn(
  async (rows: readonly { seq: number; outcome: import('../../packages/shared').Outcome }[]) => ({
    value: rows.map((r) => ({ ...r, template: '{bowler} to {batter} — ' + r.outcome + '.' })),
  }),
);
it('F01–04 F12 F15 skip idle calls, batch the active window and reuse exact patterns', async () => {
  let watching = false;
  const p = new Policy(cfg, new Quota(redis, cfg, scope + 'lines'), async () => watching);
  const lines = new Patterns(redis, p, { run: mock }, scope, 2);
  await expect(lines.lines([ball1])).rejects.toThrow(Limited);
  expect(mock).not.toHaveBeenCalled();
  watching = true;
  const result = await lines.lines([ball1, ball2, ball3]);
  expect(result.size).toBe(2);
  expect(result.get(2)).toContain('six');
  expect(result.get(3)).toContain('four');
  expect(result.has(1)).toBe(false);
  for (let i = 0; i < 50; i++) expect((await lines.lines([ball1])).get(1)).toContain('four');
  expect(mock).toHaveBeenCalledTimes(1);
});
it('Reject a mismatched or invented fact before cache writes', async () => {
  const p = new Policy(cfg, new Quota(redis, cfg, scope + 'bad'), async () => true);
  const lines = new Patterns(
    redis,
    p,
    { run: async () => ({ value: [{ seq: 1, outcome: 'four', template: 'India 500!' }] }) },
    scope + 'bad',
    8,
  );
  await expect(lines.lines([ball1])).rejects.toThrow('Invalid commentary');
});
it('F05–09 F13–14 protected rolling request quotas across two processes and restarts', async () => {
  let now = 1_000_000;
  const get = (r: Redis) => new Quota(r, cfg, scope + 'shared', () => now);
  const pool = [get(redis), get(other)];
  const grants = await Promise.all(
    Array.from({ length: 50 }, (_, i) => pool[i % 2].take('commentary', 1)),
  );
  expect(grants.filter(Boolean)).toHaveLength(2);
  expect(await get(other).take('commentary', 1)).toBe(false);
  expect(await pool[1].take('moderation', 80)).toBe(true);
  expect(await pool[1].take('ask', 80)).toBe(true);
  for (let minute = 1; minute < 10; minute++) {
    now += 60000;
    for (let i = 0; i < 2; i++) expect(await pool[i].take('commentary', 1)).toBe(true);
  }
  now += 60000;
  expect(await get(redis).take('commentary', 1)).toBe(false);
  now += 86400000;
  expect(await get(other).take('commentary', 1)).toBe(true);
});
it('F10 share 429 retry-after across callers', async () => {
  const q = new Quota(redis, cfg, scope + 'cool');
  const p = new Policy(cfg, q, async () => true);
  const run = vi.fn(async () => {
    throw new ProviderBusy(30000);
  });
  await expect(p.execute('ask', { run }, 'q', 20)).rejects.toThrow(ProviderBusy);
  await expect(p.execute('ask', { run }, 'q', 20)).rejects.toThrow(Limited);
  expect(run).toHaveBeenCalledOnce();
});
it('F11 bounded provider timeouts do not hold the game engine', async () => {
  const p = new Policy(
    { ...cfg, AI_TIMEOUT_MS: 10 },
    new Quota(redis, cfg, scope + 'timeout'),
    async () => true,
  );
  const run = vi.fn(() => new Promise<never>(() => {}));
  const pending = p.execute('ask', { run }, 'q', 5);
  expect(deliver(ball1.score, 'six', 2).seq).toBe(2);
  await expect(pending).rejects.toThrow('timeout');
  expect(run).toHaveBeenCalledTimes(3);
});
it('F16 token protection per minute and day', async () => {
  let now = 1_000_000;
  const q = new Quota(redis, { ...cfg, AI_TPD: 10000 }, scope + 'tokens', () => now);
  expect(await q.take('commentary', 1600)).toBe(true);
  expect(await q.take('commentary', 1)).toBe(false);
  now += 60001;
  expect(await q.take('commentary', 401)).toBe(false);
  expect(await q.take('ask', 900)).toBe(true);
  expect(await q.take('moderation', 900)).toBe(true);
});
