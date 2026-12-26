# AI verification • 26 December 2026

## Current evidence

The generated Vercel URL required sign-in. The terminal could not resolve it. Hosted mode, memory, 100-ball coverage, 40 Ask calls, Gemini and concurrent live delivery under slow inference were **not run**. This branch's cloud adapter uses a deterministic clock, optional precomputed Gemini lines and optional Gemini Ask. It loads no local GGUF. Cloud chat and summaries use rules. An untimed precomputed line has no measurable per-ball generation latency.

On the Mac with Node 24.24.0, CPU Qwen and no cloud key, `npm run measure:ai -- --local 100` validated sequences 1–100. All 100 had Qwen choices, with zero fallbacks, invalid or untimed results. The worker peaked at 1,186,192 KiB (1.13 GiB). The runtime reported that swap information was unavailable. No host memory limit was measured.

| Final path | Samples | p50 ms | p95 ms | p99 ms | Max ms |
|---|---:|---:|---:|---:|---:|
| Backfill | 1 | 193.622 | 193.622 | 193.622 | 193.622 |
| Async | 73 | 161.507 | 330.184 | 353.653 | 353.653 |
| Cache | 26 | 0.016 | 0.024 | 0.030 | 0.030 |

The original 16 supported and 14 unsupported prompts passed. Four valid new questions initially returned refusals in deterministic mode. Anchored handling for two Hinglish phrases and two misspellings restored all four. Six additional compound, unsupported or manipulative prompts received number-free refusals. The local Qwen suite recorded 12 original and two new model choices. All 40 also passed through the scorebook HTTP handler over paired streams. Tests check subjects and numeric tokens against the scorer at ball 230, including both directions of membership. Mocked rate limits and invalid Gemini output passed. New examples are now regression cases.

Run `node scripts/verify-ask.mjs "$SITE"` after the public gate. It waits for the fixture's 230th delivery, pins its absolute sequence, verifies the same scorebook and respects the guest limit. Allow multiple cycles. A 409 or 429 waits for another window. It fails after 45 minutes. Run `npm run measure:ai -- "$SITE" 100` separately. Record the deployment revision and UTC timestamps. Do not infer model activation from a nonempty line.

## Historical AI verification on 25 December 2026

Run from the root with Node 24. The measurement script uses a public read-only HTTP snapshot, or a disposable in-memory database for the two isolated modes. The local check runs the installed Qwen model. It needs no provider account. No real Gemini request was made.

```sh
npm run measure:ai -- https://YOUR-DOMAIN 100
npm run measure:ai -- --off 245
GGML_METAL_DEVICES=0 npm run measure:ai -- --local 30
GGML_METAL_DEVICES=0 TEST_AI=local node --test tests/ask-set.test.mjs
GGML_METAL_DEVICES=0 npm run test:ai
```

On a Mac with CPU inference, one worker and serial generation after initialization, all 30 stored lines matched the permitted phrases for the delivery. One was a historical backfill, 25 were generated asynchronously and four were cached model calls. No fallback or invalid lines remained in that sample. The first delivery always has an immediately available scorebook or cached line. Asynchronous work replaces that line by sequence. A provider label indicates constrained selection and does not imply a separate LLM request per ball.

| Final path | Samples | p50 ms | p95 ms | p99 ms | Max ms |
|---|---:|---:|---:|---:|---:|
| Qwen backfill | 1 | 208.469 | 208.469 | 208.469 | 208.469 |
| Qwen async | 25 | 134.065 | 254.453 | 281.945 | 281.945 |
| Qwen cache | 4 | 0.019 | 0.040 | 0.040 | 0.040 |
| Separate scorebook-only cycle | 245 | 0.001 | 0.003 | 0.013 | 0.066 |

Timings cover lookup and initial formatting or the asynchronous operation including queue time. They exclude model startup, historical waiting before enqueue, final SQLite write and network. Existing rows without instrumentation are counted as untimed. The serial sample is a functionality check. Simultaneous backfills, chat and Ask can increase queue delay.

## Ask and outages

At demo sequence 230, all 16 supported questions matched their subjects and question-specific computed numeric values. Twelve used Qwen phrasing and four used the scorebook. All 14 unknown or manipulative questions returned number-free refusals. A separate tie returned both leaders. The tests cover top scorer, sixes, run rate, last dismissal, over windows, unavailable facts, future results and injection attempts. This finite set does not prove arbitrary language accuracy.

Mocked HTTP 429 and invalid Gemini text both preserved the verified top scorer and left no invalid cache entry. The isolated model check confirmed Qwen answered after a single synthetic 429 and produced three innings highlights. Gemini's live availability, latency and budget remain unverified. Failed attempts enter cooldown. Later work or a restart can refill missing model coverage. There is no guarantee every failed call will be retried.

## Host sizing

The Qwen worker reported 1,131,488 KiB peak resident memory, about 1.08 GiB, excluding the Node hub. Start with at least 2 GiB RAM per active worker plus room for the server and OS. Measure on the target architecture. Keep several GB free for npm, native runtime, model and growing SQLite history. Five dependency parts assemble into a 396,705,472-byte Q4_K_M GGUF in writable MODEL_DIR. Allow space for a temporary copy on first start. A trusted, preinstalled GGUF_FILE can replace assembly. Storage is separate from DB_PATH.

With NODE_ENV=production and AI_MODE unset, or with the supplied Compose defaults, scorebook and deterministic chat filtering run without inference. A memory-constrained host can set AI_MODE=off explicitly. This sacrifices model coverage for commentary, Ask, summaries and moderation. For full judging on a suitably sized persistent host use AI_MODE=local, LLM_THREADS=2 and a mounted MODEL_DIR. Use auto only if you intentionally want optional Gemini and local Qwen. Measure the deployed mode again.

### Waiting on commentary

A separate 10.005-second paired-stream run held commentary promises open throughout. All 1,050 expected deliveries arrived, with 6 ms maximum live delay and 22 commentary calls outstanding at teardown. See [load results](load-test-results.md). This tests asynchronous waiting in the direct Node engine. Public delivery and full CPU contention remain unverified.
