# Architecture studio release notes

## Implementation

React and TypeScript own the validated, versioned project document. Three.js renders procedural geometry and materials; no image-generation endpoint or external asset service is involved. Geometry uses metres, with x/z on the ground and y vertical. A reference image is a local asset or embedded raster data URL. Remote reference URLs are rejected during JSON import.

`model.ts` owns polygon area, containment, overlap and self-intersection checks. `wallsOf` splits edges at shared boundaries and T-junctions, then deduplicates common wall segments. The scene cuts actual openings into the walls and exports model meshes through Three.js GLTFExporter. Floors, walls and furniture remain editable concept geometry. Labels and selection helpers are excluded from GLB export.

`sample.ts` reconstructs the supplied 1200 x 1821 image at approximately 80 pixels per metre, using the 3.8 m bedroom dimension. It contains 21 spaces, 48 furniture objects and 73 unique wall segments. Wall thickness, opening sizes and many furnishings are design assumptions. Printed dimensions remain visible as source notes; polygon areas reflect the reconstruction and may differ from those labels.

`PlanView.tsx` provides a separate SVG editing surface. Uploaded images require two-point calibration and tracing. Invalid room polygons, overlaps and furniture moves crossing the room boundary are rejected. Auto furnishing is a deterministic layout heuristic, not an AI architect. It does not establish accessibility, fire safety or regulatory compliance.

IndexedDB stores projects locally with debounced autosave. Project switching saves the current project first and stops if persistence fails. A portable JSON backup is the recovery mechanism. No cloud account or synchronization is implied. Undo/redo is in-memory and limited to 60 edits.

## Research and reuse decision

- [Pascal editor](https://github.com/pascalorg/editor): strongest longer-term architectural editor reference; MIT code and an active modern scene architecture. Its asset licences must be evaluated separately. No Pascal code/assets were copied into this release.
- [React Planner](https://github.com/cvdlab/react-planner): MIT and useful 2D/3D planner precedent, but a larger legacy Redux/Immutable integration for this existing React app.
- [MeWeGo floorplanner](https://github.com/MeWeGo/floorplanner): noncommercial licence made direct reuse unsuitable for this commercial product direction.
- [Three.js](https://threejs.org/docs/): MIT, already compatible with the existing React/TypeScript stack, with explicit geometry ownership and standard GLB exports. Selected for this release.

The supplied Instagram reels could not be viewed through the available web access. No claim is made that their contents were inspected or reproduced.

## Verification and remaining release work

The production build, geometry/import tests and credential-isolation checks are automated. Desktop browser checks exercised actual 3D rendering, 2D switching, material editing, undo, project creation and local saves. Browser automation became unavailable during the final export/download and mobile checks; these checks are not claimed as completed. SVG and JSON output are additionally generated and validated outside the browser. GLB/PNG browser downloads, mobile touch editing and long-session memory profiling still need a final manual acceptance pass.

Before a hosted multi-user launch: add user-owned authentication and server-side access controls, durable project storage/backups, isolated integration tests for uploads and exports, accessibility/focus review, mobile touch QA, performance profiling, error reporting with consent, and deployment/rollback configuration. Automatic image-to-plan reconstruction needs a separate vision pipeline, confidence review and evaluation dataset; it is not implemented here.
