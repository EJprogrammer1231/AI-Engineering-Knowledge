---
name: web-responsive-design
description: Design, implement, or review responsive web layouts and components across phone, tablet, and desktop widths. Use for navigation, dashboards, tables, forms, dialogs, grids, overflow, touch behavior, and responsive verification in any web stack.
license: MIT
metadata:
  approval_status: APPROVED
  host_scope: CODEX_COMPATIBLE_AGENTS_ONLY
  provenance: references/SOURCES-AND-ATTRIBUTION.md
---

# Web Responsive Design

Create layouts that keep content, controls, and workflows usable as the available space changes. Apply this skill when implementing or reviewing a responsive page, component, or design system. For related concerns, also consult the repository's frontend consistency, typography, and color guidance.

## Workflow

1. Inspect the existing page, component, design tokens, and framework conventions. Identify supported browsers and any content or interaction constraints. If the repository supplies browser or screenshot tooling, use it; do not claim a render was checked when it was not.
2. Find the actual cause of narrow or wide layout failures: rigid widths, intrinsic minimum sizes, grid/flex children, long content, fixed positioning, or an interaction that assumes hover or a large screen.
3. Prefer fluid sizing and intrinsic layout behavior. For new interfaces, start with the narrow layout and add space when the content needs it. Follow an existing project's established direction when restructuring would add risk. Choose breakpoints where the content or interaction needs a different arrangement, not by device labels.
4. Make the smallest maintainable changes that preserve all information, actions, and existing states. Use component/container queries for a component responding to its own space when supported by the project's browser targets; use viewport queries for page-level changes. Media queries are valid when a real layout transition needs them.
5. Check the requested sizes and intermediate widths. Inspect rendered output when a browser is available; check overflow, wrapping, reading order, focus, and interaction at each changed state. Run the project's relevant checks and report what was and was not verified.

## Layout and components

- Use CSS Grid/Flexbox, wrapping, `minmax()`, `min-width: 0`, `max-width: 100%`, and relative or fluid sizing to let content fit. Use `clamp()` for bounded fluid type or spacing only when it improves the design. Avoid fixed viewport assumptions and page-level overflow clipping as a cosmetic fix.
- Reflow page regions into fewer columns as needed. Let sidebars become a disclosure, drawer, or in-flow section with a clear accessible control. Keep navigation operable by keyboard and pointer; communicate expanded state and retain visible focus.
- Let cards and product grids adapt to their container. Avoid forcing the same number of columns at every width. Keep product actions, prices, and key comparison information available when the card changes layout.
- Keep forms readable and operable: labels remain associated, inputs fit their container, validation messages wrap, focus is visible, and errors are not conveyed by color alone.
- Keep dialogs and drawers within the viewport, with reachable headings, close controls, content, and primary actions. When content exceeds available height, allow the dialog content to scroll without trapping essential controls off-screen.
- Prevent long words, URLs, identifiers, and numeric values from expanding unrelated columns. Use sensible wrapping or localized scrolling where preserving a value's format is necessary.
- For dense data, first consider reducing nonessential columns, stacking labeled values, or providing a compact view. A table may use its own clearly discoverable horizontal scroll region when two-dimensional comparison is necessary; preserve headers and indicate that more columns are available. Avoid making the whole page scroll sideways.
- Do not hide essential content or controls at narrow widths. Do not use `overflow-x: hidden` on the page to conceal a layout defect.

## Responsive review

Use the project’s acceptance sizes. If none are specified, check 320, 375, 430, 768, 1024, 1280, and 1440 CSS pixels as a practical sample, including widths between any layout transitions. These are test points, not prescribed breakpoints. Include browser zoom/reflow where accessibility is in scope.

Check at least:

- no unintended page-level horizontal overflow, clipped text, overlap, or unreachable controls;
- content order and labels remain understandable when regions stack, move, or collapse;
- navigation, menus, tables, forms, dialogs, and other changed components work with keyboard and pointer;
- long and realistic content, validation/error states, loading/empty states, and localized text where relevant;
- focus visibility, readable text, and usable pointer targets. WCAG 2.2 AA Target Size (Minimum) uses 24 by 24 CSS pixels or specified spacing exceptions; aim larger (around 44 pixels) for frequently used touch controls where the design permits;
- vertical-reading content reflows at the WCAG 2.2 Reflow criterion's 320 CSS-pixel equivalent, except for content that needs two-dimensional layout. A localized scroll area can be appropriate for a genuinely two-dimensional table or similar component.

Do not claim WCAG conformance based only on a visual resize check. Record the viewport sizes, tools, interactions, and relevant checks actually performed, plus any remaining limitations.

## References

- [Mobile-first design](references/mobile-first-design.md)
- [Intrinsic layouts](references/intrinsic-layouts.md)
- [Responsive components](references/responsive-components.md)
- [Testing and verification](references/testing-and-verification.md)
- [Framework guidance](references/framework-guidance.md)
- [Source review and attribution](references/SOURCES-AND-ATTRIBUTION.md)
- [Evaluation scenarios](references/EVALUATION.md)
