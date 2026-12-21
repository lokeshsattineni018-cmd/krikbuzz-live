import { it, expect, afterEach, vi } from 'vitest';
import request from 'supertest';
import { WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import { start } from '../../apps/api/src/app';
import { Store } from '../../apps/api/src/database/store';
import { choose } from '../../apps/api/src/simulator/outcome';
import { env, fan, prefix, until } from './stack';
import type { Outcome, PickRecord, Standing } from '../../packages/shared';

const ns = prefix(),
  options = { namespace: ns, quiet: true, simulate: false };
type Api = Awaited<ReturnType<typeof start>>;
const nodes: Api[] = [];
async function host(port = 4381) {
  const node = await start(env(port, ns), options);
  nodes.push(node);
  return node;
}
afterEach(async () => {
  await Promise.all(nodes.splice(0).map((node) => node.close()));
  const store = new Store();
  await store.conn.openUri(env(4381, ns).MONGODB_URI);
  if (store.conn.name === 'kbtest_' + ns) await store.conn.dropDatabase();
  await store.close();
});
const demo = '/api/matches/demo';
const http = (node: Api) => request(node.app.getHttpServer());
const signup = (node: Api, name: string) =>
  http(node)
    .post('/api/auth/signup')
    .send({ name, email: name + '@example.test', password: randomUUID() })
    .expect(201);
const predict = (node: Api, token: string, over = 1, bucket = '0-5', innings = 1) =>
  http(node)
    .post(demo + '/predictions')
    .set('Authorization', 'Bearer ' + token)
    .send({ innings, over, bucket });
async function pickBall(node: Api, outcome: Outcome) {
  const seq = (await node.db.head()) + 1;
  let seed = 0;
  while (choose(seed, seq) !== outcome) {
    if (++seed > 5000) throw Error('No example for ' + outcome);
  }
  const ball = await node.db.append(seed, Date.now(), true);
  expect(ball?.outcome).toBe(outcome);
  return ball!;
}
it('signs in across servers, keeps hashes private and rejects expired and revoked sessions', async () => {
  const a = await host(),
    b = await host(4382);
  const email = 'loki@example.test',
    password = randomUUID(),
    name = 'Loki';
  await http(a).post('/api/auth/signup').send({ email: 'wrong', password, name }).expect(400);
  const created = await http(a)
    .post('/api/auth/signup')
    .send({ email: email.toUpperCase(), password, name, role: 'admin' })
    .expect(201);
  const { token, user } = created.body;
  expect(Object.keys(created.body).sort()).toEqual(['token', 'user']);
  expect(user).toEqual({ name, email, id: expect.any(String), role: 'fan' });
  const stored = await a.accounts.users.findOne({ email }).select('+secret').lean().orFail();
  expect(stored.secret).toMatch(/^scrypt-v1\$/);
  expect(stored.secret).not.toContain(password);
  expect((await a.accounts.sessions.findOne().lean().orFail()).digest).not.toEqual(token);
  await http(b).post('/api/auth/signup').send({ email, password, name }).expect(409);
  await http(b).post('/api/auth/login').send({ email, password: randomUUID() }).expect(401);
  const second = await http(b).post('/api/auth/login').send({ email, password }).expect(200);
  expect(second.body.user).toEqual(user);
  expect(second.body.token).not.toBe(token);
  await http(b)
    .get(demo + '/predictions')
    .set('Authorization', 'Bearer ' + token)
    .expect(200);
  await http(b)
    .post('/api/auth/logout')
    .set('Authorization', 'Bearer ' + token)
    .expect(204);
  await predict(a, token).expect(401);
  await a.accounts.sessions.updateMany({}, { $set: { expiresAt: new Date(0) } });
  await predict(a, second.body.token).expect(401);
});
it('only an operator-created admin can advance the common delivery log', async () => {
  const a = await host(),
    b = await host(4382);
  const observer = await fan(4382);
  const { body: f } = await signup(a, 'viewer');
  const url = demo + '/simulate';
  await http(a).post(url).expect(401);
  await http(a)
    .post(url)
    .set('Authorization', 'Bearer ' + f.token)
    .send({ role: 'admin' })
    .expect(403);
  expect(await a.db.head()).toBe(0);
  const credentials = { name: 'Official', email: 'official@example.test', password: randomUUID() };
  const admin = await a.accounts.provision(credentials);
  const { body } = await http(b).post('/api/auth/login').send(credentials).expect(200);
  const auth = 'Bearer ' + body.token;
  await http(a).post('/api/matches/missing/simulate').set('Authorization', auth).expect(404);
  const response = await http(a)
    .post(url)
    .set('Authorization', auth)
    .send({ runs: 99, seq: 200 })
    .expect(200);
  expect(response.body.seq).toBe(1);
  expect(response.body.totalRuns).toBeLessThanOrEqual(6);
  await until(() => observer.received.length === 1);
  expect(observer.received[0]).toEqual(response.body);
  expect((await b.db.after(0))[0]).toEqual(response.body);
  await a.accounts.users.updateOne({ _id: admin.id }, { $set: { role: 'fan' } });
  await http(b).post(url).set('Authorization', auth).expect(403);
  expect(await a.db.head()).toBe(1);
  observer.ws.terminate();
});
it('accepts only the next over, validates the bucket and prevents concurrent duplicates across hubs', async () => {
  const a = await host(),
    b = await host(4382);
  const {
    body: { token },
  } = await signup(b, 'first');
  await http(a)
    .post(demo + '/predictions')
    .send({ innings: 1, over: 1, bucket: '0-5' })
    .expect(401);
  await predict(a, token, 1, '11').expect(400);
  await predict(a, token, 6).expect(400);
  await predict(a, token, 2).expect(409);
  await predict(a, token, 1, '11+', 2).expect(409);
  await predict(a, token).set('X-Match-Cycle', '2').expect(409);
  const attempts = await Promise.all(
    Array.from({ length: 12 }, (_, i) => predict(i % 2 ? a : b, token)),
  );
  expect(attempts.filter((r) => r.status === 201)).toHaveLength(1);
  expect(attempts.filter((r) => r.status === 409)).toHaveLength(11);
  expect(await a.db.predictions.tickets.countDocuments()).toBe(1);
  await pickBall(b, 'wide');
  const other = (await signup(a, 'second')).body.token;
  await predict(a, other, 1).expect(409);
  await predict(a, other, 2, '6-10').expect(201);
  const m = (await http(b).get('/api/matches')).body.matches[0];
  expect(m).toMatchObject({
    legal: 0,
    openedOver: 1,
    nextPrediction: { cycle: 1, innings: 1, over: 2 },
  });
});
it('serializes competing submissions with the first delivery and locks on a no-ball', async () => {
  const a = await host(),
    b = await host(4382);
  const fans = await Promise.all(['one', 'two'].map((name) => signup(a, name)));
  let seed = 0;
  while (choose(seed, 1) !== 'noBall') seed++;
  const [, ...responses] = await Promise.all([
    a.db.append(seed),
    ...fans.map((f) => predict(b, f.body.token)),
  ]);
  for (const r of responses) expect([409, 201]).toContain(r.status);
  const saved = await b.db.predictions.tickets.find({}).lean();
  expect(saved.length).toBe(responses.filter((r) => r.status === 201).length);
  for (const row of saved) expect(row.submittedSeq).toBe(0);
  for (const f of fans) await predict(a, f.body.token).expect(409);
  expect((await a.db.snapshot()).legal).toBe(0);
});
it('settles on ball six, counts extras, updates the other hub, survives restart and never double-awards', async () => {
  const a = await host(),
    b = await host(4382);
  const socket = new WebSocket('ws://127.0.0.1:4382/ws?matchId=demo&since=0&leaderboard=1');
  const stream: Array<{ type: string; seq?: number; leaderboard?: Standing[] }> = [];
  socket.on('message', (msg) => stream.push(JSON.parse(msg.toString())));
  await until(() => stream.some((frame) => frame.type === 'leaderboard'));
  const users = await Promise.all(['exact', 'near', 'far'].map((n) => signup(a, n)));
  for (const [i, bucket] of ['11+', '6-10', '0-5'].entries())
    await predict(a, users[i].body.token, 1, bucket).expect(201);
  for (const o of ['wide', 'noBallFour', 'two', 'one', 'one', 'dot', 'dot'] as const)
    await pickBall(a, o);
  expect((await a.db.snapshot()).legal).toBe(5);
  expect(
    (
      await http(b)
        .get(demo + '/leaderboard')
        .expect(200)
    ).body.leaderboard,
  ).toEqual([]);
  const last = await pickBall(a, 'one');
  expect(last.score.overRuns).toBe(11);
  await until(() => stream.some((frame) => frame.leaderboard?.length === 3));
  const final = stream.findIndex((frame) => frame.leaderboard?.length === 3);
  expect(stream[final - 1].seq).toBe(last.seq);
  expect(stream[final].leaderboard?.map((r) => [r.name, r.points])).toEqual([
    ['exact', 10],
    ['near', 3],
    ['far', 0],
  ]);
  await a.db.conn.transaction(async (session) => a.db.predictions.settle(last, session));
  socket.terminate();
  await a.close();
  await b.close();
  const restart = await host();
  const board = (
    await http(restart)
      .get(demo + '/leaderboard')
      .expect(200)
  ).body;
  expect(board.leaderboard).toEqual(stream[final].leaderboard);
  expect(JSON.stringify(board)).not.toContain('@');
  const picks: PickRecord[] = (
    await http(restart)
      .get(demo + '/predictions')
      .set('Authorization', 'Bearer ' + users[0].body.token)
      .expect(200)
  ).body.predictions;
  expect(picks).toHaveLength(1);
  expect(picks[0]).toMatchObject({ status: 'scored', points: 10, runs: 11 });
}, 30000);
it('voids a short chase and its unplayed next over, then resets standings by cycle', async () => {
  const a = await host();
  const {
    body: { token },
  } = await signup(a, 'chaser');
  await predict(a, token).expect(201);
  for (let i = 0; i < 30; i++) await pickBall(a, i === 1 ? 'one' : 'dot');
  await predict(a, token, 1, '0-5', 2).expect(201);
  await pickBall(a, 'one');
  await predict(a, token, 2, '0-5', 2).expect(201);
  await pickBall(a, 'wide');
  expect((await a.db.snapshot()).status).toBe('finished');
  expect(await a.db.predictions.tickets.countDocuments({ status: 'void' })).toBe(2);
  expect((await a.db.predictions.board()).leaderboard[0].points).toBe(10);
  await predict(a, token).set('X-Match-Cycle', '2').expect(201);
  await pickBall(a, 'dot');
  expect(await a.db.predictions.board()).toMatchObject({ cycle: 2, leaderboard: [] });
  expect(await a.db.predictions.tickets.countDocuments({ cycle: 1 })).toBe(3);
});
it('rolls back ball six and every award together if settlement fails, then succeeds on retry', async () => {
  const node = await host();
  const token = (await signup(node, 'rollback')).body.token;
  await predict(node, token).expect(201);
  for (let i = 0; i < 5; i++) await pickBall(node, 'dot');
  const before = await node.db.snapshot();
  const settle = node.db.predictions.settle.bind(node.db.predictions);
  const fault = vi.spyOn(node.db.predictions, 'settle').mockImplementationOnce(async (ball, txn) => {
    await settle(ball, txn);
    throw Error('Interrupted after awards');
  });
  try {
    await expect(pickBall(node, 'one')).rejects.toThrow('Interrupted after awards');
  } finally {
    fault.mockRestore();
  }
  expect(await node.db.snapshot()).toEqual(before);
  expect(await node.db.after(5)).toEqual([]);
  const owner = await node.accounts.require('Bearer ' + token);
  expect((await node.db.predictions.mine(owner)).predictions[0]).toMatchObject({
    status: 'pending',
    points: null,
    runs: null,
  });
  expect((await node.db.predictions.board()).leaderboard).toEqual([]);
  const retry = await pickBall(node, 'one');
  expect(retry.seq).toBe(6);
  expect((await node.db.predictions.board()).leaderboard).toMatchObject([{ played: 1, points: 10 }]);
});

it('recovers a Phase 1 snapshot mid-over without reopening picks or changing the original delivery log', async () => {
  const node = await host();
  for (const result of ['one', 'one', 'two', 'dot', 'dot', 'dot', 'wide', 'noBallFour'] as const)
    await pickBall(node, result);
  const unset = { 'score.openedOver': 1, 'score.overRuns': 1, 'score.boardRevision': 1 };
  await node.db.matches.collection.updateOne({ matchId: 'demo' }, { $unset: unset });
  await node.db.balls.collection.updateMany({ matchId: 'demo' }, { $unset: unset });
  const history = await node.db.after(0);
  await node.close();
  const upgraded = await host();
  expect(await upgraded.db.snapshot()).toMatchObject({
    seq: 8,
    legal: 6,
    openedOver: 2,
    overRuns: 6,
    boardRevision: 8,
  });
  expect(await upgraded.db.after(0)).toEqual(history);
  const token = (await signup(upgraded, 'upgrade')).body.token;
  await predict(upgraded, token, 2).expect(409);
  await predict(upgraded, token, 3).expect(201);
  const ball = await pickBall(upgraded, 'one');
  expect(ball.score.overRuns).toBe(7);
  expect(ball.seq).toBe(9);
});
