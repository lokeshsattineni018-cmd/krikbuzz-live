# Credits & Attribution

Every third-party library, font, dataset, and visual asset shipped by Krikbuzz Live is listed below. The production build script (`scripts/build.mjs`) verifies that every shipped runtime dependency and public asset group has a matching entry here.

## Player Jerseys & Visual Assets

- **Inline Player Jerseys (`public/jersey.js`)**: Both `stripJersey` (live strip & scorecard) and `<PlayerJersey>` (Player Sheet modal) now render **first-party vector silhouettes authored directly in this repository** (`commit 7052311` contour geometry paired with team colours, gradient sheen, shadow, deterministic squad numbers for demo players, and initials only for Cricsheet real players).
- **Unshipped Legacy SVG Repo Copies (`assets/third-party/jerseys/`)**: Kept solely as inactive archive files on disk and excluded from `dist/` and runtime bundles via `scripts/build.mjs`; exact source URL/author provenance remains marked `UNVERIFIED` in `assets/third-party/jerseys/NOTES.md`.
- **Inter** (`public/fonts/inter-latin-400-normal.woff2`, `public/fonts/inter-latin-500-normal.woff2`, `public/fonts/inter-latin-600-normal.woff2`, `public/fonts/inter-latin-700-normal.woff2`) — Copyright 2020 The Inter Project Authors (`https://github.com/rsms/inter`), SIL Open Font License 1.1 (`public/fonts/Inter-OFL.txt`).
- **Team Helmets, Brand Icons & UI Artwork** (`public/assets/helmet-india-*.{avif,webp}`, `public/assets/helmet-aus-*.{avif,webp}`, `public/assets/helmets.webp`, `public/assets/gear.webp`, `public/assets/k192.png`, `public/assets/k512.png`, `public/k.svg`, `public/icons.js`) — First-party artwork and bespoke vector icons created for Krikbuzz Live.

## Match Data

- **Demo Match Fixture (`src/match.json`)**: Fictional `India v Australia` (`demo`) commentary and delivery log created for Krikbuzz Live.
- **Recorded Regression Fixture (`tests/fixtures/1415755.json`)**: Contains information from [Cricsheet](https://cricsheet.org/) (2024 Men's T20 World Cup Final ball-by-ball dataset), made available under the [Open Data Commons Attribution License 1.0 (ODC-By 1.0)](https://opendatacommons.org/licenses/by/1-0/). Used solely as an automated regression test fixture (`tests/real-match.test.mjs`, separate from the synthetic fictional public demo); real-match replay players render initials only (`never an invented number`).

## Runtime Dependencies

- `ws` — WebSocket server and client library (MIT License).
- `web-push` — Web Push VAPID notification delivery library (MIT License).
- `redis` — Redis pub/sub client for multi-hub fan-out (MIT License).
- `pg` (`cloud/package.json`) — PostgreSQL client for serverless Neon storage (MIT License).
- `node-llama-cpp` — Local GGUF model inference bindings for optional Qwen runtime (MIT License).
- `tripilot-model-qwen` — Optional local Qwen model weight resolver package (MIT License).

## Design Review Tooling (Not Shipped)

- unslop skill by Damir Sokolovsky (@heydamir), CC BY 4.0, https://github.com/heydamir/unslop, commit 7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd, used as a design review tool.
