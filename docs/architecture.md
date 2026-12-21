# Architecture

The demo has one public match ID and two independent Node processes. Each process subscribes to the same Redis channel, maintains its own sockets and serves ordinary HTTP. The first holder of the renewable Redis lease normally generates deliveries. MongoDB determines whether a delivery can commit. A process receiving an event it already sent ignores that sequence.

## One delivery

1. A 50 ms timer checks whether it is time to produce a delivery. A lease renewal is attempted about every 400 ms. There is at most one tick in flight per process.
2. A transaction reads the current score if the scheduled time is due. The pure reducer computes the next delivery from that score and the deterministic outcome stream.
3. The producer compares the stored sequence and due time, updates the score and inserts the event. A write conflict retries against fresh state. On ball six the transaction also settles pending predictions. A failed insert or failed award rolls back the delivery, score and points together.
4. After majority acknowledgement the producer sends one serialized JSON payload to local sockets and publishes to Redis. Peer hubs forward the payload. Every active hub also checks the committed sequence every 400 ms to repair dropped messages.
5. The live path makes no AI call. Clients apply each score snapshot and persist the latest successfully applied position.

During a Redis outage after startup, both processes may attempt the same tick. The MongoDB due-time comparison and transaction serialize their writes. A fresh boot currently requires both services. A prolonged database outage pauses new scoring rather than emitting unrecoverable events. After recovery, resume from the stored score. The demo does not synthesize events for downtime.

## Concurrency at the start of an over

A fan submits a range for the next available over. The prediction transaction writes to the same match document as the producer. Whichever commits first defines the order. If the producer wins, the fan request rechecks the open over after the conflict and a late request gets HTTP 409. A second unique key on the predictions collection rules out duplicate picks across both server processes. See [Phase 2 contracts](phase-2.md) for scoring rules.

The live standings use a separate opt-in WebSocket frame. Each instance checks for a change to the standings revision and runs one aggregation for the connected viewers who need it. Ball delivery does not wait for this query. The browser tracks the last applied delivery independently from the standings.

## At 100,000 fans

The most likely early limits on a single host are socket memory, file descriptors, network bandwidth and time spent enqueuing frames on the JavaScript event loop. Measure the serialized frame size first. At an illustrative 2 KiB per frame and 100,000 recipients, one delivery requires about 195 MiB of payload before TLS overhead. Delivering it in one second requires over 1.6 Gbit/s of egress during the burst. A large reconnect wave adds historical reads and can dominate that load.

Scale socket gateways horizontally and publish once per gateway. Keep a single logical writer, use bounded queues and cache recently committed serialized pages. Partition by match, watch event-loop delay, socket queue size and replay lag, and shed stalled connections so clients can replay later. At this size, replace per-fan Redis updates on joins with a debounced per-hub heartbeat. Track errors and maximum latency independently of P95. For predictions, contention on the match document and the size of an over's settlement transaction will also matter. Test concurrent submissions separately from WebSocket reads. For a large tournament, consider a per-match queue that orders picks and deliveries, then process awards in idempotent batches after commitment. A large board also needs a bounded top list with separate lookup of an individual rank. The current implementation sends the complete standings. The measured 50-client assessment covers ball delivery only.
