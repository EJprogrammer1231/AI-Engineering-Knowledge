# Framework guidance

Keep the approach portable: inspect the application's current stack and reuse its layout primitives, tokens, conventions, and supported browser targets. Implement the smallest change in the layer that owns the problem (page layout, reusable component, or content style).

- **HTML/CSS:** prefer semantic elements, Grid/Flexbox, responsive media, and component-scoped styles already used by the project. Use container queries only when browser support permits.
- **React or similar component frameworks:** keep responsive state in CSS when the change is presentation-only. Use component state for real interaction (such as opening a menu), and retain semantic controls and accessible state.
- **Utility CSS systems:** use the project's configured breakpoints and utilities, but choose transitions from content behavior. Avoid adding arbitrary one-off breakpoints before checking shared tokens or container utilities.
- **Component libraries:** start with the existing component and responsive APIs. Avoid replacing a maintained dialog, table, navigation, or form primitive solely to apply a visual adjustment.

These are selection hints, not framework-specific implementation recipes. Confirm syntax, feature support, and conventions against the actual project.
