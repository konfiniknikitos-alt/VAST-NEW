import fs from "node:fs/promises";
import path from "node:path";
import { createServer } from "node:http";
import { chromium } from "playwright";

const root = process.cwd();
const output = path.join(root, "audit-output", "assembly");
await fs.mkdir(output, { recursive: true });

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".css": "text/css; charset=utf-8"
};

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const requested = pathname === "/" ? "/viewer/assembly.html" : pathname;
    const file = path.resolve(root, "." + requested);
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const data = await fs.readFile(file);
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

const listen = () => new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(4173, "127.0.0.1", resolve);
});

let browser;
try {
  await listen();
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--use-gl=swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") pageErrors.push(message.text()); });
  await page.goto("http://127.0.0.1:4173/viewer/assembly.html", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 90000 });
  const state = await page.evaluate(() => ({
    ready: window.__VAST_READY__,
    error: window.__VAST_ERROR__ || null,
    evidence: window.__VAST_ASSEMBLY__ || null,
    canvasCount: document.querySelectorAll("canvas").length
  }));
  if (state.error) throw new Error("Assembly viewer failed: " + state.error);
  if (!state.evidence?.assets?.arms || !state.evidence?.assets?.ak) {
    throw new Error("Assembly viewer did not report both arms and AK asset evidence.");
  }
  if (state.canvasCount < 1) throw new Error("No WebGL canvas was rendered.");
  if (pageErrors.length) throw new Error("Browser console errors: " + pageErrors.join(" | "));
  await page.screenshot({ path: path.join(output, "assembly.png"), fullPage: true });
  await fs.writeFile(path.join(output, "assembly-evidence.json"), JSON.stringify(state.evidence, null, 2) + "\n");

  await page.goto("http://127.0.0.1:4173/viewer/assembly.html?candidate=landmark-fit", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 90000 });
  const candidateState = await page.evaluate(() => ({
    ready: window.__VAST_READY__,
    error: window.__VAST_ERROR__ || null,
    evidence: window.__VAST_ASSEMBLY__ || null,
    status: document.querySelector("#status")?.textContent || ""
  }));
  if (candidateState.error) throw new Error("Landmark-fit candidate failed: " + candidateState.error);

  // Measure sampled world-space distances between the real AK mesh surfaces and the deformed hand mesh.
  const contactSurfaceEvidence = await page.evaluate(() => window.__VAST_MEASURE_CONTACT__?.() || null);
  if (!contactSurfaceEvidence ||
      !["R", "L"].every(side => contactSurfaceEvidence.handSampleCounts?.[side] > 0) ||
      !["Object_3", "Object_4"].every(name => {
        const mesh = contactSurfaceEvidence.akMeshes.find(item => item.mesh === name);
        return !!mesh && ["R", "L"].every(side =>
          mesh.byHandSide?.[side]?.sampleCount === mesh.akSampleCount &&
          Number.isFinite(mesh.byHandSide?.[side]?.min)
        );
      })) {
    throw new Error("Per-side sampled AK-to-hand contact diagnostics are incomplete: " + JSON.stringify(contactSurfaceEvidence));
  }
  await fs.writeFile(path.join(output, "contact-surface-distance-evidence.json"), JSON.stringify(contactSurfaceEvidence, null, 2) + "\n");

  // Capture an untouched rest-pose baseline before any diagnostic bone edits.
  if (Object.keys(candidateState.evidence.bones || {}).length !== 0) {
    throw new Error("Expected an untouched baseline candidate with no edited bone rotations.");
  }
  await fs.writeFile(path.join(output, "grip-rest-baseline-evidence.json"), JSON.stringify(candidateState.evidence, null, 2) + "\n");
  for (const [view, filename] of [["front", "grip-rest-front.png"], ["side", "grip-rest-side.png"], ["first-person", "grip-rest-first-person.png"]]) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.locator("#stage canvas").screenshot({ path: path.join(output, filename) });
  }
  await page.locator("#frame").click();
  await page.locator("#stage canvas").screenshot({ path: path.join(output, "grip-rest-framed.png") });
  if (!candidateState.evidence?.assets?.arms || !candidateState.evidence?.assets?.ak) {
    throw new Error("Candidate did not load both original GLBs.");
  }
  if (!candidateState.status.includes("candidate mode: AK and asset roots locked")) {
    throw new Error("Candidate mode did not enable the fixed-root calibration state.");
  }
  if (candidateState.evidence.roots.arms.position.some((v, i) => Math.abs(v - [-0.45, 0, 0][i]) > 1e-6) || candidateState.evidence.roots.ak.position.some((v, i) => Math.abs(v - [-0.466269, 0.304564, -0.23204][i]) > 1e-6)) {
    throw new Error("Candidate mode did not preserve the original asset root positions.");
  }

  // Exercise the first real two-hand IK pose fit and preserve visual evidence.
  await page.locator("#auto-fit").click();
  const ikResult = await page.evaluate(() => ({
    result: window.__VAST_IK_RESULT__ || null,
    error: window.__VAST_IK_ERROR__ || null,
    evidence: window.__VAST_ASSEMBLY__ || null
  }));
  const ikBones = Object.keys(ikResult.evidence?.bones || {});
  const requiredIkBones = ["Arm_1L_02", "Arm_2L_03", "Arm_1R_021", "Arm_2R_022"];
  if (ikResult.error || !ikResult.result || !ikResult.evidence || requiredIkBones.some(name => !ikBones.includes(name))) {
    throw new Error("Two-hand IK did not rotate both upper-arm/forearm chains: " + JSON.stringify(ikResult));
  }
  if (ikResult.result.length !== 2 ||
      ikResult.result.some(item => item.method !== "two-bone-analytic-pole" || !Number.isFinite(item.error) || item.error > 0.015 ||
        !item.segmentLengths || item.segmentLengths.upper <= 0 || item.segmentLengths.forearm <= 0)) {
    throw new Error("Pole-stable two-bone IK endpoint/segment validation failed: " + JSON.stringify(ikResult.result));
  }
  await fs.writeFile(path.join(output, "grip-ik-first-pass.json"), JSON.stringify({ result: ikResult.result, pose: ikResult.evidence }, null, 2) + "\\n");
  for (const [view, filename] of [["front", "grip-ik-front.png"], ["side", "grip-ik-side.png"], ["first-person", "grip-ik-first-person.png"]]) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.locator("#stage canvas").screenshot({ path: path.join(output, filename) });
  }
  // Measure real sampled hand-to-AK surface distances again AFTER IK has been applied.
  const postIkContactEvidence = await page.evaluate(() => window.__VAST_MEASURE_CONTACT__?.() || null);
  if (!postIkContactEvidence ||
      !["R", "L"].every(side => postIkContactEvidence.handSampleCounts?.[side] > 0) ||
      !["Object_3", "Object_4"].every(name => {
        const mesh = postIkContactEvidence.akMeshes.find(item => item.mesh === name);
        return !!mesh && ["R", "L"].every(side =>
          mesh.byHandSide?.[side]?.sampleCount === mesh.akSampleCount &&
          Number.isFinite(mesh.byHandSide?.[side]?.min)
        );
      })) {
    throw new Error("Post-IK per-side sampled AK-to-hand contact diagnostics are incomplete: " + JSON.stringify(postIkContactEvidence));
  }
  await fs.writeFile(path.join(output, "grip-ik-contact-surface-distance-evidence.json"), JSON.stringify(postIkContactEvidence, null, 2) + "\\n");

  await page.locator("#download-evidence").click();
  if (pageErrors.length) throw new Error("Browser errors after IK fit: " + pageErrors.join(" | "));

  // Assert that per-bone skin-weight diagnostics identify the hand mesh and all five finger chains.
  const skinMeshes = candidateState.evidence.assets.arms.skinInfluenceEvidence || [];
  const handSkin = skinMeshes.find(mesh => mesh.mesh === "Object_8");
  if (!handSkin) throw new Error("Per-bone skin influence evidence is missing for the hand mesh Object_8.");
  const fingerInfluences = handSkin.boneInfluences || [];
  for (const chain of ["Finger_1", "Finger_2", "Finger_3", "Finger_4", "Finger_5"]) {
    if (!fingerInfluences.some(item => item.bone.startsWith(chain + "_1R_") && item.influencedVertices > 0)) {
      throw new Error("Missing measured right-hand skin influence for " + chain + ".");
    }
    if (!fingerInfluences.some(item => item.bone.startsWith(chain + "_1L_") && item.influencedVertices > 0)) {
      throw new Error("Missing measured left-hand skin influence for " + chain + ".");
    }
  }

  // Verify whole-hand skin influence for both sides, including arm/forearm and hand/palm chains.
  const handDiagnostics = [];
  for (const side of ["R", "L"]) {
    const bone = side === "R" ? "Finger_1_1R_037" : "Finger_1_1L_017";
    await page.goto("http://127.0.0.1:4173/viewer/assembly.html?candidate=landmark-fit&bone=" + encodeURIComponent(bone) + "&skin=hand&side=" + side, { waitUntil: "networkidle", timeout: 90000 });
    await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 90000 });
    const diagnostic = await page.evaluate(() => ({ selected: document.querySelector("#bone-select")?.value, points: window.__VAST_SKIN_POINTS__ || 0, bones: window.__VAST_SKIN_BONES__ || [], samples: window.__VAST_SKIN_SAMPLES__ || null, error: window.__VAST_ERROR__ || null }));
    if (diagnostic.error || diagnostic.selected !== bone || diagnostic.points < 1) throw new Error("Whole-hand skin influence failed for " + side + ": " + JSON.stringify(diagnostic));
    if (!diagnostic.bones.some(name => /^Arm_/.test(name)) || !diagnostic.bones.some(name => /^Hand_/.test(name))) throw new Error("Whole-hand influence did not include arm and hand chains for " + side + ": " + JSON.stringify(diagnostic.bones));
    if (!(diagnostic.samples?.surfaceSamples > diagnostic.samples?.originalVertices) || !["Object_7", "Object_8"].every(mesh => diagnostic.samples.perMesh.some(item => item.mesh === mesh && item.surfaceSamples > 0))) throw new Error("Densified overlay did not sample both forearm/arm and hand mesh surfaces for " + side + ": " + JSON.stringify(diagnostic.samples));
    const focused = await page.evaluate(name => window.__VAST_FOCUS_BONE__?.(name) === true, bone);
    if (!focused) throw new Error("Could not focus whole-hand view for " + side);
    handDiagnostics.push({ side, ...diagnostic, mode: "whole-hand-arm-chain", focused });
    await page.screenshot({ path: path.join(output, "whole-hand-" + (side === "R" ? "right" : "left") + "-skin-influence.png"), fullPage: true });
    // Also capture the complete arm at a shared scale so left/right coverage can be compared without bone-closeup framing.
    await page.locator("#frame-arms").click();
    await page.locator("#stage canvas").screenshot({ path: path.join(output, "whole-arm-" + (side === "R" ? "right" : "left") + "-skin-influence.png") });
  }
  await fs.writeFile(path.join(output, "whole-hand-diagnostics.json"), JSON.stringify(handDiagnostics, null, 2) + "\n");

  // Exercise the selected-bone axes toggle and a real pose JSON export/import round trip.
  const axesButton = page.locator("#axes-toggle");
  await axesButton.click();
  if ((await axesButton.textContent())?.trim() !== "Скрыть оси выбранной кости") {
    throw new Error("Selected-bone axes toggle did not enter the visible state.");
  }
  const boneSelect = page.locator("#bone-select");
  await page.locator("#bone-group").selectOption("All");
  await page.waitForFunction(() => document.querySelector("#bone-select")?.options.length > 0, { timeout: 30000 });
  const boneName = candidateState.evidence.boneAssignments?.[0]?.name;
  if (!boneName) throw new Error("No armature bone was reported in browser evidence.");
  await boneSelect.selectOption(boneName);
  await boneSelect.selectOption(boneName);
  await page.locator("#bone-x").fill("7");
  await page.locator("#bone-x").dispatchEvent("input");
  const edited = await page.evaluate(() => window.__VAST_ASSEMBLY__);
  if (!edited?.bones?.[boneName]?.rotationDeltaEulerXYZDegrees?.length) {
    throw new Error("Editing a selected bone did not update exported pose evidence.");
  }
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#download").click();
  const poseDownload = await downloadPromise;
  const posePath = path.join(output, "pose-roundtrip.json");
  await poseDownload.saveAs(posePath);
  const exportedPose = JSON.parse(await fs.readFile(posePath, "utf8"));
  if (Math.abs(exportedPose.bones?.[boneName]?.rotationDeltaEulerXYZDegrees?.[0] - 7) > 1e-6) {
    throw new Error("Pose JSON export did not preserve the selected bone rotation.");
  }
  await page.locator("#reset").click();
  await page.locator("#pose-file").setInputFiles(posePath);
  await page.waitForFunction(name => Math.abs((window.__VAST_ASSEMBLY__?.bones?.[name]?.rotationDeltaEulerXYZDegrees?.[0] ?? 0) - 7) < 1e-6, boneName);
  const roundTrip = await page.evaluate(name => window.__VAST_ASSEMBLY__?.bones?.[name], boneName);
  if (!roundTrip || Math.abs(roundTrip.rotationDeltaEulerXYZDegrees[0] - 7) > 1e-6) {
    throw new Error("Pose JSON import did not restore the selected bone rotation.");
  }
  const axisEvidence = await page.evaluate(() => window.__VAST_ASSEMBLY__?.boneAssignments?.[0]);
  if (!axisEvidence?.restLocalAxesXYZ?.length || !axisEvidence?.worldAxesXYZ?.length) {
    throw new Error("Bone local/world axis diagnostics were missing from evidence.");
  }
  await page.screenshot({ path: path.join(output, "landmark-fit-candidate.png"), fullPage: true });
  await fs.writeFile(path.join(output, "landmark-fit-candidate-evidence.json"), JSON.stringify(candidateState.evidence, null, 2) + "\n");
  // Capture each right-hand finger chain separately. Rig numbering is not treated as anatomy.
  const fingerRoots = [
    "Finger_1_1R_037",
    "Finger_2_1R_034",
    "Finger_3_1R_031",
    "Finger_4_1R_025",
    "Finger_5_1R_028"
  ];
  const fingerDiagnostics = [];
  for (let i = 0; i < fingerRoots.length; i++) {
    const bone = fingerRoots[i];
    await page.goto("http://127.0.0.1:4173/viewer/assembly.html?candidate=landmark-fit&bone=" + encodeURIComponent(bone) + "&skin=bone", { waitUntil: "networkidle", timeout: 90000 });
    await page.waitForFunction(() => window.__VAST_READY__ === true, { timeout: 90000 });
    const diagnostic = await page.evaluate(() => ({
      selected: document.querySelector("#bone-select")?.value,
      points: window.__VAST_SKIN_POINTS__ || 0,
      chain: window.__VAST_SKIN_CHAIN__ || null,
      error: window.__VAST_ERROR__ || null
    }));
    if (diagnostic.error) throw new Error("Finger influence view failed: " + diagnostic.error);
    if (diagnostic.selected !== bone || diagnostic.points < 1 || !diagnostic.chain) {
      throw new Error("Selected finger chain did not produce weighted vertices: " + JSON.stringify(diagnostic));
    }
    const focused = await page.evaluate(name => window.__VAST_FOCUS_BONE__?.(name) === true, bone);
    if (!focused) throw new Error("Could not focus selected finger bone: " + bone);
    fingerDiagnostics.push({ bone, ...diagnostic, mode: "selected-bone-only", focused });
    await page.screenshot({ path: path.join(output, "finger-" + (i + 1) + "-right-skin-influence.png"), fullPage: true });
  }
  await fs.writeFile(path.join(output, "finger-chain-diagnostics.json"), JSON.stringify(fingerDiagnostics, null, 2) + "\n");
  console.log("Assembly viewer loaded both GLBs; captured five separate right-hand finger-chain skin influence views.");
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
