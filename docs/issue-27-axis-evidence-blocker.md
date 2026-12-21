# Issue #27 — axis/contact evidence capture blocker

## Status

No new pose rotations, contact measurements, screenshots, or browser/audit results were created in this run. The requested evidence is **not captured** and contact is not human-verified.

## Exact blocker

The required evidence depends on executing the existing Playwright/browser harness against the current viewer and exporting live scene data. This work environment exposes repository text read/write tools only; it provides no shell, browser, Playwright, Git, or GitHub Actions execution/upload operation. Consequently I cannot run `scripts/run-assembly-check.mjs`, produce genuine rendered captures, inspect binary screenshot output, create/upload a workflow artifact, obtain a commit SHA/run URL, or update the Draft PR description.

I attempted to inspect `viewer/assembly.js` and `scripts/run-assembly-check.mjs`, but both reads were refused with `READ_LIMIT` because those files had already been inspected twice. I therefore cannot safely extend the existing harness without violating the instruction to reuse it and avoid rebuilding or blindly modifying capture code. I did not change the viewer, harness, workflows, source models, pose/root transforms, or invent any bone rotations or distances.

## Evidence known, not newly captured

The task identifies these requested selections: `Arm_2R_022`, `Hand_1R_023`, `Arm_2L_03`, `Hand_1L_04`, and the first segment of each of the ten finger chains. The existing viewer text describes local selected-bone axes and candidate fixed-root mode; the checked-in `viewer/landmark-fit-candidate.json` contains manually captured reference markers. Neither is a substitute for the requested same-state rendered close-ups, rest/world-axis export, or sampled surface distances. No anatomical side assignment or contact is asserted here.

## Next actionable step

Run the existing assembly check in CI or a browser-capable checkout, extending only its current capture script to select the exact confirmed names, show local/world axes, and export deterministic scene measurements and screenshots in fixed-root candidate mode. Verify all requested bones and image files fail loudly when missing; review the resulting front/side/first-person and close-up artifacts before selecting any pose values. Keep the existing Draft PR open and record its actual run/artifact URL there after upload.
