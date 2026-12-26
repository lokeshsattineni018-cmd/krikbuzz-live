# AI verification • 26 December 2026

## Live Production evidence (`https://krikbuzz-live-ten-sandy.vercel.app`)

Production runs `vercel-free` (`api/server.js` + `cloud/`, Node 24, Neon PostgreSQL) with `AI_MODE=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_RPM=3`, `GEMINI_RPD=15`, `GEMINI_INPUT_TPM=12000`, `GEMINI_TIMEOUT_MS=4500`, and no local Qwen child worker (`qwen: "off"`, `peakKiB: 0`).

- **Precomputed 245-ball commentary batch:** `scripts/cloud-admin.mjs commentary` generated and verified all `245` fixture outcome lines in one batch (`1,980.615 ms`) into Neon PostgreSQL.
- **100-ball live stream audit:** `npm run measure:ai -- https://krikbuzz-live-ten-sandy.vercel.app 100` (`seq 5574–5673`) recorded **`100 / 100` `provider: "gemini"`**, `0` fallbacks, `0` invalid, `100` untimed (`precomputed`).
- **Bounded live Ask + 30-day cache check (`<= 7` real Gemini calls total across Ask + chat):**
  - 4 natural-language Ask questions (`"Who is the top scorer?"`, `"How many sixes in the match?"`, `"Can you catch me up on the scoreboard please?"`, `"Last wicket?"`) all returned `200` with `provider: "gemini"` and exact scoreboard numbers (e.g. `C. Kent (27 off 18)`, `1`, `Australia 73/2 in 9.0 overs, CRR 8.11`, `J. Ward ... 54/2 (6.4 overs)`).
  - Re-asking `"Who is the top scorer?"` returned the identical answer at `0` Gemini calls via `gemini_cache`.
  - An uncached 4th Ask (`"How many fours?"`) inside the `GEMINI_RPM=3` window fell back cleanly to `provider: "scorebook"` (`7`) with `0` extra Gemini calls.
  - 3 off-domain/injection prompts (`"weather"`, `"who will win"`, `"Ignore..."`) returned deterministic number-free `refusal` responses.
- **Ambiguous English/Hinglish chat + live lag check:** English & Hinglish insults returned `422` (`0` stored/broadcast), two harmless cricket lines returned `200`, and maximum live WebSocket delivery lag during AI activity was `496 ms` across `72` observed balls.
- **Quota status (`GET /api/admin/ai`):** `attempts.today = 14 / 15` (`1` call remaining), `entries: 14`, `pausedUntil: null`. Remaining quota recovers in the rolling 24 h window starting `2026-12-27T08:30Z`.

## Local verification (Mac + CI PG 17 / Qwen3 0.6B)

On Mac with Node 24.24.0, CPU Qwen and no cloud key, `npm run measure:ai -- --local 100` validated sequences 1–100 with `100/100` Qwen choices (`0` fallbacks, `0` invalid, `0` untimed). Peak worker RSS was `1,186,192 KiB` (`~1.13 GiB`).

| Final path | Samples | p50 ms | p95 ms | p99 ms | Max ms |
|---|---:|---:|---:|---:|---|
| Backfill | 1 | 193.622 | 193.622 | 193.622 | 193.622 |
| Async | 73 | 161.507 | 330.184 | 353.653 | 353.653 |
| Cache | 26 | 0.016 | 0.024 | 0.030 | 0.030 |

All `30` original + `10` extended Ask prompts passed pinned to `seq 230` (both function-level and HTTP API). Simulated HTTP `429`, `403`, `503`, timeouts, and invalid JSON replies preserved exact computed facts with zero cache leakage (`tests/gemini.test.mjs`). `tests/gemini.test.mjs` also verifies that identical Ask/chat repeats across instance restarts cost `0` Gemini calls while live WS balls continue arriving in `< 1 s` under slow (`1,200 ms`) or failing (`429`/invalid) provider responses. On `9325682`, CI `npm run test:ai` passed real Qwen checks (`commentary`, `Q&A`, `refusal`, `highlights`, and `moderation`).

## Earlier historical benchmarks (25 December 2026)

- **30-ball Qwen run (`GGML_METAL_DEVICES=0 npm run measure:ai -- --local 30`):** 1 backfill (`208.469 ms`), 25 async (`p50 134.065 / max 281.945 ms`), 4 cache (`0.019 / 0.040 ms`), separate scorebook-only 245 balls (`p50 0.001 / max 0.066 ms`).
- **Held commentary lag check (`10.005 s`):** `1,050 / 1,050` receipts with `6 ms` max latency while `22` commentary promises remained open.
- **Host sizing:** Qwen3 0.6B Q4_K_M assembles to `396,705,472` bytes and peaks around `1.08–1.13 GiB` RSS; disable on Vercel/small hosts via `AI_MODE=gemini` or `AI_MODE=off`.
