# Assembly workbench: AK + hands

`viewer/assembly.html` loads the repository's original AK and rigged-arms GLBs in one isolated Three.js scene. It does not alter the game or either binary. `viewer/assembly.html?reference=1` displays the exact checked-in `references/IMG_1563.jpeg` in a separate image-only mode; this is the comparison source, not a substitute render.

## Run

With dependencies installed (`npm install`), from the repository root:

```sh
python3 -m http.server 4173
# Open http://127.0.0.1:4173/viewer/assembly.html
```

Use the selected model's scene-local root position, Euler XYZ rotation (degrees), and scale controls to place/size it. Select a bone to change its parent-local XYZ delta rotation relative to the source GLB transform. Parent transforms are preserved: the pose applies `sourceLocalQuaternion × deltaQuaternion`, and descendant transforms remain hierarchical. The source pose button restores the original root TRS and each source bone local quaternion. Export/import saves one `vast-assembly-pose` JSON (version 1) with root transforms and bone rotation deltas. The inspection JSON records node parentage, local/world transforms and matrices, mesh bounds, bone world matrices, skin skeleton order and inverse bind matrices, and animation metadata.

This is a manual transform editor, **not** an IK solver or an automated grip optimizer. It deliberately does not silently normalize either source model, infer contact from overlap, or present an unverified preset as a successful grip. The exact world-space root transforms are editable; inspect the models' genuine bounds and axes first. A potential point/region of interest can be established from named GLB nodes and measured bounds, but the viewer does not pretend a mesh intersection is contact.

## Reproducible browser captures

With `npm install` and a local Chromium available to Playwright:

```sh
node scripts/run-assembly-check.mjs
```

The script opens the current `viewer/assembly.html`, verifies both repository GLBs and visible mesh nodes loaded, captures the composition candidate and front/back/left/right/top/threequarter canvas frames, and separately decodes and captures the exact repository reference. It verifies PNG signature, minimum size, pixel dimensions, non-uniform color content, and writes SHA-256, measurements and source inspection JSON beneath `audit-output/assembly/`. The captures are generated artifacts and are not checked into source by this workbench implementation. This local script cannot state an Actions run URL or commit SHA for a future run; CI/PR evidence must record those values from the actual run.

## Grip status and limitations

There is **no validated static two-handed grip preset** in this change. Loading two independent models and allowing arbitrary transforms does not satisfy the contact/anatomy acceptance criteria. Before authoring a candidate pose, use the inspection download in Chromium against the actual GLBs to establish asset units, axes, named hierarchy, bone local/bind transforms and bounds, then align the AK pistol grip and lower handguard with the right and left hands respectively. Compare real rendered images against the photo. A few finger/wrist Euler controls may not be sufficient if the source arm rig lacks suitable hand/finger bones or the mesh rest pose is unsuitable; in that case fix/augment the rig or use mesh-space corrective geometry in a separate derived asset (never rewrite the source GLBs). No IK or convergence claim is made.
