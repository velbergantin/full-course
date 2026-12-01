# Full Course UX changes

- Added four numbered walkthrough links that spotlight their sections, plus a seven-step guided tour with progressive punches, keyboard navigation, automatic detail previews, focus restoration, and a dismissible first-visit invitation.
- Updated the visual design with Fraunces and Atkinson Hyperlegible, light and dark palettes, larger body type, and a single reduced-motion-aware hero entrance. The coach mark docks at the bottom on narrow screens.
- Added a visit-punch legend, status explanations, action descriptions and next steps, and queue empty-state copy. The fourth walkthrough link points to the review and export controls.
- Added CSV format help, a fictional example and downloadable sample generated from the existing sample data, and readable validation errors with row numbers.
- Added keyboard-accessible GoHighLevel and n8n setup tabs and five FAQs. Kept the six-workflow diagram and moved its text into responsive HTML around the SVG arrows.
- Updated DESIGN.md and README.md and added GUIDE.md for clinic staff.

## Assumptions

- Setup estimates are 60–90 minutes for GoHighLevel and 45–60 minutes for n8n, assuming staff have the required access and clinic settings.
- The tour uses fictional examples when an uploaded file has no at-risk patient or no action to demonstrate. Approve and Skip are previewed during the tour. Staff can record decisions in the regular demo afterward.
- Finishing, skipping, closing the tour, or dismissing the invitation suppresses future invitations when browser storage is available. Launching the tour from the invitation returns focus to the main tour button because the invitation is dismissed.
- The pilot FAQ follows the existing offer. Ongoing pricing is agreed with the clinic.

## Verification

- All 15 tests passed with `node --test`.
- A Node HTML check found 58 unique IDs and all seven tour targets. Internal anchors resolved, the inline script compiled, and the displayed example parsed as one appointment without errors.
- A simulated DOM check exercised all seven steps, Left/Right navigation code via the Right arrow, Escape, focus restoration, completion storage, action decisions, and setup tabs. The 390px layout and spotlight placement were not visually verified in a browser.
- `git diff --check` passed and `rules.js` matches HEAD.

## Review fixes

- Unified visit markers across the legend, hero cards, and demo board. An X marks a no-show, a half-filled circle marks a late cancel, a filled circle marks attendance, a ring marks a booking, an empty circle marks a future visit, and a dashed circle marks a standard cancellation. Updated the tour copy to match.
- Added a read-only preview to steps 3 and 5 with up to three recent visits, the selected action message, the current decision, and what Approve and Skip do when an action is available.
- Added compact spotlight targets when a section is taller than the space above the coach. The workflow step spotlights the first card and prompts users to scroll down to see all six. Adjusted hero card width to account for the staggered layout.
- All 15 Node tests passed. Headless Chrome checks at 390 × 600 and 390 × 844 found no horizontal scrolling across the seven tour steps and confirmed each selected target fit above the coach. The browser checks used local assets and fallback fonts.
