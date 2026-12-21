# Storage

A MongoDB replica set is required. Local development uses a single voting member for transactions. That provides no protection from failure of its disk. Use backups and a replicated deployment when durability across host loss matters.

## matches

One document per public match ID. A unique matchId index protects the initial upsert. The fields seq and nextAt gate writes. The embedded score contains the match cycle, both teams, current innings, player figures, target, over notation, legal count, required rate, current rate, result and timestamps. Player names are fictional. The public score id is always demo.

## balls

Each document carries its matchId, cycle, seq, innings, over, attempted legal position, batter, bowler, outcome, runs, extras, legality, wicket, pre-write timestamp and resulting score. Each delivery has a pending commentary status. The model worker and storage of its final line are deferred to the AI integration phase. Mongoose maps fixed top-level fields. The shared State type and reducer define the embedded snapshot, stored as Mixed.

The unique index on (matchId, seq) supports ordered replay. The second index on (matchId, cycle, innings, over, seq) supports later settlement and statistics. A match update and delivery insert share the same session. Only the committed delivery is published. A failed transaction does not leave a reserved number behind.

The append-only log has no TTL. At the target rate, plan for 34,560 documents per day plus indexes and oplog. Inspect storage growth on the target hardware. Never delete records still needed for the required since contract.

## Later collections

Users will have a normalized unique email, password hash, display name and server-controlled role. Predictions will be unique by matchId, cycle, innings, over and userId, with settlement tied to the final legal delivery. Chat will reference a user and match and keep only approved messages ordered by time. These collections and their endpoints are intentionally outside Phase 1.
