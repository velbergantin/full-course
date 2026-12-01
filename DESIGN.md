# Design: plan-of-care punch card

The page should feel like a calm clinic, built around one object: the visit punch card a patient gets at the front desk.

- **Ground:** clinical off-white (`#f6f8f7`) with white cards, 1px hairlines (`#dde5e2`), 14px radii, and soft shadows.
- **Ink:** deep slate (`#15302b`), muted (`#4f6660`).
- **Brand:** teal (`#0f7c6e`) for punched visits, calm actions and links.
- **Accent:** one coral (`#e8604c`), used only for risk: at-risk cards, money at stake, missed visits. Amber (`#c98a12`) marks "due soon".
- **Type:** a rounded humanist sans for headlines (system "Segoe UI Variable Display" / "SF Pro Rounded" / Nunito fallback stack, weight 700, tight tracking), system sans for body text, and tabular monospace for dates and money.
- **Signature object:** the punch card. Each patient is a card with a row of circles, one per prescribed visit: filled teal = attended, hollow = still to come, coral ring = missed, coral cross = late cancel. A ticket notch on the left edge. A "next visit" stamp, or an "AT RISK" coral tab.
- **Hero:** the headline "Every patient finishes their plan of care." beside a short stack of 2-3 punch cards, one of them at risk.
- **Demo:** a board of punch cards grouped by status (Active, At risk, Missed, Done, Dormant), plus an action queue showing the reminders and messages the system will send. Open a card to see its visit timeline and the exact message, then approve or skip it.
- **How it works:** the GHL workflow list (real screenshots from the sandbox) and an n8n diagram for clinics without GHL.
- **Motion:** a punch animation when a visit circle fills, and nothing else. It is off when the user prefers reduced motion.
- **Mobile:** cards stack in one column, the action queue moves below them, and there is no sideways scrolling.
