import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";

const origin = "http://127.0.0.1:4173";
const output = "audit-output/assembly";
const inputs = [
  "assets/models/free_fps_arms_gameready_-_rigged.glb",
  "assets/models/corrupted_ak 2.glb",
  "references/IMG_1563.jpeg"
];
const views = ["candidate", "front", "back", "left", "right", "top", "threequarter"];
const sha256 = data => createHash("sha256").update(data).digest("hex");
const server = spawn("python3", ["-m", "http.server", "4173", "--bind", "127.0.0.1"], { stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser;
try {
  let serverReady = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { const response = await fetch(`${origin}/viewer/assembly.html`); if (response.ok) { serverReady = true; break; } } catch {}
    await sleep(250);
  }
  if (!serverReady) throw new Error("Assembly static server did not start.");

  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const inputFiles = {};
  for (const filename of inputs) {
    const data = await fs.readFile(filename);
    inputFiles[filename] = { sizeBytes: data.byteLength, sha256: sha256(data) };
  }

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await fs.mkdir(`${output}/renders`, { recursive: true });
  const captures = [];
  let sourceInspection;
  for (const view of views) {
    const mode = view === "candidate" ? "candidate" : "inspection";
    await page.goto(`${origin}/viewer/assembly.html?mode=${mode}&view=${view}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 90000 });
    const error = await page.evaluate(() => window.__VAST_ERROR__ || null);
    if (error) throw new Error(`${view}: ${error}`);
    const diagnostic = await page.evaluate(() => window.__VAST_ASSEMBLY__);
    if (!diagnostic?.models?.arms || !diagnostic?.models?.ak) throw new Error(`${view}: source model diagnostics missing`);
    if (!diagnostic.bounds?.arms || !diagnostic.bounds?.ak || !diagnostic.transforms?.arms || !diagnostic.transforms?.ak) {
      throw new Error(`${view}: measured bounds/transforms missing`);
    }
    if (view === "candidate") {
      const loadedReference = await page.locator("#reference").evaluate(img => ({
        complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight
      }));
      if (!loadedReference.complete || loadedReference.naturalWidth < 1 || loadedReference.naturalHeight < 1) {
        throw new Error("The unmodified reference image did not load in the real candidate scene.");
      }
      diagnostic.referenceLoaded = loadedReference;
      sourceInspection = {
        coordinateSystem: diagnostic.coordinateSystem,
        units: diagnostic.units,
        transforms: diagnostic.transforms,
        bounds: diagnostic.bounds,
        broadPhase: diagnostic.broadPhase,
        models: diagnostic.models,
        gripValidation: diagnostic.gripValidation
      };
    }
    const relativePng = `renders/${view}.png`;
    await page.screenshot({ path: `${output}/${relativePng}` });
    const png = await fs.readFile(`${output}/${relativePng}`);
    captures.push({
      view, mode, path: relativePng,
      width: 1440, height: 900, sizeBytes: png.byteLength, sha256: sha256(png),
      diagnostic
    });
  }
  if (pageErrors.length) throw new Error(`Browser page errors: ${pageErrors.join("; ")}`);

  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    commit,
    viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
    inputFiles,
    coordinatePolicy: "GLTF Y-up scene. Imported GLTF roots remain at source transforms (no per-model normalization or guessed pose). Asset authoring-origin compatibility and GLB units are unverified.",
    captures,
    assessment: {
      staticGripConfirmed: false,
      limitation: "No verified anatomical grip/handguard anchors, static rig pose, hand-contact distances, or mesh-intersection percentage are established. AABB values are broad-phase measurements only and are not contact evidence.",
      boneCensus: "Actual loaded bone names and hierarchy/world transforms appear in source-inspection.json. Name hints are not verified anatomical identifications."
    }
  };
  await fs.writeFile(`${output}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  await fs.writeFile(`${output}/source-inspection.json`, `${JSON.stringify({ commit, inputFiles, ...sourceInspection }, null, 2)}\n`);
  console.log(`Captured ${captures.length} views from real GLBs and reference; grip remains explicitly unconfirmed.`);
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
