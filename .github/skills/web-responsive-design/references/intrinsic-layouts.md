# Intrinsic layouts

Let available space and content participate in layout before adding a breakpoint. Grid and flex wrapping, `minmax()`, `auto-fit`/`auto-fill`, fluid tracks, and sensible maximum widths can handle many changes without device-specific rules. Check the actual minimum size of children: `min-width: 0` can let a grid or flex item shrink so its text can wrap rather than forcing its parent wider.

Use `clamp()` for values that should scale within understandable bounds, such as a heading or page gutter. Avoid fluid values that grow without a useful limit or become too small at zoom. Give images and media a container-aware maximum width while preserving aspect ratio.

Container queries are useful when a reusable component needs to respond to its own allocated width. Viewport media queries remain appropriate for page composition and for structural changes that depend on the viewport. Check the project's browser support before choosing newer CSS features and provide a fallback consistent with the supported browsers.

Avoid treating any technique as a universal rule: intrinsic sizing does not remove the need to test, and some content genuinely needs a distinct layout at a content-driven threshold. See [MDN container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries) and the source review for upstream limitations.
