---
name: web-content-clarity
description: Improve the clarity and restraint of web interfaces by refining interface copy, labels, icon use, visual hierarchy, and information density while preserving useful information, functionality, and accessibility. Use when creating, reviewing, or simplifying product UI; not as a substitute for typography, color-system, or responsive-layout guidance.
license: MIT
metadata:
  approval_status: APPROVED
  host_scope: CODEX_COMPATIBLE_AGENTS_ONLY
  provenance: SOURCES-AND-ATTRIBUTION.md
---

# Web Content Clarity

Help people understand what a screen contains and what they can do with it. Prefer professional, minimal, content-first interfaces: clear hierarchy, purposeful language, restrained decoration, and enough information to complete the task confidently. Use qualities associated with products such as Linear, Vercel, and Notion only as broad references; do not reproduce their branding, assets, or exact interfaces.

This is a default when the project and user have not chosen another direction. Preserve an established design system and follow an explicit user or product direction when one exists.

## Workflow

1. Inspect the real screen, its user task, data, interaction states, design system, and existing labels. Identify what is required to orient, decide, act, understand status, recover from errors, and meet product or legal needs.
2. Review content and visual elements by purpose. Mark each as **keep**, **rewrite**, **de-emphasize**, or **remove**. Remove an element only when its information or function is available elsewhere in an understandable and accessible way.
3. Establish one clear primary task and a readable order for supporting information. Use concise headings, labels, and action text; use spacing and alignment to group related items. Do not impose an arbitrary card count, column count, or amount of whitespace.
4. Keep useful density. Use lists or tables when they make real data easier to scan or compare. Keep actions beside the content they affect. Do not invent content, metrics, claims, activity, or status to fill space.
5. Refine the code using the project’s existing components and conventions. Preserve routes, data, validation, actions, states, and keyboard support. Do not redesign unrelated screens to satisfy a visual preference.
6. Review the rendered result when browser tooling is available. Check content order, labels, real and empty/error states, responsive behavior where relevant, keyboard use, visible focus, and contrast. Report what was checked and what remains unverified.

## Decision rules

- Make every heading, sentence, badge, icon, card, border, and animation earn its place by helping a user identify, understand, decide, or act.
- Prefer plain, natural, product-specific language over slogans, generic AI marketing copy, welcome messages, design commentary, and repeated explanations. Concision is a means to clarity, not an end: keep explanatory text when it answers a real question or prevents a mistake.
- Use consistent terms for the same concepts. Use short, action-oriented button labels such as “Save changes” or “View details.” Do not repeat a button’s action in nearby helper text without adding useful context.
- Use icons only when they improve recognition or scanning. Pair ambiguous icons with text. Keep one consistent icon family. Icon-only controls need an accessible name and a tooltip when users need the action explained. Do not use icons or emoji as decoration or as a substitute for wording.
- Build hierarchy with type roles, weight, spacing, alignment, and grouping before adding color, borders, shadows, badges, or containers. Cards are appropriate when they represent a meaningful unit or interaction; avoid wrapping every datum in a card.
- Keep real status, selected filters, warnings, required distinctions, and state cues. Remove only decorative badges and color that convey no meaning. Never use color as the only way to communicate status.
- Minimal styling must not hide required labels, help, context, or data. Do not replace an understandable visible label with placeholder-only text or visually hide it just to make a form look cleaner.
- Keep tables and dense lists when users need the information. Improve order, grouping, emphasis, and action placement before removing columns or details. If content is genuinely redundant or secondary, preserve it in an accessible detail view only when users can find it and the workflow still works.
- Do not impose one visual style on products with different audiences or goals. Child-friendly, expressive, branded, editorial, and image-led treatments can be right when requested or supported by the product.

## Related skills and responsibility boundaries

- `web-typography` owns font choice, type roles/scales, readable measures, loading, and text accessibility. This skill decides what text is needed and its relative importance; consult typography guidance for how to render it.
- `web-color-system` owns palettes, semantic color tokens, themes, and measured contrast. This skill decides whether a color is functionally meaningful; consult color guidance for its implementation and verification.
- `web-responsive-design` owns viewport behavior, reflow, and responsive component layouts. This skill decides content priority and relationships; consult responsive guidance for how they adapt across widths.
- The existing frontend consistency and UI/UX guidance remains the shared product baseline. Do not duplicate its full accessibility, responsive, or component-system procedures here.

## References

Read only the detail needed for the task:

- [Text discipline](references/text-discipline.md) for labels, headings, helper text, and concise product copy.
- [Icon discipline](references/icon-discipline.md) when selecting, removing, or labeling icons.
- [Visual hierarchy](references/visual-hierarchy.md) when a screen has competing emphasis, containers, or decoration.
- [Professional UI style](references/professional-ui-style.md) when choosing a visual direction or reducing decorative treatment.
- [Information density](references/information-density.md) when simplifying dashboards, tables, lists, or other data-heavy screens.
- [Accessibility](references/accessibility.md) whenever content, labels, icons, status, or hierarchy changes.
- [Evaluation scenarios](references/EVALUATION.md) when reviewing this skill or testing a representative interface.
- [Sources and attribution](SOURCES-AND-ATTRIBUTION.md) for research provenance, license findings, and synthesis limits.

## Expected result

Deliver a screen whose content and actions are easy to understand, whose visual emphasis matches the user’s task, and whose useful information and accessibility remain intact. Summarize material changes and verification; identify any removed information and where equivalent access remains.
