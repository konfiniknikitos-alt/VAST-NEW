# Assembly check artifacts

Run `npm run assembly:check` from the repository root to generate `assembly-report.json`, `ASSEMBLY-REPORT.md`, and repeatable Chromium screenshots under `renders/`. The script checks that both repository GLBs are simultaneously loaded, that the arms skeleton is accessible, that `references/IMG_1563.jpeg` has decoded, and that root/bone pose data round-trips through the workbench controls.

No generated renders or pass report are checked in as if the browser check had already run. These artifacts must be generated in an environment with project dependencies and Playwright Chromium installed. A successful load/capture check is not approval of the static grip or a visual comparison to the required image. The pose workbench permits manual iteration, but no authored grip transforms are supplied: exact hand/weapon placement requires visual review against the actual reference. This scene does not edit source assets or include animation.
