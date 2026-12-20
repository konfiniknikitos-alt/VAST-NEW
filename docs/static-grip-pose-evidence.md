# Static two-handed AK pose: evidence and next steps

`/viewer/assembly.html` is the existing isolated calibration viewer; it is not the main game. It loads the existing arms and AK GLBs without editing them and does not apply animations. Its starting pose intentionally separates the assets: it is a staging state, **not** a candidate grip. Do not report a successful or 1:1 grip based on this staging view.

## What changed

- Editable translations, XYZ Euler rotations (degrees), and uniform scale live on new wrapper groups. The GLTF scene root and its authored transform remain intact beneath each wrapper. No centering, normalization, guessed unit conversion, model edits, or bone pose changes are performed.
- The viewer displays world-space AABB overlays and a numeric readout for the native/world bounds, wrapper and source matrices, root transforms, node hierarchy, bone names, and animation metadata. Bounds are useful scale/origin diagnostics, not contact surfaces: an AABB cannot establish where a palm or grip lies.
- Fixed front/rear/left/right/top view directions, fit-to-scene, downloadable JSON evidence, and a pose-URL copy action make a human review reproducible. A copied URL persists wrapper poses; the original models and camera orientation are not encoded there. Save the actual browser screenshot separately.
- Evidence JSON identifies its schema, time, coordinate convention and assets, and explicitly warns that transforms do not prove contact.

## Repeatable review procedure

1. Serve the repository with its existing development command and open `/viewer/assembly.html` in a real browser. Verify both original models load; report any console/network failure. Viewer coordinates are Three.js Y-up and in the source GLB units. No assumption that those units are metres is made.
2. Use `Download pose evidence JSON` before adjustment as baseline. Inspect native bounds and source-root transforms first: a unit discrepancy, an authored scene-root offset, or a camera/view orientation mismatch should not be repaired by blind scale/rotation guesses.
3. Adjust only wrapper transforms from measured targets. Use the hand's actual palm/finger contact landmarks and the AK grip/fore-end landmarks, not AABB edges. Use fixed orthogonal views to check right hand at pistol grip and left hand supporting fore-end. If measurements are not available, stop and obtain them rather than infer a final pose from bounds.
4. After each measured change, download the JSON and save screenshots showing front, side, and top/oblique views. Record the browser/build version and URL. Reopen the pose URL and verify the same candidate is reproduced before review.
5. A reviewer should compare the screenshots to `references/IMG_1563.jpeg` and assess contact, occlusion, orientation, and proportions. This text-only implementation has not visually inspected the GLBs/reference or produced browser screenshots; no visual match is claimed.

## Evidence still required to finish the grip

The issue request supplies no measured contact landmarks, calibrated source-unit convention, authored model transforms beyond what browser evidence can extract, or candidate screenshot/reviewer approval. The reference image itself must be inspected in a graphical tool by a human. To derive a defensible static root pose, provide for each model at minimum:

- source GLB units and the intended mapping to the same scene units;
- model-space coordinates (or identifiable vertex/rig landmark names and coordinates) for hand palm center, right-hand finger curl/contact region, left palm/fingers, and weapon pistol grip and fore-end contact regions;
- the intended weapon axis, grip/contact orientation, and acceptable tolerance;
- evidence JSON from the browser and front/side/top candidate screenshots against the reference.

Root-only transforms can align rigidly placed hand meshes to a weapon only if their authored pose already supports the target contact. If it does not, a separately approved rig/bone-pose task and landmark evidence are needed; this bounded run does not guess bone rotations or add animation. Existing animation metadata is inspection-only.
