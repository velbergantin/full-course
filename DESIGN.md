# Full Course design

The page pairs editorial typography with the familiar visit punch card from a clinic front desk.

- Light mode uses off-white (#f6f8f7), deep ink (#15302b), and white cards with hairline borders. Teal (#0f7c6e) marks primary actions and completed punches. Coral (#e8604c) marks visit problems and risk. CSS color tokens switch to higher-luminance teal and coral on dark surfaces when the device prefers dark mode.
- Fraunces 600–700 is the display family with Georgia as a fallback. Atkinson Hyperlegible 400 and 700 is the body family with a system sans-serif fallback. Both load from one Google Fonts stylesheet with `display=swap`. Body text is 17px at 1.6 line height, with prose capped at about 68 characters per line. Dates and currency use monospace.
- Each patient card has a ticket notch and one punch per visit. Filled means attended, an X means no-show, half-filled means late cancel, a double ring means booked, and an empty outline means still to come.
- The four-step strip uses numbered holes that fill as visitors explore. The seven-step coach mark shows its own punch progress, moves focus into the tour, and restores focus when it closes.
- The hero card stack has a single entrance animation. Reduced-motion preferences disable it. At narrow widths the board and queue stack, the workflow copy wraps around its SVG arrows, and the coach mark docks at the bottom.
