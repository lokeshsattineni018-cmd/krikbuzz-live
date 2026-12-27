# Verification command record

Node 24.24.0, npm 11.21.3, lockfile version 3. The default Node 22 runtime was bypassed. QA used temporary archives, databases, browser profiles, isolated process environments and cached tools. Paths below are relative to the worktree. `Q` denotes `artifacts/phase-13`. The private local command ledger is `$Q/logs/exit`. Logs are named by step. Machine-specific paths and sensitive values are omitted. Provider and targeted functional commands with original exit codes are also in [AI](ai-grounding.md) and [functional](functional-audit.md).

## Installation and checks

| Command or step | Exit codes | Evidence |
|---|---|---|
| `git archive` at 9bf7b24, 7a39989 and f591b08 into separate temporary trees | 0 | The candidate included the revised README for attribution checks. |
| `npm ci --offline --no-fund --no-audit` and `npm ci --prefix cloud --offline --ignore-scripts --no-fund --no-audit` | 0, 0 per archive | 144 and 14 packages on the final installs. Cache was populated. Registry availability on a new machine untested. |
| `npm run build` | 0 per archive | Syntax checks, assets, credits, release output. No TypeScript project or repository lint task. |
| `node_modules/.bin/prettier --single-quote --no-semi --print-width 110 --check 'server/*.mjs' 'public/*.{html,css,js,mjs}' 'scripts/*.mjs' 'tests/*.mjs' package.json` | 2 then 1, 1 | Original CSS parse error repaired. 19 style warnings remain under these flags. |
| `cd dist` then `npm ci --offline --no-fund --no-audit` | 0 | Desktop release install. |
| `node scripts/install-cloud.mjs` twice per portable package, offline npm cache | 0, 0 | Repeated on clean candidate. |
| `node --test tests/cloud-entry.check.mjs` in dist | 1 then 0, 0 | First attempt inadvertently mixed desktop model dependencies into the portable directory. Clean portable release passed 1/1 twice. |
| `npm test` | 1 then 0, 0, 0 | Initial 117 pass and 3 presentation failures. Final 121/121, 0 skipped, including temporary PostgreSQL, Redis and local inference. See clean-candidate.log. |
| `npm run test:contract` | 0, 0, 0 | Final 16/16, included in npm test. |
| `node --test tests/presentation.test.mjs` | 0 | 11/11 on targeted rerun. |
| `node --test tests/phase13-delivery.test.mjs` | 1, 1, 0 | Static compression regression confirmed before fix and passed after. |
| `npm run test:ai` | 0 | Real Qwen CPU and simulated Gemini transport. |
| `npm run test:ui` | 1, 1, 0, 0, 0, 0, 0 | First two failures covered toast, control contrast and focus. Last run included additional target assertions, 4/4. |
| `node --test tests/docker-context.check.mjs` | 0 | 2/2 packaging and isolated server checks. |
| `docker info` and `npm run test:docker -- --cached` | 1, 1 | No running local engine. Docker runtime check blocked locally. |
| `node tests/phase13-realtime.mjs fanout` then `node tests/phase13-realtime.mjs recovery` | Initial process statuses unavailable, repeat 0, 0 | Both sets of measurement files complete. One load test at a time. |
| `node tests/phase13-realtime.mjs redis` | 0 | Two hubs, one shared SQLite database and isolated Redis. |
| `npm start` with production mode, loopback, in-memory DB and AI off | Earlier listeners stopped cleanly with 0, current listener running | `curl -fsS http://127.0.0.1:4316/api/health` returned 0 and exact health JSON. |

The local service harness used `initdb` and `pg_ctl` with a disposable PostgreSQL 17 cluster and a loopback `redis-server` without persistence. It ran the indicated commands with `KB_TEST_POSTGRES`, `TEST_REDIS`, `TEST_AI` and `MODEL_DIR` scoped to subprocesses. Each service wrapper completed with 0. Inner exit codes above determine test outcomes.

## Browser evidence collection

These are local one-off Playwright probes. The portable regression suite is `npm run test:ui`. Local helper scripts, browser outputs and raw traces remain outside Git by design.

| Local command under `$Q` | Exit | Purpose |
|---|---|---|
| `node pages.mjs pass1`, `node pages.mjs pass5`, `node production.mjs production`, `node candidate.mjs candidate` | 0 each | Route matrix, screenshots, errors, axe and layout checks. |
| `node probe.mjs` twice, `node diagnostic.mjs` | 0 each | Rail position, computed contrast and dimensions. |
| `node motion.mjs` | 1 then 0 | First fixture lacked a triple. Injected deterministic test inputs for missing outcomes, kept production unchanged. |
| `node journey.mjs` for pass4 and pass5, `node recover.mjs` before and after | 0 each | Interactive flows, measurements and offline replay. Initial measurements showed rail drift even though the capture completed. |
| `node rank.mjs` | 0 | Live rank reordering, ties and admin rollover. |
| `node a11y.mjs` | 1 then 0 | Fixed probe wait for permission request, rechecked speech and vote controls. |
| `node extra.mjs` then `node targets.mjs` | 1, 1, 0 then 0 | Probe initially read the toast instead of inline feedback and overlooked an earlier setup post in the quota. Corrected probe verified actual 422 and 429, keyboard submission and unsupported speech. |
| `node soak.mjs` then `node continuous.mjs` | 1, 0 then 0 | Switched from unavailable bundled browser to installed Chrome. Repeated the sleep-interrupted sample continuously. |
| `lighthouse <loopback-url> --quiet --only-categories=performance,accessibility,best-practices --output=json --output-path=<local-file> --chrome-flags="--headless --disable-background-networking" --save-assets` | 0 on baseline, gzip, updated and packaged runs | Local mobile simulation with traces. |
| `node priority.mjs` and `node late.mjs` | 0, 0 | Same lab flags, temporary preload experiment and production bundle at cursor 230. |

The final counted suites are 121 Node + 4 Playwright + 1 portable entry + 2 Docker context = **128 passed, 0 failed**. Repeated runs, contract subsets, supplementary probes, blocked Docker execution and the nonpassing format check are reported separately.
