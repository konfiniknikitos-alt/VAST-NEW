# Assembly workbench

`assembly.html` opens an isolated Three.js scene for the two original source GLBs and displays the repository's unmodified `references/IMG_1563.jpeg` alongside it. Start a local server from the repository root (the URL paths in the page are root-relative), then open `/viewer/assembly.html`.

Both models are loaded concurrently under identity editable wrapper transforms: their original GLB scene transforms and relative scale are retained, and no independent audit normalization or guessed grip transform is used. The inspection panel reports source-space bounds, mesh/skinned-mesh counts, node hierarchy and transforms, bone names/hierarchy, and animation clip metadata. The reference image is presented directly and is not automatically interpreted or claimed as a visual match.

Use the seven camera buttons for repeatable inspection, edit each top-level model transform, or select a loaded bone to edit its local Euler rotation. Pose JSON export/import preserves the editable root transforms and bone rotations; reset restores the initially loaded transforms/rotations. This is a posing aid, not IK and not an anatomical or visual-quality test. There is deliberately no authored grip pose or animation: a right-hand pistol grip and left-hand fore-end support must be set through human visual iteration against the required reference.

## Reproducible verification

Run `npm run assembly:check` in an environment with dependencies installed and Chromium available for Playwright. The script checks simultaneous GLB loading, non-empty bounds and the arms skeleton, decodes the actual repository reference, exercises root/bone pose JSON round-trip, and writes seven full-workbench screenshots plus JSON/Markdown reports under `assets/generated/assembly/`. It proves loading and capture, not visual quality or hand contact. Generated artifacts are not committed as if a browser run had already happened. Neither the original GLBs nor JPEG are modified.
