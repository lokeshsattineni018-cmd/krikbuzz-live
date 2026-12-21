import { expect } from 'vitest';
import request from 'supertest';
import type { Server } from 'node:http';
import type { Ball } from '../../packages/shared';
export async function contract(server: Server, ledger: Ball[]) {
  const api = request(server);
  await api.get('/api/health').expect(200, { status: 'ok' });
  const { body } = await api.get('/api/matches').expect(200);
  expect(body.matches[0]).toMatchObject({ id: 'demo', maxOvers: 5, seq: ledger.length });
  for (const q of ['', '?since=0', '?since=10', '?since=' + ledger.length, '?since=9999999']) {
    const res = await api.get('/api/matches/demo/balls' + q).expect(200);
    expect(res.body).toEqual({ balls: ledger.slice(Number(q.split('=')[1] ?? 0)) });
  }
  for (const v of ['-1', 'nan', '1.2', '1e5', '', '99999999999999999999999999', '1&since=2'])
    await api.get('/api/matches/demo/balls?since=' + v).expect(400);
  await api.get('/api/matches/other/balls').expect(404);
}
