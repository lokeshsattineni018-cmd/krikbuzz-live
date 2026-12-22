import { z } from 'zod';
const integer = z.coerce.number().int().positive();
export const schema = z.object({
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
  REDIS_URL: z.string().regex(/^rediss?:\/\//),
  PORT: integer.max(65535).default(4000),
  WEB_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((s) => s.split(',').map((v) => new URL(v.trim()).origin)),
  SEED: z.coerce.number().int().default(2026),
  AI_PROVIDER: z.enum(['mock', 'groq']).default('mock'),
  AI_MODEL: z.string().min(1).default('openai/gpt-oss-20b'),
  AI_MODERATION_MODEL: z.string().min(1).default('openai/gpt-oss-safeguard-20b'),
  GROQ_API_KEY: z.string().min(1).optional(),
  AI_ALLOW_MOCK: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  AI_RPM: integer.default(10),
  AI_RPD: integer.default(100),
  AI_TPM: integer.default(8000),
  AI_TPD: integer.default(200000),
  AI_BATCH_SIZE: integer.default(8),
  AI_TIMEOUT_MS: integer.default(5000),
  AI_MODERATION_RPM: integer.default(3),
  AI_MODERATION_RPD: integer.default(100),
  AI_MODERATION_TPM: integer.default(2000),
  AI_MODERATION_TPD: integer.default(200000),
  AI_MODERATION_CACHE_SECONDS: integer.default(86400),
  AI_SHARES: z
    .string()
    .default('40,35,20,5')
    .transform((v) => v.split(',').map(Number))
    .refine(
      (xs) =>
        xs.length === 4 &&
        xs.every((x) => Number.isInteger(x) && x > 0) &&
        xs.reduce((a, b) => a + b, 0) === 100,
    ),
});
export type Config = z.output<typeof schema>;
export function config() {
  const res = schema.safeParse(process.env);
  if (!res.success)
    throw new Error(
      'Check configuration keys ' + res.error.issues.map((x) => x.path.join('.')).join(', '),
    );
  if (res.data.AI_PROVIDER === 'groq' && !res.data.GROQ_API_KEY)
    throw new Error('Set GROQ_API_KEY when AI_PROVIDER=groq');
  if (res.data.AI_PROVIDER === 'mock' && process.env.NODE_ENV === 'production' && !res.data.AI_ALLOW_MOCK)
    throw new Error('Mock moderation is for local development only; configure Groq for production');
  return res.data;
}
