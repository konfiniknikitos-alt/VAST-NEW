# Assembly workbench

`assembly.html` opens an isolated Three.js scene for the two original source GLBs and displays the repository's unmodified `references/IMG_1563.jpeg` alongside it. Start a local server from the repository root (the URL paths in the page are root-relative), then open `/viewer/assembly.html`.

The scene loads both models concurrently at their original source coordinate scale and origin placement; it does not use the independent audit's normalization. Its inspection panel reports source-space bounds, mesh/skinned mesh counts, bone names and node hierarchy. The displayed image is not automatically interpreted or claimed as a visual match.

Use the camera buttons for repeatable reference/front/back/left/right/top/three-quarter inspection, edit each top-level model transform, or select a loaded bone to edit its local Euler rotation. Pose export/import provides a reproducible JSON checkpoint without modifying any original GLB. Reset restores initial root and bone rotations. There is deliberately no automatic IK or authored grip transform: a natural right-hand pistol grip and left-hand fore-end support still require human visual iteration and review.

## Reproducible verification

Run `npm run assembly:check` in an environment with dependencies installed and Chromium available for Playwright. The script checks that both GLBs load together, checks finite non-empty bounds and the arms skeleton, decodes the actual repository reference, exercises a pose JSON round-trip, and writes seven full-workbench screenshots plus JSON/Markdown reports under `assets/generated/assembly/`. The test proves loading and capture, not visual quality or hand contact. It intentionally leaves generated evidence out of the source assets and never edits the GLB/JPEG files.
