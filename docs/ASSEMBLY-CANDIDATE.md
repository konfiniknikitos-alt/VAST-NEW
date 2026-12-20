# Assembly candidate status

The assembly viewer has two query modes:

- `viewer/assembly.html?mode=inspection&view=threequarter` shows diagnostic text and the supplied reference image.
- `viewer/assembly.html?mode=candidate&view=candidate` hides diagnostic/editorial overlays for a clean scene capture.

The original hand/arms GLB, AK GLB, and `references/IMG_1563.jpeg` are loaded by the browser. The two GLTF scene roots are placed into one Three.js scene using the GLTF Y-up convention and their imported root transforms are retained. No scale normalization, guessed transform, or rig pose is applied. Numeric units and whether the two model authoring origins were designed to align are not established. World bounds and complete root matrices are measured after import.

This iteration does **not** meet the verified two-handed-grip criterion. The agent environment did not provide a way to inspect binary model geometry or to run the browser capture/CI; therefore this change does not claim a visually checked grip, confirmed anatomical bone assignment, valid wrist pose, or successful CI artifact. The browser report includes the runtime bone names and hierarchy for independent review, with conservative name hints only. Grip contact distances, surface control points, and mesh-intersection fraction are explicitly null; AABB separation/overlap is supplied only as a broad-phase diagnostic, not as a substitute for contact.

Run `npm run check:assembly` in the repository CI environment to load the real models and reference, capture candidate/front/back/left/right/top/threequarter PNGs, and write:

- `audit-output/assembly/manifest.json` — commit, source file sizes and SHA256 checksums, screenshot dimensions/checksums, transforms, bounds, camera data, and explicit grip limitation.
- `audit-output/assembly/source-inspection.json` — loaded model hierarchy/bones, numeric world bounds, root transforms, broad-phase data, and validation status.
- `audit-output/assembly/renders/*.png` — reproducible browser screenshots.

A follow-up must inspect that runtime output and validate the rig and semantic mesh contact locations before adding an authored static pose. Do not infer a successful hold from the candidate screenshot or AABB proximity alone.
