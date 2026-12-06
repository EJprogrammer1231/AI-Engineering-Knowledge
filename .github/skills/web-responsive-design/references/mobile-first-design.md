# Mobile-first design

For a new page, first make the core content and actions work in the narrow space, then add columns, persistent navigation, or denser presentation as the content permits. This encourages a clear content priority and avoids treating a phone as a desktop canvas scaled down.

Mobile-first is a useful default, not a requirement to rewrite an existing desktop-first system. Follow local architecture when that is safer, and verify both ends of the range. Choose transitions from observed content pressure (for example, a navigation row wrapping or a form becoming too narrow), not device names. Always inspect widths just below and above each transition.

Keep all functions available when changing presentation. A collapsed navigation needs an operable button and an exposed expanded state; content removed from the first view must remain reachable. Hover-only actions need a keyboard and touch equivalent. See [responsive components](responsive-components.md).

WCAG 2.2 Reflow describes the relevant narrow-width check as 320 CSS pixels for vertically scrolling content, with exceptions for content that needs a two-dimensional layout. A practical project matrix can include larger phone widths too; those samples do not replace the 320 CSS-pixel reflow check where conformance is in scope. See [testing and verification](testing-and-verification.md).
