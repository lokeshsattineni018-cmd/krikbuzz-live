# Third-Party Jersey Assets

**Verification Status:** **UNVERIFIED — UNUSED & EXCLUDED FROM SHIPPED CODE / BUILDS.**
All shipped player jerseys (`stripJersey` and `<PlayerJersey>` in `public/jersey.js`) now use the project's first-party vector silhouette authored in commit `7052311`. These SVG Repo reference copies are excluded from `dist/` (`scripts/build.mjs`) and from Vercel builds. Their external licences remain **UNVERIFIED**; visual replacement of `<PlayerJersey>` never marks any external licence cleared.

## 1. Original Base Template (kept unmodified)

- **File:** `assets/third-party/jerseys/soccer-jersey-svgrepo-com.svg`
- **Copied unmodified from:** `~/Downloads/soccer-jersey-svgrepo-com.svg` (`1,927` bytes)
- **SHA-256:** `2d5b76943b5b9cb10e63e5867496cdfdc7f0171ed53ce6cd2b322570c1389c4b`
- **Observed SVG header:** `<!-- Uploaded to: SVG Repo, www.svgrepo.com, Generator: SVG Repo Mixer Tools -->` (no author or licence text inside the file)
- **Observed SVG Repo exact byte-for-byte matches (`sha256` equal):**
  - `https://www.svgrepo.com/svg/5440/soccer-jersey/`
  - `https://www.svgrepo.com/svg/86524/soccer-jersey/`
  - `https://www.svgrepo.com/svg/140013/soccer-jersey/`
  - `https://www.svgrepo.com/svg/147423/soccer-jersey/`
- **Observed SVG Repo metadata across all four URLs:**
  - `COLLECTION:` `Sport`
  - `LICENSE:` `SVG Repo License` (`https://www.svgrepo.com/page/licensing/#SVG%20Repo`)
  - `AUTHOR:` Not listed in page HTML or `__NEXT_DATA__` (`attribution – the author has waived their rights or is SVG Repo LLC; attribution is not required but is appreciated`)
- **Status:** **UNVERIFIED** until owner confirms exact chosen source URL, licence, and author.

## 2. Derived Recolourable Template

- **File:** `assets/third-party/jerseys/soccer-jersey-template.svg`
- **Derived from:** `assets/third-party/jerseys/soccer-jersey-svgrepo-com.svg`
- **Exact changes made:**
  1. Removed the XML prolog (`<?xml version="1.0" encoding="iso-8859-1"?>`) and XML generator comment.
  2. Removed `id="Capa_1"`, `version="1.1"`, `xml:space="preserve"`, and unused `xmlns:xlink` while keeping `viewBox="0 0 58 58"` and zero clashing IDs when inlined more than once.
  3. Removed the baked-in `"8"` path (`<path style="fill:#659C35;" d="M33.652,29.5..."/>`).
  4. Replaced `style="fill:#F0C419;"` on the torso/sleeves `<polygon>` with `fill="var(--kit-primary,#F0C419)"`.
  5. Replaced `style="fill:#659C35;"` on the 5 collar `<path>` elements and bottom hem `<rect x="14" y="47.5" width="30" height="3"/>` with `fill="var(--kit-secondary,#659C35)"`.
  6. No `<c2pa:manifest>` or external metadata included (unlike `~/Downloads/jersey-recolorable.svg`).
- **Status:** Unused in `public/jersey.js` (replaced in UI modal by first-party geometry; kept solely as inactive unshipped reference).

## 3. Alternate Jersey Asset (unused, kept unmodified)

- **File:** `assets/third-party/jerseys/sleeves-navy-orange-football-shirt-svgrepo-com.svg`
- **Copied unmodified from:** `~/Downloads/sleeves-navy-orange-football-shirt-svgrepo-com.svg` (`2,231` bytes)
- **SHA-256:** `60eb853c94cf8200d29338600ae4c89e0d446d76d0e32d5054e010bebeeca863`
- **Observed SVG Repo exact byte-for-byte match (`sha256` equal):**
  - `https://www.svgrepo.com/svg/349261/sleeves-navy-orange-football-shirt/`
  - `COLLECTION:` `Football Shirts Vectors`
  - `LICENSE:` `PD License` (`https://www.svgrepo.com/page/licensing/#PD`)
  - `AUTHOR:` `dwdyer` (`"license_owner":"dwdyer"`, `"license_link":"https://github.com/dwdyer/football-kit-icons"`)
- **Status:** **UNVERIFIED** (pending owner confirmation). **Not mixed with the base template and unused in the UI** because its thick black outline style does not match the flat `58x58` base template.
