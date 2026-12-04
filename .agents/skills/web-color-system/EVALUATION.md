# Skill Evaluation

Date: 2026-12-04. These are task simulations of the skill instructions, not browser screenshots or user studies. Contrast results are calculated using the WCAG 2 relative-luminance formula in `references/accessibility-and-charts.md`; they apply only to the listed opaque sRGB pairs.

## Scenarios and observed results

| Test | Scenario and output | Evaluation result |
|---|---|---|
| 1 — SaaS dashboard | Professional B2B analytics theme: cool-neutral canvas, white surfaces, navy foreground, clear blue action/link color, green/amber/red status roles. `#243247` on `#FFFFFF` = 12.95:1; white on `#1D4ED8` = 6.70:1. | **Pass.** Restrained neutrals support dense data; actions and statuses have distinct semantic roles; the chosen text and primary-button pairs exceed WCAG AA normal-text contrast. Palette choice is contextual rather than a universal SaaS default. |
| 2 — PC builder application | PC quotation, inventory, and admin theme: green-black text, warm-neutral surfaces, forest primary for quote actions, separate orange stock-warning and red destructive roles. `#183128` on `#F5F7F2` = 12.90:1; white on `#365314` = 8.73:1. | **Pass.** Neutral table/form canvas supports long sessions; warning, danger, and primary action remain distinct; sample body and button pairs exceed AA and the white button label also exceeds AAA normal text. These task-simulation values are illustrative, not a review of an actual project. |
| 3 — E-commerce | Distinct warm editorial/retail direction: parchment-like neutral canvas, dark ink, deep terracotta purchase action, gold reserved for promotion accents. `#3B241D` on `#FFF9F2` = 13.79:1; white on `#9A3412` = 7.31:1. | **Pass.** Visual direction differs from the other examples; product photography remains primary; purchase, promotion, and availability meanings are not assigned to a single interchangeable accent. Sample pairs pass AA, and the CTA label passes AAA normal-text contrast. |
| 4 — Dark mode | Companion dark SaaS mapping: `background #0D1117`, `surface #161B22`, `surface-muted #21262D`, text `#E6EDF3`, muted `#9EADBD`, primary `#6EA8FE`, on-primary `#0B1220`. `#E6EDF3` on `#0D1117` = 16.02:1; `#9EADBD` on `#161B22` = 7.55:1; `#0B1220` on `#6EA8FE` = 7.75:1. | **Pass.** Surfaces and text are purposefully remapped; primary becomes lighter, base surfaces are distinct, and the mode is not produced by inversion. Listed pairs meet AA; all three exceed AAA normal-text contrast. |
| 5 — Accessibility | Checked the representative text and primary interactive pairs above. Compared outcomes with WCAG 2.2 thresholds: AA normal text 4.5:1, AAA normal text 7:1; non-text UI component contrast 3:1 where applicable. | **Pass for listed pairs.** Every listed text pair meets AA; muted-on-dark passes AAA too. This does not validate all possible surfaces, focus rings, state variants, browser rendering, text sizes, or full WCAG conformance. Those checks are required on an implementation. |
| 6 — Chart colors | Proposed six-series categorical set `#184E77`, `#8A4B08`, `#2D6A4F`, `#6D3A75`, `#0B7285`, `#9C2C32`; sequential blue scale `#EDF4FA → #B8D4E8 → #6FA6CC → #2C6E9F → #123D5A`. Require stable series mappings, labels/markers, and test in both themes. | **Pass with implementation check required.** Categorical roles and the ordered sequential ramp are supplied; instructions forbid color-only meaning. Swatch choice alone does not establish perceptual or color-vision accessibility; actual chart background, lines, labels, and color-vision simulations still need review. |

## Evaluation rubric

- **Design suitability:** each direction follows a distinct product purpose and preserves brand/audience constraints.
- **Consistency:** semantic roles and repeated chart meanings remain stable across components and modes.
- **Semantic correctness:** primary, status, structural, and focus roles do not conflict; non-color cues supplement important meaning.
- **Accessibility:** real foreground/background pairs are calculated against applicable WCAG thresholds; results are qualified to the tested pairs.
- **Implementation practicality:** no new dependency; roles map to CSS variables and can be consumed by React, Tailwind, and CSS Modules through existing architecture.
- **Reusability:** six tests cover distinct product types, dark mode, contrast, and chart families; guidance directs agents to inspect the actual target project.

## Limits

These tests are prompt-level simulations with explicit sample pairs. They do not prove subjective quality, cultural fit, full colorblind safety, browser gamut behavior, a complete component implementation, assistive-technology behavior, or user preference. The sample palettes are evaluation fixtures, not upstream imports or guaranteed production-ready themes.
