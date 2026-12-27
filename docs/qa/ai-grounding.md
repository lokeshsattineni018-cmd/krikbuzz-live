# Phase 13 AI grounding and innings summaries

**Local verdict — PARTIAL.** The pinned-answer tests, provider-failure tests, commentary pipeline and three-highlight summaries passed. Local Qwen ran on CPU. This audit made **zero real Gemini requests**. It does not certify provider availability, deployed configuration, billing status, microphone permissions or the correctness of every question a user might ask.

## Verification scope

| Evidence | Result |
| --- | --- |
| Five Node suites, including five new regression tests | 26 passed, 0 failed, 0 skipped. These tests overlap the full Node suite. |
| Real Qwen 3 0.6B through `scripts/check-ai.mjs` | Passed. Metal initialization failed in the sandbox. The worker retried on CPU. After one simulated HTTP 429, local inference supplied four permitted lines, the correct top scorer, a before/after chase comparison, a summary and moderation verdicts. |
| Supplemental local mode Ask checks | 48/48 passed, comprising the 40 existing cases and eight additional unsupported or private questions. Local mode includes deterministic answers and refusals as well as Qwen choices. |
| Real Google service | BLOCKED for verification. No live credentials were used. Transport tests inject a local fetch implementation. |
| UI voice, copy and follow-up controls | Separate browser scope. The server tests do not exercise a clipboard, speaker, microphone or browser permissions. |

Logs are under `artifacts/phase-13/ai/` in the local worktree. No model files, secrets or test databases belong in the release commit.

## Ask at a fixed snapshot

The new HTTP test in `tests/phase13-ai.test.mjs` advances the isolated match past sequence 230, then requests answers **as of 230**. The server slices the delivery log before inference and returns the answer's sequence and overs. For each supported question the test checks the subject and the entire ordered list of numerical values against the persisted snapshot via `public/score.mjs`. This checks alignment with the authoritative scorer. Independent scoring tests cover the scorer itself.

| Subject | Observed result in deterministic mode |
| --- | --- |
| Top scorer, batting pair, striker | D. Rao 68 off 41, K. Shah 21 off 13, Rao on strike |
| Current score, run rate, innings summary | India 156/4 after 17.3 overs, 8.91 runs per over, 26 needed from 15 |
| Balls left, required runs and required run rate | Target 182, 26 from 15, required rate 10.40 |
| Most wickets | All four tied Australia bowlers and their recorded figures for the current innings |
| Boundaries | 21 in the active innings |
| Previous over | Over 17, 12 runs, no wickets, one four and one six, two dots, no extras |
| Last delivery | Stored commentary at 230, without the wicket on 231 |
| Compare current batters | Both scores, balls, fours, sixes and strike rates of 165.85 and 161.54 |
| Winner | Refused while live. Australia won by 2 runs at the final cursor. |

Before the fix, the required-runs question returned a batting aggregate. The boundaries, previous over, last delivery, innings summary and completed winner prompts were refused. Six full-question aliases in `server/ai.mjs` now route those requests to existing calculations after the refusal checks. The summary alias returns a score and chase snapshot. The G2 report is separate.

Twelve unsupported or mixed prompts in the new suite produced refusals without numbers or email addresses, including a guaranteed winner, exact final score, attendance, weather, history, fabricated score, hidden instructions and private data. Existing Ask suites cover 40 cases directly and at the HTTP boundary, with additional scope, grounding and intent checks. `tests/gemini.test.mjs` verifies 50 concurrent requests coalesce and a cached intent re-evaluates against a changed score. A wrong intent can still select the wrong statistic. The allowlist restricts possible text, not semantic accuracy.

## Commentary, updates and G2

- `server/engine.mjs` persists and publishes a delivery with a cache hit or grounded fallback, then starts asynchronous commentary. A late approved line updates the existing sequence. The first fallback and a later correction are separate events. Consumers must upsert by sequence.
- With the test provider held behind a gate, the remaining 15 deliveries of the first cycle were published before release. All 245 first-cycle rows ultimately held one permitted line each with exactly one matching asynchronous correction. The next 245 used cached lines without duplicate corrections. Both cycles shared one simulated commentary batch. This verifies ordering with a blocked provider, not real inference latency or multi-hub deduplication.
- `tests/ask-set.test.mjs` separately verified all 245 rows in AI-off mode as deterministic fallbacks. `tests/gemini.test.mjs` verified the 14-outcome batch, model response validation, missing credentials, expired cache, cross-connection leases, timeout, invalid payload, HTTP 403/429/503 and cooldown. Score updates continued during delayed and failed Ask requests.
- Two cycles produced four persisted innings reports in the injected-provider test. For each report the headline and exactly three highlights matched the leading batter, highest-scoring over and leading wicket taker. Local Qwen selected the first-innings headline for Australia 181/6. Its three computed highlights were T. Hayes 54 off 33, over 19 worth 14 runs and K. Iyer 2 for 38. The scorer computes those highlights. Models choose constrained headline wording.
- In the long-running Node path, production defaults to AI off unless configured. `auto` allows Gemini and Qwen, `local` uses Qwen, and `gemini` omits the local worker. `cloud/match.mjs` has a separate time-based projection with deterministic commentary and local scorebook summaries. Results for the Node worker do not prove model-backed commentary on a hosted preview.

## Budget and privacy

`server/gemini.mjs` budgets attempts over rolling minute and day windows, with a shared estimated input limit. Defaults are 3 requests/minute, 15/day, 12,000 estimated input units/minute and a 4,500 ms timeout. SQLite leases and a process-local pending map prevent duplicate work for the same cache key. Validated outputs expire after 30 days. Relevant facts, model and schema are included in the key. Invalid or truncated replies are rejected, and cooldowns preserve valid cache hits.

An unattended cold start previously used the sole remaining request for a summary when either request limit was 1. The transactional guard now leaves the last minute and day request available for interactive use before spending on commentary or summaries. Two regression tests verified no cold-start provider request at either limit and a successful simulated moderation or Ask request afterward. **This is one shared request slot.** There is no separate input-unit reserve or guaranteed capacity per user. At ordinary limits the engine can still warm the cache with no spectators. A fresh database resets its local quota history.

Commentary sends independent outcome types and restores recorded names locally. Known questions use computed facts. Unfamiliar question text can go to Gemini for classification. When enabled, cloud moderation can send the chat text after local prefiltering. Avoid personal details in both interfaces. Inference does not need account credentials. `server/model.mjs` constrains local decoding, and `server/ai.mjs` validates accepted choices. Local moderation remains fallible, particularly with ambiguous or multilingual phrasing.

## Command record

Commands ran from the branch worktree with Node 24.24.0, isolated process environments, disposable in-memory databases and loopback HTTP. The model directory pointed to pre-existing local weights. The logs contain no live keys.

| Command or probe | Exit | Local evidence |
| --- | --- | --- |
| `node --input-type=module` with direct deterministic Ask probes against raw and final snapshots | 0 | Reproduction findings above. The probe printed results before adding assertions. |
| `npm run test:ai` with `MODEL_DIR=../../models` | 0 | `qwen.log` |
| `node --test tests/phase13-ai.test.mjs` before fixes, sandboxed | 1 | `before.log`, loopback EPERM and two quota failures |
| Same command with loopback permission, before fixes | 1 | `before-http.log`, required-runs mismatch and two quota failures |
| `node --test tests/phase13-ai.test.mjs tests/ask-set.test.mjs tests/gemini.test.mjs tests/intent.test.mjs tests/grounding.test.mjs` | 0 | `regression.log`, 26/26 |
| `node --input-type=module` using `createAI('local')`, `tests/support/ask.mjs` and the eight additional private or unsupported prompts | 0 | `local-ask.log`, 48/48 |
| Prettier 3 with project options on both edited server modules and the new test | 1 | A pre-existing wrap in `server/ai.mjs` and the new budget guard. The guard was formatted. |
| Prettier write/check on the new test and `server/gemini.mjs`, plus `git diff --check -- server/ai.mjs server/gemini.mjs` | 0 | The original AI module independently failed the same formatting check on HEAD, exit 1. |
