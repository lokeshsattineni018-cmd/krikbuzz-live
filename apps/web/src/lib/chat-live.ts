import type { ChatFrame, ChatMessage, ChatReadyFrame, State } from '../../../../packages/shared';
export type ChatStatus = 'connecting' | 'live' | 'reconnecting';

export function connectChat(
  match: string,
  initialCursor: number,
  receive: (message: ChatMessage) => void,
  status: (value: ChatStatus) => void,
) {
  const base = process.env.NEXT_PUBLIC_API_URL || location.origin;
  let cursor = initialCursor;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  let stopped = false;
  const abort = new AbortController();
  function reconnect() {
    if (stopped || retry) return;
    status('reconnecting');
    const wait = Math.min(15000, 400 * Math.pow(2, Math.min(attempts++, 6))) * (0.75 + Math.random() * 0.5);
    retry = setTimeout(() => {
      retry = undefined;
      void open();
    }, wait);
  }
  async function open() {
    if (stopped) return;
    try {
      status(attempts ? 'reconnecting' : 'connecting');
      const response = await fetch(new URL('/api/matches', base), {
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
        cache: 'no-store',
      });
      if (!response.ok) throw Error('Match unavailable');
      const current: State | undefined = (await response.json()).matches.find((m: State) => m.id === match);
      if (stopped || !current) return;
      const url = new URL('/ws', base);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      url.searchParams.set('matchId', match);
      url.searchParams.set('since', String(current.seq));
      url.searchParams.set('chat', '1');
      url.searchParams.set('chatSince', String(cursor));
      const ws = (socket = new WebSocket(url));
      ws.onmessage = (event) => {
        if (stopped || socket !== ws || ws.readyState !== WebSocket.OPEN) return;
        try {
          const frame = JSON.parse(event.data) as ChatFrame | ChatReadyFrame;
          if (frame.type === 'chat-ready') {
            if (frame.cursor === cursor) {
              status('live');
              attempts = 0;
            }
            return;
          }
          if (frame.type !== 'chat' || frame.message.matchId !== match || !Number.isSafeInteger(frame.message.cursor))
            return;
          if (frame.message.cursor <= cursor) return;
          if (frame.message.cursor !== cursor + 1) throw Error('Chat cursor gap');
          cursor = frame.message.cursor;
          receive(frame.message);
          attempts = 0;
        } catch {
          ws.close(4002, 'Resume chat from last applied cursor');
        }
      };
      ws.onclose = reconnect;
      ws.onerror = () => ws.close();
    } catch {
      reconnect();
    }
  }
  void open();
  return () => {
    stopped = true;
    abort.abort();
    clearTimeout(retry);
    socket?.close();
  };
}
