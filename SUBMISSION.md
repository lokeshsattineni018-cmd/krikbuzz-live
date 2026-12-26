# Krikbuzz Live • submission summary

**Primary (and only) live URL:** https://krikbuzz-live-ten-sandy.vercel.app (Vercel Hobby + Neon PostgreSQL, branch `vercel-free`).

| Field | Value |
|---|---|
| Primary Live URL | https://krikbuzz-live-ten-sandy.vercel.app |
| Backup / Self-Hosted Package | No second persistent host URL is live; an always-on Docker Compose + Caddy package ([deploy/compose.yaml](deploy/compose.yaml), `BALL_MS=2000`, `AI_MODE=gemini`) is ready in-repo and CI-tested. |
| Repository | [lokeshsattineni018-cmd/krikbuzz-live](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/tree/vercel-free) • `vercel-free` |
| Deployed Commit | `93256825afe873a3a95f9e6fb516e97981caf68a` (`dpl_4dTJqASBWW1BKFf2T5ijVUZsX6Xj`) |
| Match | `demo` • simulated India v Australia, repeating T20 (`BALL_MS=2000`, loops forever, monotonic `seq`) |
| Fan test login | `judge@gmail.com` (password supplied only in the private submission form — never committed). Public `/signup` also creates a `fan`. |
| Administrator | Provisioned privately on production; password kept private (`POST /api/matches/demo/simulate` verified `200` admin, `403` fan, `401` anon). |

## Five things to inspect first

1. Open `/live` and `/scorecard`. Compare runs, wickets, legal-ball overs, CRR/RRR, and over chips after a wide vs a legal delivery.
2. Disconnect or wait across reconnect, then inspect `/ws?matchId=demo&since=LAST` and `/api/matches/demo/balls?since=LAST` to confirm ordered catch-up with zero gaps or duplicates (plus `/scorecard` offline reload via service worker `krikbuzz-jersey-v12`).
3. On `/predict`, pick a bucket (`0-5`, `6-10`, `11+`) for the next over and confirm first-ball lock (even on a wide), `409` duplicate rejection (tested `1/10` on parallel race), `10/3/0` settlement, and personal rank on `/leaderboard` (sample fans off).
4. On `/chat` in two tabs, verify real-time fan chat, `422` abuse blocking (never stored in DB or broadcast), and the 5-messages-per-10-seconds `429` limit.
5. On `/ask`, ask `"Who is the top scorer?"` (facts match `/scorecard` at pinned `seq`) and `"What is the weather?"` (number-free refusal).

## Evidence and honest limits

[Load test results](docs/load-test-results.md) · [Live checks](docs/live-check-results.md) · [AI verification](docs/ai-results.md) · [Moderation results](docs/moderation-results.md) · [Walkthrough](docs/walkthrough.md) · [Requirements](docs/requirements.md) · [Project report PDF](docs/Krikbuzz-Live-Project-Report.pdf)

- **Vercel Hobby WebSocket duration limit (`300 s`)**: Vercel Hobby caps single WebSocket invocations at `300 s`. To avoid abrupt `1006` stalls, `cloud/server.mjs` sends staggered `1012` reconnects (`"Reconnect using your last sequence"`) after a live ball at `270–288 s` so browser and reconnecting clients resume with `?since=LAST`.
  - **Reconnecting 50-client `300 s` production load test (`0af80a5`, Run 5, `BALL_MS=2000`)**: `7,500 / 7,500` receipts, `0` missing/duplicate/unordered/invalid, live latency `min 48 / p50 239 / p95 397 / p99 417 / max 617 ms`, max stored gap `2,000 ms`, max arrival gap `2,401 ms`, `10 / 10` offline recoveries (`150 / 150` replayed, `max 611 ms`).
  - **Non-reconnecting plain WebSocket `330 s` cutoff (`0af80a5`)**: Closed cleanly at `273.926 s` (`273,926 ms`, code `1012`) and missed `28` deliveries (`seq 4868–4895`). Any judge script running `>= 270 s` without reconnect-with-`since` will miss balls after the socket renews.
- **Production architecture vs local Docker**: Production runs `api/server.js` + `cloud/` on Vercel Hobby (`sin1`) + Neon PostgreSQL (`kb_demo_v1`, `FOR UPDATE` locking, runtime `sslmode=verify-full` normalization), with Gemini 3.5 Flash Lite (`245` precomputed commentary lines `100/100` served via `gemini`, Ask, and 2nd-stage chat; Qwen off). The Node + SQLite WAL + Redis + Qwen3 0.6B setup is also verified in CI (`101/101`) and Docker (`5,950/5,950`, `max 31 ms`).
- **AI quota limit (`GEMINI_RPD=15`, `RPM=3`)**: `14 / 15` daily quota slots used (rolling 24 h recovery begins `2026-12-27T08:30Z`). Precomputed `245` commentary lines, 30-day cached Ask/chat replies, refusals, and deterministic Hinglish/English moderation rules continue at `0` API calls; uncached ambiguous chat fails open under quota exhaustion.
- **Open items not yet completed at this commit**: Final Phase 5c test-data cleanup (`qa-fan-*` removal + later `ids 1,2,3`), post-quota-recovery live Gemini moderation sanity probe (`<= 2` calls after `2026-12-27T08:30Z`), friend-written 20-line [moderation-holdout.json](tests/moderation-holdout.json) evaluation, and physical phone checks over mobile data in [docs/manual-checks.md](docs/manual-checks.md) (headless Chrome verified live HTTPS `/scorecard` SW offline reload and `/ask` voice UI).
- **Historical Cricsheet replay**: `tests/real-match.test.mjs` verifies all 251 deliveries of the 2024 India–South Africa T20 World Cup final (`176/7` vs `169/8`, India by 7 runs, ODC-By 1.0 in `tests/fixtures/`), separate from the simulated `demo` match.
