import { createHash, randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

const slidingWindow = `
local t=redis.call('TIME')
local now=tonumber(t[1])*1000+math.floor(tonumber(t[2])/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-10000)
local count=redis.call('ZCARD',KEYS[1])
if count>=5 then
 local oldest=redis.call('ZRANGE',KEYS[1],0,0,'WITHSCORES')
 return {0,math.max(1,tonumber(oldest[2])+10000-now)}
end
redis.call('ZADD',KEYS[1],now,ARGV[1])
redis.call('PEXPIRE',KEYS[1],11000)
return {1,0}`;

export class RateStoreUnavailable extends Error {}
export class ChatRateLimited extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super('Chat rate limit exceeded');
  }
}

/** Redis TIME and a single Lua script make the five-per-ten-second window atomic across hubs. */
export class ChatRateLimiter {
  constructor(
    private redis: Redis,
    private namespace: string,
  ) {}
  key(userId: string) {
    const digest = createHash('sha256').update(userId).digest('hex');
    return `${this.namespace}:chat:rate:${digest}`;
  }
  async consume(userId: string) {
    let result: unknown;
    try {
      result = await this.redis.eval(slidingWindow, 1, this.key(userId), randomUUID());
    } catch {
      throw new RateStoreUnavailable();
    }
    if (!Array.isArray(result) || result.length !== 2)
      throw new RateStoreUnavailable('Invalid Redis rate-limit response');
    const [allowed, retryMs] = result.map(Number);
    if (allowed !== 1) throw new ChatRateLimited(Math.max(1, Math.ceil(retryMs / 1000)));
  }
}
