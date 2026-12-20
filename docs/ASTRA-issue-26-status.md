# ASTRA Issue #26 — static grip candidate status

## Outcome: no defensible grip candidate produced

The supplied working environment exposes repository text through file-reading tools, but does not expose a browser session, rendered screenshots, or a way to inspect the binary JPEG/GLB contents. The reference `references/IMG_1563.jpeg` and the source models are present in the repository, but their pixels/geometry cannot be inspected here. No rendered evidence from PR #25 was available in the checkout listing. Consequently, it is not possible to perform the issue's required visual comparison or establish a measured fit. A candidate pose, bone rotation, hand contact, or screenshot would be fabricated if supplied under these conditions, so none is claimed.

This is a deliberate stop under Issue #26's instruction to report insufficient evidence instead of guessing. The original reference and GLBs remain unchanged. No animation or main-game integration is involved.

## Verified baseline

- PR #25 reports a passing browser assembly check and passing asset audit. Its artifacts are not present in the current repository file listing available to this agent, so they were not independently inspected here.
- Issue baseline: arms GLB has 2 skinned meshes, 52 bones, and no animation clips; AK GLB has 4 meshes, no bones, and no clips.
- The existing `viewer/assembly.js` loads the source GLBs and starts them deliberately separated: arms position `[-0.45, 0, 0]`, AK `[0.45, 0, 0]`; both use zero XYZ rotation and uniform scale `1` unless URL parameters override these values. This is a staging setup, not an assembly or grip.
- Its evidence includes source/native and world bounds, root transforms, hierarchy local transforms, bone names, and animation metadata. It does not expose the reference image landmarks, verified bone anatomical roles, skin bind matrices, or a measured contact solution.

## Missing information required before encoding a candidate

1. Human-reviewed renders of the reference and both loaded models from corresponding front, side, and three-quarter viewpoints. The repository contains a reference image, but its actual visual content could not be inspected in this environment.
2. An inspected armature hierarchy identifying the right/left hand, wrist, forearm, and finger bones by exact names, with their rest/local axes and skin/bind-space behavior. The issue gives only a bone count; count alone does not establish anatomical roles or safe rotation axes.
3. Measured AK landmarks in source GLB coordinates: pistol-grip contact region, fore-end/handguard support region, receiver, and stock. Existing root bounds are not sufficiently localized landmarks.
4. A reviewed pose fit showing right-hand alignment to the pistol grip and left-hand alignment to the fore-end, including any occlusion/contact evidence and exact object/bone transforms.
5. Captured browser screenshots and corresponding machine-readable evidence for front, side, and three-quarter views of that same reproducible pose.

## Next verification step

A reviewer with access to the browser/audit artifacts should inspect `references/IMG_1563.jpeg`, inspect the loaded source GLBs in the viewer, record the missing bone and AK landmarks above, and provide or approve a measured fit. Only after that review should a separate, reproducible static pose preset and view captures be added. Do not treat the staged default, bounds overlap, or an unreviewed whole-model transform as proof of contact or 1:1 similarity.
