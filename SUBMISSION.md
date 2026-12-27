# Krikbuzz Live • Submission Summary

**Primary Public Evaluator URL:** https://krikbuzz-eval-6f4d8f9.vercel.app (Vercel Hobby `iad1` + isolated Neon PostgreSQL `krikbuzz-eval-db`, branch `ui-navbar`, `BALL_MS=2000`).

| Field | Value |
|---|---|
| Primary Evaluator URL | https://krikbuzz-eval-6f4d8f9.vercel.app |
| Original Production (Preserved Untouched) | https://krikbuzz-live-ten-sandy.vercel.app (`vercel-free` @ `93256825afe873a3a95f9e6fb516e97981caf68a`) |
| Self-Hosted Always-On Option | Docker Compose + Caddy package ([deploy/compose.yaml](deploy/compose.yaml), `BALL_MS=2000`, continuous SQLite + Redis + Qwen) |
| Repository | [lokeshsattineni018-cmd/krikbuzz-live](https://github.com/lokeshsattineni018-cmd/krikbuzz-live) (default branch `ui-navbar`) |
| Architecture & Contracts | [ARCHITECTURE.md](ARCHITECTURE.md) · [README.md](README.md) · [docs/problem.md](docs/problem.md) |
| Match | `demo` • simulated India v Australia repeating T20 (`BALL_MS=2000`, monotonic `seq`, loops forever) |
| Fan Account Access | Anonymous public `/signup` (`POST /api/auth/signup`) creates a `fan` on the evaluator (`https://krikbuzz-eval-6f4d8f9.vercel.app`). On the preserved original `vercel-free` site, `judge@gmail.com` is also active. |
| Administrator | Provisioned privately via `scripts/cloud-admin.mjs`; `POST /api/matches/demo/simulate` and `GET /api/admin/ai` enforce `401` anon, `403` fan, `200` admin only. |

## Five things to inspect first

1. Open `/live` and `/scorecard` in an incognito window. Compare runs, wickets, legal-ball overs, CRR/RRR, persistent over chips, fixed batter slots, and click any delivery for the schematic replay (`"Animated replay, not tracking data"`).
2. Disconnect or reload across `/ws?matchId=demo&since=LAST` and `/api/matches/demo/balls?since=LAST` to confirm ordered catch-up with zero gaps or duplicates, plus offline `/scorecard` reload via service worker `krikbuzz-layout-v26`.
3. On `/predict`, pick `0-5`, `6-10`, or `11+` for the next over and confirm first-ball lock (even on a wide), `409` duplicate rejection, automatic `10/3/0` settlement, and personal rank on `/leaderboard`.
4. On `/chat` in two tabs, verify real-time fan chat, `422` abuse blocking (never stored in DB or broadcast), and the 5-messages-per-10-seconds `429` cap.
5. On `/ask`, ask `"Who is the top scorer?"` (matches `/scorecard` at pinned `seq`) and `"What is the weather?"` (number-free refusal), or test Voice Ask.

## Evidence, Architecture Highlights & Honest Limits

[Architecture](ARCHITECTURE.md) · [Load test results](docs/load-test-results.md) · [Live checks](docs/live-check-results.md) · [AI verification](docs/ai-results.md) · [Moderation results](docs/moderation-results.md) · [Walkthrough](docs/walkthrough.md) · [Requirements](docs/requirements.md)

- **Lock-free Gemini execution outside PostgreSQL row locks:** `cloud/server.mjs` commits `db.limit` and `gemini_leases` in TXN 1, releases the Neon `FOR UPDATE` row lock before calling external Gemini HTTP (`or waitOnly polling`), and settles the response in TXN 2 — keeping `POST /predictions` and `POST /auth/signup` non-blocking under slow/failing Gemini.
- **Vercel Hobby WebSocket duration limit (`300 s`):** Single WebSocket invocations close cleanly with staggered `1012` at `270–288 s` ahead of Vercel's `300 s` limit so reconnecting clients resume seamlessly with `?since=LAST`. Historical `0af80a5` (`vercel-free`) 50-client 300 s run scored `7,500/7,500` (`max 617 ms`, `10/10` recovered); evaluator baseline `6f4d8f9` (`5,000/5,000`, `max 519 ms` raw / `773 ms` conservative); final `ui-navbar` evaluator verification results are recorded in the final release report.
- **First-party jerseys:** `public/jersey.js` renders bespoke first-party vector silhouettes (`58×58` viewBox); legacy SVG Repo files remain unused under `assets/third-party/jerseys/` and excluded from `dist/` and Vercel bundles.
- **AI quota ceilings (`GEMINI_RPM=3`, `GEMINI_RPD=15`):** Grounded Ask computation, deterministic refusals, 30-day SHA-256 `gemini_cache`, and deterministic English/Hinglish/Devanagari moderation operate at zero provider cost; fallback returns deterministic `scorebook` / local filter under quota exhaustion.
- **Historical Cricsheet replay:** `tests/real-match.test.mjs` verifies all `251` deliveries of the 2024 India–South Africa T20 World Cup Final (`176/7` vs `169/8`, India won by 7 runs, ODC-By 1.0 in `tests/fixtures/`).
