# Full Course

Full Course is a clinic retention demo for physiotherapy and chiropractic practices. It turns appointment history into reminders, rebooking prompts, waitlist notifications, plan check-ins, review requests, and reactivation messages. Its value estimate represents fees at stake.

[Open the live demo](https://velbergantin.github.io/full-course/)

Open `index.html` locally for offline use. The demo starts on Monday at 9 AM at the fictional Northside Physio. Open any patient card or action to inspect the visit timeline and message, then approve or skip the action before exporting. CSV uploads are processed in the page. Decisions stay in browser memory for the open page and are included in the action CSV.

## GoHighLevel workflows

| Workflow | Trigger and actions |
| --- | --- |
| FC1 Appointment reminders | A visit is booked. Check it is still booked and send reminders around 24 and 2 hours before it starts. |
| FC2 No-show rebook | A visit is marked no-show. Check for a later booking and offer to rebook. |
| FC3 Late cancel waitlist fill | An upcoming slot is late-cancelled. Email the front desk so it can contact the waitlist. |
| FC4 Dropout risk check-in | A patient with an incomplete plan has a long attendance gap or a high missed-visit rate. Check for a future booking and offer a next visit. |
| FC5 Plan complete review request | The final prescribed visit is attended. Congratulate the patient and request a review. |
| FC6 Dormant patient reactivation | The inactivity threshold is reached. Check for a future booking and recent plan completion before inviting the patient back. |

## n8n setup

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
