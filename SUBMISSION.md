# Krikbuzz Live • submission summary

**Primary (and only) live URL:** https://krikbuzz-live-ten-sandy.vercel.app (Vercel Hobby + Neon PostgreSQL, branch `vercel-free`).

| Field | Value |
|---|---|
| Primary Live URL | https://krikbuzz-live-ten-sandy.vercel.app |
| Repository | [lokeshsattineni018-cmd/krikbuzz-live](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/tree/vercel-free) • `vercel-free` |
| Match | `demo` • simulated India v Australia, repeating T20 (`BALL_MS=2000`) |
| Fan test login | Dedicated `judge-fan` account (to be provisioned privately on production before submission; password shared only in the private judge form). Public `/signup` also creates a fan. |
| Administrator | Provisioned privately; password shared only in the private judge channel (`POST /api/matches/demo/simulate` is admin-only). |

## Five things to inspect

1. Open `/live` and `/scorecard`. Compare runs, wickets, overs (legal balls only), and run rate after a wide vs a legal delivery.
2. Disconnect for 30 seconds. Inspect `/ws?matchId=demo&since=LAST` and `/api/matches/demo/balls?since=LAST` to verify ordered catch-up with zero gaps or duplicates.
3. Submit a next-over pick on `/predict` and confirm locking on the first ball, `409` duplicate protection, `10/3/0` scoring, and personal rank on `/leaderboard`.
4. Open `/chat` in two tabs. Verify real-time chat, `422` abuse blocking (never stored or broadcast), and the 5-messages-per-10-seconds `429` rate limit.
5. Ask `"Who is the top scorer?"` and `"What is the weather?"` on `/ask`. Verify computed stats match `/scorecard` and unsupported/manipulative prompts return a number-free refusal.

## Evidence and honest limits

[Load test results](docs/load-test-results.md) · [Live checks](docs/live-check-results.md) · [AI verification](docs/ai-results.md) · [Walkthrough](docs/walkthrough.md) · [Requirements](docs/requirements.md)

- **Vercel Hobby WebSocket duration limit (`300 s`)**: Vercel Hobby caps single serverless WebSocket invocations at `300 s`. To avoid abrupt `1006` drops, the server triggers staggered `1012` reconnects at `270–288 s` after a live ball so browser/reconnecting clients resume seamlessly with `?since=LAST`.
  - **Reconnecting 50-client `300 s` production load test (`0af80a5`, Run 5)**: `7,500 / 7,500` receipts, `0` missing/duplicate/unordered, `max` latency `617 ms`, max stored gap `2,000 ms`, max arrival gap `2,401 ms`, `10 / 10` 30 s offline recoveries (`150 / 150` replayed).
  - **Plain non-reconnecting WebSocket `330 s` test (`0af80a5`)**: Closed cleanly at `273.9 s` (`273,926 ms`, code `1012`) and missed `28` balls (`seq 4868–4895`) because it had no reconnect logic. Any judge script running ≥ `270–300 s` must honor reconnect-with-`since`, or target an always-on Docker host ([deploy/compose.yaml](deploy/compose.yaml)).
- **Architecture note**: Production runs `api/server.js` + `cloud/` on Vercel + Neon PostgreSQL (`BALL_MS=2000`, `maxDuration: 300`, Gemini for Ask & second-stage chat moderation, no local Qwen worker). The local Node + SQLite + Redis + Qwen3 0.6B architecture is verified in CI and Docker (`5,950 / 5,950`, `max 6 ms`).
- **Pending checks before final submission**: Production Gemini 245-ball commentary batch + 100-ball coverage, production admin `/simulate`, `judge-fan` & QA cleanup, PostgreSQL `sslmode` normalization, live HTTPS device checks ([docs/manual-checks.md](docs/manual-checks.md)), and updating [docs/Krikbuzz-Live-Project-Report.pdf](docs/Krikbuzz-Live-Project-Report.pdf).
- The recorded 2024 India–South Africa T20 World Cup final fixture (`tests/fixtures/`) is an offline Cricsheet regression test (`176/7` vs `169/8`), separate from the simulated `demo` match.
