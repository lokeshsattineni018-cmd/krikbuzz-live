# Krikbuzz Live

Extract the ZIP and open `dist/index.html` in a browser. Keep the fonts folder next to it. No network or installation is needed.

Use **Demo** to play the final 15 recorded deliveries, **Pause** to stop, and **Reset** after the last ball. **Replay six** replays the 1.05-second SVG animation without changing the score. Reduced motion skips the animation. The initial scorecard can switch innings. On mobile, tap or swipe the handle to resize the sheet and scroll inside it. Close it with the X or Escape. Use the bottom bar to reopen it.

## Data and scope

The local example uses fictional players. The two innings in `src/match.json` contain ordered delivery records. The starting cursor is the number of records shown when the page opens. Every update recalculates both teams' totals, legal deliveries, extras, batter and bowler figures, dismissal scores and the chase from that prefix. A target is the first innings total plus one. Required runs per over are six times the remaining runs divided by the remaining legal balls, only while the chase is active.

This is a frontend demo. Chat, predictions and ranks use browser storage. Ask supports the suggested questions against the selected point of the chase. There is no live server, multi-user service or external AI.

## Development

With Node.js 22 or newer, run `npm run build` to update the self-contained page and `npm test` for scoring, presentation and packaging checks. There are no npm dependencies. To regenerate the example match from the over notation, run `node scripts/fixture.mjs` before building. The SVG illustration is in `src/sky.svg`. Font licences are included with the fonts.
