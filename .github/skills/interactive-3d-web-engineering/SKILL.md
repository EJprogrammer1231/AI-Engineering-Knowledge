---
name: interactive-3d-web-engineering
description: Build, debug, or optimize interactive 3D websites with Three.js, React Three Fiber, Drei, GSAP, and related tools. Use when 3D scenes, models, camera motion, or scroll-linked WebGL are part of the task.
license: MIT
metadata:
  approval_status: APPROVED
  host_scope: CODEX_AND_GITHUB_COPILOT
  provenance: ../../../06-audit/APPROVED-AGENT-SKILLS-20261210-INTERACTIVE-3D-WEB-ENGINEERING.json
---

# Interactive 3D Web Engineering

Use this skill for interactive landing pages, portfolios, product showcases, environments, camera transitions, and character animation. Start from the existing project and keep the 3D work proportional to the user experience.

## Workflow

1. **Inspect the project.** Check its framework, installed React/Three.js versions, package manager and lockfile, asset formats, browser targets, and existing design. Use the current official compatibility guidance before adding or changing packages. Do not upgrade unrelated dependencies.
2. **Choose the lightest fit.** Use CSS or DOM animation for flat interface elements. Choose vanilla Three.js when the page is not React or needs direct renderer control. Use React Three Fiber (R3F) for declarative scenes in React, and add Drei only for helpers that remove real work. Consider Spline for authored scenes when its export/runtime and accessibility limits fit. Use physics such as Rapier only when physical behavior is part of the experience.
3. **Plan the experience before the scene.** Identify the user task, scene states, camera path, scroll or pointer inputs, mobile behavior, loading state, and non-WebGL version. Keep navigation, text, and important actions in semantic HTML; WebGL should support the page, not hide its content.
4. **Build with clear ownership.** Keep scene objects and interactions small and focused. In R3F, use `useFrame` and delta time for continuous object updates; mutate refs instead of setting React state every frame. Use Three.js `AnimationMixer` for imported clips and update it with the frame delta. Give scroll progress one owner and map it to camera or scene state. In React, prefer GSAP's `useGSAP()` hook, or scope setup with `gsap.context()`. Revert/clean up animations and ScrollTriggers on unmount and when dependencies change; remove listeners and any manually managed frame callbacks too. Add Lenis only when smooth scrolling has a clear benefit, and connect its frame loop to ScrollTrigger once; do not run competing scroll loops.
5. **Make assets and rendering fit the device.** Inspect GLB/GLTF size, mesh/material count, texture dimensions and formats, and animation clips. Compress or simplify assets when measurements justify it. Reuse geometries/materials, instance repeated objects, avoid unnecessary mounts and post-processing, and prefer on-demand rendering for scenes that can rest. Defer models and textures until needed or visible. On mobile, start with a lower device pixel ratio and simpler shadows/effects, then increase quality only when a representative device can sustain it. Dispose only resources your code owns; follow the framework's ownership rules for cached/shared assets.
6. **Provide usable states and alternatives.** Show loading progress where meaningful and a useful error state if assets fail. Detect unavailable WebGL and retain the page's content and actions through a static image, CSS scene, or DOM fallback. Support keyboard and touch input, visible focus, accessible names and instructions, and `prefers-reduced-motion`. Keep essential information outside the canvas. Consult the existing AKE frontend, responsive, typography, and color skills instead of duplicating their design rules.
7. **Verify the behavior.** Check the requested browsers and viewport sizes, desktop and touch input, keyboard navigation, reduced motion, asset failure, and WebGL fallback. For mobile performance, test on a real target device when available; compare lower DPR and shadow quality, and confirm large models/textures load only when needed. If a device is unavailable, record the simulator/emulation and limits. For performance issues, first reproduce and measure on a representative device; inspect frame time, draw calls, texture/model memory, and mount churn, then change the largest evidenced cost. Report checks and limitations accurately.

## Quick debugging order

- **Blank/black canvas:** check WebGL availability, renderer errors, canvas dimensions, camera position/frustum, lighting/material setup, and failed asset requests.
- **Model missing:** check the network path, filename casing, loader errors, GLTF extensions, and whether the model is framed by the camera.
- **Animation conflict:** find every system writing the same transform or scroll value; leave one owner, and clean up mixers, listeners, tweens, and triggers.
- **Low FPS or memory growth:** profile before tuning; inspect pixel ratio, shadows/effects, draw calls, large textures, repeated allocations, duplicate assets, and disposal on route/unmount.
- **Scroll/mobile issues:** test native scroll first, then check pinning, viewport changes, touch listeners, resize refresh, safe-area/layout changes, and reduced-motion behavior.

## Expected result

Deliver the smallest working 3D experience that meets the request, with readable DOM content, responsive controls, a fallback, and verified loading/performance behavior. Explain important stack choices and list what was actually checked. Do not claim a universal FPS target or accessibility conformance without measurements and appropriate checks.

## Related AKE guidance

- [Frontend consistency and UI/UX](../../../02-specialized-skills/frontend-consistency-and-ui-ux.md)
- [Responsive design skill](../../../.agents/skills/web-responsive-design/SKILL.md)
- [Typography skill](../../../.agents/skills/web-typography/SKILL.md)
- [Color system skill](../../../.agents/skills/web-color-system/SKILL.md)
- [JavaScript adapter](../../../03-technology-adapters/javascript/javascript.md)
- [React adapter](../../../03-technology-adapters/react/react.md)

## References

See [SOURCES.md](SOURCES.md) for technical references, review notes, and licensing boundaries. See [EVALUATION.md](EVALUATION.md) for the three review scenarios and current evidence limits.

## Promotion layout

The standard Agent Skill entrypoint is `.agents/skills/interactive-3d-web-engineering/SKILL.md`, with its source and evaluation notes alongside it. The original candidate remains in the review folder as provenance. This local promotion does not establish live host discovery, invocation, or comparative effectiveness.
