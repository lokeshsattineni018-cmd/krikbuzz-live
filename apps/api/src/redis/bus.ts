import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { ChatMessage } from '../../../../packages/shared';

const renew = `
local owner=redis.call('GET',KEYS[1])
if (not owner) or owner==ARGV[1] then
 redis.call('SET',KEYS[1],ARGV[1],'PX',1300)
 return 1
end
return 0`;
const remove = `
if redis.call('GET',KEYS[1])==ARGV[1] then
 redis.call('DEL',KEYS[1])
end
return redis.call('ZREM',KEYS[2],ARGV[1])`;

export class Bus {
  readonly client: Redis;
  readonly sub: Redis;
  readonly id = randomUUID();
  private log = new Logger('Redis');
  private channel: string;
  private chatChannel: string;
  private lock: string;
  private viewers: string;
  constructor(url: string, prefix: string) {
    const opts = {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: 300,
    };
    this.client = new Redis(url, opts);
    this.sub = new Redis(url, opts);
    for (const c of [this.client, this.sub]) c.on('error', (e) => this.log.warn(e.name));
    this.channel = prefix + ':balls';
    this.chatChannel = prefix + ':chat';
    this.lock = prefix + ':owner';
    this.viewers = prefix + ':viewers';
  }
  async open(onBall: (raw: string) => void, onChat: (raw: string) => void = () => {}) {
    await Promise.all([this.client.connect(), this.sub.connect()]);
    this.sub.on('message', (channel, raw) => {
      if (channel === this.channel) onBall(raw);
      else if (channel === this.chatChannel) onChat(raw);
    });
    await this.sub.subscribe(this.channel, this.chatChannel);
  }
  async claim() {
    return (await this.client.eval(renew, 1, this.lock, this.id)) === 1;
  }
  async publish(raw: string) {
    await this.client.publish(this.channel, raw);
  }
  async publishChat(raw: string) {
    await this.client.publish(this.chatChannel, raw);
  }
  async seen(count: number) {
    if (count > 0) await this.client.zadd(this.viewers, Date.now() + 6000, this.id);
    else await this.client.zrem(this.viewers, this.id);
  }
  async watching() {
    await this.client.zremrangebyscore(this.viewers, '-inf', Date.now());
    return (await this.client.zcard(this.viewers)) > 0;
  }
  async close() {
    try {
      if (this.client.status === 'ready')
        await this.client.eval(remove, 2, this.lock, this.viewers, this.id);
    } finally {
      this.client.disconnect();
      this.sub.disconnect();
    }
  }
}
