# ASTRA Issue #27 static grip candidate

Preset: `assets/generated/astra-issue-27-static-grip-candidate.json`.

This is a non-zero, exploratory armature-only pose candidate. It uses unchanged wrapper transforms from `viewer/landmark-fit-candidate.json` and the existing viewer's local rotation convention (`rest * EulerXYZ delta`). Names are limited to arm/hand chain bones present in the assembly implementation and first finger-chain bones explicitly referenced by the browser audit. Existing audit evidence establishes skin influence, but does not establish exact anatomical finger identity, rendered contact, or suitable rotation axes.

The candidate's degree values are trial offsets, not measured or visually tuned values. The preset is intended to be imported into the existing isolated assembly viewer and reviewed; no screenshot was available to this text-only execution. There is no verified grip/contact, no claim of matching `references/IMG_1563.jpeg`, and no browser/audit run or artifact link is claimed. Review first-person, front, and side render captures before accepting or adjusting the pose. Finger articulation is intentionally partial (one first segment per hand).

Original GLBs/reference image and game runtime were not changed. No animation, IK, wrapper transform change, or geometry was added.