import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const sources = {
  arms: "/assets/models/free_fps_arms_gameready_-_rigged.glb",
  ak: "/assets/models/corrupted_ak%202.glb"
};
const colors = { arms: 0x42e695, ak: 0xffa64d };
const names = { arms: "Arms", ak: "AK" };
const query = new URLSearchParams(location.search);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x252a32);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.001, 1e9);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.querySelector("#stage").appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x596273, 2.1));
const key = new THREE.DirectionalLight(0xffffff, 2.5);
key.position.set(4, 7, 6);
scene.add(key);
const fill = new THREE.DirectionalLight(0xb9d7ff, 1.1);
fill.position.set(-5, 1, -4);
scene.add(fill);
const axes = new THREE.AxesHelper(1);
scene.add(axes);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;

const status = document.querySelector("#status");
const controlHost = document.querySelector("#controls");
const loader = new GLTFLoader();
const models = {};
const helpers = {};
const groups = {};
const fields = {};
const transformNames = ["tx", "ty", "tz", "rx", "ry", "rz", "s"];
const labels = ["translate X", "translate Y", "translate Z", "rotate X°", "rotate Y°", "rotate Z°", "uniform scale"];
const defaults = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 };

function readTransform(asset) {
  const result = {};
  for (const key of transformNames) {
    const n = Number(query.get(`${asset}_${key}`));
    result[key] = query.has(`${asset}_${key}`) && Number.isFinite(n) ? n : defaults[key];
  }
  return result;
}
function addControls(asset) {
  const section = document.createElement("section");
  section.className = "item";
  const title = document.createElement("h2");
  title.textContent = `${names[asset]} · ${sources[asset]}`;
  const grid = document.createElement("div");
  grid.className = "fields";
  section.append(title, grid);
  controlHost.append(section);
  fields[asset] = {};
  const values = readTransform(asset);
  transformNames.forEach((key, i) => {
    const label = document.createElement("label");
    label.textContent = labels[i];
    const input = document.createElement("input");
    input.type = "number";
    input.step = key === "s" ? "0.01" : "0.01";
    input.value = String(values[key]);
    input.dataset.asset = asset;
    input.dataset.key = key;
    label.append(input);
    grid.append(label);
    fields[asset][key] = input;
    input.addEventListener("input", applyTransforms);
  });
}
for (const asset of Object.keys(sources)) addControls(asset);

const vec = v => [v.x, v.y, v.z].map(n => Number(n.toFixed(6)));
const boxData = box => ({ min: vec(box.min), max: vec(box.max), size: vec(box.getSize(new THREE.Vector3())), center: vec(box.getCenter(new THREE.Vector3())) });
function valuesFor(asset) {
  return Object.fromEntries(transformNames.map(key => [key, Number(fields[asset][key].value)]));
}
function transformSnapshot(asset) {
  const t = valuesFor(asset);
  return { translation: [t.tx, t.ty, t.tz], rotationDegreesXYZ: [t.rx, t.ry, t.rz], uniformScale: t.s };
}
function applyTransforms() {
  for (const asset of Object.keys(models)) {
    const t = valuesFor(asset);
    const group = groups[asset];
    group.position.set(t.tx, t.ty, t.tz);
    group.rotation.order = "XYZ";
    group.rotation.set(THREE.MathUtils.degToRad(t.rx), THREE.MathUtils.degToRad(t.ry), THREE.MathUtils.degToRad(t.rz));
    group.scale.setScalar(t.s);
    group.updateMatrixWorld(true);
    helpers[asset].update();
  }
  updateShareUrl();
  refreshEvidence();
  renderer.render(scene, camera);
}
function hierarchyPath(object) {
  const parts = [];
  for (let node = object; node && node !== groups.arms && node !== groups.ak; node = node.parent) {
    if (node.name) parts.unshift(node.name);
  }
  return parts.join("/");
}
function describe(asset) {
  const { root, gltf, sourceBounds } = models[asset];
  const group = groups[asset];
  group.updateMatrixWorld(true);
  const worldBounds = new THREE.Box3().setFromObject(group);
  let meshCount = 0, skinnedMeshCount = 0, vertexCount = 0, triangleCount = 0;
  const bones = [], nodeNames = [];
  root.traverse(object => {
    nodeNames.push({ name: object.name || "", type: object.type, parent: object.parent?.name || "" });
    if (object.isMesh) {
      meshCount++;
      const position = object.geometry?.getAttribute("position");
      if (position) vertexCount += position.count;
      const index = object.geometry?.index;
      triangleCount += index ? index.count / 3 : position ? position.count / 3 : 0;
    }
    if (object.isSkinnedMesh) skinnedMeshCount++;
    if (object.isBone) {
      const worldPosition = object.getWorldPosition(new THREE.Vector3());
      const worldQuaternion = object.getWorldQuaternion(new THREE.Quaternion());
      bones.push({ name: object.name || "(unnamed)", path: hierarchyPath(object), worldPosition: vec(worldPosition), worldQuaternionXYZW: [worldQuaternion.x, worldQuaternion.y, worldQuaternion.z, worldQuaternion.w].map(n => Number(n.toFixed(7))), worldMatrix: object.matrixWorld.elements.map(n => Number(n.toFixed(7))) });
    }
  });
  return {
    asset, source: sources[asset], transform: transformSnapshot(asset),
    localSourceBounds: boxData(sourceBounds), transformedWorldBounds: boxData(worldBounds),
    meshCount, skinnedMeshCount, vertexCount, triangleCount: Math.round(triangleCount),
    nodeCount: nodeNames.length, nodes: nodeNames, boneCount: bones.length, bones,
    animationClips: gltf.animations.map(clip => ({ name: clip.name, durationSeconds: Number(clip.duration.toFixed(6)), trackCount: clip.tracks.length }))
  };
}
function refreshEvidence() {
  if (Object.keys(models).length !== 2) return;
  const entries = Object.keys(sources).map(describe);
  window.__VAST_ASSEMBLY__ = {
    schema: "vast-new-static-assembly-evidence-v1",
    generatedAt: new Date().toISOString(),
    coordinateNote: "GLB coordinates and units are preserved; only the listed whole-asset transforms are applied. No hand/bone pose has been authored.",
    view: { cameraPosition: vec(camera.position), cameraTarget: vec(controls.target), up: vec(camera.up), fovDegrees: camera.fov },
    assets: entries
  };
  const lines = entries.map(d => `${d.asset.toUpperCase()}: source bounds ${d.localSourceBounds.size.join(" × ")} · world center ${d.transformedWorldBounds.center.join(", ")} · meshes ${d.meshCount} · bones ${d.boneCount} · clips ${d.animationClips.length}`);
  status.textContent = `Ready · source units preserved\n${lines.join("\n")}\nTransforms are whole-model only; no grip/contact is inferred.`;
}
function updateShareUrl() {
  const url = new URL(location.href);
  for (const asset of Object.keys(sources)) {
    for (const key of transformNames) url.searchParams.set(`${asset}_${key}`, String(valuesFor(asset)[key]));
  }
  history.replaceState(null, "", url);
}
function fitView() {
  const box = new THREE.Box3();
  for (const asset of Object.keys(models)) box.union(new THREE.Box3().setFromObject(groups[asset]));
  if (box.isEmpty()) return;
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.001);
  controls.target.copy(sphere.center);
  camera.position.copy(sphere.center).add(new THREE.Vector3(1, 0.58, 1).normalize().multiplyScalar(radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.35));
  camera.near = Math.max(radius / 10000, 0.0001);
  camera.far = Math.max(radius * 20, camera.near * 100);
  camera.updateProjectionMatrix();
  camera.lookAt(sphere.center);
  controls.update();
  refreshEvidence();
  renderer.render(scene, camera);
}

document.querySelector("#fit").addEventListener("click", fitView);
document.querySelector("#copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(location.href); status.textContent += "\nShare URL copied."; }
  catch { status.textContent += "\nClipboard unavailable; copy the address-bar URL."; }
});
document.querySelector("#download").addEventListener("click", () => {
  refreshEvidence();
  const blob = new Blob([JSON.stringify(window.__VAST_ASSEMBLY__, null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "vast-static-assembly-evidence.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
controls.addEventListener("change", () => { refreshEvidence(); renderer.render(scene, camera); });
window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.render(scene, camera);
});
controls.addEventListener("end", () => { refreshEvidence(); });

try {
  for (const asset of Object.keys(sources)) {
    const gltf = await loader.loadAsync(sources[asset]);
    const root = gltf.scene;
    const sourceBounds = new THREE.Box3().setFromObject(root);
    const group = new THREE.Group();
    group.name = `${asset}-whole-asset-transform`;
    group.add(root);
    scene.add(group);
    groups[asset] = group;
    models[asset] = { root, gltf, sourceBounds };
    const helper = new THREE.BoxHelper(group, colors[asset]);
    helpers[asset] = helper;
    scene.add(helper);
  }
  const sourceBox = new THREE.Box3();
  for (const asset of Object.keys(models)) sourceBox.union(models[asset].sourceBounds);
  const baseSize = sourceBox.getSize(new THREE.Vector3());
  axes.scale.setScalar(Math.max(baseSize.x, baseSize.y, baseSize.z, 1) * 0.2);
  applyTransforms();
  fitView();
  refreshEvidence();
  window.__VAST_READY__ = true;
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
} catch (error) {
  status.textContent = `ERROR loading assembly: ${error.message}`;
  window.__VAST_ERROR__ = String(error.stack || error);
  window.__VAST_READY__ = true;
}
