# Back-end brief: clinic retention rules engine

Goal: a pure rules engine for a static, offline browser demo called **Full Course**, for physiotherapy and chiropractic clinics. Given a clinic's appointment history, it decides which automated patient messages are due right now (the same logic later runs as GoHighLevel workflows and an n8n workflow), and estimates revenue protected.

Write `rules.js` and `rules.test.js` in this folder. Nothing else. No dependencies, no build step, no network. Do not read `.env` or credential files. Do not read outside this folder. Do not commit.

`rules.js` must load as a classic `<script>` (sets `globalThis.FullCourse`) and via `require` in Node (`module.exports`). Deterministic: no `Date.now()`; time comes from `now`. Money in integer cents. Take the smallest code that is correct.

## Input CSV
Header (order- and case-insensitive): `appointment_id,patient_id,patient_name,phone,email,start_at,status,visit_number,plan_visits,fee,sms_opt_out`
- `start_at`: ISO 8601 with offset or `Z`. `status`: `booked, attended, no_show, cancelled, late_cancel` (case-insensitive). `visit_number`: positive integer (1 = initial assessment). `plan_visits`: positive integer (visits the therapist prescribed) or empty. `fee`: money (`95.00`). `sms_opt_out`: `yes/no/true/false/1/0/empty`.
- Same CSV rules as usual: quoted fields, CRLF, BOM, blank lines; bad rows are reported `{row, message}` and excluded; missing header = one error row 1. A patient must have a phone or an email, else row error.

## API
- `parseCSV(text)` -> `{ appointments, errors }`. Appointment: `{ row, id, patientId, name, phone (digits only, last 10), email (lower), startAt (ms), status, visit, planVisits (number|null), fee (cents), optOut (bool) }`.
- `patients(appointments)` -> per patient, appointments sorted by time.
- `plan(appointments, { now, clinic })` -> `{ actions, patients, summary }`. `clinic` options with defaults: `{ name: 'Northside Physio', avgVisitFee: 9500 (cents, used when fee missing), quietStart: 20, quietEnd: 8 (local hours, use the offset of the appointment's own start_at or, if none, of now), dormantDays: 90, gapDays: 10, timeZoneOffsetMinutes: -300 }`.
  - Each action: `{ id, patientId, type, channel: 'sms'|'email', sendAt (ms), reason (plain English with names, dates, counts), message (ready to send, patient first name, clinic name, a [link] placeholder for booking, opt-out line "Reply STOP to opt out" on sms), value (cents at stake), appointmentId (or null) }`. `id` = `type + ':' + (appointmentId || patientId)`, stable.
  - Action types (each patient can have several; never two of the same type for the same appointment):
    - `REMIND_24H`: booked appointment starting in 20-28h from now. Value = fee.
    - `REMIND_2H`: booked appointment starting in 1-3h. Value = fee.
    - `NO_SHOW_REBOOK`: latest past appointment is `no_show` within the last 72h and no later appointment is booked. Value = fee.
    - `LATE_CANCEL_FILL`: a `late_cancel` within the last 48h for a slot that is still in the future → action for the clinic (channel `email`, patientId of the patient who cancelled) to offer the slot to the waitlist; message addressed to staff. Value = fee.
    - `DROPOUT_RISK`: patient in an active plan (`planVisits` set, attended visits < planVisits), no future booking, and either (a) last attended visit more than `gapDays` ago, or (b) missed (no_show/late_cancel) more than 20% of their appointments so far. Value = remaining visits x avg fee of their visits (or avgVisitFee).
    - `REVIEW_REQUEST`: attended visit number == planVisits (plan finished) within the last 7 days, no review action already implied. Value 0.
    - `REACTIVATE`: last appointment of any kind more than `dormantDays` ago and no future booking, and the patient never finished a plan OR finished more than 180 days ago. Value = avgVisitFee x 3 (a typical return course start), documented in a comment.
  - Suppression: `optOut` patients get email instead of sms when they have an email; if they have no email, the action is still listed with `channel: 'none'` and `reason` says it is suppressed; it is excluded from value totals. Actions whose `sendAt` falls in quiet hours are moved to the next `quietEnd` hour (sendAt for reminders = now, rounded up to the next 5 minutes, unless quiet).
  - `patients`: one entry per patient: `{ patientId, name, visitsAttended, planVisits, noShows, lateCancels, lastVisitAt, nextBookingAt, status: 'active'|'at_risk'|'completed'|'dormant'|'new' }`.
  - `summary`: `{ patients, appointments, actions, byType: { TYPE: count }, valueAtStake (cents, excluding suppressed), noShowRate (percent with 1 decimal over past appointments), suppressed }`.
- `formatCents(cents)`.
- `toActionsCSV(actions, decisions)` -> `action_id,patient,type,channel,send_at,value,reason,decision`. `decisions[actionId] = { status: 'approved'|'skipped' }`, default `pending`. Escape correctly and neutralise spreadsheet formula injection.
- `SAMPLE_NOW` = `2026-12-07T09:00:00-05:00` (a Monday morning).
- `SAMPLE_CSV`: about 60 appointments for about 18 fictional patients of the fictional "Northside Physio" (`@example.com`, 555 numbers), Oct-Dec 2026, realistic: initial assessments, follow-ups, a few no-shows and late cancels. Must produce at least: 3 REMIND_24H, 2 REMIND_2H, 2 NO_SHOW_REBOOK, 1 LATE_CANCEL_FILL, 3 DROPOUT_RISK (both triggers covered), 2 REVIEW_REQUEST, 2 REACTIVATE, 1 opted-out patient switched to email, 1 suppressed (opt-out, no email), 1 action moved out of quiet hours, and 1 bad row.

## Verify
`node --test` passes. Cover every action type and its window edges, both dropout triggers, opt-out switch and suppression, quiet-hours shift, stable ids, no duplicate types per appointment, CSV edge cases, injection escaping, and the exact `summary` for `SAMPLE_CSV` at `SAMPLE_NOW`.
