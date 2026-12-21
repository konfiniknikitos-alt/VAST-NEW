# Issue #27: static grip candidate status

## Deliverable

Preset: [`assets/generated/issue-27-static-grip-candidate.json`](../assets/generated/issue-27-static-grip-candidate.json)

It uses the existing viewer's `vast-static-grip-pose/v1` import format and captures the existing arms/AK wrapper values and previously recorded arm/weapon landmark coordinates. It is deliberately identified as `partial-unposed-baseline-contact-unverified`; `bones` is empty. The artifact is a reproducible measured alignment baseline, not a claimed two-hand pose. Applying unsubstantiated rotations would conflict with the issue's explicit ban on blind rotations and fabricated contact claims.

## Rig and coordinates evidenced in repository

- Rig evidence identifies `Hand_1L_04` parented to `Arm_2L_03` and `Hand_1R_023` parented to `Arm_2R_022`. L/R assignment is thus supported by the recorded hierarchy, rather than inferred from a pose screenshot.
- Right-side finger-chain evidence names `Finger_1_1R_037`, `Finger_2_1R_034`, `Finger_3_1R_031`, `Finger_4_1R_025`, and `Finger_5_1R_028`. Existing skin-weight evidence describes Finger_1 as a likely thumb, not an author-confirmed identity; Finger_2–5 are not mapped to individual anatomical fingers.
- The exact roots and surface marker values in the preset are copied from `viewer/landmark-fit-candidate.json`. Markers are explicitly not anatomical centers/contact points. The existing 0.1 AK wrapper scale is preserved and is not presented as a unit conversion.
- Pose editing convention follows the existing viewer: local XYZ Euler-degree deltas post-multiplied onto imported rest quaternions; translations stay in source/viewer coordinates, Y up.

## Reproduction

Run the repository's existing viewer through its normal dev server, open `/viewer/assembly.html`, and use **Import pose JSON** to load the preset. The current viewer accepts its schema, root transforms, and recorded landmarks. The reset button clears rotations and landmarks; re-import restores the preset baseline. No viewer or game runtime code was changed, so existing default behavior is preserved.

This text-only agent cannot run Playwright, inspect rendered model/reference pixels, or attach workflow artifacts. Therefore the required browser screenshots and `npm run check:assembly` / `npm run audit:3d` statuses are **not verified in this execution**. No visual contact, natural elbow alignment, or reference match is asserted. CI/browser operator review remains necessary before selecting and recording any non-zero bone values. In particular, the evidence needed is a real close-up/first-person render with visible palm/finger/weapon surfaces and a visually verified mapping of Finger_2–5, followed by side/front checks for wrist and forearm intersections.

## Scope

Only the JSON preset and this report were added. Original GLBs/JPEG/MOV, main game/runtime, existing viewer controls/default pose, and existing diagnostics were not modified. No animation, IK, or new geometry was introduced.
