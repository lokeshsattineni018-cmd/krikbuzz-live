# Reconnect walkthrough

Suppose I last applied ball 100. I reconnect to `/ws?matchId=demo&since=100`. The server registers my socket as busy before reading the MongoDB head. If that returns 105, the replay initially covers 101 through 105. While the query is running, Redis can announce 106 and 107. These advance my high-water mark to 107. No live send is allowed while replay is busy.

The server reads ordered pages of 64 events. It checks each sequence equals the previous one plus one. The cursor moves only after that frame is queued. When a page ends, the next read starts after the cursor and uses the latest high-water mark. The server turns off the busy flag without another await. The next expected live sequence is 108. Duplicate or late notifications are discarded.

Only two sequence numbers are needed per viewer. MongoDB holds the queued events. The periodic comparison with the database head recovers a missing last message even if no subsequent Redis publication arrives. Connections with more than 512 KiB buffered pause their individual replay. If the queue stays full for five seconds, the connection closes to bound memory.

## Browser side

The first visit obtains the current snapshot through HTTP. Subsequent reconnects use the last successfully applied sequence and the corresponding saved scoreboard. A refreshed snapshot is used to detect a reset of the database, not to skip missed deliveries. The client ignores duplicates, reconnects on a gap and uses jittered exponential backoff. It can run without local storage, but a new tab then starts from a fresh snapshot.

## Manual verification

1. Run the stack and open the score page. Record the current sequence from the latest WebSocket frame.
2. Switch the browser offline for at least 15 seconds. Restore the connection.
3. Inspect the reconnect URL and frames. Compare against the REST balls endpoint using the recorded sequence. Every delivery should appear once in ascending order.
4. Run the integration tests for a deterministic race. The test holds one client's database page open, inserts two more balls and verifies another fan sees them immediately. Releasing the held page must yield the complete ordered stream.
