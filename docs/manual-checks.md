# Physical-device acceptance sheet

Run this on `https://krikbuzz-eval-6f4d8f9.vercel.app` (evaluator deployment, `ui-navbar`, isolated Neon DB) — or `https://krikbuzz-live-ten-sandy.vercel.app` (`vercel-free`) if verifying the original demo — after deployment checks pass. Use mobile data, disable Wi-Fi, and keep a second viewer online. Record the UTC time, device, OS, browser, deployment SHA, domain and carrier. Create a disposable fan on the evaluator (or use `judge@gmail.com` on the original site). Keep passwords, tokens, cookies and notification endpoints out of screenshots.

Device / browser ______  Carrier ______  Domain ______  SHA ______  UTC ______

Mark each row only after observing the result. Record unsupported features explicitly. Keep a redacted screenshot or short recording for failures.

| Done | Action and expected observation | Actual / evidence |
|---|---|---|
| [ ] | Open /live in a private tab without Vercel login. Watch 10 consecutive deliveries. Compare score, legal ball count, chips and commentary with the other viewer. No sideways scrolling or jump during a six. | |
| [ ] | With remote browser inspection attached, note the last applied ball seq. Enable airplane mode for 30 seconds with Wi-Fi off. Restore data. Inspect /ws since and filter frames to type ball. Compare every seq after the saved value to /api/matches/demo/balls?since=VALUE through the first new live ball. No gaps, duplicates or animation backlog. | |
| [ ] | In a normal tab open /scorecard online. Wait for worker activation, reload once, write down the latest score, then go offline and reload the same path. Confirm the saved score and visible Offline label. Reconnect and confirm it updates. | |
| [ ] | Sign up, sign out, sign in again. In two tabs open /predict. Submit one next-over pick, retry that over in the second tab. Verify the lock or 409, then one scored pick and your rank on /leaderboard after six legal deliveries. | |
| [ ] | Send a harmless line on /chat. Check the second viewer and reload. Verify the line appears once. | |
| [ ] | Ask “Who is the top scorer?” on /ask. Compare against the scorecard at the same delivery. Ask “Who will win?” and verify refusal. | |
| [ ] | Use the mic button, grant microphone access, say “What is the run rate?” and check transcript and answer. Deny access on a separate try and verify text remains usable. | |
| [ ] | Install to the home screen where required. Enable wicket alerts, grant notification permission, background the app and keep another viewer connected. Compare the next wicket with the notification and tap it to reopen the app. Repeat with no connected viewer and record any miss separately. | |
| [ ] | With a hardware keyboard use Tab, Shift+Tab, Enter, Space and Escape on navigation, signup, login, predict, leaderboard, chat, Ask, alerts and logout. Check visible focus, modal dismissal, focus return and no traps. | |
| [ ] | Enable VoiceOver or TalkBack. Read the score, over chips including wide and no-ball, all bucket labels, lock state and feedback. Check updates do not steal focus or announce the whole page repeatedly. | |
| [ ] | Throttle data, switch offline mid-request and use a fresh room. Check loading, empty chat / board, error and recovery. Enable reduced motion and recheck live play. | |

## Width sweep

Use responsive mode at 100% zoom. Visit /live, /scorecard, /predict, /leaderboard, /chat and /ask at each width. Inspect long names, mobile keyboard, focus indicators and the bottom action area. Check the document fits the viewport and content stays readable during an update.

| Done | Width in CSS pixels | Browser and notes |
|---|---:|---|
| [ ] | 320 | |
| [ ] | 390 | |
| [ ] | 768 | |
| [ ] | 1280 | |

A simulated worker event or a layout inspection alone cannot establish push delivery, voice recognition or offline relaunch on a phone.
