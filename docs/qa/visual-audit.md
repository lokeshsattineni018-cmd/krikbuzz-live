# Visual review and performance

**Six routes reviewed.** Playwright drove installed Chrome against the real server and final packaged client. Local screenshots are grouped in `artifacts/phase-13/screenshots/`. `candidate/<route>/390.png` and `1440.png` are the final 390 × 844 and 1440 × 900 frames. The `-details` versions show the scrolled content. Other captured widths include 320 and 768. The phone and desktop captures use a controlled over boundary, stored deliveries and disposable fans. They do not depict public activity.

## Five passes

| Pass | Compared evidence | Observation and decision |
|---|---|---|
| 1. Layout | pass1, pass2 and browser geometry | Narrow tables needed more room. A notification could cover commentary. Adjusted the minimum scorecard width and moved the notice. Internal table and over scrolling remain intentional. |
| 2. Typography and hierarchy | pass1 and pass2 route views, pass5 and candidate | Restored not-out markers, mobile personal rank alignment, stronger control contrast and consistent keyboard rings. Inter 400–700 loaded locally. Manrope is a local preference where declared. It is not bundled, so the rendered fallback was Inter. |
| 3. Motion and interactions | pass3 frame sequences, pass1 and pass2 recovery and pass5 interactions | Over strip was stranded after navigation. Compact score was missing. Both followed the match after the fix. Reviewed popover and replay, player sheet, profile, search, alerts and validation. No separate settings route exists. |
| 4. Real-data stress | pass4, pass5, targets and candidate | Long names shorten in the podium while the standings carry identity. The authenticated fan moved from second to first at 13 points, with standings 13, 13, 6, 6. Four rows animated, search focus survived, one filter returned two exact scorers and a new cycle reset the board. Long escaped chat content, Unicode, retained reading position and the player comparison stayed contained. No arbitrary AI text was injected. |
| 5. Production consistency | pass5, production, targets and candidate | Restored missing vote bar styling and verified a real vote. Expanded undersized controls after measuring them. Rebuilt from a fresh archive and reviewed six desktop and mobile routes again. No general redesign. |

## Route evidence

| Route | Checked | Remaining observation |
|---|---|---|
| Overview `/` | Hero, jerseys, compact header, over strip, special moments, commentary filters, replay and side prediction | Large late-innings snapshots affect mobile lab paint. |
| Scorecard `/scorecard` | Both innings, active players, runs and dismissal details, player sheet, offline reload | Dense tables scroll inside the page on narrow devices. |
| Predict `/predict` | Keyboard selection, lock, settled 10 points, over history, ranks link | Real internet timing near an over cutoff untested. |
| Leaderboard `/leaderboard` | Empty board, podium, personal strip, search, movement and reset | Ties are ordered by points, exact count and ID for real fans. Long names may truncate on the podium. |
| Fan chat `/chat` | Two contexts, persisted heart, double tap and click, emoji, moderation and quota messages, poll and new-message anchor | Latest 80 available. Check OS keyboard on device. |
| Ask `/ask` | Comparison, score context, follow-up, real clipboard and speech adapters | Actual voice and Gemini service not exercised. |

Final browser matrix at 320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440 and 1920 px covered 66 direct page opens. The recorded checks found no document overflow, broken images, visible NaN, Infinity or undefined, page exceptions, console errors or unexpected failure responses. Clipping candidates were screen-reader text and decorative stadium and helmet bounds. No detected visible control had a dimension under 24 px among the buttons, anchors, inputs and selects in these snapshots. Separate UI tests cover loading, empty, error, reconnection, innings break, tie, chase finish, reduced motion and replay. This is a client-rendered application with no hydration step.

## Delivery frames and reconciliation

- Inspected 30 frames individually under `pass3/{four,six,wicket}/`. Filenames combine 390 or 1280 with 0, 150, 400, 900 or 1200 ms. The local harness paused CSS and Web Animations at the feed mutation and sought those and the SVG clock. Independent timers and ambient helmet and live-dot motion were outside the deterministic delivery timeline.
- Dot, single, double, triple, four, six, wicket, wide, no-ball and no-ball four used the real engine with recorded or controlled fixture inputs. The score and overs already matched when the new row appeared. This establishes the first observed DOM state, without claiming sub-frame ordering. The current delivery chip matched. A reduced-motion six had no captured animations.
- The four sweep lasted 640 ms. The six path lasted 650 ms with an 850 ms loft. Breaking bails lasted 560 ms. The entry sequence settled by the final frames. No clipped stumps, illegible final labels, stacked effects or excessive flashing were apparent. Frame sampling cannot exclude every device-specific stutter.
- After Scorecard → Overview the rail had been 4,654 px behind live. After repair it returned to zero. Recovery applied 81–110 exactly once, reached the server's 156/6 from 106/4 and queued zero special moments. The subsequent live phase reached 165/6. Offline refresh displayed 165/6 and the saved-score label, then resumed. Worker cache was `krikbuzz-layout-v25` with no private API cache detected.

## Mobile lab results

Local cold loads using the Lighthouse mobile simulation. All scores and timings are laboratory observations. The initial and intermediate runs used the Node server. The last two used packaged assets. Different match positions and network simulation affect the results.

| Run | Performance | Accessibility | Best practices | FCP | LCP | CLS | TBT | Bytes transferred |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Initial | 80 | 100 | 100 | 2.40 s | 4.73 s | 0.016 | 0 ms | 679,418 |
| Gzip | 95 | 100 | 100 | 1.51 s | 2.94 s | 0.016 | 0 ms | 454,515 |
| Updated loading | 94 | 100 | 100 | 1.73 s | 2.94 s | 0.016 | 0 ms | 454,822 |
| Candidate with short snapshot | 98 | 100 | 100 | 1.73 s | 2.18 s | 0.009 | 0 ms | 215,927 |
| Same package at seq 230 | 94 | 100 | 100 | 1.73 s | 3.01 s | 0.016 | 0 ms | 449,909 |

The largest element was a helmet. A separate high-priority preload trial measured 3.01 s and was discarded. **The 2.5 s target is not consistently met.** The short-snapshot capture had 20 requests. Transferred/decoded sizes were 53,752/166,755 bytes of scripts, 28,330/132,115 CSS and 91,388/89,540 fonts. Initial sync and a post-upgrade reconciliation transferred 9,876 bytes together in the shorter capture versus 243,858 bytes at 230. Dropping the second request would risk missing secondary events during connection. Consider a revision-aware delta after separate contract review.

The short-snapshot trace had 21 layouts with maximum 4.64 ms, 157 style tree updates and no recorded task over 50 ms. A separate recovery sample had 16.7 ms median and approximately 16.7–16.8 ms P95 frame intervals, 56 ms recorded interaction durations and 0.047 cumulative observed layout shifts including live activity. These are proxies. No real-user INP or sustained frame-rate guarantee follows.

## Ten-minute soak

A first run included host sleep and a reconnect. The uninterrupted repeat navigated every ten seconds across all six routes for 600.46 s with a 2,500 ms clock. One socket opened, none closed before teardown, 239 sequential balls arrived, zero gaps or page exceptions and 95 requests including navigation. Sampled the same route every minute after forced garbage collection. Listener counts were 75 initially and 73 from minute one through ten. Documents stayed at three. Nodes ranged from 1,177 to 1,721 in comparable samples and finished at 1,703. Heap was 2.53 MB at start, 3.50 MB at five minutes and 3.56 MB at ten. No accumulating socket or listener pattern was evident. This bounded run cannot rule out longer-term leaks or measure production server history growth.

Raw evidence remains local in `logs/candidate*.jsonl`, `logs/motion2.jsonl`, `logs/pass2-recovery.jsonl`, `logs/continuous.jsonl` and the `lh*.json` traces. See [accessibility](accessibility.md) and [verification commands](verification-log.md).
