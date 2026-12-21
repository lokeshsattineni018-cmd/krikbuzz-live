import { it, expect } from 'vitest';
import { schema } from '../../apps/api/src/config/env';
import { sequence } from '../../apps/api/src/matches/query';
it('G04 refuses incomplete service configuration and invalid quota shares', () => {
  expect(schema.safeParse({}).success).toBe(false);
  const inputs = { MONGODB_URI: 'mongodb://localhost:27017/db', REDIS_URL: 'redis://localhost:6379' };
  expect(schema.parse(inputs).AI_PROVIDER).toBe('mock');
  expect(schema.safeParse({ ...inputs, AI_SHARES: '50,50,50,0' }).success).toBe(false);
});
it('rejects ambiguous and unsafe cursor input', () => {
  for (const value of ['001.0', ' 1', '-1', 'Infinity', '0x10', '9007199254740992', ['4', '5']])
    expect(sequence(value)).toBe(-1);
  expect(sequence('0')).toBe(0);
  expect(sequence(null)).toBe(0);
});
