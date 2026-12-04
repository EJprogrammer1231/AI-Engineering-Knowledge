# Evaluation Scenarios

Use these synthetic cases to evaluate whether the skill improves clarity without removing information or access. A passing result preserves real behavior and necessary data while simplifying only material that serves no distinct user purpose.

## 1. Dashboard with redundant headings and descriptions

- **Wrong:** A page titled “Overview” repeats “Overview” above every panel, and every panel has a generic sentence that restates its heading.
- **Change:** Keep headings that distinguish meaningful regions; remove exact repetitions and generic descriptions. Retain descriptions that explain metric definitions, freshness, or scope.
- **Keep:** All metrics, units, time ranges, actions, and navigation.
- **Verify:** Scan the page and confirm each region is identifiable and every retained description adds information.

## 2. Page with too many decorative icons

- **Wrong:** Each heading, label, and button has a decorative or inconsistent emoji/icon; some controls have no accessible name.
- **Change:** Remove icons without a recognition or scanning purpose; use one consistent icon family for the remainder. Give icon-only controls accessible names and useful tooltips.
- **Keep:** Icons that communicate a known state or action and all control behavior.
- **Verify:** Check names with accessibility inspection and operate controls by keyboard; ensure status is understandable without icons.

## 3. Excessive badges and colorful cards

- **Wrong:** Every card carries a vanity badge and unrelated accent color, even when all items are ordinary content.
- **Change:** Remove decorative badges and use the existing surface system with color reserved for real action, status, or selected state.
- **Keep:** Genuine status, warning, selection, category, or filter distinctions.
- **Verify:** Compare state meaning before and after; no real state should become ambiguous or color-only.

## 4. Data-heavy dashboard needs clearer hierarchy

- **Wrong:** Metrics, charts, activity, and actions compete at equal weight; every group is boxed, while useful details are tiny.
- **Change:** Order content by the decisions/tasks it supports, align values, group related data, and reduce unnecessary containers. Keep tables or lists where comparisons matter.
- **Keep:** All required data, definitions, date range, source/freshness notes, and access to secondary details.
- **Verify:** Complete representative tasks using realistic data; check scan order, comparison, scroll, and keyboard navigation.

## 5. Form with redundant labels and helper text

- **Wrong:** A field label, placeholder, and helper line all repeat the same generic phrase, but one non-obvious field also has a useful format constraint.
- **Change:** Remove only duplicate text; retain a visible label and the format constraint. Make the error clear and associated with its field.
- **Keep:** Label association, required/optional status, input values, validation, and information needed for correct entry.
- **Verify:** Fill and submit using keyboard; clear the placeholder and confirm the field remains understandable; trigger an error and confirm it explains the fix.

## 6. Quotation page with unnecessary explanatory text

- **Wrong:** A quotation page repeats generic process explanations beside every amount and action.
- **Change:** Remove repeated generic prose; keep concise labels and explain non-obvious calculations or consequential actions once, near the relevant content.
- **Keep:** Line items, quantities, unit prices, totals, currency, validity, revisions, terms, and send/accept state.
- **Verify:** A user can check the amount, understand its basis and validity, and identify the effect of each action without relying on removed prose.

## 7. Minimal interface accidentally removes important information

- **Wrong:** A cleanup removes units, status labels, secondary data, empty-state actions, or a link to full details.
- **Change:** Restore facts or provide an obvious accessible path to them; reduce visual emphasis instead of deleting necessary information.
- **Keep:** Anything required to decide, act safely, compare, understand state, or recover from failure.
- **Verify:** Walk through representative user tasks and compare required facts/actions against the original; confirm all hidden details remain discoverable.

## 8. Visually minimal but inaccessible interface

- **Wrong:** Labels are placeholder-only, low-contrast metadata hides errors, icon-only controls are unnamed, or focus styling was removed.
- **Change:** Restore labels, contrast, focus indicators, semantic structure, and non-color state cues. Keep decoration minimal around those functional elements.
- **Keep:** The intended restrained visual direction and all meaningful functionality.
- **Verify:** Keyboard-only navigation, accessible-name inspection, error-state use, and contrast checks for relevant text and controls. Do not claim conformance without an appropriate audit.
