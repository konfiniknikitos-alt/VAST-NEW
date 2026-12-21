# ASTRA Issue #27 — why no non-zero pose preset was authored

## Decision

No new JSON pose preset is authored in this execution. The permitted repository evidence establishes that pose editing is possible, but does not support a defensible choice of non-zero bone rotation values. Inventing angles would turn an unverified calibration into fabricated pose data, contrary to Issue #27's no-blind-rotations requirement. This is an evidence gap, not a finding that the rig cannot grip the AK.

## What the available evidence establishes

- The existing assembly viewer imports two original GLBs and defines bone inputs as local XYZ Euler-degree deltas post-multiplied onto each imported rest quaternion. Its assembly-check script exercises an arbitrary 7-degree edit as a control round-trip test; that test value is not a fitted grip rotation and is not evidence for applying it to a particular bone.
- The existing hierarchy evidence names the hand/arm chains `Arm_1.L_02` → `Arm_2.L_03` → `Hand_1.L_04` → `Hand_2.L_05` and `Arm_1.R_021` → `Arm_2.R_022` → `Hand_1.R_023` → `Hand_2.R_024`. The assembly check also requires skin influence from both side-labelled finger chains, including `Finger_1_1L_017` and `Finger_1_1R_037`. These names establish candidate controls and hierarchy only; they do not establish local rotation axes, intended curl directions, or palm-to-weapon contact.
- Existing landmark/reference data is not a measured, visually verified correspondence between hand surfaces and the pistol grip/fore-end. The text-readable evidence does not expose a reviewed contact fit or establish which local-axis deltas produce the required hand placements without intersections.

## Exact missing evidence and next step

Before recording non-zero pose values, capture and human-review actual browser close-ups of both hand meshes and the AK at the fixed candidate roots, with the imported bone rest quaternions/local axes and relevant skin influence visible. Record surface contact landmarks for right palm/fingers at the pistol-grip/trigger region and left palm/fingers at the fore-end, plus wrist alignment. Then use the existing viewer to make controlled per-bone edits, save the resulting pose JSON, and verify its import/export round trip and front/side/first-person screenshots. Do not interpret an arbitrary control-test rotation, a bounds overlap, or L/R bone names as that measurement.

Until those observations exist, the existing rest-pose baseline remains the only honest reproducible state. No claim of contact, visual match, or rig impossibility is made. No browser screenshot or audit run is claimed in this text-only execution.
