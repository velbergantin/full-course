# Brief 2: Full Course demo site, n8n workflow, docs

Context: `rules.js` (done, `globalThis.FullCourse`) is the clinic retention rules engine for physio/chiro clinics. Read `BRIEF.md` for its API and `DESIGN.md` for the look. Sibling projects to copy the pattern from are NOT available; build from scratch. No network. Do not read `.env` or credentials. Do not read outside this folder. Do not commit.

## 1. `index.html` (single static page, no build step, loads `rules.js` with a classic script tag)
Follow `DESIGN.md` exactly (punch-card design). Ad-style landing page for clinic owners, sections in order:
1. Sticky nav: logo "Full Course" + links Why, Demo, How it works, Pilot.
2. Hero: eyebrow "For physio and chiro clinics", headline "Every patient finishes their plan of care.", one-paragraph lede, buttons "Run the demo" and "See the GHL + n8n setup", and a stack of 2-3 punch cards rendered from the sample data (one at risk). Below: a 4-stat strip computed live from `plan()` on `SAMPLE_CSV` at `SAMPLE_NOW`: actions due, patients at risk, no-show rate, value protected.
3. Why: three evidence tiles with source links, worded honestly as study or industry figures:
   - "20-50% of physio visits are missed in published studies" — https://pubmed.ncbi.nlm.nih.gov/38018761/
   - "About 1 in 5 patients drop out within the first 3 visits; about 70% never finish their plan (industry estimate)" — https://webpt.com/blog/expectation-vs-reality-why-patients-really-drop-out-of-therapy
   - "A missed visit costs a clinic about $160-200" — https://www.nethealth.com/blog/reduce-rehab-therapy-no-shows-why-missed-visits/
4. Live demo ("Monday 9 AM at Northside Physio, fictional data"): a board of punch cards grouped by patient status (Active, At risk, Done, Dormant), and an action queue listing `actions` sorted by sendAt with type badges. Clicking a card or an action opens a detail panel: visit timeline (attended / no-show / late cancel / booked), the exact message, channel (sms/email/suppressed), send time, value. Buttons Approve / Skip (decisions stay in the browser; say "Demo only: included when you export"). Footer: load your own CSV, reset sample, export actions CSV via `toActionsCSV`, show parse errors.
5. How it works: an inline SVG diagram of the 6 GoHighLevel workflows (FC1 Appointment reminders, FC2 No-show rebook, FC3 Late cancel waitlist fill, FC4 Dropout risk check-in, FC5 Plan complete review request, FC6 Dormant patient reactivation) each with trigger -> key actions, plus a line "Built and tested in a GoHighLevel sandbox (fictional patients). Also available as an n8n workflow for clinics without GHL." and a download link to `n8n/full-course-workflow.json`. Placeholder `<img>` slots for screenshots at `portfolio/ghl_*.png` are NOT allowed; use the SVG only.
6. Rules table: the 7 action types, when they fire, and the value counted.
7. Pilot: "First clinic free for 30 days in exchange for a testimonial and a referral", then setup + monthly on the clinic's own GHL or n8n. CTA link https://github.com/velbergantin.
8. Footer: "Full Course · portfolio demo by Vel. Clinic, patients and messages are fictional."
Requirements: escape all CSV-derived text; no horizontal scroll at 390px; keyboard focus styles; `prefers-reduced-motion` respected; no external scripts or fonts; times shown in the sample's time zone (America/New_York) for the sample and the viewer's for uploads.

## 2. `n8n/full-course-workflow.json`
An importable n8n workflow (valid JSON, typeVersions: scheduleTrigger 1.2, set 3.4, httpRequest 4.2, code 2, if 2.2, googleSheets 4.5, twilio 1, gmail 2.1). Flow: Schedule (every 15 min) -> HTTP Request to the clinic's booking system API (placeholder URL, header auth credential "Booking system API key") returning appointments in the CSV columns -> Code node "Plan actions" that embeds the full text of `rules.js` (wrap as `const module = { exports: {} };` + rules.js + `const R = module.exports;`, then build CSV from items, `R.parseCSV`, `R.plan(..., { now: Date.now() })`, return one item per action whose sendAt <= now + 15 min) -> IF channel is sms -> Twilio send SMS / else IF channel is email -> Gmail send -> Google Sheets "Action log" appendOrUpdate keyed on action id (never writes a decision column). Use `REPLACE_ME` credential ids. Write a tiny Node script `n8n/build.js` that generates this JSON from `rules.js` so it can be regenerated, and run it.

## 3. Docs
`README.md` (what it is, live demo URL https://velbergantin.github.io/full-course/, the 6 GHL workflows, the n8n version, files, sources), `PRODUCT.md` (buyer: physio/chiro clinic owner or GHL agency; problem; promise; offer; upsells), `.gitignore` (.env, .tmp/, node_modules/, credentials.json, token.json).

## Verify
`node --test` still passes. Run a Node check that `n8n/full-course-workflow.json` parses and that its Code node, run with a mocked `$input`, returns actions for the sample. Report what you built and any assumptions.
