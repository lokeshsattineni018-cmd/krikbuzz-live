import { it, expect, vi } from 'vitest';
import { connect } from '../../apps/web/src/lib/live';
import { start } from '../../apps/api/src/app';
import { Store } from '../../apps/api/src/database/store';
import { env, prefix, until } from './stack';
it('frontend saves a snapshot, resumes live across an API restart, then replays after refresh', async () => {
  const namespace = prefix(),
    cfg = env(4370, namespace);
  const factory = () => start(cfg, { namespace, quiet: true, simulate: false });
  let instance = await factory();
  const cache = new Map<string, string>();
  const states: number[] = [],
    events: number[] = [],
    status: string[] = [];
  const startClient = () =>
    connect('demo', {
      score: (s) => states.push(s.seq),
      status: (s) => status.push(s),
      delivery: (b) => events.push(b.seq),
    });
  const add = async (i: number) => {
    const ball = await instance.db.append(42, 2100000000000 + i * 2500);
    instance.hub.broadcast(JSON.stringify(ball));
  };
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://127.0.0.1:4370');
  vi.stubGlobal('localStorage', {
    setItem: (k: string, v: string) => cache.set(k, v),
    getItem: (k: string) => cache.get(k),
  });
  let stop = () => {};
  try {
    await add(1);
    stop = startClient();
    await until(() => status.includes('live'));
    await add(2);
    await until(() => events.length === 1);
    await instance.close();
    await until(() => status.at(-1) === 'recovering');
    instance = await factory();
    for (let i = 3; i <= 6; i++) await add(i);
    await until(() => events.length === 5, 12000);
    stop();
    await until(() => instance.hub.size === 0);
    await add(7);
    await add(8);
    stop = startClient();
    await until(() => events.length === 7);
    expect(events).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(states).toEqual([1, 2, 3, 4, 5, 6, 6, 7, 8]);
  } finally {
    stop();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await instance.close();
    const db = new Store();
    await db.conn.openUri(cfg.MONGODB_URI);
    if (db.conn.name === 'kbtest_' + namespace) await db.conn.dropDatabase();
    await db.close();
  }
}, 30000);
