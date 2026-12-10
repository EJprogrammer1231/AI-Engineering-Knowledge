# Evaluation scenarios

This is a review of the candidate instructions against the three requested task types, not a live Codex invocation or a measured comparison with an unassisted baseline.

| Scenario | Guidance that should be triggered | Review result |
| --- | --- | --- |
| Build a responsive React Three Fiber portfolio | Inspect installed versions; keep key content/actions in DOM; define scene/camera/scroll states; cover loading, mobile, input, reduced motion, and fallback. | Covered by workflow steps 1–4 and 6–7. |
| Diagnose poor rendering and high memory use | Reproduce and measure first; check pixel ratio, draw calls, textures/assets, allocations, mount churn, caching, and resource ownership; change the evidenced bottleneck. | Covered by workflow step 5 and the low-FPS/memory troubleshooting item. |
| Create an accessible scroll-driven scene with mobile and no-WebGL support | Single scroll owner; cleanup GSAP/ScrollTrigger; test touch/keyboard/reduced motion; preserve semantic DOM and fallback content; test resize and asset failure. | Covered by workflow steps 3–4, 6–7, and scroll/mobile troubleshooting. |

The guidance asks for concrete implementation checks and failure paths rather than longer design narration. Whether it improves task outcomes needs a host-run comparison using the same prompts and project fixtures; that has not been performed here.
