import { WebSocket, WebSocketServer } from 'ws';
import { Logger } from '@nestjs/common';
import type { Server } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { sequence } from '../matches/query';
import type { Store } from '../database/store';

type Peer = {
  board: number | null;
  socket: WebSocket;
  sent: number;
  high: number;
  busy: boolean;
  alive: boolean;
};
const MAX_QUEUE = 512 * 1024;
export class Hub {
  private wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 });
  private peers = new Set<Peer>();
  private log = new Logger('Hub');
  private heartbeat?: NodeJS.Timeout;
  private recovering = false;
  constructor(
    private db: Store,
    private onCount: (count: number) => void,
  ) {}
  get size() {
    return this.peers.size;
  }
  attach(server: Server, origins: string[]) {
    server.on('upgrade', (req, socket, head) => {
      socket.on('error', () => socket.destroy());
      const reject = () => socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      try {
        const { pathname, searchParams: q } = new URL(req.url ?? '', 'http://localhost');
        const since = sequence(q.get('since'));
        if (
          pathname !== '/ws' ||
          q.get('matchId') !== 'demo' ||
          since < 0 ||
          q.getAll('since').length > 1 ||
          q.getAll('matchId').length !== 1 ||
          (req.headers.origin && !origins.includes(req.headers.origin))
        )
          return void reject();
        this.wss.handleUpgrade(req, socket, head, (ws) =>
          this.join(ws, since, q.get('leaderboard') === '1'),
        );
      } catch {
        reject();
      }
    });
    this.heartbeat = setInterval(() => {
      for (const peer of this.peers) {
        if (!peer.alive) peer.socket.terminate();
        else {
          peer.alive = false;
          peer.socket.ping();
        }
      }
    }, 15000);
  }
  private join(socket: WebSocket, since: number, wantsBoard: boolean) {
    const peer = {
      board: wantsBoard ? -1 : null,
      socket,
      sent: since,
      high: since,
      busy: true,
      alive: true,
    } as Peer;
    this.peers.add(peer);
    this.onCount(this.size);
    socket.on('pong', () => (peer.alive = true));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      this.peers.delete(peer);
      this.onCount(this.size);
    });
    void this.drain(peer, true);
  }
  // The buffer is a high-water mark. MongoDB stores the actual queue, so a long replay
  // cannot create an unbounded per-viewer list or drop events during the handoff.
  private async drain(peer: Peer, joining = false) {
    peer.busy = true;
    const ws = peer.socket;
    try {
      if (joining) {
        const boundary = await this.db.head();
        if (peer.sent > boundary) {
          ws.close(1008, 'Sequence ahead of match');
          return;
        }
        peer.high = Math.max(peer.high, boundary);
      }
      while (peer.sent < peer.high && ws.readyState === WebSocket.OPEN) {
        const page = await this.db.after(peer.sent, peer.high, 64);
        if (!page.length) throw Error('Missing persisted event');
        for (const event of page) {
          if (event.seq !== peer.sent + 1) throw Error('Sequence discontinuity');
          const deadline = Date.now() + 5000;
          while (ws.bufferedAmount > MAX_QUEUE && Date.now() < deadline) await delay(10);
          if (ws.readyState !== WebSocket.OPEN) return;
          if (ws.bufferedAmount > MAX_QUEUE) {
            ws.terminate();
            return;
          }
          ws.send(JSON.stringify(event));
          peer.sent = event.seq;
        }
      }
    } catch (err) {
      this.log.warn('Replay interrupted');
      ws.close(1013, 'Retry from last sequence');
    } finally {
      peer.busy = false;
    }
  }
  private advance(peer: Peer, seq: number, raw?: string) {
    if (peer.sent >= seq || peer.socket.readyState !== WebSocket.OPEN) return;
    peer.high = Math.max(peer.high, seq);
    if (peer.busy) return;
    if (raw && seq === peer.sent + 1 && peer.socket.bufferedAmount < MAX_QUEUE) {
      peer.socket.send(raw);
      peer.sent = seq;
    } else void this.drain(peer);
  }
  broadcast(raw: string) {
    const event = JSON.parse(raw);
    if (event.type !== 'ball' || event.matchId !== 'demo' || !Number.isSafeInteger(event.seq)) return;
    for (const peer of this.peers) this.advance(peer, event.seq, raw);
  }
  // Pub/Sub is an acceleration path. Repair silent tail loss even if no later packet arrives.
  async reconcile() {
    if (!this.size || this.recovering) return;
    this.recovering = true;
    try {
      const subscribers = [...this.peers].filter((p) => p.board !== null);
      const snapshot = subscribers.length ? await this.db.snapshot() : undefined;
      const seq = snapshot?.seq ?? (await this.db.head());
      for (const peer of this.peers) this.advance(peer, seq);
      // Opt-in peers get a separate leaderboard frame only after the corresponding ball.
      // Aggregate once per hub, regardless of the number of listeners.
      if (snapshot) {
        const revision = snapshot.boardRevision;
        const ready = subscribers.filter(
          (p) => p.board !== null && p.board < revision && !p.busy && p.sent >= revision,
        );
        if (ready.length) {
          const board = await this.db.predictions.board(snapshot);
          const raw = JSON.stringify({
            type: 'leaderboard',
            matchId: 'demo',
            throughSeq: revision,
            cycle: board.cycle,
            leaderboard: board.leaderboard,
          });
          for (const p of ready) {
            if (p.socket.readyState !== WebSocket.OPEN || p.socket.bufferedAmount >= MAX_QUEUE) continue;
            p.socket.send(raw);
            p.board = revision;
          }
        }
      }
    } finally {
      this.recovering = false;
    }
  }
  close() {
    clearInterval(this.heartbeat);
    for (const peer of this.peers) peer.socket.terminate();
    this.wss.close();
  }
}
