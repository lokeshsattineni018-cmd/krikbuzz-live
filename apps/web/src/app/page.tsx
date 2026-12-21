'use client';
import { useEffect, useState } from 'react';
import type { State } from '../../../../packages/shared';
import { connect, type Status } from '../lib/live';
export default function Page() {
  const [state, setScore] = useState<State>();
  const [status, setStatus] = useState<Status>('connecting');
  useEffect(() => connect('demo', { score: setScore, status: setStatus }), []);
  return (
    <main className="mx-auto max-w-lg p-6 font-sans">
      <h1 className="text-2xl font-semibold">Krikbuzz Live</h1>
      <p className="my-4" role="status">
        {status === 'live'
          ? 'Live · Simulated match'
          : status === 'recovering'
            ? 'Catching up…'
            : 'Connecting…'}
      </p>
      {state && (
        <section aria-label="Scoreboard">
          <h2>
            {state.teams.join(' vs ')} · Innings {state.innings}
          </h2>
          <p className="my-3 text-3xl font-semibold tabular-nums" aria-live="polite" aria-atomic="true">
            {state.batting} {state.runs}/{state.wickets}
          </p>
          <p>
            Overs {state.overs} / {state.maxOvers} · Run rate {state.rate.toFixed(2)}
          </p>
          {state.result ? (
            <p>{state.result === 'Tie' ? 'Match tied' : state.result + ' won'}</p>
          ) : state.target ? (
            <p>Target {state.target}</p>
          ) : null}
        </section>
      )}
    </main>
  );
}
