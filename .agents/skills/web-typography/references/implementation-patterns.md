# Web Typography Implementation Patterns

These snippets are starting points. Adapt names, font files, routes, and conventions to the existing project. They do not bundle fonts or assume a specific font family.

## HTML and CSS

Use semantic elements for meaning and CSS tokens for visual roles. The example uses system stacks so it works without an external font request:

```html
<main class="reading-layout">
  <article>
    <p class="eyebrow">Field notes</p>
    <h1>Typography follows the reader</h1>
    <p class="lead">A short introduction that sets context before the article.</p>
    <p>Body copy uses a readable measure and can grow with the user's text settings.</p>
  </article>
</main>
```

```css
:root {
  --font-display: Georgia, "Times New Roman", serif;
  --font-body: system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: ui-monospace, "SFMono-Regular", Consolas, monospace;

  --text-xs: 0.8125rem;
  --text-sm: 0.9375rem;
  --text-md: 1rem;
  --text-lg: clamp(1.125rem, 1rem + 0.5vw, 1.375rem);
  --text-xl: clamp(1.5rem, 1.2rem + 1.5vw, 2.25rem);
  --text-display: clamp(2.25rem, 1.4rem + 4vw, 4.5rem);
}

body {
  margin: 0;
  font-family: var(--font-body);
  font-size: var(--text-md);
  line-height: 1.6;
}

.reading-layout {
  padding-inline: clamp(1rem, 5vw, 4rem);
}

article {
  max-width: 68ch;
  margin-inline: auto;
}

h1, h2, h3 {
  font-family: var(--font-display);
  line-height: 1.15;
  text-wrap: balance;
}

h1 {
  max-width: 18ch;
  font-size: var(--text-display);
  letter-spacing: -0.025em;
}

.lead { font-size: var(--text-lg); line-height: 1.5; }
.eyebrow { font-size: var(--text-xs); letter-spacing: 0.06em; }
code, pre { font-family: var(--font-mono); }
```

`text-wrap: balance` is progressive enhancement. Do not use `text-wrap: pretty` or other newer typography features as a required behavior without checking supported browsers and a fallback. Keep line-height unitless so it scales with text size. `ch` measures the width of the `0` glyph and is a practical measure hint, not a literal character counter.

## React

Keep styles in the project's existing CSS/module/styling system. A minimal semantic component can consume shared tokens:

```jsx
export function ArticleHeader({ eyebrow, title, summary }) {
  return (
    <header className="article-header">
      {eyebrow && <p className="article-header__eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {summary && <p className="article-header__summary">{summary}</p>}
    </header>
  );
}
```

Avoid per-component arbitrary font families and sizes. Put role tokens in the shared theme and keep heading level semantic to document structure, not chosen for visual size.

## Tailwind CSS

Map roles into the project's existing Tailwind configuration or CSS-first theme. Example utility classes using arbitrary fluid values are illustrative; prefer named tokens when the project maintains a design system:

```jsx
<article className="mx-auto max-w-[68ch] px-4 text-base leading-relaxed">
  <p className="text-xs tracking-wide">Field notes</p>
  <h1 className="mt-3 max-w-[18ch] font-display text-[clamp(2.25rem,calc(1.4rem_+_4vw),4.5rem)] leading-[1.15] tracking-[-0.025em]">
    Typography follows the reader
  </h1>
  <p className="mt-5 text-[clamp(1.125rem,calc(1rem_+_0.5vw),1.375rem)] leading-normal">
    A short introduction that sets context before the article.
  </p>
</article>
```

Tailwind versions differ in how custom theme tokens are declared. Check the installed version and existing configuration before editing it; do not add a parallel token system.

## Next.js

When the project already uses `next/font`, local fonts can be self-hosted and optimized by the framework. Confirm that the selected font license permits the planned use, only include needed weights/subsets, and use a fallback. This example assumes the project owns a properly licensed WOFF2 file:

```tsx
// app/fonts.ts
import localFont from "next/font/local";

export const bodyFont = localFont({
  src: "./fonts/body-variable.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-body",
  fallback: ["system-ui", "sans-serif"],
  // Match the range and style declarations to the actual font file.
});
```

Apply the generated class or CSS variable in the root layout according to the installed Next.js version. Do not fetch an arbitrary remote font or copy a font asset into the repository without license and provenance review.

## Loading CSS web fonts

For a self-hosted, licensed WOFF2 file, declare the real weight range and language subset accurately. Avoid requesting every weight when a variable font covers the required range:

```css
@font-face {
  font-family: "Project Sans";
  src: url("/fonts/project-sans-latin.woff2") format("woff2");
  font-style: normal;
  font-weight: 400 700; /* Only for a variable font with this supported range. */
  font-display: swap;
  unicode-range: U+0000-00FF; /* Example Latin subset; add suitable subsets as needed. */
}
```

Use a separate `@font-face` declaration for a static face or different script subset. Preload only a font that is critical to above-the-fold rendering, use the exact URL and `crossorigin` behavior expected by the host, and verify that the preload is actually used. For a variable font, include axes only when useful; excessive axes add complexity and can make font matching inconsistent.

Fallback metric overrides such as `size-adjust`, `ascent-override`, and `descent-override` may reduce layout shifts when carefully measured. They are not universal constants: verify rendered line breaks across target browsers before adopting them. Monitor layout shift in the actual page rather than assuming `font-display` alone prevents it.
