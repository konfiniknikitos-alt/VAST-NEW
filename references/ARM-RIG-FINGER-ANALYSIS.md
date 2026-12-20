# Arms rig: measured finger-chain analysis

Branch: `astra/issue-27`  
Evidence source: `landmark-fit-candidate-evidence.json` captured by the browser check after adding per-bone skin-weight diagnostics.

## What is confirmed by the asset

- The arms asset contains 52 named bones and two skinned meshes.
- `Object_8` carries the hand and finger skinning.
- Left and right finger chains are mirrored in their measured world positions.
- Finger chains are separate from the palm bones and can be edited independently.
- The four non-`Finger_1` chains each contain three articulated segments; `Finger_1` contains four named segments in this rig.
- The skin-weight report records which vertices each bone influences and a geometry-local weighted centroid. These are measurements of the existing skinning, not new geometry or inferred contact points.

## Anatomical mapping: confidence limits

The skin-weight evidence supports one stronger inference and leaves the other four chains unresolved:

| Rig chain | Current interpretation | Evidence |
|---|---|---|
| `Finger_1` | Likely thumb | Its root is attached to `Hand_1`, has four segments, and its weighted skin centroid is spatially offset from the row formed by chains 2–5. This is strong structural evidence, but not explicit author metadata. |
| `Finger_2` | One of four fingers; exact identity unknown | Three segments; part of the four-chain row. |
| `Finger_3` | One of four fingers; exact identity unknown | Three segments; part of the four-chain row. |
| `Finger_4` | One of four fingers; exact identity unknown | Three segments; part of the four-chain row. |
| `Finger_5` | One of four fingers; exact identity unknown | Three segments; part of the four-chain row. |

For the right hand, the measured weighted skin centroids of the first bone in each chain are:
- `Finger_2_1R_034`: (0.857706, 1.262276, -0.322884)
- `Finger_3_1R_031`: (0.880565, 1.262499, -0.304674)
- `Finger_4_1R_025`: (0.892296, 1.262287, -0.279530)
- `Finger_5_1R_028`: (0.894218, 1.261251, -0.250630)
- `Finger_1_1R_037`: (0.798585, 1.260813, -0.287883)

These are weighted centroids of vertices influenced by each bone, not anatomical joint centers or contact points. They establish the four-chain row and the spatially distinct Finger_1 chain, but do not alone establish which of chains 2–5 is index, middle, ring, or little finger. The source GLB has no explicit anatomical metadata. Do not assign those four labels until the chain positions have been visually correlated with the palm and thumb in a hand close-up.

## Rig structure

- `Hand_1L_04` is parented to `Arm_2L_03`; `Hand_1R_023` is parented to `Arm_2R_022`.
- `Hand_2L_05` is parented to `Hand_1L_04`; `Hand_2R_024` is parented to `Hand_1R_023`.
- `Finger_2` and `Finger_3` roots attach to `Hand_1`.
- `Finger_4` and `Finger_5` roots attach to `Hand_2`.
- `Finger_1` roots attach to `Hand_1` and have four segments in the captured hierarchy.

## Next fitting sequence

1. Confirm the likely-thumb inference and identify the four remaining fingers from close-up hand views.
2. Check wrist/palm orientation against the pistol grip before rotating individual fingers.
3. Fit the right hand around the pistol grip and keep the index chain clear of the trigger geometry.
4. Fit the left palm below/around the handguard, then curl the fingers and place the thumb opposite.
5. Validate from first-person, front, side, and oblique views.

No pose rotations are prescribed by this document. The current static grip is still not solved. Do not alter source GLBs, root transforms in candidate mode, game runtime, or add IK/animation as part of this analysis.
