# Phase 13 defects and verification

Fourteen confirmed issues were fixed, grouped by root cause. Three P1, ten P2 and one P3. No P0 application failure was reproduced locally. External release gates and mismatched specifications are tracked separately in the [matrix](requirements-matrix.md). Earlier Phases 4–8 are excluded from these counts.

| ID | Priority | Reproduction and cause | Change | Regression evidence |
|---|---|---|---|---|
| 01 | P1 | Required runs returned a batting aggregate. Five supported questions missed the intent matcher. | Added narrowly anchored aliases after refusal checks in server/ai.mjs. | Pinned score and final winner, all numbers compared in phase13-ai.test.mjs. |
| 02 | P1 | Background generation spent the only minute or daily request on a cold database. | Left one shared interactive request in the transactional budget check. | Both single-request limits tested with injected transport. |
| 03 | P2 | Chat disclosure omitted possible Gemini processing. The README said chat stayed local. | Aligned chat copy and documentation with the provider path. | Browser chat layout and source review. External provider was disabled. |
| 04 | P2 | Rank text failed the exact journey assertion and the mobile personal strip inherited the desktop rule. | Restored the rank text boundary and scoped the small-screen override. | Journey suite, 390 px before and after live reorder. |
| 05 | P2 | Toast overlapped the ball feed and survived route or dialog changes. | Positioned below the header and connection notice, clear stale text. | Original toast geometry check now passes. |
| 06 | P2 | Filters and low-contrast control boundaries blended into white and blue surfaces. | Strengthened control edges, active filter and composer focus treatment. | Existing composited contrast checks on six routes. |
| 07 | P2 | A later 3 px offset overrode the intended 2 px keyboard outline spacing. | Removed the conflicting offset. | Brand and other keyboard focus assertions, forced colors. |
| 08 | P2 | Active batters lost the not-out marker and the scorecard reused an oversized jersey intrinsic size. | Restored star, passed the table size explicitly and narrowed minimum table width. | Presentation tests and compact innings screenshots. |
| 09 | P1 | Returning to Overview after hiding the strip left the rail 4,654 px behind. Hidden layout had no measurable width. | Skip hidden measurements and realign on return unless the fan is reading history. | Browser route check returned zero distance. Replay and over identity tests passed. |
| 10 | P2 | Scrolling past the score lost match context. | Observe the hero and sync the compact team, score, overs or final state with an accessible brand label. | 106/4 → 156/6 → 165/6, scrolled screenshots and UI regression. |
| 11 | P3 | Production served large public scripts and CSS uncompressed and preloaded every Inter weight. | Negotiate cached gzip on static text, prioritize the headline weight, soften initial helmet motion. | Byte equality, gzip opt-out, private JSON policy and Lighthouse comparison. |
| 12 | P2 | A stray CSS block terminator orphaned the poll bar declaration and broke parsing. | Restored the rule boundary. | Prettier parses the sheet. Browser vote shows the correct bar. |
| 13 | P2 | Score, motion banner and timeline each had live-region semantics for the same ball. | Kept an atomic labelled score status and removed competing ball announcements. | DOM inspection, axe and live browser checks. Spoken output unverified. |
| 14 | P2 | All filter, chat text entry and footer links had a dimension below 24 px. | Expanded the interactive boxes to at least 44 px in the affected dimension. | Keyboard path through three forms, browser size probe and tests/images.playwright.mjs. |

## Outstanding

- P1 release risk on the public path. Validate a non-production candidate on its intended hosting service for the full evaluation window, including reconnects and AI availability.
- P2 performance target missed in mobile lab simulation. Profile the critical rendering path and snapshot bytes before considering further changes. The second snapshot currently reconciles secondary state around the WebSocket handshake.
- P2 coverage gaps include actual screen readers, push delivery, microphone and live provider behavior. The rate-limit message does not show an exact wait and only the newest 80 chat messages are available to the client.
- P3 formatting differences remain. No bulk formatting of unrelated code was performed.
