# Brief 3: Make the Full Course demo easy to follow (guided walkthrough + design polish)

Goal: a clinic owner who has never seen this tool understands it in 60 seconds and can use every part without help. Keep the punch-card design in `DESIGN.md` (teal #0f7c6e, coral #e8604c, off-white #f6f8f7). Do not change `rules.js` behaviour. Do not read `.env` or credentials. Do not read outside this folder. Do not commit.

## Design direction
"Clinic punch card, editorial-utilitarian". Memorable anchor: a punch card whose holes get punched as the user moves through the walkthrough.
- Fonts: Google Fonts `Fraunces` (display, headings, 600-700) and `Atkinson Hyperlegible` (body, 400/700), loaded with one `<link>` and `display=swap`, with system fallbacks. Update DESIGN.md to match.
- All colors as CSS variables. One dominant tone (teal), one accent (coral), neutral off-white/ink. Add dark-mode tokens under `prefers-color-scheme: dark`.
- Larger, calmer type: body 17-18px, line-height 1.6, max line length ~68ch. Generous section spacing. One strong entrance animation on the hero cards only; respect `prefers-reduced-motion`.

## 1. "Use this demo in 60 seconds" strip (right under the hero)
Four numbered steps as punch-card holes in a row, each a link that scrolls to and briefly highlights its target:
1. Read the numbers (stat strip)
2. Open a patient card (board)
3. Check the message queue (actions)
4. Approve, skip, or export (detail panel + export)
Plus a primary button "Start guided tour".

## 2. Guided tour (vanilla JS, no library)
- Spotlight overlay with a coach-mark bubble: title, 1-2 plain sentences, "Step N of 7", Back / Next / Skip tour. A mini punch card in the bubble punches one hole per step.
- Steps: stat strip; one at-risk punch card (explain the holes); the card detail panel (opens it automatically); the action queue; Approve/Skip; Upload CSV / Download sample / Export; the 6 workflows diagram.
- Keyboard: Esc closes, arrows move, focus goes into the bubble and returns to the trigger after. `aria-live` announces each step. Works at 390px (bubble docks to the bottom of the screen).
- Store "tour done" in localStorage inside try/catch; first visit shows a small dismissible "New here? Take the 60-second tour" toast, not an auto-start.

## 3. Plain-language helpers in the demo
- Legend above the board: what each hole means (filled = attended, X = no-show, half = late cancel, ring = booked, empty = still to come).
- One-line explanation under each status column (Active, At risk, Done, Dormant).
- Each action-type badge has a visible short description (not only a tooltip) in the detail panel, plus "What happens next" (e.g. "If they rebook, the reminder flow takes over").
- Empty state for the queue ("Nothing due right now. That's the goal.").
- Upload help: a collapsible "What should my CSV look like?" with the required columns, one example row, and a "Download sample CSV" button (build it from `SAMPLE_CSV`). Parse errors listed in plain words with row numbers.

## 4. "Set it up in your clinic" section (replace or extend How it works)
Two tabs, each a numbered checklist with what you need and roughly how long:
- GoHighLevel: create custom fields and tags, add the "Physio visit (45 min)" calendar, create the "Patient journey" pipeline, import patients, turn on FC1-FC6 one by one starting with reminders, test with a staff phone number.
- n8n: import `n8n/full-course-workflow.json`, add Booking API / Twilio / Gmail / Google Sheets credentials, point the HTTP node at the booking system, run once manually, then activate.
Keep the 6-workflow SVG diagram.

## 5. Short FAQ (5 items, `<details>`)
Will it text patients who opted out? Does it work without GHL? What data does it need? Is patient data stored anywhere by this demo? (No, it runs in the browser.) What does the pilot cost?

## 6. Docs
- `README.md`: add a "Walkthrough" section (the same 4 steps + tour) and a "Set up" section mirroring section 4.
- New `GUIDE.md`: a one-page setup guide for clinic staff, plain language.

## Verify
- `node --test` passes.
- Write `.tmp-check.js` or use a quick Node/HTML check that the page has no duplicate ids and every tour target id exists.
- Report the list of changes and any assumptions in `UX-CHANGES.md`.
