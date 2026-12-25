# Krikbuzz Live walkthrough

## How does a reconnecting fan get missed balls?

Suppose the last displayed ball was 230 and the server is at 233. The browser opens `/ws?matchId=demo&since=230`. The hub reads 231, 232 and 233 from SQLite in order. These are the actual persisted balls, including their running scores. The sequence keeps increasing even as a new cycle starts.

While draining 128-row pages, the socket skips live broadcasts. A ball committed during replay enters the next read. The last read and the switch to live happen in the same JavaScript turn. A Redis notification from another instance or the 350 ms SQLite poll covers a subsequent commit. Per-socket cursors suppress repeated notifications. The browser advances only on the next contiguous ball and reconnects at a gap. Chat and ranks refresh from a separate snapshot.

The [five-minute Docker check](load-test-results.md) received 5,930 live messages and all 20 missed messages. All ten disconnected clients caught up within 6 ms of reconnecting. Live p99 was 8 ms and the slowest live message took 31 ms. The containers then restarted against the retained volume and continued from the stored sequence.

A separate Redis regression moved 25 clients per hub to the opposite hub twice. Every client matched all 135 missed and three subsequent deliveries against storage on each switch. Public latency remains unmeasured.

## How do you stop AI inventing stats?

A question can pin the visible sequence. The server rejects invalid and stale cursors, takes only that cycle up to the requested ball and recomputes the scorecard. At 156/4 after 17.3, the chase needs 182 − 156 = 26 from 120 − 105 = 15 legal deliveries. The required rate is 26 × 6 ÷ 15 = 10.40. The model can choose a calculation or approved phrasing. It cannot supply a new total or execute a query. Unknown facts and predictions are refused.

Gemini output and cache reads are checked against allowed values. Qwen uses constrained choices. Failures fall back to verified wording or a refusal. A classification can still choose the wrong statistic. The [30-question set](ai-results.md) checks the subject, each numeric token and refusals. Commentary uses just the current delivery and can replace the initial line asynchronously. The next ball never waits for it.

## What breaks first at 100,000 fans?

Start with socket memory, write queues, network bandwidth and the time needed to loop over connections on one process. With a hypothetical 500-byte event, one update for 100,000 sockets is 50 MB before framing. At 2.5 seconds per update that averages 20 MB/s, with a larger instantaneous burst. A full leaderboard broadcast can cost much more. If every fan reconnects 128 deliveries behind, naive replay reads 12.8 million rows. These are estimates. The local test measured only 50 clients.

Keep one ordered writer per match, publish a durable stream, partition fan-out across gateways and cache recent replay pages. Cap slow clients and jitter reconnects. Use shared transactional storage across hosts, push rank changes and the viewer's position, and isolate inference and notifications from scoring. Measure p99 and maximum delivery delay, queue bytes, CPU, memory, sequence gaps, SQLite contention and reconnect completion before increasing load.
