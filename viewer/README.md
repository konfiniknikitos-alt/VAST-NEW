# Assembly workbench

`assembly.html` opens an isolated Three.js scene for the two original source GLBs and displays the repository's unmodified `references/IMG_1563.jpeg` alongside it. Start a local server from the repository root (the URL paths in the page are root-relative), then open `/viewer/assembly.html`.

The scene loads both models concurrently at their original source coordinate scale and origin placement; it does not use the independent audit's normalization. The inspection data includes source-space bounds, mesh/skinned-mesh counts, hierarchy paths and local transforms, skeleton names/parents/local transforms, and animation metadata. The displayed image is not automatically interpreted or claimed as a visual match.

Use the camera buttons for repeatable reference/front/back/left/right/top/three-quarter inspection, edit each top-level model transform, or select a loaded bone to edit its local Euler rotation. Pose JSON export/import provides a reproducible checkpoint without modifying any original GLB. Reset restores original root transforms and bone rotations. There is deliberately no automatic IK or authored grip transform: this workbench prepares manual iteration but does **not** constitute a completed natural right-hand pistol grip and left-hand fore-end support. The current source-placement scene is not visually approved. No animation is included.

## Reproducible verification

Run `npm run assembly:check` in an environment with dependencies installed and Chromium available for Playwright. The script checks that both GLBs load together, checks finite non-empty bounds and the arms skeleton, confirms the direct repository JPEG response is decoded, exercises a pose JSON round-trip, and writes seven full-workbench screenshots plus JSON/Markdown reports under `assets/generated/assembly/`. The generated JSON includes source bounds, node transforms/hierarchy, bone names and pose-related asset metadata. The test proves loading and capture, not visual quality or hand contact. Generated reports/screenshots are not checked in as pre-existing test results.
