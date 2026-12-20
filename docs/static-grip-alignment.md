# Static arms + AK assembly: current evidence and limits

This is an isolated calibration viewer for the ASTRA static-grip work. It loads the existing arms and AK GLBs without editing or re-exporting them. It deliberately starts with the assets apart, not at identity: arms position `[-0.45, 0, 0]`, AK `[0.45, 0, 0]`; both have zero XYZ Euler rotation and uniform scale `1` by default. These are staging values only and are not a candidate grip.

## Launch and controls

Open `/viewer/assembly.html` on a server that exposes the repository root and Three.js modules (for example `npm run dev` if the local project setup provides it). The viewer loads:

- `/assets/models/free_fps_arms_gameready_-_rigged.glb`
- `/assets/models/corrupted_ak%202.glb`

The numeric controls adjust each complete asset root's translation, XYZ Euler rotation in degrees, and uniform scale. The values can be encoded in the URL via **Copy pose URL**. **Download pose evidence JSON** exports current metadata. Browser automation can inspect `window.__VAST_READY__`, `window.__VAST_ERROR__`, and `window.__VAST_ASSEMBLY__`.

Evidence includes source/native and world bounds, root transforms/world matrix, hierarchy object local transforms, bone names, and animation clip metadata. It does **not** currently provide named anatomical bone roles, skin bind matrices, a skeletal pose editor, or measured AK grip/fore-end contact landmarks. Do not infer those from asset bounds or from the total bone count.

`npm run check:assembly` exercises the staged default viewer and captures one screenshot/evidence pair. `npm run audit:3d` captures individual asset audit views. These automated captures verify loading/rendering; they do not by themselves prove contact or establish that the result matches the reference. No front/side/three-quarter screenshots of an approved grip candidate currently exist.

## Candidate status

No measured static grip candidate is encoded. The current text-only agent environment did not expose rendered model/reference pixels or the PR #25 browser artifacts for visual inspection. See [`ASTRA-issue-26-status.md`](ASTRA-issue-26-status.md) for the verified baseline, explicit missing measurements, and required next review. In particular, the source reference image must be visually compared with the loaded geometry before any candidate fit is asserted.

## Requirements for a defensible next step

1. Inspect the reference and loaded geometry in a browser, using corresponding front, side, and three-quarter views.
2. Record exact bone names for the relevant left/right hands, wrists, forearms, and fingers; inspect their rest/local axes and deformation/bind behavior.
3. Measure AK landmarks (pistol grip, fore-end/handguard, receiver, stock) in source coordinates.
4. Add a separate reproducible static pose preset, preferring armature posing where the rig supports it. Record exact object and bone transforms.
5. Capture screenshots for all three views and machine-readable pose evidence for that same preset. Have a human reviewer verify visible alignment/contact before describing it as a grip.

Do not claim 1:1 similarity until compared against the reference from matching views and approved. Do not modify source GLBs/JPEG/MOV, add animation, or integrate this viewer into the main game as part of the static-grip calibration.
