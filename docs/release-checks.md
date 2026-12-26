# Public release record • 26 December 2026

**Hold submission.** Neither tested address passed anonymous health. The local branch and GitHub base are known. The revision serving each address is unknown. No push, deploy, domain change, credential use, public write or service restart was performed.

## Release identity and public probes

| Field | Observed |
|---|---|
| Start | 2026-12-26 06:15:12 UTC, Node 24.24.0 on macOS |
| Source at start | vercel-free, 287e896fa4524faf9907cdbad14f6f0f1649ba28 |
| Supplied PUBLIC_URL | https://krikbuzz-live-26kwgueek-lokeshsattineni018-cmds-projects.vercel.app |
| Derived WS_URL | wss://krikbuzz-live-26kwgueek-lokeshsattineni018-cmds-projects.vercel.app/ws?matchId=demo&since=0 |
| Previous alias | https://krikbuzz-live-ten-sandy.vercel.app |
| Intended host | Vercel Hobby and Neon per repository. Plan, region and deployment settings unconfirmed. |
| Topology | The local vercel-free root uses api/server.js, a native function and PostgreSQL. No separate direct origin supplied. The older Docker + relay path is separate. |
| AI_MODE | Hosted setting unknown. Local direct tests used off and local. The cloud adapter selects off or Gemini and disables Qwen. |
| Revision match | [Base CI](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/actions/runs/51905526895) green. [Vercel build details](https://vercel.com/lokeshsattineni018-cmds-projects/krikbuzz-live/57eHJzcuTRooo566E2ozMxzef2sG) require owner review. A successful build does not identify the revision assigned to either domain. |

| UTC | Action | Result |
|---|---|---|
| 06:16–06:18 | Anonymous browser on earlier alias | Root showed Connecting / Catching up with no score. Health, matches, demo snapshot, balls with missing, 0, -1, abc and maximum safe cursor, leaderboard and /scorecard displayed an HTML 404 page. Wire status unmeasured. |
| 06:18:35 | Earlier alias, terminal | Plain and matching-Origin WSS probes returned ENOTFOUND. Load and AI scripts stopped on fetch. |
| 06:19–06:20 | Anonymous browser on supplied deployment | Both / and /api/health redirected to Vercel login. A signed-in owner's session can mask this. |
| 06:20:54 | Supplied URL, terminal | Both WSS probes returned ENOTFOUND. Initial load and AI fetches failed. |
| 06:24:01 | node scripts/live-check.mjs on each target | Both stopped at health with ENOTFOUND before any writes. This is a runner DNS limitation separate from the browser results. |

Public writes, expired-token handling, TLS and headers, WSS replay, proxy timeout, fan-out, AI, moderation, admin, restart, load metrics, user retention, volume, second network and physical devices were **not run**. No independent backend URL was available. Both sites failed the anonymous gate. The diagnosis does not assume the cause of the old alias's missing routes.

## Local evidence by phase

| Phase | Verification and result |
|---|---|
| 0 | Branch, UTC and Node pinned above. Deployment equality unknown. |
| 1 | a1f0d6a. Anonymous redirect and HTML stop tests passed. Local fan signup, role tampering, cookie, missing and malformed tokens, locked pick, three buckets, duplicate, own rank, 422, 429 and Ask passed. Expiry is tested by aging a test session. |
| 2 | a1f0d6a. Bare and same-origin upgrades, rejection cases, replay, resume and live handoff passed locally. 125-second heartbeat test ran with a second paused reader. No real proxy. |
| 3 | [Load results](load-test-results.md) give raw output and prior failures. 6,000/6,000 on paired streams. Threshold now rejects a 3,000 ms gap. |
| 4 | tests/journey.test.mjs, backup.test.mjs and cloud.contract.test.mjs cover fresh start, login, persistence, rank, production bot suppression, transaction state and instance replacement locally. A real Neon restart is open. |
| 5 | 7b3a1d2. Four missed phrases repaired. [100 local Qwen lines and 40 Ask cases](ai-results.md). The standalone HTTP probe completed all 40 against a fixed local position with real quota waits. Gemini failures simulated. |
| 6 | 0f8bf4a. [Moderation](moderation-results.md) lists original and new results, 4 pre-fix misses, HTTP history, quota and storage checks. |
| 7 | c26d58e. [Manual results](manual-checks.md) deliberately blank. Worker simulations cannot establish physical behavior. |
| 8 | c26d58e. [Dependency audit](dependency-audit.md) records the base CI run and local DNS failures. No dependency change. |
| 9–10 | [Walkthrough](walkthrough.md), [project report](Krikbuzz-Live-Project-Report.pdf) and [submission draft](../SUBMISSION.md) separate the local evidence and hosted gaps. |
| 11 | TCP binding failed with EPERM in this runner. The pre-document paired suite passed 85 with 2 service skips and the overlapping contract suite passed 10 with one skip. Repeat on the final SHA below. |

## Owner procedure

1. Inspect the local QA branch. In the existing clean GitHub checkout use the bundle below, then review the diff. Stop on unexpected modifications or a non-fast-forward. This is a local merge only.

```sh
cd ~/Downloads/krikbuzz-verified
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
git status -sb
git switch vercel-free
git fetch ../krikbuzz/history/krikbuzz-qa.bundle vercel-free
git diff --stat HEAD FETCH_HEAD
git merge --ff-only FETCH_HEAD
git rev-parse HEAD
npm ci
npm ci --prefix cloud --ignore-scripts
npm test
npm run test:contract
npm run test:replay
npm run test:ai
npm run build
npm audit
npm audit --prefix cloud
```

2. When ready to publish from your own account, confirm the remote and use `git push github vercel-free` only after reviewing automatic production deployment settings. Check the exact SHA in Actions and Vercel. Keep the previous deployment ID for rollback. Use [Vercel settings](https://vercel.com/lokeshsattineni018-cmds-projects/krikbuzz-live/settings) and [deployment guide](vercel-free.md). Verify project root, Other, Node 24, Fluid, correct Git branch and Production pooled DATABASE_URL. Keep preview data separate. APP_ORIGIN must equal the actual HTTPS origin with no path. Administrator credentials must be absent from the host. Keep preview protection. Inspect the verified deployment and promote it to Production only when ready. Check the production domain assignment. [Protection scopes](https://vercel.com/docs/deployment-protection) and [promotion](https://vercel.com/docs/deployments/promoting-a-deployment) describe how Vercel applies domains and production variables.

3. Open the production root and /api/health in a signed-out private window using cellular data. Stop on login, HTML or a stalled demo. Change SITE below if Vercel shows a different production domain. Confirm the returned Location for HTTP points to HTTPS and inspect HSTS, CSP and nosniff without printing cookies. Check the service worker, judge login and [device sheet](manual-checks.md) on that same origin.

```sh
SITE=https://krikbuzz-live-ten-sandy.vercel.app
WS="wss://${SITE#https://}/ws"
date -u
git rev-parse HEAD
curl -sS -D - -o /dev/null "http://${SITE#https://}/api/health" | grep -Ei '^(HTTP/|location:)'
curl -sS -D - -o /dev/null "$SITE/api/health" | grep -Ei '^(HTTP/|strict-transport-security:|content-security-policy:|x-content-type-options:)'
node scripts/live-check.mjs "$SITE" --watch
```

4. Run the next block only on a deployment you control after the read gate succeeds. The fan test creates one disposable fan, three settled predictions and four accepted messages. It revokes the sessions. Run the five-minute strict test separately from the 60-second check. Save the UTC time, SHA, clock offset, client region, function region, CPU, memory, event-loop lag and full output. Repeat from a second network if available. Keep failed runs. Optional renewal mode is described separately in the deployment guide.

```sh
set -o pipefail
node scripts/live-check.mjs "$SITE" --fan
npm run test:load -- "$WS" | tee /tmp/krikbuzz-strict.log
npm run measure:ai -- "$SITE" 100
node scripts/verify-ask.mjs "$SITE"
npm run test:load -- "$WS" --quick | tee /tmp/krikbuzz-quick.log
```

5. Verify the seed with the private operator procedure in [section 6](vercel-free.md#6-optional-operator-setup). Use an existing admin if already provisioned. For one deliberate extra ball, use the following Mac zsh subshell on the verified production origin, away from the load test. Do not print the password or leave the variables exported.

```sh
(
  read -r "ADMIN_EMAIL?Admin email: "
  read -rs "ADMIN_PASSWORD?Admin password: " && echo
  export ADMIN_EMAIL ADMIN_PASSWORD
  node scripts/live-check.mjs "$SITE" --admin
)
unset ADMIN_EMAIL ADMIN_PASSWORD
```

6. Before an authorized restart, record demo seq, several earlier ball identities, a test login and a chat or pick. Redeploy the same SHA with the same database. Verify seq advances, earlier history matches, the fan can log in and the same cycle retains its data. Expect an empty current board after cycle rollover. The Vercel path needs the same Neon database, never a function filesystem. A direct server needs the same SQLite volume. Run the full [moderation probe](moderation-results.md) only on isolated staging. Confirm the hosting dashboard has no ADMIN_PASSWORD entry. Recheck every device row before changing submission status.
