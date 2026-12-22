import { afterAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import Redis from 'ioredis';
import { WebSocket } from 'ws';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { start } from '../../apps/api/src/app';
import { Store } from '../../apps/api/src/database/store';
import { env, prefix, until } from './stack';
import type { ChatFrame, ChatMessage } from '../../packages/shared';

const namespace = prefix();
const cfg = env(4417, namespace);
const abusiveFlag = { fail: false, invalid: false };
const provider = {
  run: vi.fn(async (text: string) => {
    await wait(25);
    if (abusiveFlag.fail) throw Error('provider unavailable');
    if (abusiveFlag.invalid) return { value: 'unknown' as 'allow' };
    return { value: text.includes('REJECT-ME') ? 'reject' as const : 'allow' as const };
  }),
};
const leftPromise = start({ ...cfg, PORT: 4417 }, { namespace, simulate: false, quiet: true, moderationProvider: provider });
const leftReady = leftPromise;
const rightPromise = leftPromise.then(() =>
  start({ ...cfg, PORT: 4418 }, { namespace, simulate: false, quiet: true, moderationProvider: provider }),
);
const rightReady = rightPromise;
let left: Awaited<typeof leftReady>;
let right: Awaited<typeof rightReady>;
const redis = new Redis(cfg.REDIS_URL);

async function user(node: Awaited<typeof leftReady>) {
  const account = { email: `fan-${randomUUID()}@example.test`, password: randomUUID() + 'x' };
  const result = await request(node.app.getHttpServer())
    .post('/api/auth/signup')
    .send({ ...account, name: 'Chat Fan' })
    .expect(201);
  return result.body as { token: string; user: { id: string; name: string; email: string } };
}
function post(node: Awaited<typeof leftReady>, token: string, text: string, key: string = randomUUID()) {
  return request(node.app.getHttpServer())
    .post('/api/matches/demo/chat')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', key)
    .send({ text });
}
async function chatFan(port: number, since: number) {
  const ballHead = await left.db.head();
  const ws = new WebSocket(
    `ws://127.0.0.1:${port}/ws?matchId=demo&since=${ballHead}&chat=1&chatSince=${since}`,
  );
  const received: ChatMessage[] = [];
  ws.on('message', (raw) => {
    const frame = JSON.parse(raw.toString()) as ChatFrame;
    if (frame.type === 'chat') received.push(frame.message);
  });
  await new Promise<void>((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  return { ws, received };
}

afterAll(async () => {
  await Promise.allSettled([right?.close(), left?.close()]);
  redis.disconnect();
  if (left?.db.conn.name === 'kbtest_' + namespace) {
    const clean = new Store();
    await clean.conn.openUri(cfg.MONGODB_URI);
    await clean.conn.dropDatabase();
    await clean.close();
  }
});

describe('fan chat API, Redis moderation, persistence and WebSocket recovery', () => {
  it('starts two independent API hubs', async () => {
    [left, right] = await Promise.all([leftReady, rightReady]);
    expect(left.app).toBeTruthy();
    expect(right.app).toBeTruthy();
  });

  it('requires live authentication, validates text and returns only safe public author fields', async () => {
    const fan = await user(left);
    await request(left.app.getHttpServer()).post('/api/matches/demo/chat').send({ text: 'hello' }).expect(401);
    await post(left, 'invalid-token', 'hello').expect(401);
    await post(left, fan.token, '   ').expect(400);
    await post(left, fan.token, 'x'.repeat(501)).expect(400);
    await post(left, fan.token, 'bad\u0000text').expect(400);
    await post(left, fan.token, 'hello', 'missing-uuid').expect(400);
    await post(left, fan.token, 'hello', randomUUID()).then((r) => expect(r.status).toBe(201));
    await post(left, fan.token, 'hello', randomUUID()).then((r) => expect(r.status).toBe(201));
    const key = randomUUID();
    const accepted = await post(left, fan.token, '<img src=x onerror=alert(1)>', key).expect(201);
    expect(accepted.body.message).toMatchObject({
      matchId: 'demo',
      author: { id: fan.user.id, name: 'Chat Fan' },
      text: '<img src=x onerror=alert(1)>',
    });
    expect(accepted.body.message).not.toHaveProperty('email');
    expect(accepted.body.message.author).not.toHaveProperty('email');
    expect(JSON.stringify(accepted.body)).not.toContain(fan.user.email);
    const replay = await post(left, fan.token, '<img src=x onerror=alert(1)>', key).expect(201);
    expect(replay.body.message.id).toBe(accepted.body.message.id);
    await post(left, fan.token, 'different text', key).expect(409);
    await request(left.app.getHttpServer())
      .post('/api/matches/unknown/chat')
      .set('Authorization', `Bearer ${fan.token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ text: 'hello' })
      .expect(404);
    const record = await left.db.chatByRequest('demo', fan.user.id, key);
    expect(record?.text).toBe('<img src=x onerror=alert(1)>');
  });

  it('rejects expired and revoked sessions', async () => {
    const expired = await user(left);
    const revoked = await user(left);
    const digest = (token: string) => createHash('sha256').update(token).digest('hex');
    await left.accounts.sessions.updateOne({ digest: digest(expired.token) }, { $set: { expiresAt: new Date(0) } });
    await post(left, expired.token, 'expired', randomUUID()).expect(401);
    await request(left.app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${revoked.token}`)
      .send({})
      .expect(204);
    await post(left, revoked.token, 'revoked', randomUUID()).expect(401);
  });

  it('enforces five attempts in a shared rolling window before moderation/cache work, then recovers', async () => {
    const fan = await user(left);
    const calls = provider.run.mock.calls.length;
    for (let i = 0; i < 5; i++) await post(i % 2 ? right : left, fan.token, 'same cached cricket message', randomUUID()).expect(201);
    const throttled = await post(right, fan.token, 'same cached cricket message', randomUUID()).expect(429);
    expect(Number(throttled.headers['retry-after'])).toBeGreaterThan(0);
    expect(provider.run.mock.calls.length).toBe(calls + 1);
    const key = `${namespace}:chat:rate:${createHash('sha256').update(fan.user.id).digest('hex')}`;
    const members = await redis.zrange(key, 0, -1);
    for (const member of members) await redis.zadd(key, Date.now() - 10001, member);
    await post(right, fan.token, 'message after rolling window', randomUUID()).expect(201);
    const independent = await user(right);
    await post(right, independent.token, 'independent fan', randomUUID()).expect(201);
  });

  it('atomically limits concurrent requests across both API instances', async () => {
    const fan = await user(left);
    const replies = await Promise.all(
      Array.from({ length: 6 }, (_, i) => post(i % 2 ? right : left, fan.token, `concurrent ${i}`, randomUUID())),
    );
    expect(replies.filter((response) => response.status === 201)).toHaveLength(5);
    expect(replies.filter((response) => response.status === 429)).toHaveLength(1);
  });

  it('uses exact normalized cache identity, deduplicates simultaneous calls and expires verdicts', async () => {
    const first = await user(left);
    const second = await user(right);
    const text = `cache-${randomUUID()}`;
    const before = provider.run.mock.calls.length;
    const cacheCalls = await Promise.all([
      post(left, first.token, text, randomUUID()),
      post(right, second.token, text, randomUUID()),
    ]);
    expect(cacheCalls.map((response) => response.status)).toEqual([201, 201]);
    expect(provider.run.mock.calls.length).toBe(before + 1);
    await post(right, second.token, text + ' different', randomUUID()).expect(201);
    expect(provider.run.mock.calls.length).toBe(before + 2);
    const matching = await redis.keys(`${namespace}:chat:moderation:mock-local-v1:*`);
    expect(matching.length).toBeGreaterThan(0);
    const candidates = await Promise.all(matching.map(async (item) => (await redis.get(item)) === 'allow' ? item : undefined));
    const selected = candidates.find(Boolean)!;
    expect(selected).toBeDefined();
    await redis.expire(selected, 1);
    await wait(1100);
    const afterExpiry = provider.run.mock.calls.length;
    await post(left, first.token, text, randomUUID()).expect(201);
    expect(provider.run.mock.calls.length).toBe(afterExpiry + 1);
  });

  it('fails closed for rejected, invalid and unavailable moderation without public persistence', async () => {
    const fan = await user(left);
    const head = await left.db.chatHead('demo');
    await post(left, fan.token, 'REJECT-ME abusive text', randomUUID()).expect(422);
    expect(await left.db.chatHead('demo')).toBe(head);
    abusiveFlag.invalid = true;
    await post(right, fan.token, 'invalid provider classification', randomUUID()).expect(503);
    abusiveFlag.invalid = false;
    abusiveFlag.fail = true;
    await post(right, fan.token, 'provider unavailable content', randomUUID()).expect(503);
    abusiveFlag.fail = false;
    expect(await left.db.chatHead('demo')).toBe(head);
  });

  it('serves cursor pages and recovers ordered messages across hubs when Redis notifications are missed', async () => {
    const fan = await user(left);
    const since = await left.db.chatHead('demo');
    const a = await chatFan(4417, since);
    const b = await chatFan(4418, since);
    const starts = await Promise.all([
      post(left, fan.token, `ordered-${randomUUID()}`, randomUUID()).expect(201),
      post(right, fan.token, `ordered-${randomUUID()}`, randomUUID()).expect(201),
    ]);
    await until(() => a.received.length === 2 && b.received.length === 2);
    expect(a.received.map((item) => item.cursor)).toEqual(b.received.map((item) => item.cursor));
    const orderedIds = [...starts]
      .sort((x, y) => x.body.message.cursor - y.body.message.cursor)
      .map((response) => response.body.message.id);
    expect(a.received.map((item) => item.id)).toEqual(orderedIds);
    expect(new Set(a.received.map((item) => item.id)).size).toBe(2);

    await left.bus.sub.unsubscribe(`${namespace}:chat`);
    const missed = await post(right, fan.token, `recover-${randomUUID()}`, randomUUID()).expect(201);
    await until(() => a.received.length === 3 && b.received.length === 3);
    expect(a.received.at(-1)?.id).toBe(missed.body.message.id);
    const history = await request(left.app.getHttpServer()).get(`/api/matches/demo/chat?before=${since + 4}&limit=1`).expect(200);
    expect(history.body.messages).toHaveLength(1);
    expect(history.body.nextBefore).toBeGreaterThan(0);

    const resumed = await chatFan(4417, since);
    await until(() => resumed.received.length === 3);
    expect(resumed.received.map((item) => item.cursor)).toEqual(a.received.map((item) => item.cursor));
    a.ws.terminate();
    b.ws.terminate();
    resumed.ws.terminate();
  });

  it('preserves chat history and cursor after an API instance restarts', async () => {
    const fan = await user(left);
    const sent = await post(left, fan.token, `restart-${randomUUID()}`, randomUUID()).expect(201);
    const cursor = sent.body.message.cursor;
    await right.close();
    right = await start({ ...cfg, PORT: 4418 }, { namespace, simulate: false, quiet: true, moderationProvider: provider });
    expect(await right.db.chatHead('demo')).toBeGreaterThanOrEqual(cursor);
    const history = await request(right.app.getHttpServer()).get(`/api/matches/demo/chat?before=${cursor + 1}&limit=10`).expect(200);
    expect(history.body.messages.some((message: ChatMessage) => message.id === sent.body.message.id)).toBe(true);
  });
});
