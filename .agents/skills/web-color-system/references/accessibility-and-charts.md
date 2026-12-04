# Accessibility, Contrast, and Charts

## WCAG contrast requirements

Calculate the contrast of the actual rendered foreground and background colors using WCAG relative luminance. For sRGB, linearize each channel `c` (0–1): use `c / 12.92` when `c <= 0.04045`, otherwise `((c + 0.055) / 1.055) ^ 2.4`. Relative luminance is `0.2126 R + 0.7152 G + 0.0722 B`. Contrast is `(lighter luminance + 0.05) / (darker luminance + 0.05)`.

For WCAG 2.2:

| Content | AA | AAA |
|---|---:|---:|
| Normal text | 4.5:1 | 7:1 |
| Large text (at least 24 CSS px regular or about 18.67 CSS px bold) | 3:1 | 4.5:1 |
| Non-text UI components and meaningful graphical objects (SC 1.4.11) | 3:1 | No separate AAA threshold in SC 1.4.11 |

Do not round a failing value up to the threshold. Contrast exemptions and special cases are defined by WCAG; do not invent one because a treatment is muted, branded, disabled-looking, or attractive. Check text on each actual surface, including tinted rows, badges, controls, and overlays. A brand fill that passes with white button text may still fail as small brand-colored text on white.

WCAG contrast is not a full readability assessment. Check text size/weight, spacing, focus visibility, zoom, and user settings separately. Meet WCAG 2.2 AA Success Criterion 2.4.7 for keyboard focus visibility; apply 2.4.11 focus-not-obscured requirements where relevant. If the user requires AAA, check its stricter text thresholds and applicable criteria explicitly. APCA can be a supplementary design diagnostic but is not a replacement for WCAG 2.x conformance criteria.

## States and color vision

- Do not communicate error, success, selection, stock availability, or chart meaning by hue alone. Add labels, icons, patterns, line styles, shapes, or position.
- Check common color-vision deficiencies and grayscale/low-quality display cases for meaningful distinctions.
- Provide a visible keyboard focus indicator that contrasts with adjacent colors and is not clipped or hidden. Validate its implementation against the project's required WCAG focus criteria.
- Preserve understandable disabled and read-only states; do not use low-contrast text as the only indication of disabled status.
- Validate each theme independently, including hover, pressed, selected, invalid, and focus states.

## Charts and data visualization

- **Categorical:** use for unordered series. Select a small set of distinguishable hues and verify in context. Keep the same series identity/color mapping across related charts. Use direct labels, markers, dash patterns, or table alternatives when series must be distinguished precisely. A named colorblind-aware palette can be a starting point but still needs testing on chart backgrounds and for the audience.
- **Sequential:** use one ordered hue/lightness progression for low-to-high magnitude. Keep the ordering perceptible and label units and scale. Avoid a multihue sequence that creates false boundaries unless the data calls for it.
- **Diverging:** use two distinct sides around a meaningful midpoint, with a neutral or low-chroma center. Choose hues that remain distinguishable without red/green alone and label the midpoint.
- Keep chart foregrounds, axes, grids, annotations, and selection states legible in both themes. Consider shape or line style for overlapping series; do not claim a chart palette is accessible from swatches alone.

## Sources

- [WCAG 2.2, 1.4.3 Contrast (Minimum)](https://www.w3.org/TR/WCAG22/#contrast-minimum)
- [WCAG 2.2, 1.4.6 Contrast (Enhanced)](https://www.w3.org/TR/WCAG22/#contrast-enhanced)
- [WCAG 2.2, 1.4.11 Non-text Contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast)
- [WCAG 2.2, 2.4.7 Focus Visible](https://www.w3.org/TR/WCAG22/#focus-visible)
- [WCAG 2.2, 2.4.11 Focus Not Obscured (Minimum)](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum)
- [CSS Color Module Level 4, OKLab and OKLCH](https://www.w3.org/TR/css-color-4/#ok-lab)
