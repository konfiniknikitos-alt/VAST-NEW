# VAST AK grip reference analysis

Source: user-provided screenshots in this directory. These are the only visual references for this pass; do not substitute images from other games or generic web imagery.

## Directly observed reference frames

- `IMG_1637.png`: side/oblique view of the full two-handed hold. The right hand closes around the pistol grip; the index finger is positioned at the trigger area. The left hand supports the forward handguard with the palm under/around it and fingers wrapping the far side.
- `IMG_1638.png`: close oblique view of the support hand. The palm is beneath the handguard; the thumb extends along the opposite side. The support wrist is angled relative to the forearm rather than straight.
- `IMG_1640.png`: view from behind/near the shoulder line. Both arms approach the weapon from separated sides; the right hand remains on the pistol grip. This view is useful for checking arm convergence and shoulder intrusion into the camera.
- `IMG_1642.png`: close view from the opposite side. The support palm cups the underside/side of the fore-end; the firing hand wraps the pistol grip. The weapon remains between the hands, not translated away from them.

## Pose requirements

1. Keep the AK wrapper transform fixed at the currently accepted baseline.
2. Keep the arms wrapper at its original baseline; do not globally rotate or scale the arms to force a match.
3. Fit the arms with local armature rotations only, proceeding proximal-to-distal: upper arm, forearm, wrist/palm, then individual finger chains.
4. Right hand: close around the pistol grip; index finger aligns with the trigger area without passing through the receiver/trigger guard.
5. Left hand: support the handguard from below and the side; thumb on the opposite side; fingers curl around the fore-end.
6. Preserve visibly bent elbows and natural wrist angles. Avoid shoulders/upper-arm geometry protruding toward the camera.
7. Validate from first-person/front, side, and oblique views. A single view is insufficient to confirm the pose.

## Evidence limits

- The screenshots are visual references, not calibrated 3D measurements. They do not provide world-space bone angles or contact coordinates.
- No bone rotations are asserted by this document. Do not invent Euler values from pixels.
- The current saved palm landmarks are manually clicked surface points and are not verified anatomical centers.
- A pose is not accepted until the rendered candidate is visually inspected against these user screenshots in multiple views.
- No original GLB, reference image, video, or game runtime asset may be modified in this task.
