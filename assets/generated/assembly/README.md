# Assembly check artifacts

Run `npm run assembly:check` from the repository root to generate `assembly-report.json`, `ASSEMBLY-REPORT.md`, and reproducible screenshots under `renders/` using headless Chromium/Playwright. The script checks that both repository GLBs are simultaneously loaded and the actual `references/IMG_1563.jpeg` image has decoded.

No generated renders or pass report are checked in as if the browser check had already run. These artifacts must be generated in an environment with the project dependencies and Playwright Chromium installed. A successful load/capture check is not approval of the static grip; the screenshots require visual review against the required reference.
