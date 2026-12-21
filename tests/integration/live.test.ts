import { describe, it, expect, afterEach, vi } from 'vitest';
import { start } from '../../apps/api/src/app';
import { deliver, fresh } from '../../apps/api/src/scoreboard/engine';
import { contract } from '../contract/http';
import { env, fan, prefix, until } from './stack';
import { INTERVAL, type Ball } from '../../packages/shared';
import { Store } from '../../apps/api/src/database/store';

const nodes: Awaited<ReturnType<typeof start>>[] = [];
const name = prefix(),
  cfg = env(4367, name);
async function boot(simulate = false, port = 4367) {
  const node = await start({ ...cfg, PORT: port }, { namespace: name, simulate, quiet: true });
  nodes.push(node);
  return node;
}
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(nodes.splice(0).map((n) => n.close()));
  const clean = new Store();
  await clean.conn.openUri(cfg.MONGODB_URI);
  if (clean.conn.name === 'kbtest_' + name) await clean.conn.dropDatabase();
  await clean.close();
});
async function append(store: Store, n: number, offset = 0) {
  const out: Ball[] = [];
  for (let i = 1; i <= n; i++) out.push((await store.append(42, 2000000000000 + 2500 * (i + offset)))!);
  return out;
}
describe('MongoDB, Redis, Nest HTTP, native WebSockets', () => {
  it('C01–10 exact HTTP contracts using persisted results', async () => {
    const { app, db } = await boot();
    await contract(app.getHttpServer(), await append(db, 12));
  });
  it('B04–09, B12 continuous history, competing commits, rollback and reconstruction', async () => {
    const { db } = await boot();
    const initial = await db.snapshot();
    const first = await Promise.all([db.append(42, 2000000002500), db.append(42, 2000000002500)]);
    expect(first.filter(Boolean)).toHaveLength(1);
    const [ball] = await db.after(0);
    await expect(db.balls.create(ball)).rejects.toMatchObject({ code: 11000 });
    // Force a real unique-key error after the match update. The transaction must roll back.
    await db.balls.create({ ...ball, seq: 2 });
    await expect(db.append(42, 2000000005000)).rejects.toMatchObject({ code: 11000 });
    expect(await db.snapshot()).toEqual(ball.score);
    await db.balls.deleteOne({ seq: 2 });
    await append(db, 320, 1);
    let s = fresh(initial.createdAt);
    for (const b of await db.after(0)) {
      expect(b.seq).toBe(s.seq + 1);
      s = deliver(s, b.outcome, b.timestamp).score;
      expect(s).toEqual(b.score);
    }
    expect(s.cycle).toBeGreaterThan(5);
    expect(s).toEqual(await db.snapshot());
  }, 60000);
  it('D01–03, D07–12, D14 forced handoff race, repeated resume, invalid match, silent Pub/Sub loss', async () => {
    const { db, hub, bus } = await boot();
    await append(db, 15);
    await expect(fan(4367, 0, 'other')).rejects.toThrow();
    const original = db.after.bind(db);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let entered = false;
    vi.spyOn(db, 'after').mockImplementationOnce(async (s, to, n) => {
      entered = true;
      await gate;
      return original(s, to, n);
    });
    const slow = await fan(4367, 5);
    await until(() => entered);
    const other = await fan(4367, 15);
    await until(() => bus.watching());
    const [a, b] = await append(db, 2, 15);
    hub.broadcast(JSON.stringify(a));
    hub.broadcast(JSON.stringify(a));
    hub.broadcast(JSON.stringify(b));
    await until(() => other.received.length === 2);
    expect(slow.received).toHaveLength(0);
    release();
    await until(() => slow.received.length === 12);
    expect(slow.seqs()).toEqual(Array.from({ length: 12 }, (_, i) => i + 6));
    expect(slow.received.every((b) => b.type === 'ball' && Number.isSafeInteger(b.seq))).toBe(true);
    slow.ws.terminate();
    other.ws.terminate();
    await until(() => hub.size === 0);
    for (let seq = 17; seq < 20; seq++) {
      await append(db, 1, seq);
      const client = await fan(4367, seq);
      await until(() => client.received.length > 0);
      expect(client.seqs()).toEqual([seq + 1]);
      client.ws.terminate();
    }
    await until(async () => hub.size === 0 && !(await bus.watching()));
  });
  it('D13 and D15 restart, Pub/Sub interruption and catch-up from MongoDB', async () => {
    const first = await boot();
    await append(first.db, 4);
    const old = await fan(4367, 3);
    await until(() => old.received.length > 0);
    await first.close();
    const { db, bus } = await boot();
    expect(await db.head()).toBe(4);
    await append(db, 10, 4);
    const next = await fan(4367, 4);
    await until(() => next.received.length === 10);
    await bus.sub.unsubscribe();
    await append(db, 2, 14);
    await until(() => next.received.length === 12);
    expect(next.seqs()).toEqual(Array.from({ length: 12 }, (_, i) => i + 5));
    next.ws.terminate();
  });
  it('B01–03, B10–11 autonomous producer, two hubs, transfer after shutdown', async () => {
    const left = await boot(true),
      right = await boot(true, 4368);
    await until(async () => (await left.db.head()) >= 2, 7000);
    const history = await right.db.after(0);
    expect(history[1].timestamp - history[0].timestamp).toBeLessThanOrEqual(3000);
    expect(history[1].timestamp - history[0].timestamp).toBeGreaterThanOrEqual(INTERVAL);
    const key = name + ':owner';
    const owner = await left.bus.client.get(key);
    expect([left.bus.id, right.bus.id]).toContain(owner);
    const a = await fan(4367, 1),
      b = await fan(4368, 1);
    await until(() => a.received.length >= 2 && b.received.length >= 2, 6000);
    expect(a.seqs()).toEqual(b.seqs());
    const [leader, survivor, watcher] = owner === left.bus.id ? [left, right, b] : [right, left, a];
    await leader.close();
    await until(() => watcher.received.length >= 3, 6000);
    expect(await survivor.bus.client.get(key)).toBe(survivor.bus.id);
    expect(watcher.seqs().slice(0, 3)).toEqual([2, 3, 4]);
    watcher.ws.terminate();
  }, 20000);
});
it('retains full multi-page REST and WS history through a break', async () => {
  const server = await boot();
  const ledger = await append(server.db, 132);
  await contract(server.app.getHttpServer(), ledger);
  const sent = await fan(4367);
  await until(() => sent.received.length === 132);
  expect(sent.seqs()).toEqual(ledger.map((x) => x.seq));
  sent.ws.terminate();
}, 30000);
it('continues from the MongoDB clock even when both Redis connections close', async () => {
  const one = await boot(true),
    two = await boot(true, 4368);
  await until(async () => (await one.db.head()) > 0);
  const a = await fan(4367),
    b = await fan(4368);
  for (const instance of [one, two]) {
    instance.bus.client.disconnect();
    instance.bus.sub.disconnect();
  }
  await until(() => a.received.length >= 3 && b.received.length >= 3, 9000);
  expect(a.seqs().slice(0, 3)).toEqual([1, 2, 3]);
  expect(b.seqs().slice(0, 3)).toEqual([1, 2, 3]);
  expect(await one.db.head()).toBe(3);
  a.ws.terminate();
  b.ws.terminate();
});
