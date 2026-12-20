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

## Provisional anatomical mapping (not author-verified)

Spatial layout of the finger roots and their descendants suggests:

| Rig chain | Provisional interpretation | Evidence / confidence |
|---|---|---|
| `Finger_1` | Thumb | Root is offset from the four parallel finger roots and follows a distinct path; likely, not confirmed by source metadata. |
| `Finger_2` | Index | Of the four parallel roots, it occupies one outer edge in the palm layout; provisional. |
| `Finger_3` | Middle | Occupies an intermediate position among the four parallel roots; provisional. |
| `Finger_4` | Ring | Occupies the next position in the four-finger row; provisional. |
| `Finger_5` | Little finger | Occupies the opposite outer edge of the four-finger row; provisional. |

Do not treat these labels as ground truth. The asset does not provide explicit anatomical metadata for the numbered chains. The mapping should be visually checked against close-up views of both hands before any grip pose is authored.

## Rig structure

- `Hand_1L_04` is parented to `Arm_2L_03`; `Hand_1R_023` is parented to `Arm_2R_022`.
- `Hand_2L_05` is parented to `Hand_1L_04`; `Hand_2R_024` is parented to `Hand_1R_023`.
- `Finger_2` and `Finger_3` roots attach to `Hand_1`.
- `Finger_4` and `Finger_5` roots attach to `Hand_2`.
- `Finger_1` roots attach to `Hand_1` and have four segments in the captured hierarchy.

## Next fitting sequence

1. Confirm the provisional finger mapping from close-up hand views.
2. Check wrist/palm orientation against the pistol grip before rotating individual fingers.
3. Fit the right hand around the pistol grip and keep the index chain clear of the trigger geometry.
4. Fit the left palm below/around the handguard, then curl the fingers and place the thumb opposite.
5. Validate from first-person, front, side, and oblique views.

No pose rotations are prescribed by this document. The current static grip is still not solved. Do not alter source GLBs, root transforms in candidate mode, game runtime, or add IK/animation as part of this analysis.
