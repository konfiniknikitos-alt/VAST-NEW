# Viewer

## Assembly workbench

`assembly.html` is an isolated manual inspection scene. It loads the two repository GLBs concurrently at their original scales and displays `references/IMG_1563.jpeg` directly beside the viewport. Editable transforms are applied to wrapper groups, not the source GLB files. The initial placement is deliberately zero for both wrappers: no measured relative transforms or grip are fabricated, and neither model is independently normalized.

The workbench reports bounds, mesh/skinned-mesh counts, vertices, triangles, node hierarchy, and bone names. Select a loaded bone to apply local Euler rotations in degrees, or move/rotate either model wrapper. The reset buttons restore the loaded defaults. These controls are a pose-iteration aid, not IK, and do not certify anatomy or contact. There is no animation.

### Open locally

From the repository root, install dependencies and serve the repository root (the existing import map and asset URLs expect this layout):

```sh
npm install
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/viewer/assembly.html>. The named camera buttons include the repeatable `reference`, `front`, `back`, `left`, `right`, `top`, and `threequarter` views; mouse drag/scroll enables additional inspection. `?view=front` (or another named view) selects a camera on initial load.

### Reproducible browser check and captures

Install a Playwright Chromium browser in the environment if needed, then run:

```sh
npm run assembly:check
```

The script serves the repository, checks both models and the actual reference image loaded, captures the reference plus six control viewpoints, and writes JSON/Markdown reports and screenshots under `assets/generated/assembly/`. The generated check is a load/capture test only. Inspect screenshots manually before asserting a visually natural grip or reference match; record only transforms verified by that review. The original assets are never written by the check.

## Existing GLB audit

`audit.html` and `audit.js` continue to provide the separate per-asset technical audit. Its individual-asset normalization is for audit display only and must not be used to infer or apply assembly proportions.
