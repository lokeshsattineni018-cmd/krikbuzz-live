# AI budget and handoff

## Provider limits checked on 22 December 2026 IST

[Groq's rate limit table](https://console.groq.com/docs/rate-limits) listed the following public free-tier reference. These are organization limits. Check the relevant organization's [limits console](https://console.groq.com/settings/limits) before enabling an adapter. No actual account quota was available during this build.

| Model | Requests/min | Requests/day | Tokens/min | Tokens/day |
| --- | ---: | ---: | ---: | ---: |
| openai/gpt-oss-20b | 10 | 100 | 8,000 | 200,000 |
| openai/gpt-oss-120b | 10 | 100 | 8,000 | 200,000 |
| qwen/qwen3.8-27b | 10 | 100 | 8,000 | 200,000 |

Use the reset durations from Groq's response headers for requests and tokens and honor Retry-After on throttling. No fixed midnight for Groq is assumed. [Gemini limits](https://ai.google.dev/gemini-api/docs/rate-limits) vary by model, project and tier. Obtain exact project limits in AI Studio. Gemini daily request counts reset at midnight Pacific time. A key change within one organization or project does not create an additional pool.

## What fits

At the Phase 2 target of 1.6 seconds per ball, the demo averages 37.5 deliveries per minute, 2,250 per hour and 54,000 per day before scheduling delays. Even perfect batches of eight distinct deliveries would take 6,750 requests per day if nothing were reused. The commentary budget below is 20 daily requests. A novel remote generation for every ball cannot fit those limits. Model-generated patterns shared across equivalent outcomes are a deliberate compromise. Verify that the evaluator accepts reuse. If every delivery needs fresh remote inference, budget additional model capacity or run local inference.

| Purpose | Share | Requests/min | Requests/day | Tokens/min | Tokens/day |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moderation | 40% | 4 | 40 | 3,200 | 80,000 |
| Ask | 35% | 3 | 35 | 2,800 | 70,000 |
| Commentary | 20% | 2 | 20 | 1,600 | 40,000 |
| Innings summaries | 5% | 1 | 5 | 400 | 10,000 |

At 10 requests per minute, the two equal fractional remainders go to summary first so its allowance stays nonzero. Unused shares cannot be borrowed. The 40 daily moderation requests are also insufficient for sustained uncached chat. Resolve that separately before a busy public demo. An unavailable moderator must never cause an unreviewed message to be published.

## Implemented and tested

- The Redis script reserves a maximum token cost and one request atomically across the provider/model and operation windows. Both minute and day windows slide. Costs remain reserved after errors. All instances must share the same Redis, namespace, model settings and synchronized clocks.
- The caller supplies a conservative total token ceiling. Configure generation length and verify real tokenizer accounting before live use. Record provider-reported remaining counts. HTTP 429 feedback sets a shared cooldown. Every retry needs fresh budget. The timeout policy permits at most three attempts.
- No commentary or summary provider call is admitted when the viewer check is false. Hub presence expires after six seconds if a process disappears. Explicit Ask and moderation are foreground operations.
- The pattern cache groups equivalent outcomes, ignores deliveries outside the configured recent window and accepts only a constrained template with matching sequence and outcome. The default window is eight. A short Redis lock prevents simultaneous cache fills. A competing caller defers unresolved lines for retry.
- Names come from the individual ball. An invented score, extra line or mismatched result fails validation. These capabilities are exercised with a mock only. Phase 1 writes a pending status and never calls an external model.

## Later integration

Use one asynchronous consumer per match with idempotent updates keyed by match and sequence. Store each validated final line once in MongoDB. Check for an existing line before attempting a job. Replay the stored line without provider requests. During unattended play, apply existing patterns locally and leave misses pending. On return process the active window first. Once an outcome has a validated pattern, fill older equivalent events locally in bounded pages. Never send the whole unattended backlog to a provider.

For Ask, key the answer cache by match, cycle, sequence and normalized question. Resolve allowed intents against the stored snapshot. Only backend results may supply numerical fields. Refuse questions outside that evidence. Moderation cache entries must include the exact normalized input, context and policy version. Rate limiting still precedes a cache hit.
