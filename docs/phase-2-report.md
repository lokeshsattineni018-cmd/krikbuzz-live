# Phase 2 verification

22 December 2026 IST · Local checks · Branch phase-2

## Accounts and predictions

Both production targets built and both TypeScript checks passed. The [57 automated tests](results/phase-2-tests.txt) used a MongoDB 7.0.28 single-member replica set and Redis 7.4.7. The test servers used separate ports and shared state. The browser client modules ran under Node with simulated local storage.

- Public signup always produced a fan. Simulation rejected anonymous access and fans. Admin creation through the compiled CLI succeeded. The role check reflected a subsequent demotion on a different server. Expired and revoked sessions were rejected.
- Twelve simultaneous requests from one fan across two API instances yielded one accepted pick and eleven conflicts. The first delivery closed the window even on a wide or no-ball. A reconstructed Phase 1 score preserved the last over's extras and kept it locked.
- After six legal balls an 11-run over awarded 10, 3 and 0 points for the three possible picks. The second hub delivered the standings after the ball. A restart preserved them. Repeating settlement awarded no extra points. An interrupted transaction rolled back both the final ball and its points. A retry committed once.
- The production web process returned the initial page, JavaScript and CSS. The compiled API with production dependencies passed a cross-origin preflight, signup, prediction, fan denial for the simulation route and logout.

## Five-minute WebSocket trials

| Measurement | [First](results/phase-2-load-01.json) | [Second](results/phase-2-load-02.json) | [Third](results/phase-2-load-03.json) |
| --- | ---: | ---: | ---: |
| Target interval in ms | 2,500 | 2,500 | 1,600 |
| Clients | 50 | 50 | 50 |
| Duration in seconds | 300.01 | 300.00 | 300.00 |
| Balls | 118 | 118 | 185 |
| Expected messages | 5,900 | 5,900 | 9,250 |
| Received messages | 5,900 | 5,900 | 9,250 |
| Missing / duplicate / out of order | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Invalid / disconnected | 0 / 0 | 0 / 0 | 0 / 0 |
| P95 in ms | 113 | 55 | 120 |
| P99 in ms | 227 | 289 | 426 |
| Slowest delivery in ms | 1,162 | 438 | 634 |
| Longest gap between balls in ms | 3,765 | 3,502 | 1,762 |
| Overall result | Fail | Fail | Pass |

The first run overlapped build and test work. The second ran separately and still exceeded the three-second gap. For the third run the simulator target changed to 1.6 seconds to allow more scheduling headroom. The same runner enforced the original deadlines throughout. The three runs cannot identify the precise cause of a scheduling delay.

Each run used 25 connections to each of two compiled Node processes on the same host. Time ran from the ball timestamp before the database write to the WebSocket message callback. The runner checked every connected client against the stored sequence and rejected any delivery at or above 1,000 ms or any interval above 3,000 ms. These connections used the standard ball stream. Standings and replay were checked separately by integration tests.

## Remaining checks

A local pass cannot establish public network performance. Test HTTPS, WSS, the no-sleep requirement and 50 clients again on the intended host. The local setup did not include a Docker daemon. Container startup, GitHub Actions and hands-on mobile browser testing are still pending. The hosted Phase 1 preview has not changed.

Use the [Phase 2 guide](phase-2.md) to try the app and the [test instructions](testing.md) to reproduce these checks.
