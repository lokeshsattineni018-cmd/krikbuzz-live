# Krikbuzz Live release review

**READY AFTER LISTED FIXES.** The local application passed its core functional checks. The highest remaining risk is evaluator traffic reaching a hosted candidate. The recruitment test measures the live URL. The loopback numbers below cannot establish that result.

## Candidate and results

Starting remote commit `c213177`, prior UI work separately authorized in `cbabf85`, last application and test change `f591b08` on `ui-navbar`. The release package was built from a fresh archive with the README revision. Subsequent QA documents do not change runtime behavior. Read the actual [branch checks](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/actions?query=branch%3Aui-navbar) for CI. GitHub and Vercel results are separate from local execution.

| Area | Verified locally | Limits |
|---|---|---|
| Clean build and tests | Node 24, both lockfiles, build, production startup, 128 passed and 0 failed across 121 Node tests, 4 Playwright suites, 1 clean portable entry and 2 Docker context checks. All 16 contracts also passed separately. | Local Docker runtime blocked. Formatting check still reports 19 files. [Commands](verification-log.md) |
| All six pages | Overview, Scorecard, Predict, Leaderboard, Fan chat and Ask the match passed browser smoke and layout checks across 11 widths. Login, signup, account, search, alerts, replay and player sheet exercised. | Chrome only. [Visual review](visual-audit.md) |
| Cricket and accounts | Three 245-attempt cycles and rollover, independent real-match fixture, illegal balls, run rates, chase outcomes, signup, login, bearer sessions, roles, logout and expiry. | Actual demo is a recorded 20-over match. [Functional audit](functional-audit.md) |
| WebSockets | Two synchronized 50-client runs, each 5,000/5,000. P95 3 ms both, maximum 8 and 4 ms. No missed, duplicate, out-of-order or disconnected clients in live windows. Ten recovery cases passed twice. Two Redis hubs and 30-ball browser catch-up passed. | Same host. [Timing and recovery](websocket-performance.md) |
| Predictions and chat | 10/3/0 across bucket boundaries, one of twelve racing picks accepted, live rank movement and cycle reset. Server denied abuse with 422, sixth request with 429 and accepted retry after the window. Rejections excluded from chat. | No retry countdown or history beyond newest 80 in client. |
| AI and privacy | Real Qwen CPU, 48/48 supplemental Ask cases, pinned numeric answers and refusals. Delayed-provider tests showed nonblocking delivery, cached updates and three-highlight reports. Zero real Gemini calls. | Cloud failures used injected transport. Fallback lines are deterministic. [Grounding](ai-grounding.md) |
| Accessibility and bonus | No automated violations on 14 primary and six reflow scans. Keyboard checks passed. Offline reload restored 165/6, marked offline, then resumed. Speech lifecycle, push handler and denied permission checked with controlled browser APIs. | Device speech, external wicket delivery and screen readers unverified. [Accessibility](accessibility.md) |
| Performance | Mobile Lighthouse 98/100/100 with a short history, 94/100/100 at 230. LCP 2.18–3.01 s, CLS 0.009–0.016, TBT 0 ms. Ten minutes, one socket, 239 consecutive balls, no errors. | Short lab runs. Late-innings LCP exceeds 2.5 s. |
| Defects | 14 confirmed and fixed across 3 P1, 10 P2 and 1 P3 root causes. | [Fix log](bug-fixes.md) separates defects from release gates and differing requirements. |

## Conservative internal score estimate

This is a planning estimate against [the original rubric](../problem.md). Qualification depends on independent evaluation. No bonus is included in the estimate.

| Category | Maximum | Estimate | Supporting evidence | Deduction risk and next improvement |
|---|---:|---:|---|---|
| Authentication and roles | 10 | 9 | Session revocation and role enforcement | Confirm deployed cookie, proxy and origin policy. |
| Live feed and data model | 12 | 11 | Three cycles, 736 consecutive rows and separate 251-event book | Exercise long-lived retention and hosted recovery. |
| Realtime | 20 | 15 | Both 50-client windows, replays, two Redis hubs | Live-link latency and function renewals remain unmeasured. |
| Predictions and leaderboard | 15 | 14 | Race, lock, full settlement matrix, rank update | Verify WAN cutoff races and larger boards. |
| Fan chat | 10 | 9 | Ordered persistence, quota boundary, 422 rejection, local moderation | Verify provider behavior and multilingual samples on the candidate. |
| AI | 18 | 14 | Local model, constrained facts, asynchronous corrections, quotas | Establish real hosted provider coverage and model-backed commentary. |
| Engineering | 15 | 12 | Clean package, tests, responsive and accessibility evidence | Device, Docker, formatting and late-innings performance gaps. |
| **Total** | **100** | **84** | | |
| Bonus | +30 | Unscored | Offline scorecard works locally. Voice and push have partial evidence. | Original rubric requires live operation and gives no feature-by-feature split. |

## Release gates and evidence

1. Confirm the preview uses the reviewed SHA and a dedicated database. Validate public HTTPS/WSS, upgrade renewal, hosted moderation and AI, then measure all clients through a full evaluation window with explicit authorization. The current function architecture cannot promise an always-awake process. See [deployment readiness](deployment-readiness.md).
2. Confirm the intended scope. The assignment permits any stack and the repository explicitly uses T20. The additional five-over and MongoDB/Mongoose checks are unmet. Replacing the recorded book or persistence layer was outside a bounded QA fix. See the [requirements matrix](requirements-matrix.md).
3. Complete physical device checks, resolve any CI failures and address the late-innings paint cost. Verify Docker in CI. Decide on formatting cleanup separately.
4. Use the [walkthrough](recruiter-walkthrough.md) for a five-minute demo and 18 interview questions. The [baseline](phase-13-baseline.md) records the original state.

The local demo was started at [127.0.0.1:4316](http://127.0.0.1:4316/) using temporary in-memory state with model calls disabled. It lasts only while that process is running. Screenshots and raw evidence remain local under `artifacts/phase-13/`. Open `screenshots/candidate/overview/1440.png` and `screenshots/candidate/scorecard/390-details.png` first. No production release or migration is authorized.
