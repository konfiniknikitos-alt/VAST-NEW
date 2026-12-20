# Viewer

## Assembly diagnostic and candidate

Open `assembly.html?mode=inspection&view=threequarter` for the diagnostic overlay and original reference, or `assembly.html?mode=candidate&view=candidate` for a clean full-frame game-view composition. Supported inspection views are `front`, `back`, `left`, `right`, `top`, and `threequarter`. The `candidate` mode hides editorial UI; the browser capture still uses the real source GLBs and original JPEG.

The assembly viewer intentionally does not translate, rotate, or independently scale either imported root. It reports actual world-space root transforms and AABBs in the shared GLTF Y-up scene. GLB unit conventions are not assumed. The AABB distance is broad-phase only, not a contact or collision test. Bone names are taken from the loaded model hierarchy; labels are conservative string-based hints, not verified anatomical semantics.

**Grip limitation:** no authored contact anchors or supported rig pose have been confirmed. The viewer does not claim that the current scene is a valid two-handed hold; contact distances and mesh-intersection fraction remain explicitly unavailable. Do not use the candidate render as a confirmed gameplay pose.

Run `npm run check:assembly` to capture candidate and six inspection PNGs and write `audit-output/assembly/manifest.json` plus `source-inspection.json`. The manifest records commit, source file sizes/SHA256, screenshot checksums, raw bounds, root transforms, camera, and the unverified-grip status. Browser CI owns the output artifact; generated binary renders are not checked in.
