# Testing and verification

## Viewport sample

Use project-defined acceptance widths first. When none exist, sample 320, 375, 430, 768, 1024, 1280, and 1440 CSS pixels. These are observation points, not CSS breakpoints. Test near both sides of each transition and at an intermediate width to catch abrupt gaps. Also test a short viewport for dialogs, drawers, and sticky controls.

## Manual checks

1. Load realistic content, including long labels, large numeric values, and error or empty states.
2. Inspect the page and changed components for page-level overflow, clipped content, overlap, and unintended empty space. A component with intentional two-dimensional content (such as a comparison table) can have its own labeled scroll region.
3. Operate changed controls with keyboard and pointer. Check focus order/visibility, menu expansion and dismissal, form errors, dialog close and primary actions, and that all important information remains accessible.
4. Resize continuously or inspect widths around layout transitions; screenshot/render inspection is useful when available.
5. Run relevant project checks. Record browser/tool, viewport sizes, interactions, checks, and any untested behavior. Report visual review and automated test results separately.

For accessibility review, include WCAG 2.2 Reflow at 320 CSS pixels (or the equivalent 400% zoom scenario from a 1280 CSS-pixel viewport) and review Target Size (Minimum), including its exceptions. These checks do not alone establish conformance. Refer to the [W3C Reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow) and [Target Size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).
