# Palette and Theme Method

Use this sequence to turn product context into a system, not a list of unrelated swatches.

## 1. Establish constraints

Record what is known: product and task, audience, brand assets, content density, dominant workflows, target devices, locale, light/dark requirements, existing component library, and any contrast or user preference requirements. Inspect existing screens and tokens first. Keep confirmed needs separate from assumptions. Industry conventions are hypotheses to test against the product and brand; finance does not have to be blue, healthcare does not have to be green, and a PC builder does not have to be black/neon.

## 2. Choose a visual direction

Choose one main hue family or neutral-first direction that supports the product's purpose. Decide whether the brand is warm, cool, earthy, technical, premium, playful, or intentionally restrained. Consider cultural interpretation and avoid encoding culturally sensitive meanings by color alone. Distinguish adjacent products by identity rather than reusing a default blue palette everywhere.

Use a color harmony (monochromatic, analogous, complementary, or triadic) as a starting relationship, not a guarantee of legibility. Usually one hue carries the main brand identity; secondary hues should have clear jobs. Keep neutrals as the visual majority for information-dense application interfaces. A 60/30/10 split can diagnose overuse, but it is not a required screen-area formula.

## 3. Build role families

Create role families before assigning individual components:

- **Brand:** primary, secondary, accent, link, and their foreground-on-fill colors.
- **Canvas and surfaces:** background, surface, surface-muted, elevated surface, and paired foreground values.
- **Structure:** border, subtle divider, disabled treatment, and focus indicator.
- **Meaning:** success, warning, danger, and info, each with foreground and (when needed) subtle fill/border variants.
- **Data:** categorical series and, when appropriate, sequential and diverging scales.

Give every token one stable semantic job. `primary` can change from theme to theme; its meaning does not. Use `on-*` pairs where needed so controls do not assume that white text works on every brand hue. Muted text still needs to meet its text contrast threshold.

## 4. Generate and tune scales

When creating a tonal ramp, OKLCH is a useful authoring space: `L` describes perceptual lightness, `C` chroma (colorfulness), and `h` hue angle. Start from the brand seed, vary lightness in useful steps, reduce chroma near very light/dark extremes when needed, and inspect gamut clipping in target browsers. Equal numeric steps do not guarantee equal-looking colors or accessible combinations. Verify every applied pair after choosing the role mapping.

Use hex, RGB, HSL, design-tool swatches, or the project's established tokens if the target cannot accept OKLCH. Keep source values in the project's supported format, avoid unnecessary runtime conversion, and provide fallbacks only when required by supported browsers.

## 5. Design dark mode as its own mapping

Map each semantic role independently. Use a dark canvas, visibly separated surfaces, readable off-white foregrounds, borders that remain detectable without becoming noisy, and adjusted brand/status chroma and lightness. Raised dark surfaces often need to become lighter than the base surface or use borders to communicate structure; choose what fits the established component language. Do not reverse a light ramp mechanically. Recheck contrast, focus, status, charts, and disabled states in both modes.

## 6. Adapt by product and workflow

Treat examples as starting hypotheses, not prescriptions:

- **SaaS and developer tools:** restrained neutrals with one recognizable brand accent; keep dense data and long sessions comfortable.
- **PC quotation, inventory, and admin:** durable neutral surfaces for tables/forms, distinct action hierarchy, and clear stock/quote states; use hardware-inspired hues only when they match the brand.
- **E-commerce:** let product photography and merchandising lead; use a distinct brand accent for purchase actions without competing with price, sale, or availability information.
- **Finance:** prioritize precise numeric hierarchy and trustworthy status communication; do not imply risk or certainty by hue alone.
- **Healthcare:** make alerts and patient statuses clear and redundant; account for stress, varied users, and color vision differences.
- **Education:** support sustained reading and age/audience needs; use color to aid navigation, not distract from lessons.
- **Dashboards/admin:** preserve a neutral baseline, use semantic states sparingly, and assign stable meanings to chart series across views.

If the brand guide conflicts with legibility, preserve recognition where possible but adjust the text/fill pairing or create an accessible companion tone. Explain material deviations.

## 7. Implement the mapping

Expose semantic roles through the existing token system. Framework-neutral CSS example:

```css
:root {
  color-scheme: light;
  --color-primary: #2456a6;
  --color-on-primary: #ffffff;
  --color-background: #f6f8fb;
  --color-foreground: #182230;
  --color-surface: #ffffff;
  --color-surface-muted: #edf1f6;
  --color-border: #c9d2df;
  --color-muted: #526174;
  --color-success: #17633a;
  --color-warning: #815000;
  --color-danger: #a4262c;
  --color-info: #155b82;
  --color-focus: #174ea6;
}

[data-theme="dark"] {
  color-scheme: dark;
  --color-primary: #91baff;
  --color-on-primary: #14243d;
  --color-background: #111821;
  --color-foreground: #e8edf3;
  --color-surface: #1a2531;
  --color-surface-muted: #253342;
  --color-border: #455568;
  --color-muted: #b0bdcb;
  --color-success: #72d59a;
  --color-warning: #f2c66d;
  --color-danger: #ff9a9d;
  --color-info: #7cc9ed;
  --color-focus: #a4c7ff;
}
```

These values are illustrative and not contrast-validated. Replace them with the project's measured token set. In React, read tokens through CSS variables, the existing theme provider, or the current styling library. In Tailwind, map utilities to semantic CSS variables using the version already installed. In CSS Modules, consume the same global roles rather than defining a second palette. Do not add a theme library just to define colors.
