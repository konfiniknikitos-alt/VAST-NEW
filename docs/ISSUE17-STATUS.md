# Issue 17 — implementation status (not an acceptance report)

## Delivered in this branch

- Added an isolated dual-GLB assembly/pose workbench at `viewer/assembly.html` and `viewer/assembly.js`.
- Added source hierarchy, local/world node transforms, world matrices, mesh bounds, bone hierarchy/world bind-pose matrices, skin bone order and inverse bind-matrix inspection to a downloadable JSON file.
- Added editable scene-root TRS and per-bone parent-local quaternion delta controls. Pose export/import is versioned; reset restores saved source GLB transforms and local bone quaternions. Original model files are untouched.
- Added Playwright capture/validation script `scripts/run-assembly-check.mjs`, available as `npm run check:assembly`, and reproduction documentation.

## Required grip result: not established

**This does not complete the accepted two-handed grip.** No right-palm/pistol-grip, trigger-finger/guard, or left-palm/handguard contact has been visually or geometrically verified. No preset is supplied and arbitrary model overlap is not contact evidence. The viewer exposes controls and can produce evidence, but it has not solved or validated a pose.

No source GLB hierarchy, exact bone names, source bounds, grip feature coordinates, bind pose values, reference dimensions, screenshot, PNG hash, Actions run URL, or current final commit SHA are reported here. The binary assets and photo were not decoded in this execution environment; listing their repository paths/sizes is not inspection. Consequently, no claim is made that the photo has been viewed, that browser captures ran, or that any tests passed. The script's existence is not a substitute for its output.

## Required follow-up before acceptance

1. Run `npm install` and `npm run check:assembly` with Playwright Chromium/WebGL; save `audit-output/assembly/manifest.json`, `source-inspection.json`, every listed canvas PNG, and the separately captured reference PNG as PR/Actions artifacts.
2. Record the actual run commit and Actions URL, asset units/bounds/axes, the named hand/wrist/forearm/finger bones and their local/world/bind transforms, and measured AK pistol-grip/handguard locations from that inspection. Decode and examine the checked-in `IMG_1563.jpeg` itself.
3. Determine whether the existing rig can reach endpoints without joint discontinuities. If so, author and export a candidate JSON pose, render it, examine exact hand/weapon contact from the required angles, compare image landmarks/composition against the reference, and report actual PNG byte sizes/SHA-256. If the rig cannot provide natural hand/finger contact, record that failure and implement/plan a separate derived rig or corrective geometry rather than claim success.
4. Re-run the capture against the candidate pose and only then submit the actual screenshot evidence and remaining discrepancy list for review. Do not treat this workbench's default source pose as a grip.
