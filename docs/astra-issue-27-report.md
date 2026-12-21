# ASTRA Issue #27 — implementation report

## Deliverable

Added `assets/generated/astra-issue-27-static-grip-partial.json`, a machine-readable `vast-static-grip-pose/v1` preset. It reproduces the existing assembly wrapper roots and leaves all imported armature bones at their GLB rest rotations. It includes the exact side-specific rig names supported by the recorded evidence and explicit coordinate and confidence notes.

This is deliberately a **partial candidate, not a measured or visually validated grip**. The supplied/reviewed evidence identifies rig hierarchy, skinning and existing landmark work, but does not provide actual measured hand-to-weapon contacts or fitted local bone rotations. Writing arbitrary curls or claiming contact would be fabricated. The preset does not include prior marker coordinates as pose targets: they were not established as verified contact or anatomical landmarks. It does not alter the viewer or original assets.

## Evidence and limitations

- Existing viewer applies bone Euler deltas in XYZ order relative to imported rest quaternions and supports pose JSON. Root wrapper values in the preset reproduce the viewer's existing defaults.
- Evidence identifies right arm chain `Arm_1.R_021` → `Arm_2.R_022` → `Hand_1.R_023` → `Hand_2.R_024`, and left chain `Arm_1.L_02` → `Arm_2.L_03` → `Hand_1.L_04` → `Hand_2.L_05`. Side identity is attributed to existing hierarchy/side-specific skin-weight evidence, not inferred from screen layout.
- Only one exact finger bone per side (`Finger_1_1R_037` and `Finger_1_1L_017`) is included, because other names/segments were not established by the reviewed evidence. No claim is made about precise finger anatomy or successful wrap.
- No browser screenshots, Playwright run, CI workflow artifacts, or 3D audit results were available to this implementation. Therefore browser/audit status is **not run / not verified here**, and contact cannot be confirmed. The record does not establish a specific rig limitation that makes grip impossible; it only lacks the visual/measurement evidence required to prescribe a defensible pose.

## Reproduction and next verification

Load both original models in the existing isolated `viewer/assembly.html` and import the JSON preset using its existing pose import facility. Compare a first-person view and front/side views with `references/IMG_1563.jpeg`; inspect screenshots for hand contact, finger articulation, wrist alignment and intersections. Only after measuring/visually fitting should local rotations be added to `bones`, preserving exact bone names and recording Euler and quaternion values. Do not treat wrapper placement, bounds or the existing reference markers as contact proof.

## Scope

Only the new JSON preset and this report were added. No game runtime, viewer, model, image, or other source asset was modified. No PR status, branch state, browser test, audit, or artifact upload can be asserted from this environment.
