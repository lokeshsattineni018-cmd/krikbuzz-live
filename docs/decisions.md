# Decisions for the Node 24 build

The supplied problem statement takes precedence. The accompanying checklist came from a separate implementation. This checkout keeps the existing two 20-over innings, one public demo, SQLite, monotonically increasing seq and cycle-scoped scores. Changing to five overs would invalidate the bundled simulation, opening score and existing databases. Only demo is served. Other match IDs must fail, so positive two-match isolation remains untested.

The existing seven-day opaque bearer tokens use a stored digest and database expiry so logout can revoke a session immediately. No signing key is required. Public Ask remains available as in this UI and contract. Writes to chat and predictions require a session. Model outages fall back to computed answers or refusals, deterministic commentary and local moderation rules. These choices preserve the guest experience and avoid blocking the scoreboard.

## Predictions

The target is the next one-based over in this cycle. A first wide or no-ball locks it. Short overs remain pending until six legal deliveries, or until the innings ends. A full over scores even when the sixth legal ball ends the innings. Count all extras. If a chase or dismissal ends an innings early, unfinished overs and never-started overs in that innings become void. Never grant a miss, completed pick, exact hit or points for a void. A pick for the opening over of the chase survives the break. No pick crosses the match boundary.

The prediction API derives pending, scored or void from the persisted sequence, innings-end flag, cycle and nullable points. Voids remain auditable without changing the database schema. A cycle starts with a fresh board and rejects a stale supplied cycle. The optional cycle field lets the browser detect replayed submissions.
