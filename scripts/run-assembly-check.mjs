import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const base = "http://127.0.0.1:4173";
const server = spawn("python3", ["-m", "http.server", "4173", "--bind", "127.0.0.1"], { stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const output = "audit-output/assembly";
const inputs = [
  "assets/models/free_fps_arms_gameready_-_rigged.glb",
  "assets/models/corrupted_ak 2.glb",
  "references/IMG_1563.jpeg"
];
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { const response = await fetch(`${base}/viewer/assembly.html`); if (response.ok) { ready = true; break; } } catch {}
    await sleep(250);
  }
  if (!ready) throw new Error("Assembly static server did not start.");
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const fileRecords = {};
  for (const file of inputs) {
    const bytes = await fs.readFile(file);
    fileRecords[file] = { sizeBytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
  }
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await fs.mkdir(`${output}/renders`, { recursive: true });
  const captures = [];
  const views = ["candidate", "front", "back", "left", "right", "top", "threequarter"];
  for (const view of views) {
    const mode = view === "candidate" ? "candidate" : "inspection";
    await page.goto(`${base}/viewer/assembly.html?mode=${mode}&view=${view}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 90000 });
    const error = await page.evaluate(() => window.__VAST_ERROR__ || null);
    if (error) throw new Error(`${view}: ${error}`);
    const report = await page.evaluate(() => window.__VAST_ASSEMBLY__);
    if (!report) throw new Error(`${view}: assembly diagnostic data missing`);
    if (view === "candidate") {
      const ref = await page.locator("#reference").evaluate(img => ({ complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight }));
      if (!ref.complete || ref.naturalWidth < 1) throw new Error("Reference image failed to load in candidate scene.");
      report.referenceLoaded = ref;
    }
    const name = `${view}.png`;
    await page.screenshot({ path: `${output}/renders/${name}` });
    const png = await fs.readFile(`${output}/renders/${name}`);
    captures.push({ view, mode, png: `renders/${name}`, sizeBytes: png.byteLength, sha256: createHash("sha256").update(png).digest("hex"), diagnostic: report });
  }
  if (pageErrors.length) throw new Error(`Browser page errors: ${pageErrors.join("; ")}`);
  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    commit,
    viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
    inputFiles: fileRecords,
    coordinatePolicy: "Original imported GLTF roots; common Three.js GLTF Y-up scene; no individual normalization or guessed transform. Bounds and transforms are measured by Three.js after import.",
    captures,
    assessment: {
      staticGripConfirmed: false,
      limitation: "No semantic grip/handguard contact anchors or justified rig pose have been established. Distances in the report are only AABB broad-phase metrics; no claim of anatomical grip, mesh intersection percentage, or collision-free contact is made.",
      boneCensus: "Actual bone names and name-based diagnostic labels are included in each capture report; labels are not proof of anatomical role."
    }
  };
  await fs.writeFile(`${output}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");
  const inspection = { commit, inputFiles: fileRecords, models: captures[0].diagnostic.models, transforms: captures[0].diagnostic.transforms, bounds: captures[0].diagnostic.bounds, gripValidation: captures[0].diagnostic.gripValidation };
  await fs.writeFile(`${output}/source-inspection.json`, JSON.stringify(inspection, null, 2) + "\n");
  console.log(`Assembly capture completed at ${output}; static grip status: unverified.`);
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
