'use client';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage } from '../../../../packages/shared';
import { connectChat, type ChatStatus } from '../lib/chat-live';
import { call, message as errorMessage, Rejected, type Session } from '../lib/play';

type History = { messages: ChatMessage[]; cursor: number; nextBefore: number | null };
const button =
  'min-h-11 rounded-lg border border-slate-300 px-3 py-2 font-medium enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2';
const input =
  'block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2';

function addUnique(existing: ChatMessage[], message: ChatMessage) {
  if (existing.some((item) => item.id === message.id)) return existing;
  return [...existing, message].sort((a, b) => a.cursor - b.cursor).slice(-250);
}

export function Chat({ session }: { session?: Session }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState(0);
  const [reload, setReload] = useState(0);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [status, setStatus] = useState<ChatStatus | 'loading' | 'offline'>('loading');
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [failed, setFailed] = useState<{ text: string; key: string }>();
  const [retryUntil, setRetryUntil] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [olderBusy, setOlderBusy] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const anchor = useRef<{ top: number; height: number } | undefined>(undefined);

  useEffect(() => {
    const abort = new AbortController();
    let stop: (() => void) | undefined;
    let active = true;
    async function load() {
      setStatus('loading');
      setLoadError('');
      try {
        const page = await call<History>('matches/demo/chat?limit=50', { signal: abort.signal });
        if (!active) return;
        setMessages(page.messages);
        setNextBefore(page.nextBefore);
        setCursor(page.cursor);
        setStatus('connecting');
        stop = connectChat(
          'demo',
          page.cursor,
          (item) => {
            setCursor(item.cursor);
            setMessages((current) => addUnique(current, item));
          },
          (value) => active && setStatus(value),
        );
      } catch (error) {
        if (!abort.signal.aborted && active) {
          setStatus('offline');
          setLoadError(errorMessage(error));
        }
      }
    }
    void load();
    return () => {
      active = false;
      abort.abort();
      stop?.();
    };
  }, [reload]);

  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element) return;
    if (anchor.current) {
      element.scrollTop = anchor.current.top + (element.scrollHeight - anchor.current.height);
      anchor.current = undefined;
    } else if (stickToBottom.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (!retryUntil) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((retryUntil - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [retryUntil]);

  async function older() {
    if (!nextBefore || olderBusy) return;
    const element = scroll.current;
    if (element) anchor.current = { top: element.scrollTop, height: element.scrollHeight };
    setOlderBusy(true);
    setLoadError('');
    try {
      const page = await call<History>(`matches/demo/chat?before=${nextBefore}&limit=50`);
      setMessages((current) => {
        const known = new Set(current.map((item) => item.id));
        return [...page.messages.filter((item) => !known.has(item.id)), ...current].slice(-250);
      });
      setNextBefore(page.nextBefore);
    } catch (error) {
      anchor.current = undefined;
      setLoadError(errorMessage(error));
    } finally {
      setOlderBusy(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft;
    if (!session || !text.trim() || sending || secondsLeft > 0) return;
    const idempotencyKey = failed?.text === text ? failed.key : crypto.randomUUID();
    setSending(true);
    setSendError('');
    try {
      const result = await call<{ message: ChatMessage }>('matches/demo/chat', {
        session,
        data: { text },
        idempotencyKey,
        timeoutMs: 25000,
      });
      setMessages((current) => addUnique(current, result.message));
      setDraft('');
      setFailed(undefined);
      setRetryUntil(0);
    } catch (error) {
      if (error instanceof Rejected && error.status === 422) {
        setSendError('This message was declined by chat moderation. Edit it to try another message.');
        setFailed(undefined);
      } else if (error instanceof Rejected && error.status === 429) {
        setSendError(error.message);
        setFailed({ text, key: idempotencyKey });
        setRetryUntil(Date.now() + (error.retryAfter ?? 10) * 1000);
      } else {
        setSendError(errorMessage(error));
        setFailed({ text, key: idempotencyKey });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mt-5 border-t border-slate-300 py-4" aria-labelledby="fan-chat-title">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="fan-chat-title" className="text-xl font-semibold">Fan chat</h2>
        <p className="text-sm" role="status" aria-live="polite">
          {status === 'loading'
            ? 'Loading chat…'
            : status === 'connecting'
              ? 'Connecting…'
              : status === 'reconnecting'
                ? 'Reconnecting…'
                : status === 'offline'
                  ? 'Chat offline'
                  : 'Live chat'}
        </p>
      </div>
      {loadError && (
        <p className="mb-2 text-sm text-red-700" role="alert">
          {loadError}{' '}
          {status === 'offline' && <button className="underline" onClick={() => setReload((value) => value + 1)}>Reload chat</button>}
        </p>
      )}
      {nextBefore !== null && (
        <div className="mb-2 text-center">
          <button className={button} disabled={olderBusy} onClick={() => void older()}>
            {olderBusy ? 'Loading older messages…' : 'Load older messages'}
          </button>
        </div>
      )}
      <div
        ref={scroll}
        className="h-72 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3"
        aria-label="Recent fan chat messages"
        aria-live="polite"
        aria-relevant="additions text"
        onScroll={(event) => {
          const element = event.currentTarget;
          stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
        }}
      >
        {status === 'loading' && !messages.length ? (
          <p className="text-sm text-slate-600" role="status">Loading recent messages…</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-slate-600">No messages yet. Start the conversation.</p>
        ) : (
          <ol className="grid gap-3">
            {messages.map((item) => (
              <li
                key={item.id}
                data-cursor={item.cursor}
                className={`min-w-0 rounded-lg p-2 ${session?.user.id === item.author.id ? 'bg-lime-100' : 'bg-white'}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="font-semibold break-words">
                    {item.author.name}{session?.user.id === item.author.id ? ' (you)' : ''}
                  </span>
                  <time className="text-xs text-slate-600" dateTime={item.timestamp}>
                    {new Date(item.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </time>
                </div>
                <p className="mt-1 break-words whitespace-pre-wrap">{item.text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
      {session ? (
        <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={(event) => void send(event)}>
          <label className="sr-only" htmlFor="chat-message">Write a message</label>
          <input
            id="chat-message"
            className={input}
            value={draft}
            maxLength={500}
            autoComplete="off"
            placeholder="Message the fans…"
            onChange={(event) => {
              setDraft(event.target.value);
              if (failed && failed.text !== event.target.value) setFailed(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            aria-describedby="chat-guidance chat-error"
          />
          <button className={button + ' bg-slate-900 text-white'} disabled={sending || !draft.trim() || secondsLeft > 0}>
            {sending ? 'Reviewing…' : secondsLeft > 0 ? `Wait ${secondsLeft}s` : 'Send'}
          </button>
          <p id="chat-guidance" className="text-xs text-slate-600 sm:col-span-2">
            Up to 500 characters. Messages are reviewed before they appear. {Array.from(draft).length}/500
          </p>
          <p id="chat-error" className="text-sm text-red-700 sm:col-span-2" role={sendError ? 'alert' : 'status'}>
            {sendError}
          </p>
        </form>
      ) : (
        <p className="mt-3 text-sm text-slate-700" role="status">Sign in above to send a message. You can still read the live chat.</p>
      )}
      <p className="sr-only">Latest message cursor {cursor}.</p>
    </section>
  );
}
