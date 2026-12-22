import { z } from 'zod';

const bodySchema = z.object({ text: z.string().max(2000) }).strict();
const controls = /[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069\uFEFF]/u;

export function chatText(value: unknown) {
  const parsed = bodySchema.safeParse(value);
  if (!parsed.success) return undefined;
  const text = parsed.data.text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const length = Array.from(text).length;
  if (!length || length > 500 || controls.test(text)) return undefined;
  return text;
}

export function idempotencyKey(value: string | undefined) {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : undefined;
}

export function chatCursor(value: unknown) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
