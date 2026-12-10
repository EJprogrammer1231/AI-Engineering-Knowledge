# Sources and provenance

Reviewed 2026-12-10. This proposal synthesizes general engineering practices; it does not copy upstream code, prose, models, textures, or other assets. APIs, compatibility, and license terms can change, so consult the current source before implementation or reuse.

## Technical sources

- [React Three Fiber documentation](https://r3f.docs.pmnd.rs/) and [performance scaling](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [performance pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls), and [repository](https://github.com/pmndrs/react-three-fiber). The GitHub repository identifies its license as MIT.
- [Drei documentation](https://drei.docs.pmnd.rs/) and [repository](https://github.com/pmndrs/drei). The GitHub repository identifies its license as MIT.
- [Three.js documentation](https://threejs.org/docs/), [manual](https://threejs.org/manual/), [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html), and [repository](https://github.com/mrdoob/three.js). The GitHub repository identifies its license as MIT.
- [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/), [GSAP context cleanup](https://gsap.com/docs/v3/GSAP/gsap.context%28%29/), [React guide](https://gsap.com/resources/React/), and [repository](https://github.com/greensock/GSAP). GSAP publishes its own standard license terms; check those terms for the specific use. Do not treat it as MIT-licensed.
- [Lenis repository and documentation](https://github.com/darkroomengineering/lenis). The repository identifies its license as MIT and documents scroll integration; use only when it fits the page.
- [React Three Rapier repository](https://github.com/pmndrs/react-three-rapier). It identifies its license as MIT and documents version compatibility; the project README states Rapier v2 requires React 19 and R3F v9, while React 18 requires its v1/R3F v8 line. Verify current compatibility against the target project.
- [React Three examples](https://github.com/pmndrs/react-three-examples) presents current R3F/WebGPU examples and links to originals. The repository identifies its license as MIT. Use it to study patterns, not as a source to copy wholesale.
- [Agentic Awesome Skills](https://github.com/sickn33/agentic-awesome-skills) documents a skills catalog and distinguishes code/tooling under MIT from original written content under CC BY 4.0; imported skills may retain other terms. No text or skill content was reused.

## Portfolio example review

Reviewed the repository pages and their visible descriptions for these five examples: [nasht12/threejs-portfolio](https://github.com/nasht12/threejs-portfolio), [ItO210/3d-portfolio-website](https://github.com/ItO210/3d-portfolio-website), [Txemalon/3d-portfolio](https://github.com/Txemalon/3d-portfolio), [Troy2727/3D_Developer_Portfolio](https://github.com/Troy2727/3D_Developer_Portfolio), and [sathwikkbhat/interactive-3d-portfolio](https://github.com/sathwikkbhat/interactive-3d-portfolio). The pages suggest recurring patterns such as an interactive hero scene, camera movement, scroll-linked project sections, and a clear responsive treatment. GitHub showed MIT for the Txemalon and sathwikkbhat projects; no license was visible on the other three repository pages during this review. No project code, prose, or assets were copied. Do not reuse their content unless the repository's actual license and any asset licenses are checked.

## AKE overlap and limits

This candidate links to AKE's existing frontend, responsive, typography, color, JavaScript, and React guidance. It specializes only 3D scene choice, animation ownership, GPU/asset performance, fallbacks, and related troubleshooting. The AKE repository license does not grant rights to third-party source material; no substantial third-party expression has been carried into this proposal. This source review is a bounded page-level check, not legal advice or an exhaustive audit of every dependency or asset.
