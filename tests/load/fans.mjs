import { WebSocket } from 'ws';
import { setTimeout as wait } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
const origins = (process.env.BASE_URLS ?? 'http://127.0.0.1:4000').split(',');
const count = Number(process.env.CLIENTS ?? 50);
const seconds = Number(process.env.SECONDS_TO_RUN ?? 300);
const offset = Number(process.env.SERVER_CLOCK_OFFSET_MS ?? 0);
if (
  !Number.isSafeInteger(count) ||
  count < 1 ||
  !Number.isFinite(seconds) ||
  seconds < 1 ||
  !Number.isFinite(offset)
)
  throw Error('Invalid test parameters');
const read = async (path) => {
  const r = await fetch(origins[0] + path, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Error('HTTP ' + r.status);
  return r.json();
};
const head = async () => (await read('/api/matches')).matches.find((m) => m.id === 'demo').seq;
const since = await head();
const peers = Array.from({ length: count }, (_, i) => {
  const target = origins[i % origins.length].replace(/^http/, 'ws') + '/ws?matchId=demo&since=' + since;
  const ws = new WebSocket(target, { handshakeTimeout: 10000 });
  const events = [];
  let disconnected = false;
  ws.on('message', (data) => {
    const at = Date.now() + offset;
    const ball = JSON.parse(data);
    if (ball.type === 'ball') events.push({ seq: ball.seq, at, stamp: ball.timestamp });
  });
  ws.on('error', () => (disconnected = true));
  ws.on('close', () => (disconnected = true));
  const opened = new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  return { ws, events, opened, lost: () => disconnected };
});
await Promise.all(peers.map((p) => p.opened));
const first = await head();
const start = performance.now(),
  startedAt = new Date();
await wait(seconds * 1000);
const duration = (performance.now() - start) / 1000;
const last = await head();
await wait(1100);
const disconnected = peers.filter((p) => p.lost()).length;
for (const p of peers) p.ws.terminate();
const ledger = (await read('/api/matches/demo/balls?since=' + Math.max(0, first - 1))).balls.filter(
  (b) => b.seq <= last,
);
const latency = [];
let missing = 0,
  duplicates = 0,
  outOfOrder = 0,
  invalid = 0;
const times = new Map(ledger.map((b) => [b.seq, b.timestamp]));
let maxInterval = 0;
for (let i = first + 1; i <= last; i++) {
  if (!times.has(i)) invalid++;
  if (i > 1) maxInterval = Math.max(maxInterval, times.get(i) - times.get(i - 1));
}
for (const peer of peers) {
  const seen = new Set();
  let prev = first;
  for (const b of peer.events) {
    if (b.seq <= first || b.seq > last) continue;
    if (seen.has(b.seq)) duplicates++;
    if (b.seq < prev) outOfOrder++;
    if (b.stamp !== times.get(b.seq) || !Number.isSafeInteger(b.seq)) invalid++;
    seen.add(b.seq);
    prev = b.seq;
    latency.push(b.at - b.stamp);
  }
  missing += last - first - seen.size;
}
latency.sort((a, b) => a - b);
const percentile = (q) => latency[Math.ceil(latency.length * q) - 1];
const report = {
  origins,
  startedAt,
  seconds: duration,
  clients: count,
  first: first + 1,
  last,
  generated: last - first,
  expected: (last - first) * count,
  received: latency.length,
  missing,
  duplicates,
  outOfOrder,
  invalid,
  disconnected,
  maxInterval,
  serverClockOffsetMs: offset,
  latencyMs: {
    min: latency[0],
    mean: latency.reduce((a, b) => a + b, 0) / latency.length,
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: latency.at(-1),
  },
};
console.log(JSON.stringify(report, null, 2));
if (
  last - first < Math.floor(seconds / 3) ||
  missing ||
  duplicates ||
  outOfOrder ||
  invalid ||
  disconnected ||
  maxInterval > 3000 ||
  !latency.length ||
  latency[0] < 0 ||
  !(latency.at(-1) < 1000)
)
  process.exitCode = 1;
