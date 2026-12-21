# Phase 2 · Accounts, next-over picks and standings

## Try it

Start the source or Docker stack as described in the [README](../README.md). Watch the scoreboard as a guest. Select **Sign up**, enter a display name, email and password, and select a range for the displayed innings and over. Leave the tab open through that over. Its total and points appear in Recent picks. Open a second browser tab for a second fan. Both tabs should see the same ordering when the over settles.

The browser uses a bearer token held in React memory. Refreshing the page requires signing back in. Closing a tab does not revoke the token. Sign out to invalidate it immediately. A subsequent login recovers the account's picks from the database. These are functional controls on the original score page. The dedicated visual design phase is deferred.

## HTTP and WebSocket contracts

Use JSON request bodies and send the token in the Authorization header as `Bearer <token>`. The only demo match ID is `demo`.

| Request | Body or input | Success |
| --- | --- | --- |
| POST /api/auth/signup | email, password, name | 201 with token and user |
| POST /api/auth/login | email, password | 200 with token and user |
| POST /api/auth/logout | Bearer token | 204, that session revoked |
| GET /api/matches | Public | Each match includes nextPrediction with cycle, innings and over |
| POST /api/matches/:id/predictions | Bearer token and exactly innings, over, bucket | 201 with the accepted pending prediction |
| GET /api/matches/:id/predictions | Bearer token | Own picks for the previous, current and upcoming cycle |
| GET /api/matches/:id/leaderboard | Public | Current cycle, seq, matchId and leaderboard |
| POST /api/matches/:id/simulate | Admin bearer token, empty body | 200 with one server-generated delivery |

A returned user has id, name, email and role. The signup handler always creates a fan. A role sent by the browser has no effect. Calls to simulate cannot set the outcome or sequence number.

Invalid inputs return 400, missing or expired bearer tokens return 401, signed-in fans calling simulate receive 403, unknown matches return 404 and duplicate or late predictions return 409. Per-minute authentication limits are 12 attempts for a normalized email, 120 for the server-observed client address and four concurrent password operations per instance. A rejected attempt returns 429. Behind a reverse proxy, clients may share the same source address unless a trusted proxy configuration is separately deployed. When Redis is unavailable new login and signup requests return 503.

The original `/ws?matchId=demo&since=<seq>` stream contains only ball frames. Append `&leaderboard=1` to receive an initial standings frame and updates after scoring and cycle changes. Standings carry type leaderboard, cycle, throughSeq and leaderboard. They never advance the ball cursor. A recovering client receives the applicable balls first. Hub reconciliation checks every 400 ms. It shares one standings aggregation across eligible viewers on that hub.

## Locking and scoring

Over and innings numbers start at one. Only the soonest unopened over is eligible. While the fifth over is under way, fans can pick the first over of the following innings or match. The browser includes the optional X-Match-Cycle header so a stale form cannot place a pick in a later match. The required three-field JSON works without that header.

An attempted delivery opens the over even if the first ball is a wide or no-ball. Delivery creation and pick insertion write the same MongoDB match document in their own transactions. A concurrent retry reads the new window. A compound unique index independently enforces one pick per fan, cycle, innings and over. The match document is a contention point for a large burst of predictions. Reassess this and bulk settlement under stadium-scale write load.

The sixth legal delivery settles pending picks in the same database transaction as the score and ball record. Runs include extras. Exact buckets receive 10 points. Either adjacent bucket receives 3. The two outer buckets earn zero against each other. A shortened over and unused picks in a completed innings are void. A result reached on ball six still scores the over. Replaying a settlement only updates pending picks.

Rank by total points, then correct picks, then stable user ID. A new cycle starts a fresh board. A match result is visible for one normal tick before the next game. Historical tickets stay in MongoDB.

## Provision an admin

Build the backend and configure MONGODB_URI. In Bash, run the following using a fresh operator email. The password travels through standard input and is never supplied as a command-line argument.

```bash
export ADMIN_EMAIL=official@example.test
read -r -s -p 'New operator password ' ADMIN_PASSWORD
printf '\n'
printf '%s' "$ADMIN_PASSWORD" | pnpm admin:create
unset ADMIN_PASSWORD ADMIN_EMAIL
```

For Compose, replace the pipe destination with `docker compose exec -T -e ADMIN_EMAIL="$ADMIN_EMAIL" api node dist/apps/api/src/auth/provision.js`. The optional ADMIN_NAME defaults to Match official. A duplicate email is rejected. There is no default administrator or web promotion route.

## Authentication choices

Passwords are 8–256 characters, with a fresh 16-byte salt and asynchronous scrypt using N=32768, r=8 and p=3. A session starts with 32 random bytes. The server stores a SHA-256 digest of that opaque token, checks expiration on every request, and loads the current user role from MongoDB. The session lasts 12 hours. Logout removes its record. Use TLS in production and keep the database private.

Implementation references include [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html), [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
