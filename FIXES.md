# Review fixes

- **P1 · Early delivery.** Kept the 15-minute lookahead. n8n processes one action at a time in send-time order and waits until its `sendAt` before routing it to Twilio or Gmail.
- **P2 · Cancellation timing.** Waitlist alerts require an upcoming slot and a `cancelled_at` timestamp within the past 48 hours. The booking API and CSV parser accept the optional field, and the demo explains how to supply it. Legacy CSVs still load. A late cancellation with no timestamp produces no waitlist alert.
- **P2 · Duplicate appointment rows.** The first row for each appointment ID is used for patient history and summary counts, so repeated visits cannot hide a dropout check-in.
- **P2 · Email fallback.** The planner and n8n both use the most recent available email in the patient's appointment history.

Regenerated the workflow with `node n8n/build.js`. All 15 tests passed with `node --test`. The workflow regression runs the generated planner and checks the wait routing locally.
