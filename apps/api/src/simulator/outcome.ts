import type { Outcome } from '../../../../packages/shared';
export const weights: Record<Outcome, number> = {
  dot: 26,
  one: 33,
  two: 11,
  three: 1,
  four: 13,
  six: 7,
  wicket: 5,
  wide: 2,
  noBall: 1,
  noBallFour: 1,
};
export function choose(seed: number, seq: number, distribution = weights): Outcome {
  // Stateless seeded mixer. Retrying a failed transaction gives the same outcome.
  let n = (seed + Math.imul(seq, 0x9e3779b9)) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  const entries = Object.entries(distribution) as [Outcome, number][];
  const sum = entries.reduce((t, [, w]) => t + w, 0);
  if (!Number.isFinite(sum) || sum <= 0 || entries.some(([, w]) => w < 0))
    throw new Error('Invalid weights');
  let pick = (((n ^ (n >>> 15)) >>> 0) / 4294967296) * sum;
  for (const [event, w] of entries) if ((pick -= w) < 0) return event;
  return 'dot';
}
