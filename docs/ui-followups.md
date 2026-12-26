# Slate controls awaiting design review

The navbar work leaves the following controls unchanged. The inventory tracks uses of
`--pill-bg` in [public/styles.css](../public/styles.css). Selected, disabled and
page-specific variants can override the shared fill.

| Area | Controls | Selectors |
| --- | --- | --- |
| Ball by ball | All, Boundaries, Wickets, Latest first and Show more deliveries | `.filters button`, `.head button`, `.more` |
| Predictions | 0–5, 6–10, 11+ | `.options button` |
| Leaderboard links | View leaderboard, other card and locked-pick links. Overview already overrides some links with blue text. | `.ranklink a`, `.card > a`, `.lockrow a` |
| Replay | Watch replay in the over strip and latest delivery, playback controls and speeds | `[data-page='0'] #strip .replay`, `.latest .replay`, `.latest button`, `.replay-btns button`, `.replay-speeds button` |
| Scorecard | Team and innings selection | `.teams button` |
| Fan chat | Event actions and quick replies | `.event button`, `.quick button` |
| Ask the match | Overview prompt, suggested questions, source links and actions | `.ask-row`, `.prompts button:not(.replay)`, `.source a`, `.source button` |
| Shared controls | Secondary actions, link buttons and dialog controls | `.secondary`, `button.link`, `a.link`, `dialog .row button` |
