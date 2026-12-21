import { setTimeout as wait } from 'node:timers/promises';
import type { Config } from '../config/env';
import { Limited, ProviderBusy, Quota, type Operation } from './quota';

export interface Reply<T> {
  value: T;
  remaining?: { requests?: number; tokens?: number; retryMs?: number };
}
export interface Provider<Input, Output> {
  run(input: Input, signal: AbortSignal): Promise<Reply<Output>>;
}
export type Moderation = Provider<string, 'allow' | 'reject'>;
export type Ask = Provider<
  { question: string; facts: Readonly<Record<string, string | number>> },
  string
>;
export type Summary = Provider<readonly string[], [string, string, string]>;

export class Policy {
  constructor(
    private conf: Config,
    private budget: Quota,
    private watching: () => Promise<boolean>,
  ) {}
  async execute<I, O>(
    operation: Operation,
    provider: Provider<I, O>,
    input: I,
    tokenCeiling: number,
  ): Promise<O> {
    for (let attempt = 0; attempt < 3; attempt++) {
      if ((operation === 'commentary' || operation === 'summary') && !(await this.watching()))
        throw new Limited('No viewers');
      if (!(await this.budget.take(operation, tokenCeiling)))
        throw new Limited('Quota reserved or exhausted');
      const ctrl = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      try {
        const bound = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            ctrl.abort();
            reject(new Error('Provider timeout'));
          }, this.conf.AI_TIMEOUT_MS);
        });
        const response = await Promise.race([provider.run(input, ctrl.signal), bound]);
        if (response.remaining) await this.budget.feedback(response.remaining);
        return response.value;
      } catch (err) {
        if (err instanceof ProviderBusy) {
          await this.budget.feedback({ retryMs: Math.max(1, err.retryMs) });
          throw err; // Requeue downstream only after the shared cooldown.
        }
        if (attempt === 2) throw err;
      } finally {
        clearTimeout(timer);
      }
      await wait(100 * 2 ** attempt);
    }
    throw Error('No provider response');
  }
}
