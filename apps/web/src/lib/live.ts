import type { State, Ball, Standing } from '../../../../packages/shared';
export type Status = 'connecting' | 'live' | 'recovering';
export type Fan = {
  score: (state: State) => void;
  status: (status: Status) => void;
  leaderboard?: (cycle: number, rows: Standing[]) => void;
  delivery?: (event: Ball) => void;
};
export function connect(match: string, fan: Fan) {
  const base = process.env.NEXT_PUBLIC_API_URL || location.origin;
  const key = 'krikbuzz:v1:' + base + ':' + match;
  let state: State | undefined;
  let socket: WebSocket | undefined,
    retry: ReturnType<typeof setTimeout> | undefined,
    tries = 0,
    closed = false;
  const abort = new AbortController();
  function commit(snapshot: State) {
    fan.score(snapshot);
    state = snapshot;
    try {
      localStorage.setItem(key, JSON.stringify(snapshot));
    } catch {
      /* Storage may be unavailable in a private tab. */
    }
  }
  function schedule() {
    if (closed || retry) return;
    fan.status('recovering');
    const wait = Math.min(15000, 400 * Math.pow(2, Math.min(tries++, 6))) * (0.75 + Math.random() * 0.5);
    retry = setTimeout(() => {
      retry = undefined;
      void open();
    }, wait);
  }
  async function open() {
    if (closed) return;
    try {
      fan.status(state ? 'recovering' : 'connecting');
      // First visit starts at a consistent snapshot. Recovery always uses the locally applied cursor.
      const res = await fetch(new URL('/api/matches', base), {
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
        cache: 'no-store',
      });
      if (!res.ok) throw Error('Match unavailable');
      const current: State | undefined = (await res.json()).matches.find((m: State) => m.id === match);
      if (closed) return;
      if (!current) throw Error('Unknown match');
      if (!state || state.seq > current.seq || state.createdAt !== current.createdAt) commit(current);
      const url = new URL('/ws', base);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      url.searchParams.set('matchId', match);
      url.searchParams.set('since', String(state!.seq));
      if (fan.leaderboard) url.searchParams.set('leaderboard', '1');
      const ws = (socket = new WebSocket(url));
      ws.onopen = () => {
        if (!closed && state!.seq >= current.seq) fan.status('live');
      };
      ws.onmessage = (e) => {
        if (closed || socket !== ws || ws.readyState !== WebSocket.OPEN) return;
        try {
          const b:
            Ball | { type: 'leaderboard'; cycle: number; throughSeq: number; leaderboard: Standing[] } =
            JSON.parse(e.data);
          if (b.type === 'leaderboard') {
            if (state?.cycle === b.cycle && b.throughSeq === state.boardRevision)
              fan.leaderboard?.(b.cycle, b.leaderboard);
            return;
          }
          if (b.type !== 'ball' || b.matchId !== match || b.seq <= state!.seq) return;
          if (b.seq !== state!.seq + 1 || b.score.seq !== b.seq || b.score.id !== match)
            throw Error('Sequence gap');
          fan.delivery?.(b);
          commit(b.score);
          tries = 0;
          if (b.seq >= current.seq) fan.status('live');
        } catch {
          ws.close(4001, 'Resume at last applied ball');
        }
      };
      ws.onclose = schedule;
      ws.onerror = () => ws.close();
    } catch {
      schedule();
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved?.id === match && Number.isSafeInteger(saved.seq) && saved.seq >= 0) {
      state = saved;
      fan.score(saved);
    }
  } catch {}
  void open();
  return () => {
    closed = true;
    abort.abort();
    clearTimeout(retry);
    socket?.close();
  };
}
