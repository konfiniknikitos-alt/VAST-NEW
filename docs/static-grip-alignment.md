# Static arms + AK assembly: bounded alignment evidence

This isolated calibration viewer is for the ASTRA static-grip task. It loads the existing arms and AK GLBs, preserving their source coordinates and armature hierarchy. It deliberately starts at identity transforms: the previous view is not treated as validated, and this tool does not guess a hand pose.

## Launch

Use the repository's normal Vite development server from the project root (`npm run dev`), then open `/viewer/assembly.html`. The server must expose `/assets/models/free_fps_arms_gameready_-_rigged.glb`, `/assets/models/corrupted_ak%202.glb`, and the installed Three.js modules. If the AK filename/path or hosting differs in the checkout, verify the actual file path before changing the viewer; do not alter source assets.

The page starts with both models at identity. Drag to orbit, scroll to zoom. Fit view frames both complete assets. Colored wire bounds identify the two separate loaded roots; the RGB axes show scene axes. The numeric overlay gives untransformed source bounds, transformed world bounds, mesh/vertex/triangle counts, armature bones and their world transforms, hierarchy names, and animation clip metadata. The panel has independent translation, XYZ rotation (degrees), and uniform-scale controls for each entire asset. Values are stored in the URL, so the complete view can be shared/reloaded. Download evidence JSON after adjusting; it includes model transforms, bounds, bone matrices, camera pose and hierarchy metadata. `window.__VAST_ASSEMBLY__` is available for browser automation, and `window.__VAST_READY__` / `window.__VAST_ERROR__` report loader completion/failure.

**Whole-model controls are not a skeletal pose editor.** They cannot make a hand wrap around the pistol grip, put the support palm under the fore-end, or establish contact. Do not describe a visually plausible overlap as a correct grip. The viewer intentionally makes no claim that its identity pose is aligned.

## Reproducible evidence / next alignment step

1. Start the dev server and open the viewer. Wait for `window.__VAST_READY__ === true`; stop if `window.__VAST_ERROR__` is set.
2. Save the initial evidence JSON and a browser screenshot, noting that the screenshot is the actual rendered scene (the repository text agent cannot inspect the binary reference/model pixels).
3. Compare the rendered model with `references/IMG_1563.jpeg` in a human-reviewed browser session. Record the desired contact landmarks in model coordinates: right palm/trigger-grip contact, right wrist, left palm/fore-end contact, left wrist, and a stable AK landmark/orientation. Record camera viewpoint and any known unit conversion.
4. Before committing a pose, establish from the GLB evidence which bones deform the hands/arms, bone local axes/rest transforms, skin bind transforms, and whether the rig has authored grip-related clips. The report includes current hierarchy, bone world positions/quaternions/matrices and clip inventory; `nodes` and `bones` make the evidence downloadable rather than guessed. A rig-aware pose editor or a documented per-bone transform layer is a separate next increment if the reference landmark data supports it.
5. Have an actual browser operator review both the screenshot and JSON against the image reference. Preserve the reference asset and all source GLBs. Only then encode a measured/static pose and attach the screenshot/evidence to the review.

## Current limitations / required inputs

The text-only implementation can establish file loading, source/world bounds, current hierarchy/transforms, and reproducible whole-asset placement. It cannot see pixels from the JPEG or GLBs, infer units just from numeric bounds, identify ergonomic contact locations without visual/landmark measurements, or prove hand contact. An actual rendered browser screenshot/reference comparison and measured contact landmark transforms are still required. If the AK source path fails, obtain the exact tracked path from the repository listing rather than replacing/renaming the model. No animation, source-model edit, or asserted 1:1 match is included.
