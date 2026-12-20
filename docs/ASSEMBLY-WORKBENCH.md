# Assembly workbench: AK + hands

`viewer/assembly.html` loads the repository's original AK and rigged-arms GLBs in one isolated Three.js scene. It does not alter the game or either binary. `viewer/assembly.html?reference=1` displays the exact checked-in `references/IMG_1563.jpeg` in a separate image-only mode; this is the comparison source, not a substitute render.

## Run

With dependencies installed (`npm install`), from the repository root:

```sh
python3 -m http.server 4173
# Open http://127.0.0.1:4173/viewer/assembly.html
```

Use the selected model's scene-local root position, Euler XYZ rotation (degrees), and scale controls to place/size it. Select a bone to change its parent-local XYZ rotation delta relative to the source GLB quaternion. Parent transforms are preserved: the pose applies `sourceLocalQuaternion × deltaQuaternion`, and descendant transforms remain hierarchical. The source pose button restores the original root TRS and each source bone local quaternion. Export/import saves one versioned JSON pose. The inspection download records node hierarchy, local/world transforms and matrices, mesh bounds, bone world matrices, skin bone order and inverse bind matrices, plus animation metadata.

This is a manual transform editor, **not** an IK solver or automated grip optimizer. It deliberately does not silently normalize either source model, infer contact from overlap, or present an unverified preset as a successful grip. Inspect the actual models' units/axes and real bounds before making use of editable root transforms. The `Candidate composition` camera is just a repeatable viewing direction, not a measured match to the photograph. The viewer does not claim that overlapping meshes constitute contact.

## Reproducible browser captures

With `npm install` and Playwright Chromium/WebGL available:

```sh
npm run check:assembly
```

The script opens the current `viewer/assembly.html`, verifies both repository GLBs and visible mesh nodes loaded, captures full-page and canvas-only PNGs for the candidate view plus front/back/left/right/top/threequarter, and separately decodes/captures the exact repository reference. It verifies PNG signature, dimensions, non-uniform pixels and minimum rendered content; writes SHA-256, source measurements, and screenshot manifest under `audit-output/assembly/`. Generated artifacts are not checked into source by this workbench implementation. The script cannot provide an Actions run URL or a future commit SHA; actual CI/PR evidence must record those values from the real run.

## Grip status and limitations

There is **no validated static two-handed grip preset** in this change. Independent models and pose controls do not meet the contact/anatomy acceptance criteria. Before authoring a candidate pose, use the inspection download in Chromium against the actual GLBs to establish asset units, axes, named hierarchy, bone local/bind transforms and bounds; identify/meaure the AK pistol grip and handguard in AK coordinates; then align the right and left hand respectively. Inspect the decoded reference and real renders. A few wrist/finger rotations may not suffice if the rig lacks useful bones or a suitable rest pose. In that case use a separate derived rig or corrective geometry without changing the source GLBs. No IK, natural contact or convergence claim is made.
