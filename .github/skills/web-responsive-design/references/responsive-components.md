# Responsive components

## Navigation and sidebars

At narrow sizes, choose a clear compact pattern: wrap navigation, move it into a disclosure, or use an accessible drawer. Use a real button for toggling, expose its expanded state, preserve keyboard access and focus, and ensure the opened panel can be dismissed and does not cover required actions. Do not make pointer hover the only way to reveal navigation.

## Tables and dense data

Preserve relationships between headers and cells. When feasible, prioritize columns, stack values with visible labels, or let the user choose detail. If side scrolling is needed for comparison, confine it to the table region, make the scroll affordance apparent, and keep the page itself in normal reading flow. Do not remove data silently or assume that converting rows to cards is always clearer.

## Forms

Let fields fit the available width and arrange labels, hints, controls, errors, and actions in a legible order. Preserve programmatic label associations and logical focus order. Test validation text and long values, not only an empty form.

## Dialogs and drawers

Constrain size to the viewport, keep close and primary actions reachable, and let long content scroll in the appropriate region. Test keyboard entry, dismissal, focus return, and narrow-height conditions as well as narrow width. Preserve semantics and the project's established dialog primitive.

## Cards and product grids

Use available width to determine how many cards fit. Allow content-driven wrapping and avoid fixed card widths that create gaps or overflow. Ensure product name, price, status, and action remain visible and logically ordered in compact layouts.

## Text and controls

Use wrapping for long text where appropriate; preserve machine identifiers or numbers with localized scroll or break rules when arbitrary wrapping harms comprehension. Keep focus indicators visible, support keyboard operation, and meet applicable target-size requirements. Larger touch targets are often easier to use than the WCAG 2.2 AA minimum.
