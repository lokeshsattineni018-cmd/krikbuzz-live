'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  buckets,
  nextWindow,
  type State,
  type Standing,
  type PickRecord,
  type Bucket,
} from '../../../../packages/shared';
import { call, Rejected, message, type Session } from '../lib/play';

const button =
  'min-h-11 rounded-lg border px-3 py-2 font-medium enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2';
const input = 'block w-full rounded-lg border px-3 py-2 mt-1';
const base = 'matches/demo/';

function SignIn({ accept }: { accept: (s: Session) => void }) {
  const [newUser, setNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      accept(await call<Session>(newUser ? 'auth/signup' : 'auth/login', { data }));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="grid gap-3" onSubmit={submit}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{newUser ? 'Create account' : 'Sign in to predict'}</h2>
        <button
          type="button"
          disabled={busy}
          className="underline min-h-11"
          onClick={() => {
            setNew(!newUser);
            setError('');
          }}
        >
          {newUser ? 'Sign in' : 'Sign up'}
        </button>
      </div>
      {newUser && (
        <label>
          Name
          <input name="name" autoComplete="name" required maxLength={60} className={input} />
        </label>
      )}
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          className={input}
        />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={newUser ? 'new-password' : 'current-password'}
          required
          minLength={8}
          maxLength={256}
          className={input}
        />
      </label>
      {newUser && <small>Use at least 8 characters.</small>}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className={button + ' bg-slate-900 text-white'}>
        {busy ? 'Please wait…' : newUser ? 'Create account' : 'Sign in'}
      </button>
    </form>
  );
}
function Account({
  session,
  score,
  live,
  leave,
}: {
  session: Session;
  score: State;
  live: boolean;
  leave: (reason: string) => void;
}) {
  const [picks, setPicks] = useState<PickRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, refresh] = useState(0);
  const window = nextWindow(score);
  const current = picks.find(
    (p) => p.cycle === window.cycle && p.innings === window.innings && p.over === window.over,
  );
  useEffect(() => {
    const c = new AbortController();
    if (live)
      call<{ predictions: PickRecord[] }>(base + 'predictions', { session, signal: c.signal })
        .then((body) => {
          if (!c.signal.aborted) {
            setPicks(body.predictions);
            setReady(true);
          }
        })
        .catch((e) => {
          if (!c.signal.aborted) {
            if (e instanceof Rejected && e.status === 401)
              leave('Session expired. Please sign in again.');
            else {
              setReady(false);
              setError(message(e));
            }
          }
        });
    return () => c.abort();
  }, [session, live, score.boardRevision, reload, leave]);
  async function submit(bucket: Bucket | 'simulate' | 'logout') {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (bucket === 'logout') {
        await call('auth/logout', { session, data: {} });
        leave('Signed out.');
        return;
      }
      if (bucket === 'simulate') {
        await call(base + 'simulate', { session, data: {} });
        return;
      }
      const { cycle, innings, over } = window;
      const pick = await call<PickRecord>(base + 'predictions', {
        session,
        cycle,
        data: { innings, over, bucket },
      });
      setPicks((prev) => [pick, ...prev]);
      refresh((v) => v + 1);
    } catch (e) {
      if (e instanceof Rejected && e.status === 401) leave('Session expired. Please sign in again.');
      else {
        setError(message(e));
        refresh((v) => v + 1);
      }
    } finally {
      setBusy(false);
    }
  }
  const recent = picks.filter((p) => p !== current).slice(0, 3);
  return (
    <section className="grid gap-3" aria-label="Predictions">
      <div className="flex items-center gap-2 justify-between">
        <strong className="break-all">{session.user.name}</strong>
        <button className={button} disabled={busy} onClick={() => submit('logout')}>
          Sign out
        </button>
      </div>
      {session.user.role === 'admin' && (
        <button disabled={busy || !live} className={button} onClick={() => submit('simulate')}>
          Simulate one ball
        </button>
      )}
      <h2 className="text-xl font-semibold">Predict the next over</h2>
      <p>
        {window.cycle !== score.cycle ? 'Next match · ' : ''}Innings {window.innings} · Over{' '}
        {window.over}
      </p>
      <p className="text-sm">
        10 points for the right range, 3 for a neighbouring range. Picks are final.
      </p>
      {!live ? (
        <p role="status">Waiting for the live score…</p>
      ) : !ready && !error ? (
        <p role="status">Checking your picks…</p>
      ) : current ? (
        <p role="status">Prediction saved · {current.bucket} runs</p>
      ) : (
        <fieldset disabled={!live || busy || !ready} className="grid grid-cols-3 gap-2">
          <legend className="sr-only">Choose the expected runs</legend>
          {buckets.map((b) => (
            <button className={button} key={b} onClick={() => submit(b)}>
              {b}
            </button>
          ))}
        </fieldset>
      )}
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setError('');
              refresh((v) => v + 1);
            }}
          >
            Refresh picks
          </button>
        </div>
      )}
      {recent.length > 0 && (
        <div>
          <h3 className="font-semibold">Recent picks</h3>
          <ul>
            {recent.map((p) => (
              <li key={[p.cycle, p.innings, p.over].join('-')} className="py-1 text-sm">
                {p.cycle < score.cycle ? 'Previous match · ' : ''}Innings {p.innings}, over {p.over} ·{' '}
                {p.bucket} ·{' '}
                {p.status === 'pending'
                  ? 'Waiting for result'
                  : p.status === 'void'
                    ? 'Over incomplete'
                    : p.runs + ' runs, +' + p.points + ' pts'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function Play({
  score,
  live,
  board,
  onSessionChange,
}: {
  score: State;
  live: boolean;
  board?: Standing[];
  onSessionChange?: (session: Session | undefined) => void;
}) {
  const [session, setSession] = useState<Session>();
  const [notice, setNotice] = useState('');
  const leave = useCallback(
    (reason: string) => {
      setSession(undefined);
      onSessionChange?.(undefined);
      setNotice(reason);
    },
    [onSessionChange],
  );
  return (
    <>
      <div className="border-t border-slate-300 mt-5 py-4">
        {notice && <p role="status">{notice}</p>}
        {session ? (
          <Account session={session} score={score} live={live} leave={leave} />
        ) : (
          <SignIn
            accept={(s) => {
              setSession(s);
              onSessionChange?.(s);
              setNotice('');
            }}
          />
        )}
      </div>
      <section className="border-t border-slate-300 py-4">
        <h2 className="text-xl font-semibold mb-2">Live leaderboard</h2>
        {!board ? (
          <p role="status">{live ? 'Loading standings…' : 'Waiting for live data…'}</p>
        ) : !board.length ? (
          <p>No scored predictions yet.</p>
        ) : (
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Fan</th>
                <th className="text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {board.map((row) => (
                <tr key={row.userId}>
                  <td>{row.rank}</td>
                  <td className="break-all">
                    {row.name}
                    {session?.user.id === row.userId ? ' (you)' : ''}
                  </td>
                  <td className="text-right">{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
