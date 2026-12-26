# Krikbuzz Live • submission draft

**Hold for anonymous access and a strict public load run.**

| Field | Value |
|---|---|
| Production URL | [Intended production domain](https://krikbuzz-live-ten-sandy.vercel.app) returned an HTML 404 page at health. Replace or confirm before submission. |
| Generated deployment | [Supplied link](https://krikbuzz-live-26kwgueek-lokeshsattineni018-cmds-projects.vercel.app) required Vercel login on 26 December. Unsuitable for anonymous judging. |
| Repository | [lokeshsattineni018-cmd/krikbuzz-live](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/tree/vercel-free) • vercel-free. Confirm reviewer access and SHA after publication. |
| Match | demo • simulated India v Australia, repeating T20 |
| Fan test login | Proposed krikbuzz.judge.20261226@example.org. **Unprovisioned.** Owner must create and verify it on the final host, then deliver a disposable password in the private judge field. Fresh signup also creates a fan. |
| Administrator | Provide separately through the competition's private channel only after checking the server-side role. No admin login is included in this repository. |

## Five things to inspect

1. Open /live and /scorecard. Compare the score after a wide and a legal delivery.
2. Disconnect for 30 seconds. Inspect /ws?matchId=demo&since=LAST and the matching /api/matches/demo/balls?since=LAST history.
3. Submit a next-over pick on /predict and check duplicate protection and personal rank on /leaderboard after settlement.
4. Open /chat on two devices. Compare delivery, moderation and the five-attempt quota with the [label results](docs/moderation-results.md).
5. Ask for the top scorer and then the weather on /ask. Check the first against the card and the second for a refusal.

## Evidence and limits

[Release record](docs/release-checks.md) · [report](docs/Krikbuzz-Live-Project-Report.pdf) · [walkthrough](docs/walkthrough.md) · [requirements](docs/requirements.md)

The local five-minute check received 6,000/6,000 messages, 350 ms maximum live delay and ten recoveries. No public WSS timing exists. The function configuration has a 300-second ceiling. An earlier local database-backed run exceeded one second. The Vercel branch uses a simulated clock, rule-based moderation and optional Gemini. Local CPU Qwen results apply to the direct server. Hosted model coverage, storage continuity, phone accessibility, offline reload, voice and wicket push are unverified. The separate recorded India–South Africa final is a regression fixture.
