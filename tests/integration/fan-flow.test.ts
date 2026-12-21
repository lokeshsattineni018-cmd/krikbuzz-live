import { it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { start } from '../../apps/api/src/app';
import { env, prefix, until } from './stack';
import { call, type Session } from '../../apps/web/src/lib/play';
import { connect } from '../../apps/web/src/lib/live';
import type { Ball, PickRecord, Standing } from '../../packages/shared';

it('plays through the browser client calls and receives the scored leaderboard from another instance', async () => {
  const namespace = prefix();
  const cfg = env(4390, namespace);
  const options = { namespace, simulate: false, quiet: true };
  const node = await start(cfg, options);
  const second = await start({ ...cfg, PORT: 4391 }, options);
  vi.stubGlobal('localStorage', {
    getItem() {
      return null;
    },
    setItem() {},
  });
  const rows: Standing[][] = [];
  let live = false;
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://127.0.0.1:4390');
  const stop = connect('demo', {
    status: (s) => (live = s === 'live'),
    score: () => {},
    leaderboard: (_, b) => rows.push(b),
  });
  try {
    const login = { email: 'test-fan@example.test', password: randomUUID() };
    const created = await call<Session>('auth/signup', { data: { ...login, name: 'Asha' } });
    await call('auth/logout', { session: created, data: {} });
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://127.0.0.1:4391');
    const session = await call<Session>('auth/login', { data: login });
    expect(session.user.id).toBe(created.user.id);
    await until(() => live && rows.length > 0);
    expect(rows[0]).toEqual([]);
    const pick = await call<PickRecord>('matches/demo/predictions', {
      session,
      cycle: 1,
      data: { innings: 1, over: 1, bucket: '6-10' },
    });
    expect(pick.status).toBe('pending');
    const operator = { email: 'test-official@example.test', password: randomUUID() };
    await node.accounts.provision({ ...operator, name: 'Match official' });
    const admin = await call<Session>('auth/login', { data: operator });
    let legal = 0,
      runs = 0;
    for (let i = 0; legal < 6 && i < 30; i++) {
      const b = await call<Ball>('matches/demo/simulate', { session: admin, data: {} });
      runs += b.totalRuns;
      if (b.legal) legal++;
    }
    expect(legal).toBe(6);
    await until(() => rows.some((r) => r.length === 1));
    const expected = runs >= 6 && runs <= 10 ? 10 : 3;
    expect(rows.at(-1)).toEqual([
      {
        rank: 1,
        userId: session.user.id,
        name: 'Asha',
        points: expected,
        correct: expected === 10 ? 1 : 0,
        played: 1,
      },
    ]);
    expect(await call('matches/demo/predictions', { session })).toMatchObject({
      predictions: [{ status: 'scored', points: expected, runs }],
    });
    await call('auth/logout', { session, data: {} });
    await expect(call('matches/demo/predictions', { session })).rejects.toMatchObject({ status: 401 });
  } finally {
    stop();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await second.close();
    if (node.db.conn.name === 'kbtest_' + namespace) await node.db.conn.dropDatabase();
    await node.close();
  }
}, 30000);
