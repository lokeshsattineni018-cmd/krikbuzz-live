import type { User } from '../../../../packages/shared';

export type Session = { token: string; user: User };
export class Rejected extends Error {
  constructor(
    readonly status: number,
    reason: string,
    readonly retryAfter?: number,
  ) {
    super(reason);
  }
}

export async function call<T>(
  path: string,
  options: {
    session?: Session;
    data?: unknown;
    cycle?: number;
    signal?: AbortSignal;
    idempotencyKey?: string;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const { session, data, cycle, signal, idempotencyKey, timeoutMs = 12000 } = options;
  const timeout = AbortSignal.timeout(timeoutMs);
  const headers = new Headers({ Accept: 'application/json' });
  if (session) headers.set('Authorization', 'Bearer ' + session.token);
  if (cycle) headers.set('X-Match-Cycle', String(cycle));
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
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
      Number(result.headers.get('Retry-After')) ||
        (Number.isFinite(body.retryAfter) ? Number(body.retryAfter) : undefined),
    );
  return body as T;
}
export function message(e: unknown) {
  return e instanceof Rejected ? e.message : 'Connection interrupted. Please try again.';
}
