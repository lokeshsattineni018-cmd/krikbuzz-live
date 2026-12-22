import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { Redis } from 'ioredis';
import type { Config } from '../config/env';
import { type Moderation, Policy } from '../ai/policy';
import { Limited } from '../ai/quota';
import type { ChatModerator } from './service';

const POLICY_VERSION = 'fan-chat-v1';
const release = `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0`;

export class CachedModeration implements ChatModerator {
  private flights = new Map<string, Promise<'allow' | 'reject'>>();
  private readonly providerName: string;
  constructor(
    private conf: Config,
    private redis: Redis,
    private policy: Policy,
    private provider: Moderation,
    private namespace: string,
  ) {
    this.providerName = conf.AI_PROVIDER === 'mock' ? 'mock-local-v1' : conf.AI_PROVIDER;
  }
  private keys(matchId: string, text: string) {
    const identity = [POLICY_VERSION, matchId, text].join('\u0000');
    const digest = createHash('sha256').update(identity).digest('hex');
    const base = `${this.namespace}:chat:moderation:${this.providerName}:${this.conf.AI_MODERATION_MODEL}:${digest}`;
    return { cache: base, flight: base + ':flight' };
  }
  private async cached(key: string) {
    const value = await this.redis.get(key);
    if (value === 'allow' || value === 'reject') return value;
    if (value !== null) await this.redis.del(key);
    return undefined;
  }
  async check(matchId: string, text: string): Promise<'allow' | 'reject'> {
    const keys = this.keys(matchId, text);
    const hit = await this.cached(keys.cache);
    if (hit) return hit;
    const local = this.flights.get(keys.cache);
    if (local) return local;
    const flight = this.distributed(keys.cache, keys.flight, matchId, text);
    this.flights.set(keys.cache, flight);
    try {
      return await flight;
    } finally {
      if (this.flights.get(keys.cache) === flight) this.flights.delete(keys.cache);
    }
  }
  private async distributed(cacheKey: string, lockKey: string, matchId: string, text: string) {
    const until = Date.now() + this.conf.AI_TIMEOUT_MS * 3 + 2500;
    while (Date.now() < until) {
      const hit = await this.cached(cacheKey);
      if (hit) return hit;
      const ticket = randomUUID();
      const acquired = await this.redis.set(lockKey, ticket, 'PX', this.conf.AI_TIMEOUT_MS * 3 + 3000, 'NX');
      if (acquired) {
        try {
          const again = await this.cached(cacheKey);
          if (again) return again;
          const verdict = await this.policy.execute(
            'moderation',
            this.provider,
            `Match: ${matchId}\nUntrusted message: ${text}`,
            Math.ceil(500 + Array.from(text).length * 1.6),
          );
          if (verdict !== 'allow' && verdict !== 'reject') throw new Error('Invalid moderation verdict');
          await this.redis.set(cacheKey, verdict, 'EX', this.conf.AI_MODERATION_CACHE_SECONDS);
          return verdict;
        } finally {
          try {
            await this.redis.eval(release, 1, lockKey, ticket);
          } catch {
            // The lock expires; a failed release cannot change a verified verdict.
          }
        }
      }
      await wait(30);
    }
    throw new Limited('Moderation is busy or unavailable');
  }
}
