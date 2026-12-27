# Evaluator Access and Release Status

[Public Evaluator (`ui-navbar`)](https://krikbuzz-eval-6f4d8f9.vercel.app) · [GitHub Source (`ui-navbar`)](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/tree/ui-navbar) · [Architecture](../../ARCHITECTURE.md) · [Installation](../../README.md#option-b--local-clean-node-24-run) · [Five-Minute Demo](recruiter-walkthrough.md)

## Active Evaluator vs Preserved Original Production

| Target | Branch & Scope | Purpose | Access |
|---|---|---|---|
| **https://krikbuzz-eval-6f4d8f9.vercel.app** | `ui-navbar` on isolated Vercel project (`prj_nl1jkXb9c8Xq8mNFn514XDqy2RnF`) + Neon DB `krikbuzz-eval-db` | **Final Evaluator Submission URL** (`BALL_MS=2000`, Node 24, lock-free Gemini, first-party jerseys) | Open anonymous access in incognito; `/signup` creates a `fan`. |
| **https://krikbuzz-live-ten-sandy.vercel.app** | `vercel-free` (`9325682`) on original project (`krikbuzz-live`) | Preserved earlier production reference (left untouched) | Open anonymous access (`judge@gmail.com` lives here). |

*(Historical note: before provisioning the dedicated public evaluator project `krikbuzz-eval-6f4d8f9`, automatic branch previews on the original `krikbuzz-live` project were gated by Vercel Authentication SSO.)*

## Architecture & Hosting Notes

- **Cloud transport & WebSockets:** Static UI is served from `public/`; `/api/*` and `/ws` route to `api/server.js` (Fluid Compute, `maxDuration: 300`). `cloud/postgres.mjs` normalizes SSL mode to `verify-full` and stores coordinated room state in `kb_demo_v1` plus wicket push claims in `kb_demo_v1_claims`. External Gemini HTTP calls run **outside** `FOR UPDATE` transactions (`TXN 1 -> fetch / waitOnly -> TXN 2`).
- **300 s Hobby cutoff:** `cloud/server.mjs` sends staggered `1012` reconnects (`270–288 s`) after a live delivery so browser and compliant WS clients resume seamlessly from `?since=LAST`.
- **Self-hosted alternative:** [deploy/compose.yaml](../../deploy/compose.yaml) provides an always-on Node 24 + Caddy + SQLite WAL + optional Redis + Qwen3 0.6B stack without any socket lifetime limit.

## Environment Matrix

| Setting | Purpose |
|---|---|
| `DATABASE_URL` | Pooled TLS PostgreSQL connection string for serverless mode (`cloud/postgres.mjs`) |
| `BALL_MS` | Clamped `[1000, 2750]` delivery interval (`2000` ms on evaluator/production, `2500` ms default) |
| `AI_MODE` | `auto` (Gemini then Qwen), `gemini` (cloud serverless), `local` (Qwen only), or `off` (scorebook only) |
| `GEMINI_MODEL` | Defaults to `gemini-3.5-flash-lite` |
| `GEMINI_RPM` / `GEMINI_RPD` | Rolling per-DB caps (`3 / min`, `15 / 24 h`) |
| `VAPID_SUBJECT` | Contact `mailto:` for Web Push wicket notifications |
| `APP_ORIGIN` | Optional exact browser origin allowlist for CORS / WebSocket upgrade checks |
| `REDIS_URL` | Optional multi-hub pub/sub channel for continuous Node instances |
