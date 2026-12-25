# Decisions for the Node 24 build

The supplied problem statement takes precedence. The accompanying checklist came from a separate implementation. This checkout keeps the existing two 20-over innings, one public demo, SQLite, monotonically increasing seq and cycle-scoped scores. Changing to five overs would invalidate the bundled simulation, opening score and existing databases. Only demo is served. Other match IDs must fail, so positive two-match isolation remains untested.

The existing seven-day opaque bearer tokens use a stored digest and database expiry so logout can revoke a session immediately. No signing key is required. Public Ask remains available as in this UI and contract. Writes to chat and predictions require a session. Model outages fall back to computed answers or refusals, deterministic commentary and local moderation rules. These choices preserve the guest experience and avoid blocking the scoreboard.
