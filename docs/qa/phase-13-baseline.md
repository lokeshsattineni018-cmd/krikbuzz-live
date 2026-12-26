# Phase 13 baseline

Starting revision `c213177` on `ui-navbar`, tracking `github/ui-navbar` (initial local tracking difference 0/0). Earlier unstaged changes in public/app.js, public/views.js, public/styles.css and tests/images.playwright.mjs include the over timeline, commentary, prediction panel, scorecard and ranking work. The local candidate and clean HEAD are distinct. Preserve both.

The client uses native JS, HTML, CSS, Inter, SVG and a shell service worker. Routes are Overview /, Scorecard /scorecard, Predict /predict, Leaderboard /leaderboard, Fan chat /chat and Ask the match /ask. Authentication, replay, player information, alerts, search and profile are controls or overlays. There is no separate settings page.

Node 24.x required (24.24.0 selected over the system default 22.22.0), npm 11.21.3, two v3 locks. Node HTTP, ws hub, SQLite WAL, optional Redis, local Qwen, Gemini or deterministic fallback. Vercel uses a separate PostgreSQL snapshot and clock adapter. Docker, Compose, a relay alternative and GitHub Actions exist. No TypeScript or lint script. Node tests cover scorebook, contracts, authentication, predictions, moderation, provider limits, replay, Redis and deployment. The browser script uses standalone Playwright. Prior reports are historical evidence only.

## Risks before verification

* docs/problem.md allows any stack. docs/requirements.md explicitly selects 20 overs and no migration. The Phase 13 brief asks for five overs and Mongoose. The recorded 245-attempt book starts at 230. Changing that book or database would exceed a QA fix.
* The documented public link is for vercel-free, not proof of this branch. WebSocket lifetime, cross-instance recovery and quota limits need independent evidence.
* Earlier phase work is absent from the tracking branch. A passing local screenshot does not establish a passing pushed UI.
* No bundled Manrope, only Inter. Browser selectors and tests may predate the latest layouts. Local performance and emulator results cannot establish hosted fanout, physical input or assistive technology behavior.

Read README, problem, requirements, prior audits, checks and deployment notes, manifests, workflow, server, client, provider, storage and hosting configuration. AGENTS.md, CODEX_HANDOFF.md, docs/HANDOFF.md, docs/reference-notes.md, docs/design.md and numbered phase reports were absent at baseline. No saved configuration or live data was used for tests.
