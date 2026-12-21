import type { User } from '../../../../packages/shared';

export type Session = { token: string; user: User };
export class Rejected extends Error {
  constructor(
    readonly status: number,
    reason: string,
  ) {
    super(reason);
  }
}

export async function call<T>(
  path: string,
  options: { session?: Session; data?: unknown; cycle?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const { session, data, cycle, signal } = options;
  const timeout = AbortSignal.timeout(12000);
  const headers = new Headers({ Accept: 'application/json' });
  if (session) headers.set('Authorization', 'Bearer ' + session.token);
  if (cycle) headers.set('X-Match-Cycle', String(cycle));
  if (data !== undefined) headers.set('Content-Type', 'application/json');
  const url = new URL('/api/' + path, process.env.NEXT_PUBLIC_API_URL || location.origin);
  const result = await fetch(url, {
    method: data !== undefined ? 'POST' : 'GET',
    headers,
    body: JSON.stringify(data),
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (result.status === 204) return undefined as T;
  const body = await result.json();
  if (!result.ok)
    throw new Rejected(
      result.status,
      typeof body.message === 'string' ? body.message : 'Please try again.',
    );
  return body as T;
}
export function message(e: unknown) {
  return e instanceof Rejected ? e.message : 'Connection interrupted. Please try again.';
}
