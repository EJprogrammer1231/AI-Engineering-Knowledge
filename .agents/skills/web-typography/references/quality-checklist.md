# Web Typography Quality Checklist

Use this checklist during implementation or review. Record checks that apply to the page and note anything that was not evaluated.

## Purpose, choice, and hierarchy

- [ ] Font choices fit the product, audience, reading context, brand, language coverage, and existing design system.
- [ ] Display, heading, body, label, caption, and monospace roles have a clear purpose.
- [ ] Each family has the weights/styles actually needed; pairings have visual and functional reasons.
- [ ] Heading semantics and visual hierarchy are both clear.
- [ ] Font licenses and intended web embedding/bundling uses are verified from authoritative font sources.

## Scale and readability

- [ ] Text roles use reusable tokens rather than scattered arbitrary values.
- [ ] Fluid `clamp()` values have useful minimum and maximum sizes and remain usable at zoom and narrow widths.
- [ ] Paragraph measure, line-height, paragraph spacing, and heading wrapping are checked with realistic content.
- [ ] Text density does not crowd labels, controls, data tables, or captions.
- [ ] Responsive behavior is inspected at narrow and wide viewports, including long headings and unbreakable text.
- [ ] Required scripts, diacritics, punctuation, numeral forms, and right-to-left behavior are checked with representative content.

## Loading and performance

- [ ] Only required font files, styles, weights, and subsets are requested.
- [ ] WOFF2 is used when supported by the project's target browsers; variable fonts are used only when they reduce requests or provide needed axes.
- [ ] Fallback stacks are appropriate and do not conceal missing glyphs.
- [ ] `font-display` behavior and font-driven line shifts are reviewed; critical preload is justified and used.
- [ ] External font providers and privacy/network implications match project requirements.

## Accessibility

- [ ] Text/background contrast is checked against the applicable WCAG level and exact rendered colors. For WCAG 2.2 AA, typical text thresholds are 4.5:1 for normal text and 3:1 for large text; confirm criterion definitions and exceptions for the case.
- [ ] Text remains readable at 200% zoom and vertically scrolling content reflows without loss of content or functionality at a 320 CSS-pixel viewport width, as applicable to WCAG 1.4.10.
- [ ] User text-spacing overrides do not clip, overlap, or hide content (WCAG 1.4.12).
- [ ] Text can scale with browser settings; no essential text is rasterized or clipped at larger sizes.
- [ ] Essential information does not depend only on weight, capitalization, color, or tiny secondary text.
- [ ] Thin weights are tested against the actual background and display conditions.

WCAG success criteria describe outcomes rather than prescribing one universal font family, size, or paragraph measure. Verify conformance against the current standard and the project's applicable requirements; this checklist is a review aid, not a conformance claim.
