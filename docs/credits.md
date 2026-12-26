# Credits & Attribution

Every third-party library, font, dataset, and visual asset shipped by Krikbuzz Live is listed below. The production build script (`scripts/build.mjs`) verifies that every shipped runtime dependency and public asset group has a matching entry here.

## Player Jerseys (Third-Party Vector Base)

- **Active Base Template**: `assets/third-party/jerseys/soccer-jersey-template.svg` (rendered inline by `public/jersey.js` as `<PlayerJersey>`)
  - **Original source file**: `assets/third-party/jerseys/soccer-jersey-svgrepo-com.svg` (unmodified copy)
  - **Observed SVG Repo URLs** (byte-for-byte SHA-256 matches `2d5b76943b5b9cb10e63e5867496cdfdc7f0171ed53ce6cd2b322570c1389c4b`): `https://www.svgrepo.com/svg/5440/soccer-jersey/`, `https://www.svgrepo.com/svg/86524/soccer-jersey/`, `https://www.svgrepo.com/svg/140013/soccer-jersey/`, `https://www.svgrepo.com/svg/147423/soccer-jersey/`
  - **Licence**: `SVG Repo License` (`https://www.svgrepo.com/page/licensing/#SVG%20Repo`)
  - **Author**: Not listed on SVG Repo (`the author has waived their rights or is SVG Repo LLC; attribution is not required but is appreciated`)
  - **Verification status**: **UNVERIFIED** — exact source URL, author, and licence approval tracked in `assets/third-party/jerseys/NOTES.md`.
  - **Modifications**: Removed XML prolog, generator comment, `Capa_1` ID, and the baked-in `"8"` path; replaced fills with `--kit-primary` / `--kit-secondary`; overlaid team squad numbers (deterministic FNV-1a hash for fictional demo players, initials only for Cricsheet real players) and subtle shadow/gradient layers in `public/jersey.js`.
- **Unused Alternate Kit**: `assets/third-party/jerseys/sleeves-navy-orange-football-shirt-svgrepo-com.svg` (kept unmodified in assets only, not rendered in the UI)
  - **Source URL**: `https://www.svgrepo.com/svg/349261/sleeves-navy-orange-football-shirt/`
  - **Author**: `dwdyer` (`https://github.com/dwdyer/football-kit-icons`)
  - **Licence**: `PD License` (`https://www.svgrepo.com/page/licensing/#PD`)
  - **Verification status**: **UNVERIFIED** — tracked in `assets/third-party/jerseys/NOTES.md`.

## Typography & Original Visual Assets

- **Inter** (`public/fonts/Inter_400Regular.ttf`, `public/fonts/Inter_700Bold.ttf`) — Copyright 2020 The Inter Project Authors (`https://github.com/rsms/inter`), SIL Open Font License 1.1 (`public/fonts/Inter-OFL.txt`).
- **DM Sans** (`public/fonts/DMSans_400Regular.ttf`, `public/fonts/DMSans_700Bold.ttf`, `public/fonts/DMSans_700Bold_Italic.ttf`) — Copyright 2014 The DM Sans Project Authors (`https://github.com/googlefonts/dm-fonts`), SIL Open Font License 1.1 (`public/fonts/OFL.txt`).
- **Team Helmets, Brand Icons & UI Artwork** (`public/assets/helmet-india-*.{avif,webp}`, `public/assets/helmet-aus-*.{avif,webp}`, `public/assets/helmets.webp`, `public/assets/gear.webp`, `public/assets/k192.png`, `public/assets/k512.png`, `public/k.svg`, `public/icons.js`) — First-party artwork and bespoke vector icons created for Krikbuzz Live.

## Match Data

- **Demo Match Fixture (`src/match.json`)**: Fictional `India v Australia` (`demo`) commentary and delivery log created for Krikbuzz Live.
- **Recorded Regression Fixture (`tests/fixtures/1415755.json`)**: 2024 Men's T20 World Cup Final ball-by-ball dataset from [Cricsheet](https://cricsheet.org/), licensed under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). Real-match replay players render initials only (`never an invented number`).

## Runtime Dependencies

- `ws` — WebSocket server and client library (MIT License).
- `web-push` — Web Push VAPID notification delivery library (MIT License).
- `redis` — Redis pub/sub client for multi-hub fan-out (MIT License).
- `pg` (`cloud/package.json`) — PostgreSQL client for serverless Neon storage (MIT License).
- `node-llama-cpp` — Local GGUF model inference bindings for optional Qwen runtime (MIT License).
- `tripilot-model-qwen` — Optional local Qwen model weight resolver package (MIT License).

## Design Review Tooling (Not Shipped)

- unslop skill by Damir Sokolovsky (@heydamir), CC BY 4.0, https://github.com/heydamir/unslop, commit 7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd, used as a design review tool.
