# Krikbuzz Live — Session Handoff

Generated: 2026-12-26 (IST). Read `docs/problem.md` first — if anything here conflicts with it, `docs/problem.md` wins.

## 1. Repository & Production Overview

- **Repo:** `https://github.com/lokeshsattineni018-cmd/krikbuzz-live.git` (remote: `github`)
- **Local workspace:** `/Users/sattinenilokesh/Downloads/krikbuzz-verified`
- **Production URL (live):** `https://krikbuzz-live-ten-sandy.vercel.app`
- **Live branch:** `vercel-free` at `93256825afe873a3a95f9e6fb516e97981caf68a`
- **Current production deployment ID:** `dpl_4dTJqASBWW1BKFf2T5ijVUZsX6Xj`
- **Rollback deployment IDs:** `dpl_DNuPYqzE4CpYJYbWEDskHu1C42qo` (prior to `9325682`), `dpl_3uzP3gmGH9RfeGcLR6ueUCEFFRZV` (prior to `0af80a5`)
- **Latest `unslop-overview` Vercel Preview (`19b884d`):** `https://krikbuzz-live-exl3na8sd-lokeshsattineni018-cmds-projects.vercel.app` (`dpl_46ak3Msbhnb3AcUroSYTzzgoAcmi`, requires Vercel SSO login — HTTP `302`)
- **Demo match ID:** `demo` (repeating simulated T20, `BALL_MS=2000`, monotonic `seq`)
- **Architecture on `vercel-free`:** Vercel Hobby (`sin1`, `api/server.js` + `cloud/`) + Neon PostgreSQL (`kb_demo_v1`, `sslmode=verify-full` normalization) + Gemini 3.5 Flash Lite (`AI_MODE=gemini`, `GEMINI_RPD=15`, `GEMINI_RPM=3`, `qwen: "off"`).
- **Ignored local files (never committed):** `.env.live`, `.agents/skills/` (local `unslop` review skill).

## 2. Branch Map

| Branch | Commit Hash | Pushed to `github` | What it holds |
|---|---|---|---|
| `vercel-free` | `9325682` | Yes (live) | Production: `BALL_MS=2000`, `sslmode=verify-full`, refined English/Hinglish moderation rules, `verify-holdout.mjs`, `cleanup --ids`, `docs/manual-checks.md`. |
| `ball-ms-ci` | `31502b9` | Yes | Pre-`unslop` base with `BALL_MS=2000`, direct-origin Docker Compose + Caddy package (`deploy/compose.yaml`), Phase 7 report PDF/docs updates. |
| `ui-ball-moments-v2` | `42ef5d1` | Yes | Ball moment banners, delivery replay panel, `PlayerJersey` SVG templates (UNVERIFIED licence), borderless tonal surfaces, CREX-style inline player row, fixed batter slots, persistent over strip. |
| `unslop-overview` | `19b884d` (+ this handoff commit) | Yes | All 9 `unslop` passes (`Spacing`, `Color`, `Icons`, `Copy`, `Type` WOFF2 Inter, `Layout` compact hero + `<0.04` CLS, `Details`, `Visuals`, `Motion`) + Phase 4 fixes (empty-room crash, 320px `forced-colors` overflow, 40-ball assertions, 76-cell matrix). |
| `ui-navbar` | `3e6d604` | Yes | WIP saved on top of `19b884d`: compact scroll score bar, mobile brand button, nav surface tweaks, SW `krikbuzz-layout-v15`, 5-item bottom nav (Ask moved to header). |
| `main` / `verified-release` | `3b4f117` | Local only | Earlier SQLite + Docker release snapshot. |
| `fix/cmake-tar` | `b617b8e` | Local only | Historical `tar 8.2.1` dependency pin. |

*(Remote also has historical branches `phase-3` `4dc78f7`, `phase-3-cloud-checkpoint` `072450a`, and `vercel-free-preview` `09d77f2`.)*

## 3. What Is Done & Verified (with numbers)

### Production (`vercel-free`, `https://krikbuzz-live-ten-sandy.vercel.app`)
- **Load test Run 5 (`0af80a5`, `BALL_MS=2000`, 50 clients, 300 s, 10 offline 30 s drops):**
  - `7,500 / 7,500` deliveries received, `0` missing / duplicate / unordered / invalid
  - Live latency: `min 48 / p50 239 / p95 397 / p99 417 / max 617 ms`
  - Max stored gap: `2,000 ms`; max arrival gap: `2,401 ms`
  - `10 / 10` dropped clients recovered (`150 / 150` replayed, `max 611 ms`)
  - `40 / 40` staggered `1012` socket renewals (`270–288 s`)
- **Plain WebSocket 330 s cutoff (no reconnect logic):** closed cleanly with code `1012` at `273.926 s`, missing `28` deliveries (`seq 4868–4895`). Documented in `SUBMISSION.md`.
- **Gemini AI coverage & quota:**
  - `245` fixture outcomes precomputed in one batch (`1,980.615 ms`) into Neon PostgreSQL.
  - `npm run measure:ai -- https://krikbuzz-live-ten-sandy.vercel.app 100` (`seq 5574–5673`): **`100 / 100` `provider: "gemini"`**, `0` fallbacks, `0` invalid.
  - 4 natural-language Ask checks passed with exact scoreboard numbers; cache reuse cost `0` calls; RPM fallback (`scorebook`) verified; 3 off-domain/injection refusals returned number-free refusals.
  - Quota used (`GET /api/admin/ai`): **`14 / 15` RPD** (rolling 24 h recovery starts `2026-12-27T08:30Z`).
- **Auth, roles, predictions, chat:**
  - Admin `lokeshs@gmail.com` (`200` on `/simulate`), fan `judge@gmail.com` (`403`), anonymous (`401`), `role: "admin"` signup ignored (`403`).
  - 10-parallel-picks race accepted `1 / 10`; `10/3/0` settlement; bots-off leaderboard; chat `5 / 10 s` `429` rate limit + `422` abuse isolation; cross-deploy persistence verified.
- **Moderation & Ask suites (local + CI):**
  - 30 original + 10 extended Ask cases pinned to `seq 230` passed; Gemini error/429/timeout/invalid JSON fallback tests passed.
  - 49+30 moderation labels + refined English/Hinglish rules (`chhakka` allowed, `Randi` first name allowed, directed abuse blocked with `422`).
- **Local Docker benchmark (earlier):** `5,950 / 5,950` receipts, `max 31 ms`.
- **Cricsheet 2024 T20 World Cup final replay:** 251 deliveries, India `176/7` vs SA `169/8`, India by 7 runs.

### UI & Unslop (`unslop-overview` at `19b884d`)
- **Passes 1–6 verified:**
  - Pass 1 (`7889edf`): 4 px spacing grid tokens.
  - Pass 2 (`022a109`): unified `#004dde` accent, `#f5f6f8` hero ground, live-only `#status:before` pulse.
  - Pass 3 (`3bce963`): uniform `1.6` SVG stroke, `14/16/18px` sizes, single `ask` wave icon.
  - Pass 4 (`bf9aae1`): match team strings derived from `m.teams`, plain footer `Jersey artwork: SVG Repo`.
  - Pass 5 (`cc99700`): self-hosted `87 KB` SIL OFL Inter Latin WOFF2 (`400–700`, `Inter Fallback` metrics, zero `-webkit-text-stroke`, Devanagari fallback verified).
  - Pass 6 (`acec856`): parse-time `public/boot.js`, compact hero (`92.16px` desktop / `58.5px` mobile `#score`), throttled cold-load CLS dropped from `0.75–0.81` to **`0.0019`** (`1280x900` Fast/Slow 3G) and **`0.0031`** (`390x844` Fast 3G) / **`0.0337`** (`390x844` Slow 3G `1x`) & **`0.0031`** (`2x`).
- **Passes 7–9 + Phase 4 (`19b884d`) committed & verified locally:**
  - Pass 7 (`3fc3ad5`): sticky `.live-side` offset, unified pill hover, tokenized replay accents.
  - Pass 8 (`2d5925b`): product-real visuals only (no new imagery).
  - Pass 9 (`1aeef6c`): `<= 180 ms` UI transitions, unified easing, no decorative parallax/shimmer.
  - Phase 4 (`19b884d`): fixed empty-room `TypeError` (`public/app.js`), empty `All` filter copy + `.small` closed predict card (`public/views.js`), `320px` `forced-colors` `4px` overflow (`public/styles.css`).
  - Local checks on `19b884d`: `npm test` `105` pass / `0` fail / `4` skipped (PG+Redis), `npm run test:contract` `13` pass / `0` fail / `3` skipped (PG), `npm run test:ui` `4/4` pass (40-ball stability + SW offline `/scorecard`), standalone 76-cell matrix `76/76` pass, `npm run build` passed.
  - CI run `51979589440` (`unslop-overview` `19b884d`): `dependency-review` passed (`8s`), `node` job still `in_progress` at handoff.

## 4. What Is NOT Verified / Still Open

1. **Jersey licences (`UNVERIFIED` — merge blocker):** `assets/third-party/jerseys/NOTES.md` needs owner verification/approval of the SVG Repo source URL, licence text, and author for `soccer-jersey-svgrepo-com.svg` (and unused `sleeves-navy-orange-football-shirt-svgrepo-com.svg`).
2. **Physical phone checks (`docs/manual-checks.md`):** mobile data offline `/scorecard` relaunch, real wicket push, voice Ask mic grant/deny, TalkBack/VoiceOver, hardware keyboard, and `320/390/768/1280` sweep on a real device.
3. **`unslop-overview` CI & review:** wait for GitHub Actions run `51979589440` (`node` job) to finish; review `docs/unslop-audit/final-{1280,390}-{1,2}x.png` before approving any merge to `vercel-free`.
4. **`ui-navbar` WIP (`3e6d604`):** saved as WIP only — tests and screenshots have NOT been rerun on `3e6d604` yet.
5. **Phase 5c test-data cleanup:** run `--dry-run` first, inspect exact rows, back up room state outside the repo, then `--apply` only `qa-fan-*` rows; remove `ids 1,2,3` last by explicit `--ids` after the final live check. Keep `admin` and `judge@gmail.com`.
6. **Moderation holdout:** `tests/moderation-holdout.json` must be filled with 20 independent lines by a friend, run once (`verify-holdout.mjs`), precision/recall reported separately, never tuned afterwards.
7. **Post-quota Gemini moderation check:** after `2026-12-27T08:30Z` recovery, spend `<= 2` real Gemini calls to confirm the updated moderation rules didn't break the model path.
8. **Vercel & Neon usage figures:** check dashboards before any further load test (last Neon screenshot on Dec 26 showed `0.39 CU-hrs` compute, `32.46 MB` storage, `11.96 MB` history, `457.09 MB` network transfer; Vercel exact usage figures not readable from CLI).
9. **Final deploy gate & docs refresh:** after user `"go"` to merge `unslop-overview` (or `ui-navbar`) to `vercel-free`, record new deploy/rollback IDs, run `live-check`, verify SW cache swap/purge (`krikbuzz-layout-v14` or `v15`), refresh `docs/Krikbuzz-Live-Project-Report.pdf` and `SUBMISSION.md` so deployed commit and architecture match exactly.
10. **Credential rotation reminder:** confirm Neon DB password and admin password remain rotated and never pasted in chat.

## 5. Hard Rules

- **NEVER push or merge to `vercel-free` without explicit user `"go"`.**
- **No secrets in chat, files, or commits.** Use hidden-input (`read -rs`) shell commands for any credential.
- **One load test at a time, never in loops, and never against Vercel preview URLs.**
- **Real Gemini calls near zero** (`14 / 15` RPD used; recovery starts `2026-12-27T08:30Z`).
- **Preserve UI locks:** fixed batter slots, persistent over strip, borderless tonal surfaces, single `#004dde` accent, team colours only on jerseys/helmets, no invented stats/data.
- **`docs/problem.md` wins** over every other doc or prompt.

## 6. Exact Next Steps (Priority Order)

1. **Check `unslop-overview` CI result:**
   `gh run view 51979589440`
2. **Verify jersey licences** in `assets/third-party/jerseys/NOTES.md` and update `docs/credits.md` / `docs/requirements.md` once owner approves exact URL, licence, and author.
3. **Review `ui-navbar` (`3e6d604`)** if keeping it, and run `npm test && npm run test:contract && npm run test:ui && npm run build`.
4. **Check Vercel & Neon usage dashboards** (read-only) before any live load test.
5. **Run Phase 5c cleanup dry run (no `--apply` yet):** use `scripts/cloud-admin.mjs` with a hidden-input `DATABASE_URL` against Neon, save backup outside repo with `chmod 600`, review exact `qa-fan-*` rows.
6. **After `2026-12-27T08:30Z`:** run `<= 2` real Gemini moderation checks.
7. **Have friend fill `tests/moderation-holdout.json` (20 lines)** and run once with `scripts/verify-holdout.mjs`.
8. **Run physical phone checks** and record actual results in `docs/manual-checks.md`.
9. **After explicit `"go"`:** merge approved branch into `vercel-free`, push, record deploy + rollback IDs, run `live-check`, verify SW cache purge & offline `/scorecard`, and refresh `SUBMISSION.md` + `docs/Krikbuzz-Live-Project-Report.pdf`.
