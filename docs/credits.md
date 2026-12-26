# Credits & Attribution

## Bobblehead Player Avatars (DiceBear)

All player bobbleheads are generated **locally at build time** with `@dicebear/core` into static SVGs under `public/avatars/` (zero runtime calls to external avatar APIs; `~289.9 KiB` total across all 46 roster players vs bundling DiceBear JS into the browser). Enlarged DiceBear heads (~65% height), soft chin shadows, small kit jerseys with deterministic two-digit squad numbers, circular team-colour rings, and aligned caps/helmets are composed locally in Krikbuzz Live.

- **Library**: [`@dicebear/core`](https://www.dicebear.com/) (`v9.4.3`) — Florian Körner, [MIT License](https://opensource.org/licenses/MIT).
- **Recommended & Active Style**: **Big Smile** (`@dicebear/big-smile` `v9.4.3`, *"Custom Avatar"*)
  - **Artist / Creator**: **Ashley Seo** ([ashleyseo.com](http://www.ashleyseo.com/))
  - **License**: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)
  - **Source**: [Figma Community File — Custom Avatar](https://www.figma.com/community/file/881358461963645496) · [DiceBear Big Smile](https://www.dicebear.com/styles/big-smile/)
  - **Changes made**: Head enlarged (~65% height) from deterministic SHA/FNV-1a player ID seed, hair/accessories scoped cleanly for sport, overlaid onto our custom team-colour SVG jersey, soft chin shadow, circular team ring, and optional aligned cap or helmet.
  - **Why chosen over `big-ears`**: Single unified rounded face contour (`146.1 KiB` across 24 demo players; `55.1 KiB` raw / `22.1 KiB` gz library vs `87.6 KiB` / `24.9 KiB`), cheerful expressive smiles, rounded chin overlap over small bobblehead shoulders, and consistent 3/4 cap/helmet seating across all 24 squad seeds.
- **Evaluated Alternate Style**: **Big Ears** (`@dicebear/big-ears` `v9.4.3`, *"Face Generator"*, compared side-by-side on `/lab/avatars`)
  - **Artist / Creator**: **The Visual Team** ([thevisual.team](https://thevisual.team/))
  - **License**: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)
  - **Source**: [Figma Community File — Face Generator](https://www.figma.com/community/file/986078800058673824) · [DiceBear Big Ears](https://www.dicebear.com/styles/big-ears/)

## Match Data

- **Recorded Regression Fixture (`tests/fixtures/1415755.json`)**: 2024 Men's T20 World Cup Final ball-by-ball dataset from [Cricsheet](https://cricsheet.org/), licensed under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). Real-match replay players use the exact same deterministic hash-seeded DiceBear bobblehead generator with no photos or likenesses.
