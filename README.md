# Full Course

Full Course is a clinic retention demo for physiotherapy and chiropractic practices. It turns appointment history into reminders, rebooking prompts, waitlist notifications, plan check-ins, review requests, and reactivation messages. Its value estimate represents fees at stake.

[Open the live demo](https://velbergantin.github.io/full-course/)

Open `index.html` locally for offline use. The demo starts on Monday at 9 AM at the fictional Northside Physio. Open any patient card or action to inspect the visit timeline and message, then approve or skip the action before exporting. CSV uploads are processed in the page. Decisions stay in browser memory for the open page and are included in the action CSV.

## Walkthrough

1. **Read the numbers.** See sample clinic totals for actions, patients at risk, no-shows, and visit fees at stake.
2. **Open a patient card.** Read the visit punches and open the timeline.
3. **Check the message queue.** Select an action to see its reason, channel, send time, and exact message.
4. **Approve, skip, or export.** Record a decision in the action details and download the queue with **Export actions CSV**.

Choose **Start guided tour** for seven steps that also cover importing and downloading CSVs and the workflow diagram. Use Left and Right to move through the tour or Escape to close it.

## Set up

See the [one-page clinic staff guide](GUIDE.md).

### GoHighLevel: allow 60-90 minutes

Have GoHighLevel admin access, an appointment export, clinic links, and a staff phone number ready.

1. Create custom fields for prescribed and attended visits. Create Active, At risk, Done, and Dormant tags.
2. Add the **Physio visit (45 min)** calendar.
3. Create the **Patient journey** pipeline with Active, At risk, Done, and Dormant stages.
4. Import patients and map appointment and contact fields, including SMS opt-outs.
5. Turn on FC1 to FC6 one at a time, starting with appointment reminders.
6. Test each workflow with a staff phone number before using it with patients.

### n8n: allow 45-60 minutes

Have n8n access, your booking API URL, Twilio, Gmail, Google Sheets, and a staff test contact.

1. Import [the Full Course workflow](n8n/full-course-workflow.json).
2. Add Booking API, Twilio, Gmail, and Google Sheets credentials in n8n.
3. Point the HTTP node at your booking system and configure the sender, links, front-desk address, and log sheet.
4. Run once manually with staff test data. Check deliveries and the log, then set up deduplication by action ID.
5. Activate after testing.

## GoHighLevel workflows

| Workflow | Trigger and actions |
| --- | --- |
| FC1 Appointment reminders | A visit is booked. Check it is still booked and send reminders around 24 and 2 hours before it starts. |
| FC2 No-show rebook | A visit is marked no-show. Check for a later booking and offer to rebook. |
| FC3 Late cancel waitlist fill | An upcoming slot is late-cancelled. Email the front desk so it can contact the waitlist. |
| FC4 Dropout risk check-in | A patient with an incomplete plan has a long attendance gap or a high missed-visit rate. Check for a future booking and offer a next visit. |
| FC5 Plan complete review request | The final prescribed visit is attended. Congratulate the patient and request a review. |
| FC6 Dormant patient reactivation | The inactivity threshold is reached. Check for a future booking and recent plan completion before inviting the patient back. |

## n8n workflow configuration

Import `n8n/full-course-workflow.json`. It ships inactive and polls every 15 minutes. The booking API can return individual appointment objects or an object with an `appointments` array. Use the CSV field names from `BRIEF.md`.

Replace the booking URL, credential selections, Twilio sender, front-desk address, and message `[link]` placeholders with clinic settings. The generated planner uses the engine’s default clinic settings and assumes North American numbers for Twilio. Create an `Action log` sheet with these headers in the first row.

```text
action_id,patient_id,type,channel,send_at,value_cents
```

The sheet updates by action ID after delivery. The same action can qualify on successive polls, so configure send deduplication by action ID before activating this template for live recipients.

From the project root, regenerate the workflow with `node n8n/build.js` and run the engine tests with `node --test`.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Offline landing page and interactive demo |
| `GUIDE.md` | Clinic staff setup checklist |
| `rules.js` | Shared CSV parser, rules engine, fictional sample, and action exporter |
| `rules.test.js` | Rules engine tests |
| `n8n/build.js` | Workflow generator |
| `n8n/full-course-workflow.json` | Importable n8n template |
| `PRODUCT.md` | Buyer, offer, and upsells |
| `BRIEF-SITE.md`, `BRIEF.md`, `DESIGN.md` | Project specifications |

## Sources

- Published research on missed physiotherapy visits. [PubMed](https://pubmed.ncbi.nlm.nih.gov/38018761/)
- Industry estimates of early dropout and incomplete plans of care. [WebPT](https://webpt.com/blog/expectation-vs-reality-why-patients-really-drop-out-of-therapy)
- Industry estimate of the cost of a missed therapy visit. [Net Health](https://www.nethealth.com/blog/reduce-rehab-therapy-no-shows-why-missed-visits/)
