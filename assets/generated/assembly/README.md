# Assembly check artifacts

Run `npm run assembly:check` from the repository root to generate `assembly-report.json`, `ASSEMBLY-REPORT.md`, and seven reproducible screenshots under `renders/` using headless Chromium/Playwright. The script checks that both repository GLBs are simultaneously loaded and that the actual `references/IMG_1563.jpeg` was returned as JPEG and decoded.

No generated renders or pass report are checked in as if the browser check had already run. These artifacts must be generated in an environment with the project dependencies and Playwright Chromium installed. The report records technical bounds, hierarchy and skeleton details, but successful loading/capture is not approval of the static grip. The screenshot set requires actual visual review against the required reference before any grip, comparison or visual-quality claim is made. The source assets remain untouched.
