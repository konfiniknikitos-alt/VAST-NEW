import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const host = "127.0.0.1";
const port = 4174;
const base = `http://${host}:${port}`;
const out = "audit-output/assembly";
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", host], { stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser;

try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${base}/viewer/assembly.html`)).ok) { ready = true; break; } } catch {}
    await sleep(250);
  }
  if (!ready) throw new Error("Local static server did not start.");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const failures = [];
  page.on("pageerror", error => failures.push(String(error)));
  page.on("requestfailed", request => failures.push(`${request.url()} ${request.failure()?.errorText}`));
  await page.goto(`${base}/viewer/assembly.html`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 120000 });
  const state = await page.evaluate(() => ({
    state: window.__VAST_ASSEMBLY__,
    canvas: document.querySelector("#stage canvas")?.getBoundingClientRect().toJSON()
  }));
  if (!state.state || !["ak", "arms"].every(id => state.state.loaded.includes(id))) {
    throw new Error("Both repository GLBs did not load in the current assembly viewer.");
  }
  if (!state.canvas || state.canvas.width < 100 || state.canvas.height < 100) throw new Error("Three.js scene canvas is absent or undersized.");

  const models = {};
  for (const [id, data] of Object.entries(state.state.models)) {
    models[id] = {
      nodes: data.nodes.length,
      meshes: data.nodes.filter(node => node.type === "Mesh" || node.type === "SkinnedMesh").length,
      bones: data.bones.length,
      bounds: data.bounds
    };
    if (models[id].meshes === 0) throw new Error(`${id}: loaded model contains no mesh nodes.`);
  }

  await fs.mkdir(out, { recursive: true });
  const renders = [];
  for (const view of ["reference", "front", "back", "left", "right", "top", "threequarter"]) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.waitForTimeout(200);
    const screenshot = `${out}/assembly-${view}.png`;
    const canvas = `${out}/assembly-${view}-canvas.png`;
    await page.screenshot({ path: screenshot });
    await page.locator("#stage canvas").screenshot({ path: canvas });
    renders.push({
      view,
      screenshot: await describePNG(screenshot, `${view} full page`),
      canvas: await describePNG(canvas, `${view} Three.js canvas`)
    });
  }

  // Capture the checked-in JPEG itself through the viewer's explicit reference mode.
  const referencePage = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  await referencePage.goto(`${base}/viewer/assembly.html?reference=1`, { waitUntil: "load" });
  const decoded = await referencePage.locator("#ref").evaluate(image => ({
    complete: image.complete, width: image.naturalWidth, height: image.naturalHeight,
    path: new URL(image.src).pathname
  }));
  if (!decoded.complete || !decoded.width || decoded.path !== "/references/IMG_1563.jpeg") {
    throw new Error("The exact checked-in reference JPEG did not decode in Chromium.");
  }
  const referencePath = `${out}/reference-IMG_1563.png`;
  await referencePage.screenshot({ path: referencePath });
  const reference = await describePNG(referencePath, "repository reference image");
  if (failures.length) throw new Error(`Browser errors or failed requests: ${failures.join("; ")}`);

  await fs.writeFile(`${out}/source-inspection.json`, JSON.stringify({ format: "vast-glb-inspection", version: 1, models: state.state.models }, null, 2) + "\n");
  const report = {
    createdAt: new Date().toISOString(),
    commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    url: `${base}/viewer/assembly.html`, canvas: state.canvas, models,
    reference: { source: "references/IMG_1563.jpeg", decodedByChromium: decoded, screenshot: reference },
    renders,
    validation: {
      canvasPresent: true, bothRepositoryModelsLoaded: true, meshNodesPresent: true,
      eachCanvasPNGHasNonUniformPixels: true, exactRepositoryReferenceDecoded: true, failures
    }
  };
  await fs.writeFile(`${out}/manifest.json`, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}

async function describePNG(file, label) {
  const bytes = await fs.readFile(file);
  if (bytes.length < 1024 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error(`${label}: invalid or implausibly small PNG.`);
  }
  const page = await browser.newPage();
  await page.setContent(`<img src="data:image/png;base64,${bytes.toString("base64")}">`);
  const pixels = await page.locator("img").evaluate(image => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Set(); let nonGrayPixels = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      colors.add(`${rgba[i] >> 4},${rgba[i + 1] >> 4},${rgba[i + 2] >> 4}`);
      if (rgba[i] !== rgba[i + 1] || rgba[i + 1] !== rgba[i + 2]) nonGrayPixels++;
    }
    return { width: canvas.width, height: canvas.height, distinctColorBuckets: colors.size, nonGrayPixels };
  });
  await page.close();
  if (pixels.distinctColorBuckets < 20 || pixels.nonGrayPixels < 1000) throw new Error(`${label}: blank / non-rendered PNG pixels.`);
  return { path: file, bytes: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), pixels };
}
