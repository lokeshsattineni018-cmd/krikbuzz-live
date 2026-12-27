# Krikbuzz Live Architecture

This document describes the production, evaluator, and self-hosted architecture of **Krikbuzz Live** as implemented in the `ui-navbar` release candidate.

> Authoritative specification: [docs/problem.md](docs/problem.md)

---

## 1. System Overview

Krikbuzz Live is a dual-runtime, zero-framework-bundler Node.js 24 web application sharing a single deterministic cricket scoring engine ([public/score.mjs](public/score.mjs)), HTTP/WebSocket contract ([server/index.mjs](server/index.mjs), [server/hub.mjs](server/hub.mjs)), and AI grounding pipeline ([server/ai.mjs](server/ai.mjs), [server/gemini.mjs](server/gemini.mjs)) across two deployment modes:

1. **Hosted Serverless Cloud Mode (Vercel + Neon PostgreSQL — Evaluator & Production):**
   - Entrypoint: [api/server.js](api/server.js) wraps [cloud/server.mjs](cloud/server.mjs), [cloud/match.mjs](cloud/match.mjs), and [cloud/postgres.mjs](cloud/postgres.mjs).
   - Serves static assets from `public/` (`vercel.json` `outputDirectory`) and routes `/api/*` and `/ws` to a single Fluid-enabled Node 24 serverless function (`maxDuration: 300`).
   - Reconstructs delivery history deterministically from immutable clock segments stored in Neon PostgreSQL (`kb_demo_v1` JSONB state) and executes external Gemini HTTP calls **outside** database row locks.
2. **Self-Hosted Continuous Node Mode (Local Dev / Docker Compose + SQLite WAL + Optional Redis + Qwen3 0.6B):**
   - Entrypoint: [server/index.mjs](server/index.mjs) runs a persistent HTTP + `ws` server with continuous tick scheduling ([server/engine.mjs](server/engine.mjs)), SQLite WAL persistence ([server/store.mjs](server/store.mjs)), optional Redis pub/sub multi-hub fan-out ([deploy/compose.yaml](deploy/compose.yaml)), and an isolated local Qwen3 0.6B child worker ([server/model.mjs](server/model.mjs)).

```mermaid
flowchart TB
    Browser["Browser PWA<br/>(public/index.html, app.js, views.js, sw.js)"]
    CDN["Vercel Static CDN<br/>(public/, Inter WOFF2, AVIF/WebP helmets, SVG jerseys)"]
    API["Vercel Node 24 Function<br/>(api/server.js → cloud/server.mjs)"]
    WS["WebSocket Hub<br/>(server/hub.mjs, 270–288s staggered 1012 renewal)"]
    Match["Match & AI Adapter<br/>(cloud/match.mjs → in-memory :memory: SQLite projection)"]
    PG[("Neon PostgreSQL<br/>(kb_demo_v1 JSONB + kb_demo_v1_claims)<br/>normalizePostgresUrl -> verify-full")]
    Gemini["Google Gemini REST API<br/>(gemini-3.5-flash-lite, locked-free TXN 1 -> fetch -> TXN 2)"]
    Push["Web Push VAPID Endpoints<br/>(FCM / Mozilla / WNS, wicket alerts)"]

    Browser -->|"Static HTML/JS/CSS/Fonts"| CDN
    Browser -->|"HTTPS REST /api/*"| API
    Browser -->|"WSS /ws?matchId=demo&since=seq"| WS
    WS --> API
    API -->|"TXN 1 / TXN 2 (short FOR UPDATE lock)"| PG
    API -->|"Read snapshots / Wait polling"| PG
    API --> Match
    API -->|"External HTTP / Wait (0 DB locks held)"| Gemini
    API -->|"Claim-deduplicated wicket push"| Push
```

---

## 2. Frontend Architecture

All client code lives in `public/` as native browser ES modules with zero transpilation or bundler overhead:

- **App Shell & Routing ([public/index.html](public/index.html), [public/boot.js](public/boot.js), [public/app.js](public/app.js)):** Single-page shell with History API navigation across 6 views (`/live`, `/scorecard`, `/predict`, `/leaderboard`, `/chat`, `/ask`), desktop header + mobile bottom navigation bar, WebSocket auto-reconnect with exponential backoff (`400 ms` to `6.5 s` + jitter) tracking strictly `type === "ball"` sequences, secondary snapshot sync after reconnect, and `localStorage` (`kb-score-v1`) storage limited strictly to public match data (no tokens, emails, picks, or chat).
- **View Layer ([public/views.js](public/views.js)):**
  - **Overview Hero:** Lightweight icy-blue banner preserving high-density `AVIF`/`WebP` `<picture srcset>` helmets, tabular live score (`runs/wickets`, `overs`, `need X off Y`, Target/CRR/RRR), and optional restrained pointer parallax (disabled under `prefers-reduced-motion`).
  - **Compact Player Strip & Fixed Batter Slots:** `deriveSlots()` computes left/right batter slots deterministically from the recorded delivery log (`batter`, `nonStriker`, `wicket`) up to the active cursor. On strike rotation or reconnect, slots never swap DOM order; only the active strike marker moves (`<= 150 ms`). Bowler figures update strictly from recorded deliveries.
  - **Persistent Over Strip:** Displays overs sequentially with settled totals, 6 legal delivery slots, inline `Wd`/`Nb` badges without layout height shift, manual scroll latch + `Latest` jump pill, and color + label AA indicators (`4`, `6`, `W`, extras).
  - **Animated Delivery Replay Panel:** Top-down oval field SVG mapping recorded `shot` labels to sectors with ball arc/boundary animation (`<= 1.5 s`), scrubber, speed toggles (`0.5x`, `1x`, `2x`), keyboard shortcuts, and explicit disclosure: `"Animated replay, not tracking data"`. Does not mutate live WebSocket cursor state.
- **First-Party Player Jerseys ([public/jersey.js](public/jersey.js)):** `stripJersey()` (compact strip/scorecard) and `<PlayerJersey>` (Player Sheet modal) render bespoke first-party vector silhouettes in-repo (`viewBox="0 0 58 58"`), assigning deterministic FNV-1a squad numbers for fictional `demo` players (`src/match.json`) and initials-only badges for real Cricsheet replay fixtures (`tests/fixtures/1415755.json`). Unused legacy SVG Repo reference copies in `assets/third-party/jerseys/` are excluded from production bundles.
- **Design & Accessibility ([public/styles.css](public/styles.css)):** Self-hosted Latin subset Inter WOFF2 (`400`, `500`, `600`, `700`), borderless low-colour tonal surfaces, single blue accent, explicit `:focus-visible` outlines, `@media (forced-colors: active)` fallbacks, AA contrast, and clean fallback for Devanagari/Hinglish text.

---

## 3. Shared Match & Scoring Engine

[public/score.mjs](public/score.mjs) runs identically in both the browser and Node.js backend, ensuring zero scoreboard divergence:

- **Legal deliveries only increment overs:** Wides and no-balls add runs (`extras.wides`, `extras.noballs`) and penalty extras without incrementing legal ball count (`overs` formatted as `Math.floor(balls / 6) + '.' + (balls % 6)`).
- **Chasing & rates:** Computes `CRR` (`runs * 6 / legalBalls`), target (`innings1.runs + 1`), remaining chase runs/balls, `RRR`, partnership runs/balls (`since last wicket`), fall of wickets, batter strike rates, and bowler figures (`O-M-R-W`, `econ`).
- **Tied / completed match states:** Handles chases won by wickets, defenses won by runs, Super-Over-less ties, innings breaks, and between-match countdown timers derived from server time.

---

## 4. Backend & Data Model Architecture

### 4.1 SQLite Core Schema ([server/store.mjs](server/store.mjs))

Both local SQLite (`data/krikbuzz.sqlite`) and serverless `cloud/match.mjs` (`:memory:` SQLite projected from PostgreSQL state) share the exact relational schema and constraint logic:

| Table | Purpose & Key Columns |
|---|---|
| `meta` | Key/value state (`cycle`, `next_seq`, `last_tick`, `push_pub`, `push_priv`) |
| `balls` | `seq INTEGER PRIMARY KEY, cycle, innings, over_no, ball_no, legal, record JSON` |
| `users` | `id INTEGER PRIMARY KEY, email UNIQUE, password, name, role ('fan'\|'admin'), bot` |
| `sessions` | `token TEXT PRIMARY KEY` (SHA-256 hash), `user, expires` |
| `picks` | `cycle, innings, over_no, user, bucket, runs, points, ts, PRIMARY KEY(cycle, innings, over_no, user)` |
| `chat` | `id INTEGER PRIMARY KEY, cycle, user, text, ts, seq` |
| `votes` | `cycle, user, team, PRIMARY KEY(cycle, user)` |
| `likes` | `message, user, PRIMARY KEY(message, user)` |
| `summaries` | `cycle, innings, detail JSON, PRIMARY KEY(cycle, innings)` |
| `qwen_lines` | `id TEXT PRIMARY KEY, line` (local Qwen delivery phrase cache) |
| `subscriptions` | `endpoint TEXT PRIMARY KEY, user, sub JSON` (Web Push registrations) |
| `limits` | `actor, bucket, ts` (sliding window rate-limit ledger) |
| `gemini_cache` | `id TEXT PRIMARY KEY, result JSON, expires` (30-day SHA-256 key cache) |
| `gemini_requests` | `ts, units, kind` (rolling 1-minute / 24-hour quota counter) |
| `gemini_leases` | `id TEXT PRIMARY KEY, owner, expires` (cross-request in-flight coalescing lock) |
| `gemini_pause` | `id PRIMARY KEY (1), until_ms, reason` (cooldown circuit breaker) |
| `ai_events` | Last `25` sanitized AI latency/cache/outcome records (`feature, seq, cache, model, elapsed_ms, outcome, used`) |

### 4.2 Cloud PostgreSQL Persistence ([cloud/postgres.mjs](cloud/postgres.mjs))

In serverless production, Neon PostgreSQL stores:
- **`kb_demo_v1`:** Single coordinated room snapshot `{ revision INTEGER, state JSONB, updated_at }` containing immutable `balls` (`245` compiled template rows), append-only clock `segments`, VAPID keys, `tables` (serialized rows of the relational tables above), `events` (last 128 pub/sub events), and `nextEvent`.
- **`kb_demo_v1_claims`:** `seq INTEGER PRIMARY KEY` table providing atomic distributed deduplication so concurrent serverless instances send at most one Web Push alert per wicket sequence.
- **URL TLS Normalization:** `normalizePostgresUrl()` upgrades weak `sslmode` aliases (`prefer`, `require`, `verify-ca`) to `verify-full` cleanly at connect time.

### 4.3 Hosted Clock Projection ([cloud/match.mjs](cloud/match.mjs))

Because Vercel Functions do not run a background `setInterval` between requests, `timeline(state, now)` computes the exact current head sequence `end = last.seq + Math.max(0, Math.floor((now - last.ts) / stepOf(last)))` using PostgreSQL `clock_timestamp()` (`now`).
- Historical timestamps never drift: changing `BALL_MS` (`ballInterval` clamped `[1000, 2750]`) calls `retune()` which anchors a new `{ seq, ts, interval }` segment without rewriting earlier timestamps.
- Admin ticks (`POST /api/matches/demo/simulate`) append a new clock segment at `++end`.

---

## 5. REST & WebSocket API Contracts

All POST endpoints enforce JSON bodies (`<= 8,192` bytes, `application/json`), reject NUL / unpaired UTF-16 surrogates, check `validOrigin`, and execute sliding-window rate limits (`db.limit`).

| Endpoint | Method | Auth | Contract Summary |
|---|---|---|---|
| `/api/health` | `GET` | Public | `{"status":"ok"}` |
| `/api/auth/signup` | `POST` | Public | `{email, password(8+), name}` -> `{token, user}` (role hardcoded `fan`; sets `HttpOnly` `kb` cookie) |
| `/api/auth/login` | `POST` | Public | `{email, password}` -> `{token, user}` (scrypt timing-safe check) |
| `/api/auth/me` | `GET` | Public | `{user}` or `{user: null}` |
| `/api/auth/logout` | `POST` | Session | Revokes token hash in `sessions` and clears cookie |
| `/api/admin/ai` | `GET` | Admin | Diagnostics, Gemini quota usage/cooldown (`no keys/prompts/PII`), commentary provenance breakdown, last 25 `ai_events` |
| `/api/matches` | `GET` | Public | `{matches: [{id: "demo", teams, status, overs, cycle, seq, innings, over, score, target, rrr, chase}]}` |
| `/api/matches/demo` | `GET` | Public | Full snapshot (`teams, deliveries, chat, votes, leaderboard, predictions, summaries, model, pushKey`) |
| `/api/matches/demo/balls` | `GET` | Public | `?since=<seq>` -> streamed `{balls: [...]}` strictly `> since` in ascending `seq` (128-row pages) |
| `/api/matches/demo/predictions` | `GET/POST` | Fan/Admin | `POST {innings, over, bucket}` (`0-5`/`6-10`/`11+`); open overs only, locks on ball 1, 1 pick/over/fan (`409` duplicate/locked) |
| `/api/matches/demo/leaderboard` | `GET` | Public | Ranked `[{userId, name, points, exact, adjacent}]` + caller `myRank` |
| `/api/matches/demo/chat` | `GET/POST` | Read: Public / Write: Fan | Last 80 messages in cycle; `POST {text(1..240)}` limited `5 / 10s` (`429`), moderated (`422`) |
| `/api/matches/demo/like` | `POST` | Fan/Admin | `{id}` toggles message heart (`30 / 10s`) |
| `/api/matches/demo/poll` | `POST` | Fan/Admin | `{team: 0\|1}` records fan poll vote & publishes counts (`10 / 10s`) |
| `/api/matches/demo/ask` | `POST` | Public | `{question, seq?, cycle?}` (`18 / 60s`) -> `{answer, source, provider, seq, overs}` |
| `/api/matches/demo/summaries` | `GET` | Public | Cached 3-highlight innings summaries (`cachedOnly: true` on GET; zero runtime Gemini calls) |
| `/api/matches/demo/push` | `POST` | Fan/Admin | Registers/removes VAPID push subscription (validated HTTPS endpoint: FCM/Mozilla/Windows/Apple/push) |
| `/api/matches/demo/simulate` | `POST` | Admin | `{}` -> advances 1 delivery (`+1 seq`); `401` anon, `403` fan, `400` non-empty body |
| `/ws` | `WS` | Public | `?matchId=demo&since=<seq>` replays missing `type: "ball"` frames in 128-row pages before live fan-out |

### 5.1 WebSocket Replay & Hobby Duration Renewal

1. On upgrade (`server/hub.mjs`), socket enters `replaying = true`. Live ticks ignore sockets still replaying.
2. `replay()` loops pages of `128` deliveries (`history(since, 128)`), yielding to the event loop between full pages so slow consumers never stall concurrent clients.
3. Once caught up to `tail`, clearing `replaying = false` and transitioning to live fan-out occur synchronously without awaiting I/O, guaranteeing zero gap or duplicate between backlog tail and live stream.
4. On Vercel Hobby (`maxDuration: 300`), `cloud/server.mjs` schedules each socket a randomized lifetime (`270,000 + Math.random() * 18,000 ms`). When the timer expires and a live ball completes, the server sends WebSocket close code `1012` (`"Reconnect using your last sequence"`), triggering seamless reconnect from `?since=LAST`.

---

## 6. AI Architecture & Lock-Free Execution

### 6.1 Grounding & Hallucination Prevention

- **Zero free-form numeric generation:** LLMs never compute runs, wickets, overs, averages, strike rates, or chase math. All arithmetic happens deterministically in [public/score.mjs](public/score.mjs) and [server/ai.mjs](server/ai.mjs) (`facts()`, `offline()`).
- **Schema-constrained enum outputs ([server/gemini.mjs](server/gemini.mjs)):** Every outbound Gemini request uses `responseMimeType: "application/json"` with `responseJsonSchema` `enum` arrays listing the exact pre-computed sentences/labels allowed (`validate()` checks key cardinality, type, and exact enum membership on every cache read and HTTP reply).
- **Commentary Batching:** `src/match.json`'s `245` deliveries fold into `14` unique `{ bat, extras, shot, dismissal }` outcome templates. `callsForDemo` batches all `14` fields into **one** Gemini request returning `2` permitted variations per outcome with `{batter}` and `{bowler}` placeholders substituted locally. Once seeded via `scripts/cloud-admin.mjs commentary`, all `245` balls carry `source: "model", provider: "gemini", commentaryPath: "precomputed"` with **0 runtime Gemini calls** during live ticks or GET reads.
- **Ask the Match:** Rejects unsupported topics (`weather`, `pitch`, `toss`, `umpires`, `betting`, future predictions, fabricated stat prompts) upfront via closed refusal rules (`"I can’t answer that from the recorded deliveries."`). Recognizes direct statistical patterns (`score`, `top scorer`, `most wickets`, `batter stats`, `bowler figures`, `over X`, `first/last N overs/balls`, `partnership`, `what if a six is hit`) via `facts()`/`offline()`; unfamiliar phrasing runs constrained intent classification ([server/interpret.mjs](server/interpret.mjs)) restricted to supported metric keys + `unsupported`.
- **Two-Stage Chat Moderation:**
  1. `blocked(text)` normalizes NFKC, diacritics, zero-width chars, exclamation trails, leetspeak (`0/1/3/4/5/7/@/$/!`), and repeated letters, catching explicit abuse, English/Hinglish/Devanagari profanity, familial curses, dehumanization, directed injury wishes, and betting spam synchronously at **0 Gemini cost** -> HTTP `422`.
  2. Ambiguous clean/borderline text checks `gemini_cache` (30-day SHA-256 key) and, on miss, calls Gemini `moderation` (`safe` / `toxic`) or local `Qwen3 0.6B` in Node mode. If Gemini fails/pauses (`429`/`503`/timeout), a conservative targeted-attack fallback regex still rejects direct personal attacks while allowing cricket banter. Rejected chat is **never** inserted into `chat` or broadcast over WebSocket.

### 6.2 Gemini Two-Phase Execution Outside PostgreSQL Locks

```mermaid
sequenceDiagram
    participant C as Client POST (/ask or /chat)
    participant H as cloud/server.mjs
    participant PG as Neon PostgreSQL (FOR UPDATE)
    participant G as Gemini HTTP API

    C->>H: POST /api/matches/demo/ask or /chat
    H->>PG: TXN 1 (repo.write): validate, db.limit, pin seq, claim gemini_leases & gemini_requests
    alt Fast-path / cache hit / 422 rule block / 429 limit
        PG-->>H: Immediate result or HTTP 4xx
        H-->>C: Single-transaction JSON response
    else Cache miss (owned lease) or waitOnly (peer holds lease)
        PG-->>H: Commit TXN 1 & RELEASE FOR UPDATE lock immediately (~1-2 ms)
        Note over PG: Concurrent /predictions, /signup, /chat proceed unblocked!
        alt waitOnly == false
            H->>G: External callGeminiApi() (up to 4,500 ms, 0 DB locks held)
            G-->>H: JSON response / HTTP error / timeout
        else waitOnly == true
            loop Every 80 ms up to timeout
                H->>PG: Non-blocking repo.read() check gemini_cache / gemini_leases
            end
        end
        H->>PG: TXN 2 (repo.write): settleGemini() (delete lease, cache/pause, ai_events) + skipLimits -> response
        PG-->>H: Commit TXN 2 (~1-2 ms)
        H-->>C: Final grounded JSON response / 422 / fallback
    end
```

### 6.3 Quota Management & Fallback Hierarchy

- Enforced per-DB rolling counters (`gemini_requests` pruned after `24 h`): `GEMINI_RPM=3`, `GEMINI_RPD=15`, `GEMINI_INPUT_TPM=12000`, `GEMINI_TIMEOUT_MS=4500`.
- Background generation (`commentary`, `summary`) sets `reserve = 1` so interactive `/ask` and `/chat` retain at least one minute/day quota slot.
- `429` parses `Retry-After` and Google `retryDelay` / daily quota violation details to set `gemini_pause` cooldown; `5xx`/timeout/invalid reply pauses for `60 s` (`4xx` for `5 min`). Cache hits remain served cleanly even during backoff cooldowns.
- Fallback order: **Gemini validated cache/live** -> **Local Qwen3 0.6B (`server` Node mode only)** -> **Deterministic `scorebook` / local filter**.

---

## 7. Self-Hosted Redis & Qwen Architecture

For continuous multi-instance deployments ([deploy/compose.yaml](deploy/compose.yaml), [compose.yaml](compose.yaml)):
- Twin Node 24 containers share persistent SQLite WAL storage and communicate over Redis Pub/Sub (`krikbuzz:demo`), with a `350 ms` SQLite poll safety net if Redis notifications drop.
- Caddy reverse-proxies HTTPS/WSS (`deploy/Caddyfile`) without a `300 s` cutoff.
- `server/model.mjs` spawns `node-llama-cpp` (`Qwen3-0.6B-Q4_K_M.gguf`) with environment sanitization (deleting `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `REDIS_URL`, `ADMIN_PASSWORD` from the child env) and priority queueing (`high` Ask/moderation preempts background commentary backfill). Both `node-llama-cpp` and `tripilot-model-qwen` are excluded from the Vercel cloud build via [scripts/install-cloud.mjs](scripts/install-cloud.mjs).

---

## 8. Offline PWA, Voice & Push Notifications

- **Service Worker ([public/sw.js](public/sw.js)):** Caches app shell, Inter WOFF2 fonts, assets, and `/score.mjs` under `krikbuzz-layout-v26`; network-first/pass-through for `/api/*` and `/ws` (private endpoints never cached).
- **Offline Scorecard:** Browser reads `kb-score-v1` when offline and renders a visible `"Offline"` banner while disabling write actions until reconnect.
- **Voice Ask:** Uses browser `SpeechRecognition` / `webkitSpeechRecognition` and `speechSynthesis`, handling `not-allowed`, `no-speech`, and `aborted` states gracefully back to typed Ask.
- **Wicket Web Push:** Client subscribes via browser Push API + server VAPID public key (`POST /api/matches/demo/push`); server deduplicates notifications per wicket sequence via `kb_demo_v1_claims`, skips wickets older than `30 s`, and automatically prunes stale `404`/`410` push endpoints.

---

## 9. Known Limitations & Engineering Decisions

1. **Vercel Hobby `300 s` WebSocket ceiling:** Any non-reconnecting socket open past `270–288 s` receives close code `1012` and must reconnect with `?since=LAST`. Always-on long-running Node + Caddy ([deploy/compose.yaml](deploy/compose.yaml)) eliminates this cap.
2. **Free-tier Gemini `15 RPD / 3 RPM` ceiling:** Protects API quota at zero billing, while relying on outcome-batched precomputed commentary (`1` request for all `245` balls), per-innings cached summaries (`1–2` requests), 30-day prompt hashing (`gemini_cache`), and deterministic fallbacks when quota is exhausted.
3. **Serverless vs Continuous Simulator:** Serverless mode reconstructs deliveries mathematically on read using PostgreSQL `clock_timestamp()`, storing only compact clock segments instead of appending `43,200` DB rows/day during idle periods.
4. **JSONB Snapshot Serialization:** Single-room `kb_demo_v1` JSONB simplifies transactional consistency and schema parity between SQLite and PostgreSQL at moderate traffic, while cleanly decoupling slow external Gemini I/O outside `FOR UPDATE`.

---

## 10. Scaling Strategy for 100,000 Concurrent Fans

At `BALL_MS=2000` with ~`500 B` JSON delivery frames:
- **Egress bandwidth:** `100,000 × 500 B = 50 MB/delivery` (`25 MB/s` = `200 Mbit/s` average, spiking `> 400 Mbit/s` inside a `1 s` fan-out SLA before TLS/WS framing overhead).
- **Socket state memory:** `~3.05 GiB` RAM at `32 KiB` per open connection.
- **Reconnect burst:** `100,000` clients catching up `128` missed balls trigger `12.8M` delivery reads.

**Exact first bottlenecks:**
1. **Hosted Vercel + Neon Serverless (`cloud/`):** Single-row `kb_demo_v1` `FOR UPDATE` serialization on high-frequency `POST /chat` and `POST /predictions` writes, plus Vercel Hobby concurrent invocation limits and `~350 handshakes/s` from staggered `270–288 s` `1012` renewals saturate before egress bandwidth. (Moving Gemini HTTP calls outside `repo.write` removes AI latency from the write lock, leaving transactional picks/chat as the remaining write contention point.)
2. **Single Node/SQLite Hub (`server/`):** Network interface egress (`200–400+ Mbit/s`), single-process WebSocket JSON serialization loop, and single-writer SQLite throughput saturate first.

**Scale-out blueprint:**
- **Gateway tier:** Terminate WSS horizontally across stateless regional edge hubs (Nginx/Envoy/Bun/Node cluster) backed by sharded Redis Cluster / Kafka fan-out per `matchId`.
- **Immutable edge cache:** Cache `GET /api/matches/:id/balls?since=` in fixed 128-ball pages at the CDN edge (`Cache-Control: public, max-age=31536000, immutable` once page tail is finalized).
- **Partitioned writes:** Split `kb_demo_v1` JSONB into native PostgreSQL append-only/partitioned tables (`picks`, `chat`, `balls`) keyed by `(match_id, cycle, over)` with Read Replicas / Redis sorted-set leaderboards returning top-N + single-user `myRank`.
- **Isolated workers:** Move batch AI inference, Web Push fan-out, and over settlement into asynchronous queue workers.
