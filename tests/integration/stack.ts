import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { schema } from '../../apps/api/src/config/env';
import { WebSocket } from 'ws';
import type { Ball } from '../../packages/shared';
export const env = (port: number, name: string) => {
  const u = new URL(
    process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true',
  );
  u.pathname = '/kbtest_' + name;
  return schema.parse({
    MONGODB_URI: u.href,
    REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
    PORT: port,
  });
};
export const prefix = () => randomUUID().replaceAll('-', '');
export async function until(check: () => boolean | Promise<boolean>, timeout = 5000) {
  const end = Date.now() + timeout;
  do {
    if (await check()) return;
    await wait(20);
  } while (Date.now() < end);
  throw Error('Timeout waiting for condition');
}
export async function fan(port: number, since = 0, id = 'demo') {
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws?matchId=' + id + '&since=' + since);
  const received: Ball[] = [];
  ws.on('message', (raw) => received.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.on('error', reject);
  });
  return { ws, received, seqs: () => received.map((b) => b.seq) };
}
