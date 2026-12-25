# AI verification on 25 December 2026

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
