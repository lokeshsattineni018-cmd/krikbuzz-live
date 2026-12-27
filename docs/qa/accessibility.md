# Accessibility and device coverage

**PARTIAL for WCAG 2.2 AA.** Chromium with Playwright, Lighthouse, axe-core, keyboard input, DOM inspection and visual review. No physical screen reader, device keyboard, assistive switch, audio output or remote push service was used. Results describe specific pages and states.

## Automated and keyboard evidence

- On the production build, axe covered all six routes at 390 and 1440 px, login and signup with inline validation. The 14 scans reported zero violations for the selected WCAG 2 A/AA, 2.1 AA, 2.2 AA and best-practice tags. Injection used a test-only CSP bypass. Browser journeys also ran with normal page policy.
- A separate six-route pass at 640 × 450 CSS pixels with device scale 2 approximated 1280 × 900 at 200% zoom. All six had a 640 px document, 27–31 passing rules, one or two incomplete rules per page and zero violations. This is a reflow approximation, not a physical browser zoom audit.
- The existing UI suite measures text, icon and control contrast, keyboard outline offsets and forced colors. The first run exposed insufficient control boundaries. The next exposed a conflicting 3 px outline offset. The corrected suite passed. A separate size probe found the All filter at 16 × 44, chat entry at 228 × 22 and short attribution and prediction links. The affected boxes now have a 44 px minimum in the relevant dimension. The six-page 390 px probe then found no visible button, anchor, input or select with either dimension below 24 px.
- Tab traversal from page start reached the prediction choice, chat draft and Ask input. Space selected a bucket, Tab reached save and Enter locked it. Keyboard-only submissions exercised 422 moderation feedback, 429 feedback and a recorded batting comparison. A separate guided journey used element focus and key presses for login, profile, player sheet, replay, filters and search. Nine Tab steps stayed inside the auth dialog. Escape restored focus. Empty signup showed persistent labels and inline errors.
- The compact score updates the brand's accessible name. A single atomic score status includes a hidden Score label. Decorative motion and the over description no longer issue duplicate live-region announcements. Chat errors, connectivity and action feedback have their own status areas. Verify spoken cadence, particularly during recovery, on VoiceOver and TalkBack before claiming conformance.
- Motion was inspected normally and with reduced motion. Stored events processed during a 30-ball catch-up did not queue a special animation per ball. Forced-colors and keyboard checks also ran in the original Playwright suite.

## Bonus interfaces

Chrome exposed recognition and speech synthesis interfaces. A controlled speech adapter observed two starts, one stop, one abort on navigation, transcript insertion, listening state and one read-aloud request. With recognition removed, the app offered typing. Copy used the browser clipboard. A controlled notification denial verified the request only followed user interaction. Worker tests exercised notification display and click routing with an injected event. Neither a successful device subscription nor real end-to-end wicket delivery was established. Check device permissions, audio quality, soft keyboard, safe areas and offline recovery on iOS and Android.

Evidence in the ignored local folder `artifacts/phase-13/` includes `logs/production-axe.jsonl`, `logs/checks2.jsonl`, `logs/ui7.log`, `logs/targets.log` and `screenshots/targets/`. See [visual review](visual-audit.md) and [command record](verification-log.md).
