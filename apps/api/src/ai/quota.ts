import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { Config } from '../config/env';

export const operations = ['moderation', 'ask', 'commentary', 'summary'] as const;
export type Operation = (typeof operations)[number];
export class Limited extends Error {}
export class ProviderBusy extends Error {
  constructor(readonly retryMs: number) {
    super('Provider throttled');
  }
}
// Four exact sliding windows. Each member carries its pre-reserved token ceiling.
// Expire old members before the check. Check all limits before any increments.
const reserve = `
if redis.call("EXISTS",KEYS[1])==1 then return 0 end
local now=tonumber(ARGV[1])
local cost=tonumber(ARGV[2])
for i=1,4 do
 local z=KEYS[1+2*i-1]
 local sum=KEYS[1+2*i]
 local delta=tonumber(ARGV[3+i*3-2])
 local used=tonumber(redis.call("GET",sum) or "0")
 local expired=redis.call("ZRANGEBYSCORE",z,"-inf",now-delta)
 for _,m in ipairs(expired) do
  used=used-tonumber(string.match(m,"^(%d+):"))
  redis.call("ZREM",z,m)
 end
 if #expired>0 then redis.call("SET",sum,math.max(0,used),"PX",delta+2000) end
 if redis.call("ZCARD",z)>=tonumber(ARGV[3+i*3-1]) or used+cost>tonumber(ARGV[3+i*3]) then return 0 end
end
for i=1,4 do
 local ttl=tonumber(ARGV[3+i*3-2])+2000
 local z=KEYS[2*i]
 local sum=KEYS[1+2*i]
 redis.call("ZADD",z,now,ARGV[2]..":"..ARGV[3])
 redis.call("INCRBY",sum,cost)
 redis.call("PEXPIRE",z,ttl)
 redis.call("PEXPIRE",sum,ttl)
end
return 1`;
function portions(cap: number, weights: number[]) {
  const budgets = weights.map((w) => Math.floor((w * cap) / 100));
  const order = weights
    .map((w, i) => ({ i, f: (w * cap) % 100 }))
    .sort((a, b) => b.f - a.f || b.i - a.i);
  const left = cap - budgets.reduce((a, b) => a + b, 0);
  for (const { i } of order.slice(0, left)) budgets[i]++;
  return budgets;
}
export class Quota {
  readonly key: string;
  constructor(
    private redis: Redis,
    private conf: Config,
    scope = 'org',
    private clock = Date.now,
    private isolated = false,
  ) {
    this.key = '{kb:' + scope + ':' + conf.AI_PROVIDER + ':' + conf.AI_MODEL + '}';
  }
  async take(op: Operation, cost: number) {
    if (!Number.isSafeInteger(cost) || cost <= 0) throw new RangeError('Invalid token ceiling');
    const c = this.conf;
    const keys = [this.key + ':cooldown'];
    const params: number[] = [];
    for (const name of ['all', op]) {
      for (const [duration, r, t] of [
        [60000, c.AI_RPM, c.AI_TPM],
        [86400000, c.AI_RPD, c.AI_TPD],
      ]) {
        const k = this.key + ':' + name + ':' + duration;
        keys.push(k, k + ':tokens');
        const budget = (cap: number) =>
          name === 'all' || this.isolated ? cap : portions(cap, c.AI_SHARES)[operations.indexOf(op)];
        params.push(duration, budget(r), budget(t));
      }
    }
    return (
      (await this.redis.eval(
        reserve,
        keys.length,
        ...keys,
        this.clock(),
        cost,
        randomUUID(),
        ...params,
      )) === 1
    );
  }
  async feedback(remaining: { requests?: number; tokens?: number; retryMs?: number }) {
    await this.redis.set(
      this.key + ':remaining',
      JSON.stringify({ ...remaining, at: this.clock() }),
      'EX',
      86400,
    );
    if (remaining.retryMs) {
      await this.redis.eval(
        "if redis.call('PTTL',KEYS[1])<tonumber(ARGV[1]) then redis.call('SET',KEYS[1],1,'PX',ARGV[1]) end return 1",
        1,
        this.key + ':cooldown',
        Math.max(1, Math.ceil(remaining.retryMs)),
      );
    }
  }
}
