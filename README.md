# Krikbuzz Live

Phase 2 adds fan accounts, admin-controlled simulation, next-over predictions and live standings to the five-over India vs Australia demo. The backend serves the score, keeps every delivery in MongoDB and streams the same sequence through two WebSocket instances.

[Try Phase 2](docs/phase-2.md) · [Phase 2 results](docs/phase-2-report.md) · [Phase 1 results](docs/phase-1-report.md) · [How reconnect works](docs/websocket-recovery.md) · [Tests](docs/testing.md) · [Deployment](docs/deployment.md)

## Quick start with Docker

Install Docker with Compose v2.24.4+ on a machine that supports MongoDB 7. Unzip the project, open its directory and run the following.

```sh
docker compose up --build -d --wait
curl http://localhost:4000/api/health
```

Open [localhost:3000](http://localhost:3000) to watch the demo. Both API instances share the same database. Stop the stack with `docker compose down`. Keep the named volumes to preserve match history. The default ports are bound to loopback for development.

## Run the source

Use Node 24 and pnpm 11.25.0. The checked-in lockfile covers both workspaces. Local MongoDB must run as a replica set. The database services in Compose provide this automatically.

```sh
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d --wait mongo redis
pnpm build:api
pnpm start
```

In a second terminal, run the following from the project root.

```sh
NEXT_PUBLIC_API_URL=http://localhost:4000 pnpm --dir apps/web dev
```

For simultaneous edits, `pnpm dev` starts the API in watch mode. Use `pnpm build` for both production builds. The API reads the root .env file in development. Next.js receives its public origin from its own environment at build time. When the public URL is empty it uses the page origin.

## Phase boundary

The original read contracts below still work. See [the Phase 2 API](docs/phase-2.md) for signup, login, predictions, standings and admin simulation. Chat, external AI calls, Ask, final page design and offline support are outside this build. The offline scorecard PWA comes before optional wicket push and voice input.

| Request | Response |
| --- | --- |
| `GET /api/health` | `{"status":"ok"}` |
| `GET /api/matches` | `{"matches":[...]}` with demo's latest committed score and seq |
| `GET /api/matches/demo/balls?since=10` | `{"balls":[...]}` containing every event after 10 through the captured boundary |
| `ws://localhost:4000/ws?matchId=demo&since=10` | Ordered JSON events with type ball, integer seq and a complete score |

Missing since means zero. Invalid HTTP sequence inputs return 400, unknown match history returns 404, and an empty result returns an empty balls array. The WebSocket closes with code 1008 if the requested sequence is ahead of the log. A match break or result lasts for one tick.

## Configuration

| Variable | Use |
| --- | --- |
| MONGODB_URI | Required MongoDB replica-set URI. Use a persistent isolated database. |
| REDIS_URL | Required Redis connection for election, presence, budgets and events. |
| PORT | API listener, default 4000 |
| WEB_ORIGINS | Comma-separated browser origins including scheme and port |
| NEXT_PUBLIC_API_URL | Public API origin only. This value is visible in client code. |
| SEED | Optional deterministic integer, default 2026. Keep it identical on both instances. |
| AI_PROVIDER, AI_MODEL | Future adapter identity. No provider requests ship in Phase 2. |
| AI_RPM, AI_RPD, AI_TPM, AI_TPD | Request and token ceilings per minute and day |
| AI_SHARES | Integer percentages for moderation, Ask, commentary and summary in that order |
| AI_BATCH_SIZE, AI_TIMEOUT_MS | Maximum active delivery window and provider timeout |
| DOMAIN | DNS name for the production TLS proxy |

The source archive includes a Git bundle. To restore local commit history, run `git clone --branch phase-2 history.bundle ../krikbuzz-history` from this directory. No remote or credentials are included.

Read [architecture](docs/architecture.md), [database](docs/database.md), [cricket rules](docs/cricket-engine.md) and [the LLM budget](docs/ai-quota.md) before extending the app.
