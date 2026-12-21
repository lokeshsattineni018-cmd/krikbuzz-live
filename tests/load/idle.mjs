// Do not keep the server alive during this check. Use a fresh instance with no other viewers.
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4000';
const duration = Number(process.env.IDLE_SECONDS ?? 3600);
assert.ok(Number.isFinite(duration) && duration >= 6);
async function read(path) {
  const r = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20000), cache: 'no-store' });
  assert.equal(r.status, 200);
  return r.json();
}
const start = (await read('/api/matches')).matches.find((m) => m.id === 'demo');
const at = Date.now();
await wait(duration * 1000);
const elapsed = Date.now() - at;
const before = Date.now();
const { balls } = await read('/api/matches/demo/balls?since=' + Math.max(start.seq - 1, 0));
const responseMs = Date.now() - before;
let maxInterval = 0;
for (let i = 1; i < balls.length; i++) {
  assert.equal(balls[i].seq, balls[i - 1].seq + 1);
  maxInterval = Math.max(maxInterval, balls[i].timestamp - balls[i - 1].timestamp);
}
const generated = balls.at(-1)?.seq - start.seq;
console.log(JSON.stringify({ elapsed, responseMs, generated, maxInterval }));
assert.ok(generated >= Math.floor(elapsed / 3000), 'Insufficient deliveries while idle');
assert.ok(maxInterval <= 3000, 'Idle interval exceeded three seconds');
