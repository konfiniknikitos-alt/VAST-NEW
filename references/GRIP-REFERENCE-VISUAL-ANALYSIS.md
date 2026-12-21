# VAST grip reference: visual observations

Branch: `astra/issue-27`

## Sources inspected

- `references/IMG_1563.jpeg`: first-person in-game target composition.
- `references/grip-video-frames/IMG_1622.png`
- `references/grip-video-frames/IMG_1623.png`
- `references/grip-video-frames/IMG_1624.png`

The three extracted frames show the separate arms-and-AK assembly from side/oblique and near-front angles. They are the relevant reference for the two-handed static pose; IMG_1563 is the in-game first-person presentation reference.

## Visual facts from the assembly frames

1. The trigger-side hand closes around the AK pistol grip. Its wrist follows the rear grip angle; the index finger is positioned in the trigger-guard area rather than stretched along the receiver.
2. The support hand cups the forward handguard from below. The palm is underneath the fore-end and the fingers curl upward around its sides; the thumb opposes the fingers rather than pointing straight forward.
3. Both elbows are bent. The forearms approach the weapon from behind and below; they do not form straight horizontal extensions.
4. In the near-front frame, the arms form a compact, balanced support around the weapon. The hands remain attached to their respective grip regions as the viewing angle changes.
5. The reference weapon is held with its barrel line aligned to the intended aiming direction. The muzzle/front-sight view is useful for checking lateral symmetry, but perspective makes apparent hand spacing differ from the side view.

## What cannot be inferred safely from these frames

- Exact bone rotation values or local Euler deltas.
- Exact anatomical mapping of rig chains `Finger_2` through `Finger_5`.
- Exact surface contact coordinates from the compressed screenshots.
- Whether the current imported arm mesh can achieve the reference pose without checking its actual bone axes and mesh deformation.

## Fitting order for the candidate

1. Keep both asset root transforms fixed at the accepted baseline; do not modify source GLBs.
2. Identify the right/trigger-side and left/support-side arm chains by visually checking their positions in the live viewer, not by assuming that L/R labels map to screen-left/right.
3. Rotate upper-arm/forearm chains to bring both wrists near their grip zones.
4. Rotate wrist and palm bones to match the visible palm orientation.
5. Only then curl the finger chains around the pistol grip and handguard. Keep the trigger-side index finger in the trigger-guard region.
6. Compare side, oblique, front, and first-person views. Reject any pose that only looks correct from one angle or relies on mesh intersection without visible wrapping.

## Current status

The candidate pose file still has an empty `bones` object. The landmark entries are saved reference markers, not verified anatomical contacts. No grip rotations have been authored by this analysis. The next fitting action must use the live viewer's bone axes and observed mesh deformation; do not insert guessed rotations.

Yellow skin-influence coverage is already accepted by the project owner and is out of scope for this step.


## Rig structure verified directly from the source GLB

The source arm asset was parsed directly from `assets/models/free_fps_arms_gameready_-_rigged.glb` (SHA `619fe4138ac8193eebd1f777f0c33bebe6fe775a`). This confirms the actual GLTF node names and parent chains; they include dots and therefore must not be silently substituted with normalized names when authoring a pose file.

- Left chain: `Arm_1.L_02 → Arm_2.L_03 → Hand_1.L_04 → Hand_2.L_05`.
- Right chain: `Arm_1.R_021 → Arm_2.R_022 → Hand_1.R_023 → Hand_2.R_024`.
- Each upper-arm-to-forearm joint offset is approximately 0.34690 source units.
- Each forearm-to-palm joint offset is approximately 0.24629 source units.
- The wrist/hand secondary joint offset is approximately 0.0320 source units.
- Five finger chains exist on each hand. `Finger_1` has four articulated segments and is structurally distinct from the four three-segment chains. The exact anatomical labels for chains 2–5 remain unverified and must not be guessed.

The right-side trigger-hand candidates are the right arm chain and its five finger chains; the left-side support-hand candidates are the corresponding left chains. This is now grounded in the source GLTF hierarchy, not inferred from screenshot labels.

## AK mesh structure verified directly from the source GLB

The source AK asset was parsed directly from `assets/models/corrupted_ak 2.glb` (SHA `60421c495bde27839d805b742da51831e3e49ff9`). It contains four mesh nodes (`Object_2` through `Object_5`) and four corresponding mesh primitives. The viewer's saved marker names `Object_3` (pistol grip) and `Object_4` (handguard) still require a direct surface/render check before their contact patches can be treated as measured.

This structural pass does not create or claim a grip pose. The candidate `bones` object remains empty until a measured target/contact fit is validated in the browser.
