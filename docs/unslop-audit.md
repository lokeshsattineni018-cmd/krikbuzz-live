# Krikbuzz Live — Unslop Overview Audit & Design Direction

**Scope:** Overview (`/`, desktop `1280x900` and mobile `390x844` at `1x` & `2x`) on branch `unslop-overview` (branched from green `ui-ball-moments-v2` commit `42ef5d1`, CI run `51971336391`).  
**Skill provenance:** `.agents/skills/unslop` (gitignored), copied from [`github.com/heydamir/unslop`](https://github.com/heydamir/unslop) commit `7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd` (`CC BY 4.0`, Damir Sokolovsky / `@heydamir`, SHA-256 verified identical across 18 files).  
**Safety compliance:** Image generation, MCP servers, metered calls, `story.mjs`, and `ffmpeg` are disabled. `snapshot.mjs` ran solely against our loopback test server (`http://127.0.0.1`). Zero Gemini, API, data, or scoring changes made.

---

## Baseline Captures (`390px` & `1280px` at `1x` and `2x`)

- Desktop `1280x900 @ 1x`: [overview-1280-1x.png](unslop-audit/overview-1280-1x.png)
- Desktop `1280x900 @ 2x`: [overview-1280-2x.png](unslop-audit/overview-1280-2x.png) (full page: [overview-1280-2x-full.png](unslop-audit/overview-1280-2x-full.png))
- Mobile `390x844 @ 1x`: [overview-390-1x.png](unslop-audit/overview-390-1x.png)
- Mobile `390x844 @ 2x`: [overview-390-2x.png](unslop-audit/overview-390-2x.png) (full page: [overview-390-2x-full.png](unslop-audit/overview-390-2x-full.png))
- Element crops inspected: [crop-header-1280.png](unslop-audit/crop-header-1280.png) · [crop-hero-1280.png](unslop-audit/crop-hero-1280.png) · [crop-strip-1280.png](unslop-audit/crop-strip-1280.png) · [crop-strip-390.png](unslop-audit/crop-strip-390.png) · [crop-feed-predict-1280.png](unslop-audit/crop-feed-predict-1280.png) · [crop-side-1280.png](unslop-audit/crop-side-1280.png) · [crop-footer-1280.png](unslop-audit/crop-footer-1280.png) · [state-match-final-1280.png](unslop-audit/state-match-final-1280.png)

---

## Severity Verdict: **Light Slop (Polish Mode)**

The structural foundation of Overview is already sound and domain-authentic: there are zero purple/neon gradients, zero fake stat sparklines, zero stock emojis in chrome, a clean CREX inline player row with fixed batter slots, custom team jerseys/helmets, and a domain-specific continuous horizontal over strip. It needs **targeted craft refinements** — not a speculative redesign — centered on eliminating sky-blue wash & pulsing status contradiction, collapsing typography from 22 ad-hoc sizes + faux-bold weights onto an 8-step scale with true weight separation, putting every spacing value onto a 4 px grid, reducing pill saturation on secondary controls, compacting hero height so live commentary sits above the fold on mobile and desktop, and eliminating the `0.7921` mobile CLS on cold load.

---

## Already Good (Preserve As-Is)

1. **Inline Crease Row & Fixed Batter Slots** ([crop-strip-1280.png](unslop-audit/crop-strip-1280.png), `public/score.mjs`, `public/views.js`): Left/right batting-order slots never swap across runs, overs, extras, or wickets; incoming replacement fills the dismissed slot with zero card chrome or border box.
2. **Persistent Over Strip** ([crop-strip-1280.png](unslop-audit/crop-strip-1280.png), `public/views.js`, `public/app.js`): Signature match-real component (`Over 16 ... = 8`, `Over 17 ... = 12`, `Over 18 ... = 7`) using neutral grey dots/chips and limiting colour strictly to `4` (blue tint), `6` (green tint), and `W` (red tint), with manual-scroll `"Latest"` recovery and `role="list"` accessibility.
3. **Product-Real Visuals** ([crop-hero-1280.png](unslop-audit/crop-hero-1280.png), `public/jersey.js`, `public/index.html`): Pre-rendered `991x793` AVIF/WebP team helmets (`srcset` + `sizes`) and flat `58x58` inline vector jerseys with deterministic demo numbers / Cricsheet initials. Zero AI-generated blob/hero imagery.
4. **Borderless Outer Shell & AA Accessibility Baseline** (`public/styles.css`, `tests/images.playwright.mjs`): Zero card shadows, zero card borders, `2px` `:focus-visible` outlines, forced-colors fallbacks, and AA contrast (`>= 4.5:1` text, `>= 3:1` control fills).

---

## Phase 1 Audit Table (`Overview` Only)

| ID | Pattern | Where it lives (file & selector) | Screenshot crop | Why it reads as AI-made | Proposed fix | Risk | Touches behaviour? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **U01** | **Sky gradient backdrop & radial loading washes** | `public/styles.css` `.sky`, `.helmet picture`, `.helmet.australia picture` (`#d7e9fa -> #e5f1fc -> #edf5fc -> #fff`, radial white glow & blue/yellow loading radial washes) | [crop-hero-1280.png](unslop-audit/crop-hero-1280.png), [overview-390-2x.png](unslop-audit/overview-390-2x.png) | Soft blue pastel gradient band above an otherwise white match centre creates a landing-hero gradient wash and adds non-neutral blue surface colour outside team gear (`theme-color: #eaf4ff`). | Replace `.sky` gradient wash with flat neutral light surface token (`--surface-hero: #f7f8fa` or `--surface-0`), remove `.helmet picture` blue/yellow radial loading glows, keep subtle neutral under-helmet contact ellipse shadow only. | Low (verify `.helmet` white matte edge blends cleanly against neutral `#ffffff` / `#f7f8fa`). | No |
| **U02** | **Pulsing coral dot on non-live / `"Final"` state + boundary flash** | `public/styles.css` `#status:before` (`#ff684b`, `animation: pulse 2.5s infinite` box-shadow spread), `public/app.js` `.stadium.animate({ filter: 'brightness(1.07)' })` | [crop-hero-1280.png](unslop-audit/crop-hero-1280.png), [state-match-final-1280.png](unslop-audit/state-match-final-1280.png) | `state-match-final-1280.png` shows `#status` = **`Final`** while `#status:before` still pulses coral-red (`statusDotAnim: "pulse"`), contradicting the finished match state; introduces unrequested coral `#ff684b` outside the single-accent rule; boundary screen flash reads as decorative. | Show `#status:before` ONLY when online and live (steady dot or accent dot; static `animation: none` under `Final`, `Offline`, `Connecting`); use a muted dot token for `Final`; remove `.stadium` brightness filter flash on boundaries (keep explicit subtle 6-arc & moment banner). | Low | Visual feedback only (`0` data impact) |
| **U03** | **Excessive heavy dark pills (`13–15` `#3e4756` pills per viewport)** | `public/styles.css` `.actions .icon-only`, `#account`, `.ask-link`, `.filters button`, `.head button`, `.options button`, `.card > a`, `.ask-row`, `.more`, `#strip .replay`; `public/views.js` `.result-pill` | [crop-header-1280.png](unslop-audit/crop-header-1280.png), [crop-side-1280.png](unslop-audit/crop-side-1280.png), [state-match-final-1280.png](unslop-audit/state-match-final-1280.png) | Nearly every chrome action (`Ask`, `Search`, `Bell`, `Sign in`, `Boundaries`, `Wickets`, `Latest first`, `0–5`, `6–10`, `11+`, `View leaderboard`, full-row `Ask`, `Show more`, `Watch replay`, `Match complete`) is stamped as a solid heavy `#3e4756` dark slate pill, overpowering the score, feed, and single blue accent. | Keep existing pill shapes per user's radius lock, but establish quiet visual hierarchy: reserve solid high-contrast `#3e4756` only for genuine interactive primary-tier actions (`0-5`/`6-10`/`11+` choices, `Ask the match` header/CTA), move navigation links (`Scorecard`, `Leaderboard`) & `Match complete` label to clean quiet text/tonal surface tokens (`#eaedf2` with dark ink `#081731` inside `#ffffff`, keeping `>= 3:1` only where Playwright affordance rule expects fill contrast or soft neutral `#64748b`/`#475569`). Note: full-row `.ask-row` stays cleaner with neutral surface + quiet blue CTA text. | Medium (must keep Playwright `>= 3.0:1` control fill contrast test passing for every interactive selector in `tests/images.playwright.mjs`). | No |
| **U04** | **Hero vertical bloat crowds feed & mobile fold** | `public/styles.css` `.stadium` (`min-height: 380–500px`, measured `419px` desktop = 46.6% height, `326px` mobile), `[data-page='0'] #score` (`128.6px`) | [overview-1280-2x.png](unslop-audit/overview-1280-2x.png), [overview-390-2x.png](unslop-audit/overview-390-2x.png) | Desktop `1280x900` shows only `1.5` balls above the fold; mobile `390x844` puts `Predict over 19` at `y=705px` and pushes `"Ball by ball"` (`y=928px`) **completely below the fold**. Giant `128.6px` score dwarfs `29.8px` teams and feed. | Trim hero vertical padding & `min-height` (`~280px` desktop, `~220px` mobile), scale `#score` from `128.6px` -> `72px–80px` desktop / `48px` mobile (`line-height: 1.04`, tabular) and scale down `#chase` (`22px` desktop / `18px` mobile) so `#strip` + at least `3–4` desktop balls & top of mobile `"Ball by ball"` fit comfortably above the fold. | Medium (check helmet alignment & non-overlap Playwright checks at `320`/`390`/`768`/`1280`). | No |
| **U05** | **Cold-load layout shift (`CLS = 0.7921` mobile, `0.0275` desktop)** | `public/index.html`, `public/app.js` `loadScore()`, `public/styles.css` `#strip:empty`, `#content:empty`, `.helmet`, `@font-face` (`font-display: swap`) | [overview-390-2x.png](unslop-audit/overview-390-2x.png), telemetry `clsEntries` (`wrap main-shell`, `scoreline`, `helmet`) | When cold loading without `localStorage` cache, `#strip` starts `0px` tall then expands to `300px` on `390px` once `/api/matches/demo` returns, shifting `#content` and `site-footer` down (`CLS = 0.7921`), far above the `< 0.1` Good threshold. | Reserve stable placeholder height (`min-height`) on `#strip:empty` matching desktop/mobile strip height (`192px` / `284px`) with a quiet skeleton bar matching `.stadium` dimensions, use explicit `font-size` / `size-adjust` metrics matching fallback so font load causes zero height jump. | Medium | Improves initial load stability (`0` data logic change) |
| **U06** | **Type system collapse (`Inter_400/700` static TTFs), faux stroke, negative small-text tracking & 22 sizes** | `public/fonts/` (`Inter_400Regular.ttf`, `Inter_700Bold.ttf`), `public/styles.css` `@font-face` (`400 599` / `600 900`), `html { letter-spacing: -0.021em }`, `#score { -webkit-text-stroke: 0.019em }` | [crop-strip-1280.png](unslop-audit/crop-strip-1280.png), [crop-hero-1280.png](unslop-audit/crop-hero-1280.png) | 1) Declared weights `500`, `600`, `650`, `800` collapse into just `400` and `700`: **striker `D. Rao` (`800`) and non-striker `K. Shah` (`600`) have identical glyph weight**. 2) `-webkit-text-stroke` artificially thickens `#score`. 3) `html` `-0.021em` applies negative tracking (`-0.31px` to `-0.35px`) to small `11.5–15px` labels & parenthetical ball counts `(41)`. 4) **22 distinct computed sizes** on one screen + `670 KB` unsubsetted TTFs. | Reset tracking to `0` (`+0.01em` on small `12–13px` meta), restrict negative tracking (`-0.02em`) strictly to `>= 28px` display score/headings, remove `-webkit-text-stroke`, consolidate onto an **8-step type scale** (`12, 13, 14, 15, 18, 22, 28, 76px`), enforce `font-variant-numeric: tabular-nums` uniformly, and *(pending your font approval)* switch to subsetted WOFF2 weights (`400`, `500`, `600`) so striker vs non-striker weight reads unmistakably. | Medium (font change awaits Phase 2 approval). | No |
| **U07** | **Arbitrary & subpixel spacing off the `4px` grid + uneven sidebar card padding** | `public/styles.css` `--pad: clamp(26px, 3.9vw, 68px)`, `--gap`, `.top` (`h: 65px`, `49.92px` pad), `.strip-meta-line` (`mt: 10px`), `.strip-row` (`gap: 14px 32px`), `.over-summary` (`mt: 14px; mb: 6px`), `.predict.card` (`pt/pb/pl/pr: 30.72px`) vs `.summary` (`20px`) | [crop-feed-predict-1280.png](unslop-audit/crop-feed-predict-1280.png), [crop-side-1280.png](unslop-audit/crop-side-1280.png) | Fluid `vw` & `em` multipliers produce `49.92px`, `28.16px`, `17.53px`, `33.28px`, `46.08px`, `18.29px`, `30.72px` plus off-grid `65px`, `10px`, `14px`, `6px`, `7px`, `34px`, `38px`. `.predict` uses `30.72px` padding while `.summary` right below uses `20px`. | Snap spacing tokens to exact `4px` grid (`4, 8, 12, 16, 20, 24, 32, 48, 64px`): header `64px`, page edge `24px`/`48px`, card padding uniformly `20px` (mobile `16px`), `.strip-row` padding-top `16px`, `.strip-meta-line` `mt: 8px`, `.over-summary` `my: 8px`, section/grid gap `24px` / `32px`. | Low | No |
| **U08** | **Two slightly different blues & mixed secondary-chip shadows** | `public/styles.css` `--blue: #004dde` (`#chase`, `h2 svg`, footer links) vs `--hi: #0454f3` (`nav[aria-current]`, `.filters[aria-pressed="true"]`, `.strike-mark`), `.over-chip.is-current` `box-shadow: 0 2px 7px rgba(...)` + `scale(1.06)`, `backdrop-filter: blur(18px)` | [overview-1280-2x.png](unslop-audit/overview-1280-2x.png), [crop-strip-1280.png](unslop-audit/crop-strip-1280.png) | Two nearly identical primary blues (`#004dde` vs `#0454f3`) split accent hierarchy; current over-chip wears a soft drop shadow + scale pop that visually detaches it from sibling chips. | Consolidate onto ONE exact blue accent (`#004dde` — achieves `6.74:1` on white AND `6.74:1` with white text) for active tabs, accent numerals, and strike icon; remove `box-shadow` & `scale` glow on `.over-chip.is-current` (mark current ball cleanly via crisp weight + inner emphasis without glow/shadow). | Low | No |
| **U09** | **Inconsistent icon stroke widths (`1.8` to `3.4`), mixed sizes (`13–24px`), redundant `h2` icon & duplicate waveform mark** | `public/icons.js`, `public/styles.css` `h2 svg` (`24px`, `stroke-width: 3.4` bars on `Predict over 19`), `.ask-link .wave` (`clip-path`) vs `.ask-row` `ask` SVG (`stroke-width: 2.35`), `.check` (`2.6`), `.bat` (`2.75` + `fill`) | [crop-header-1280.png](unslop-audit/crop-header-1280.png), [crop-side-1280.png](unslop-audit/crop-side-1280.png) | `Predict over 19` carries an oversized `24px` blue `stroke-width: 3.4` icon while `Ball by ball` has none; the exact same `Ask` waveform uses CSS polygon `clip-path` in the header vs `<svg>` in the sidebar; icon strokes jump from `1.8` -> `2.35` -> `2.6` -> `2.75` -> `3.4`. | Normalize all UI icons to `16px` (`18px` for standalone icon buttons) with a single uniform `1.6` stroke width; use the same SVG `ask` icon in header and sidebar (remove `.wave` CSS `clip-path`); drop decorative `h2` icon in `Predict over 19` so headings match cleanly. | Low | No |
| **U10** | **Copy noise: internal repo file paths in footer, hardcoded teams, redundant labels & `Replaying` tag styling** | `public/index.html` `footer.site-footer`, `public/app.js:598`, `public/views.js:814`, `public/views.js:763`, `public/styles.css` `backdrop-filter` / button transitions (`background 0.2s, box-shadow 0.2s`) | [crop-footer-1280.png](unslop-audit/crop-footer-1280.png), [state-match-final-1280.png](unslop-audit/state-match-final-1280.png) | Footer exposes developer path `"pending source confirmation in assets/third-party/jerseys/NOTES.md"` and `"Alternate kit (#349261, unused)"`; `toast` and `ballRow` hardcode `"Australia batting"` / `"India need"` instead of using `m.teams`; `"Match complete"` pill repeats `"Final · Result"`; `app.js`/`styles.css` declare non-token easings (`0.15s`, `0.2s`, `205ms`, `440ms`) outside `cubic-bezier(0.22, 1, 0.36, 1)`. | Keep required `SVG Repo` attribution in clean human copy (`"Jersey vector base via SVG Repo (SVG Repo License)"` — no internal file paths or unused asset notes); derive toast/feed team names from `m.teams`; unify motion to one curve `cubic-bezier(0.22, 1, 0.36, 1)` & `150ms`–`180ms` feedback tokens. | Low (verify `scripts/build.mjs` `"SVG Repo"` check still passes). | No (`0` contract impact) |

---

## Rule Conflicts (Your Hard Rules Win — Overrides Applied)

Per Condition 4, where `unslop` defaults conflict with your chosen constraints, **your rules win**:

1. **Hairlines & Component Borders (`unslop` Pass 2 & Pass 7 vs. User Rule: *Borderless*)**:
   - `unslop` prescribes `1px` hairlines (`text @ 6–10%`) on cards, raised surfaces, inputs, and secondary buttons.
   - **Resolution**: **NOT applied.** All cards, strip rows, chips, header, and pills remain strictly borderless (`border: 0`), retaining only the subtle list separator inside `#feed` rows and `@media (forced-colors: active)` outlines.
2. **Radius System (`unslop` Pass 7 vs. User Rule: *Don't apply radius changes from the skill*)**:
   - `unslop` prescribes switching pills (`999px`) to `8–10px` radius and computing nested inner radii.
   - **Resolution**: **NOT applied.** Keep existing card (`16px`), slot (`12px`), button (`999px` pill), and chip (`50%` circle / `999px` wide/no-ball) radii unchanged; fix visual heaviness purely via surface colour values and button text-vs-tonal hierarchy.
3. **Hero Image Generation & Multi-Color Chrome (`unslop` Pass 2 & Pass 8 vs. User Rules)**:
   - `unslop` recommends bespoke generated hero imagery (`visuals.md`) and green/red semantic accents alongside chrome accents.
   - **Resolution**: **Disabled & Overridden.** Zero AI image generation (`0` MCP/external tools). Keep existing team helmets and SVG jerseys as the sole multi-colour elements, preserve blue/green/red tints strictly on `4`, `6`, `W` chips (plus feed boundary chip equivalents), and use ONE blue accent in UI chrome (no coral `#ff684b` live pulse dot or amber/rainbow banners).
4. **Navigation `"Sign in"` Link vs. Playwright `>= 3:1` Control Contrast (`unslop` Pass 6 vs. Existing Verification Gate)**:
   - `unslop` suggests rendering `Sign in` as an unboxed quiet text link.
   - **Resolution**: Check `tests/images.playwright.mjs` `affordanceSel` includes `#account`: if `#account` stays a button pill with `>= 3:1` tonal surface fill or `#account` gets an explicit quiet underline (`>= 3:1` `borderBottomColor` contrast already supported by `affordanceSel`!), it satisfies BOTH `unslop` quiet nav AND the `3:1` contrast test without adding box borders.
5. **Fixed Batter Slots, Persistent Over Strip & Scoring Rules**:
   - **Untouched.** Zero changes to `deriveSlots`, `getMatch`, `renderOverSegment`, WebSocket replay, API contracts, or Gemini pipeline.

---

## Verification Gaps & UI-vs-Code Contradictions (Condition 6)

1. **`Final` Status Still Pulses Live Coral Dot** ([state-match-final-1280.png](unslop-audit/state-match-final-1280.png), `public/styles.css:506`, `public/app.js:391`): When `demo` ends (`v.s.done === true`), `#status` reads **`Final`** while `#status:before` continues running `animation: pulse 2.5s infinite` in `#ff684b`. Contradicts match completion.
2. **Striker Weight Emphasis Visually Collapses** (`public/fonts/`, `public/styles.css:1-16,3202`): `styles.css` sets striker name weight to `800` and non-striker to `600` (and `#score` to `500`), yet `public/fonts/` provides only `Inter_400Regular.ttf` (`400 599`) and `Inter_700Bold.ttf` (`600 900`). In rendered screenshots ([crop-strip-1280.png](unslop-audit/crop-strip-1280.png)), `D. Rao` and `K. Shah` render with identical glyph weight, leaving only the bat icon to indicate strike.
3. **Hardcoded `"India"` / `"Australia"` in Shared Live Formatting** (`public/app.js:598`, `public/views.js:814`): `toast('New match · Australia batting')` and `ballRow` (`' India need ' + (target - d.total) + ' more.'`) ignore `m.teams`, which would emit wrong team names if rendered for another match such as the 2024 Cricsheet fixture (`India v South Africa`).
4. **Public Overview Footer Exposes Unverified Repo Internals** (`public/index.html:125-134`, `assets/third-party/jerseys/NOTES.md`): The footer prints `"pending source confirmation in assets/third-party/jerseys/NOTES.md"` and `"Alternate kit (#349261, unused)"` to end-users while the SVG Repo jersey template remains **`UNVERIFIED`** in `NOTES.md` (an explicit merge blocker prior to `vercel-free`).
5. **High Cold-Load Mobile Layout Shift (`CLS = 0.7921`)**: Empty initial `#strip` collapses to `0px` before the first `/api/matches/demo` fetch returns, shoving the feed, cards, and footer down across nearly the entire mobile viewport (`0.7921` vs `< 0.1` target).
6. **Pre-existing Release/Device Sign-off Gaps (Outside Overview UI, Recorded Honestly)**:
   - Service worker version cited in [SUBMISSION.md](../SUBMISSION.md) as `krikbuzz-helmets-v6` actually runs as `krikbuzz-jersey-v12` in [`public/sw.js`](../public/sw.js).
   - Physical-phone checks ([`docs/manual-checks.md`](manual-checks.md)), `qa-fan-*` Neon DB cleanup, post-quota Gemini probe (`>= 2026-12-27T08:30Z`), and the 20-line moderation holdout remain open on `vercel-free`.

---

## Phase 2: Design Direction & Token Sheet (~150 Words)

### Direction

- **Product.** A live T20 match centre where cricket fans track every legal delivery, chase equation, over prediction, fan chat, and verified match Q&A through an entire innings.
- **Character.** **Composed, exact, unhurried** — clear enough to check in one second, quiet enough to keep pinned all match.
- **World.** **Daylight scorebook on cool slate paper** — bright matte white canvas, crisp cool-slate surfaces (`#f6f7f9`, `#eceff4`), and high-contrast ink numerals where team jerseys, helmets, and `4`/`6`/`W` markers hold the only saturated colour.
- **Moments.** First, the **inline crease row paired with the persistent horizontal over strip**, letting fans scan batters, bowler figures, and every over side by side without switching tabs; second, the **compact scoreboard hero** framing team helmets neatly beside tabular match totals so live commentary stays visible above the fold.
- **Signature.** The **immutable horizontal over strip** (`Over N [balls] = total`), grounded purely in stored deliveries from ball one across wides, wickets, and over boundaries.

### Proposed Fonts (Awaiting Your Approval — Zero Font Changes Made Yet)

Currently `public/fonts/` ships unsubsetted `Inter_400Regular.ttf` (`334 KB`) + `Inter_700Bold.ttf` (`336 KB`) + unused `DMSans` files (`170 KB`).

- **Recommended Option A (Self-hosted OFL — WOFF2 Upgrade, Zero New Family License Complexity):** Replace unsubsetted `Inter` TTFs with self-hosted **Inter Latin WOFF2** (`400`, `500`, `600`, `700` — ~`95–115 KB` total instead of `670 KB` TTF, preserving `Inter-OFL.txt`) and keep **DM Sans** (`700` WOFF2 ~`20 KB`, preserving `OFL.txt`) strictly for the `krikbuzz` wordmark (`2 families max`, `tabular-nums`, genuine `500`/`600` separation so striker vs. non-striker weight difference is real).
- **Alternative Option B (Self-hosted OFL — Technical Scorebook Pair):** **IBM Plex Sans** (`400`, `500`, `600`) for interface + **IBM Plex Mono** (`400`, `500`) for tabular figures/over numbers (or **Geist** + **Geist Mono**, SIL OFL 1.1; requires downloading new OFL font files and updating `docs/credits.md`).
- **Ask:** Confirm **Option A (subsetted Inter WOFF2 400/500/600/700 + DM Sans brand mark)** or **Option B** before I add or swap any font file.

### Token Sheet (All Values On `4px` Grid, Borderless, Single Accent)

| Category | Token | Proposed Value | Purpose / Notes |
| --- | --- | --- | --- |
| **Neutrals (Light Slate Ramp)** | `--surface-0` | `#ffffff` | Main canvas & hero field (replaces sky-blue wash) |
| | `--surface-1` | `#f5f6f8` | Grouped surface cards (`.predict`, `.summary`, `.over-summary`, `.wicket-card`, footer) |
| | `--surface-2` | `#eceff3` | Neutral ball chips (`0–3`, extras), subtle hover states, inactive tonal steps |
| | `--surface-future` | `#cfd5df` | Future empty legal-ball dots |
| | `--divider-soft` | `#e9edf2` | Hairline list separator inside `#feed` only (cards remain borderless) |
| **Ink Hierarchy (3 Roles)** | `--ink` | `#0f172a` | Primary ink (scores, headings, striker/active figures, `17.85:1` on white) |
| | `--sub` | `#475569` | Secondary ink (commentary, non-striker meta, `7.58:1` on white) |
| | `--muted` | `#556275` | Muted ink (captions, labels, footer: `6.19:1` on white, `5.73:1` on `#f5f6f8`, `5.37:1` on `#eceff3`) |
| **Single Chrome Accent** | `--accent` | `#004dde` | Unified single blue accent (`6.74:1` with white / on white — replaces split `#0454f3`/`#004dde`) |
| | `--accent-hover` | `#003ec0` | Hover state for accent controls |
| **Control Neutral Tones** | `--control-bg` | `#3e4756` | High-contrast neutral pill fill (`9.37:1` white ink; `9.37:1` fill vs `#ffffff`, `8.67:1` vs `#f5f6f8`) for active secondary CTAs (`0–5`/`6–10`/`11+`, `Ask`) |
| | `--control-hover` | `#2d3542` | Hover state for neutral pills |
| | `--control-quiet-bg` | `#556275` / `underline` | Quiet slate secondary fill (`6.19:1` vs `#ffffff` with white ink) or crisp underline for secondary links (`View leaderboard`) to soften pill glare while keeping `>= 3:1` affordance |
| **Match Outcome Tints (`4`/`6`/`W` Only)** | `--chip-four-bg` / `-ink` | `#dbeafe` / `#1e40af` | Boundary `4` chip (`7.15:1`) |
| | `--chip-six-bg` / `-ink` | `#dcfce7` / `#166534` | Boundary `6` chip (`6.49:1`) |
| | `--chip-out-bg` / `-ink` | `#fee2e2` / `#991b1b` | Wicket `W` chip (`6.80:1`) |
| **Spacing (`4px` Grid)** | `--sp-1..9` | `4, 8, 12, 16, 20, 24, 32, 48, 64` px | Header height `64px` (`56px` mobile), page gutter `24px` (`16px` mobile, `48px` wide), card pad `20px` (`16px` mobile), strip-row/feed gap `24px` / `32px` |
| **Type Scale (8 Steps)** | `--ts-meta` | `12px / 16px`, `0.01em` | Footer, tiny counts, `(balls)` / `(overs)` |
| | `--ts-caption` | `13px / 18px`, `0` | Meta strip (`P'ship`, `Last Wkt`), `Over N`, chip numbers |
| | `--ts-body-sm` | `14px / 20px`, `0` | Secondary labels, commentary subcopy, nav links |
| | `--ts-body` | `15px / 22px`, `0` | Player names, feed headlines, primary body copy |
| | `--ts-lead` | `18px / 24px`, `-0.01em` | Chase line (`India need 26 off 15`), slot run figures (`18px–20px`) |
| | `--ts-title` | `22px / 28px`, `-0.02em` | Section titles (`Ball by ball`, `Predict over 19`) |
| | `--ts-teams` | `24px / 30px`, `-0.02em` | Match title (`India v Australia`), `20px` mobile |
| | `--ts-score` | `76px / 80px`, `-0.03em` | Hero score (`52px` mobile), `font-weight: 600`, `tabular-nums`, zero faux text-stroke |
| **Preserved Radii (User Lock)** | `--r-card` / `--r-slot` / `--r-pill` | `16px` / `12px` / `999px` | Preserved unchanged per Condition 4 |
| **Motion** | `--ease` | `cubic-bezier(0.22, 1, 0.36, 1)` | Hover/press/toggle `140ms`, menus/scroll `180ms`, score flash `200ms`, moment banner `1100ms` (0 ms under reduced motion), zero `transition: all` / zero infinite non-live pulse |

---

## Pass Notes

### Pass 1 · Spacing
Snapped `--pad` (`48px` / `16px`), `--gap` (`32px` / `24px`), `--head-h` (`64px` / `56px`), and card/feed/strip/footer rhythm onto `4px` tokens using `round(nearest, clamp(...), 4px)`. Unified `.predict.card` and `.summary` to matching `20px` desktop / `16px` mobile padding while preserving `32px` bowler slot separation. Verified with `tests/presentation.test.mjs`, `tests/images.playwright.mjs`, and `390px`/`1280px` captures (`0` regressions).

### Pass 2 · Color
Replaced the `.sky` blue wash and helmet radial halo with calm `--surface-1` (`#f5f6f8`, zero edge artifacts across `1x`/`2x`/`3x` crops), unified the single accent (`#004dde`), softened neutral pills (`#5d6c80`), removed `.stadium` brightness flash and `.is-current` scale/halo, and converted `.result-pill` and `.predict.small` CTA links to quiet ink/accent text. Gated `#status:before` pulse so `is-final`, `is-between`, `is-replaying`, and `disconnected` render a static dot. Verified `13/13` presentation + Playwright AA/control contrast tests and `390px`/`1280px` (`1x`/`2x`) captures.

### Pass 3 · Icons
Standardized UI icons in `public/icons.js` to uniform `stroke-width="1.6"`, retired the duplicate CSS `clip-path` `.wave` rule in favor of one shared `icon('ask')` SVG across header and Ask views, dropped the redundant decorative `h2` bars icon on `Predict over N`, and collapsed icon dimensions onto three tokens (`14px` micro markers, `16px` actions, `18px` header icon buttons) via zero-specificity `:where(...)`. Verified `13/13` presentation + Playwright checks (`0` regressions) and confirmed `Ask` (`20px`/`18px`) + `Overview` captures.

### Pass 4 · Copy
Removed hardcoded team strings (`ballRow` `'India need'`, `app.js` new-match toast, `#status` title, `ask`/`chat` team labels) so `m.teams` drives every live state including 2024 Cricsheet (`South Africa` kit `#0B6E4F`) and tie/innings-break cases. Cleaned `public/index.html` footer to plain `"Jersey artwork: SVG Repo"`, flagged `UNVERIFIED` `NOTES.md` licence approval as a release blocker in `docs/requirements.md`, and updated stale `krikbuzz-helmets-v6` in `SUBMISSION.md` to `krikbuzz-jersey-v12`. Verified `35/35` match/presentation/deployment/Playwright tests and `npm run build`.

### Pass 5 · Type
Replaced `840 KB` unsubsetted TTFs (including DM Sans) with `87 KB` self-hosted SIL OFL Inter Latin WOFF2 (`400`, `500`, `600`, `700` preloaded above fold, `Inter Fallback` metrics, `server/index.mjs` `.woff2` MIME, `krikbuzz-type-v13` SW cache). Removed `#score` `-webkit-text-stroke` and small-label negative tracking, set `.brand` in Inter `700`, and established genuine weight separation (`700` striker vs `500` non-striker). Verified Devanagari fallback + `37/37` tests + `npm run build`, then removed old TTFs.

### Pass 6 · Layout (Stop Gate For User Review)
Added synchronous parse-time `public/boot.js` (`html[data-page]` pre-paint, CSP-safe), compacted hero `.sky`/`.stadium` padding and `.helmet` scale (`92.16px` desktop `#score`, `58.5px` mobile `#score`, hero height `276.2px` desktop / `280.5px` mobile), reserved exact `[data-page='0'] #strip:empty` (`184px`/`300px`) and `#content:empty` heights (`krikbuzz-layout-v14` SW cache), and added `#meta` helmet-overlap assertions across `320/390/768/1280px`. Throttled cold-load CLS dropped from `0.75–0.81` to **`0.0019`** (`1280x900` Fast/Slow 3G) and **`0.0031`** (`390x844` Fast 3G) / **`0.0337`** (`390x844` Slow 3G `1x`) & **`0.0031`** (`2x`), with before ([`overview-1280-1x.png`](unslop-audit/overview-1280-1x.png), [`overview-390-1x.png`](unslop-audit/overview-390-1x.png)) vs after ([`pass6-1280-1x.png`](unslop-audit/pass6-1280-1x.png), [`pass6-1280-2x.png`](unslop-audit/pass6-1280-2x.png), [`pass6-390-1x.png`](unslop-audit/pass6-390-1x.png), [`pass6-390-2x.png`](unslop-audit/pass6-390-2x.png)) plus `1x`/`2x`/`3x` helmet-edge crops ([`pass6-helmet-1x.png`](unslop-audit/pass6-helmet-1x.png), [`pass6-helmet-2x.png`](unslop-audit/pass6-helmet-2x.png), [`pass6-helmet-3x.png`](unslop-audit/pass6-helmet-3x.png)) verified cleanly.

### Pass 7 · Details
Aligned sticky `.live-side` offset to `calc(var(--head-h) + var(--sp-4))` (`80px`), unified pill hover behavior by removing `.options button` `-2px` vertical jump, aligned `.over-summary` spacing/tabular numerals with `.feed-item`, and replaced remaining hardcoded `#003ec0`/`#475569`/`#b91c1c`/`#0050e9` accents in `.primary:hover` and replay panels with design tokens while preserving borderless rules and radii. Verified `14/14` presentation + Playwright checks and `1280px`/`390px` captures (`0` regressions).

### Pass 8 · Visuals
Confirmed Overview displays exclusively product-real visuals (pre-rendered `991x793` AVIF/WebP team helmets on `--surface-1` `#f5f6f8`, inline `PlayerJersey` vectors with team kits and deterministic/initial lettering, and the live persistent over strip) with zero generated, stock, or decorative filler graphics; nothing needed changing in Overview visuals. Verified `14/14` presentation + Playwright checks (`0` broken `<img>`, clean `1x`/`2x`/`3x` edges).

### Pass 9 · Motion
Unified all UI state transitions/animations under `--ease` (`cubic-bezier(0.22, 1, 0.36, 1)`) at `<= 180 ms` (`140–180 ms` for strike markers, pill hover, route view, `#score` tint highlight, newest chip reveal, modal open, and moment banner pop), removed decorative `.helmet picture` entry rotation, pointer parallax (`--lean`/`--lift`), and loading gradient shimmer (`#content:empty`), never delayed live score updates, and verified `#status:before` pulses strictly while live (`final`, `between`, `replaying`, `disconnected`, and `prefers-reduced-motion` compute `animationName: "none"`, transition `0s`). Verified `14/14` presentation + Playwright tests (`0` regressions).

---

## Phase 4 · Matrix & Fixes Found During Verification

1. **Honest bugs caught and fixed during Phase 4 matrix testing:**
   - `public/app.js` (`setData`): `data.deliveries.at(-1).seq` threw a `TypeError` when `deliveries` was empty (`[]`); fixed to `data.deliveries?.at(-1)?.seq || 0` plus `.is-loaded` class so `#strip:empty` reserves space during load/error and collapses cleanly once an empty room finishes loading.
   - `public/views.js` (`live`, `prediction`): fixed `'No wickets recorded yet.'` shown under empty `All` filter to `'No deliveries recorded yet.'`, and applied `.small` to closed `Predictions closed` cards on Overview so secondary `View leaderboard` stays a quiet accent link across all match states.
   - `public/styles.css` (`@media (max-width: 380px)`): fixed a `4px` horizontal overflow (`right: 324px` at `320px` width) triggered when `forced-colors: active` added `1px ButtonBorder` outlines around `.ask-link`, `.icon-only`, and `#account`.
2. **40-ball & 76-cell matrix results (`320`, `390`, `768`, `1280` at `1x` & `2x`):**
   - `tests/images.playwright.mjs` (`4/4` pass): 40 consecutive live deliveries across `demo` (`1280x900 @ 1x` and `390x844 @ 2x`) and 2024 Cricsheet (`India v South Africa` at `1280x900 @ 1x`) passed with fixed batter slot DOM order (replacing only on wicket), immutable finished over segment coordinates, per-ball `docOverflow <= 0`, header non-overlap, SW offline `/scorecard` reload (`krikbuzz-layout-v14` cache + all 4 `Inter` WOFF2 weights loaded), keyboard navigation (`Tab`, `ArrowLeft`, `End`, `Escape`), forced-colors (`320px` & `1280px`), and reduced-motion replay.
   - Standalone `76`-cell cross-viewport matrix (`mid-innings`, `innings-break`, `chase-finished`, `tie`, `replay-2024`, `wicket`, `wide`, `loading`, `before-first-ball`, `error`, `forced-colors-reduced`, `offline` across `320/390/768/1280 @ 1x/2x`): **`76/76` passed (`0` failures)**; final Overview captures at [`final-1280-1x.png`](unslop-audit/final-1280-1x.png), [`final-1280-2x.png`](unslop-audit/final-1280-2x.png), [`final-390-1x.png`](unslop-audit/final-390-1x.png), [`final-390-2x.png`](unslop-audit/final-390-2x.png).
