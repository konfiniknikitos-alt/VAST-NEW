import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Diagnostic assembly viewer: source scene transforms are preserved verbatim.
// No independent normalization, speculative IK, or hand-placement offsets are applied.
const params = new URLSearchParams(location.search);
const mode = params.get("mode") === "candidate" ? "candidate" : "inspection";
const requestedView = params.get("view") || "threequarter";
if (mode === "candidate") document.body.classList.add("candidate");
const status = document.querySelector("#status");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171c22);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.001, 10000);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.querySelector("#stage").appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x5b6572, 2.0));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 7, 6); scene.add(key);
const fill = new THREE.DirectionalLight(0xb9d7ff, 1.0); fill.position.set(-5, 2, -4); scene.add(fill);

const sources = {
  arms: "/assets/models/free_fps_arms_gameready_-_rigged.glb",
  ak: "/assets/models/corrupted_ak%202.glb"
};
const loader = new GLTFLoader();
const round = n => Number.isFinite(n) ? +n.toFixed(6) : null;
const vec = v => ({ x: round(v.x), y: round(v.y), z: round(v.z) });
function boxRecord(box) {
  return { min: vec(box.min), max: vec(box.max), size: vec(box.getSize(new THREE.Vector3())), center: vec(box.getCenter(new THREE.Vector3())) };
}
function matrixRecord(o) {
  o.updateMatrix(); o.updateMatrixWorld(true);
  return { position: vec(o.position), quaternion: { x: round(o.quaternion.x), y: round(o.quaternion.y), z: round(o.quaternion.z), w: round(o.quaternion.w) }, scale: vec(o.scale), matrixWorld: o.matrixWorld.elements.map(round) };
}
function classifyBoneName(name) {
  // Descriptive names only; this intentionally does not infer from hierarchy/index.
  const n = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/thumb|index|middle|ring|pinky|little|finger|digit/.test(n)) return "finger (name-based; exact digit not guaranteed)";
  if (/hand|wrist/.test(n)) return "hand/wrist (name-based)";
  if (/forearm|lowerarm|ulna|radius/.test(n)) return "forearm (name-based)";
  if (/clavicle|shoulder|upperarm|humerus/.test(n)) return "shoulder/upper arm (name-based)";
  return "unclassified";
}
function inspect(root, clips) {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  let meshes = 0, vertices = 0, triangles = 0, skinned = 0;
  const bones = [], nodes = [];
  root.traverse(o => {
    nodes.push({ name: o.name || "", type: o.type });
    if (o.isMesh) {
      meshes++;
      if (o.isSkinnedMesh) skinned++;
      const p = o.geometry?.getAttribute("position");
      if (p) vertices += p.count;
      triangles += o.geometry?.index ? o.geometry.index.count / 3 : (p?.count || 0) / 3;
    }
    if (o.isBone) bones.push({ name: o.name || "(unnamed)", classification: classifyBoneName(o.name || "") });
  });
  return { bounds: boxRecord(bounds), rootTransform: matrixRecord(root), meshes, skinnedMeshes: skinned, vertices, triangles: Math.round(triangles), bones, animations: clips.map(c => ({ name: c.name, duration: round(c.duration), tracks: c.tracks.length })), nodes };
}
function worldAabbDistance(a, b) {
  const dx = Math.max(a.min.x - b.max.x, b.min.x - a.max.x, 0);
  const dy = Math.max(a.min.y - b.max.y, b.min.y - a.max.y, 0);
  const dz = Math.max(a.min.z - b.max.z, b.min.z - a.max.z, 0);
  return round(Math.hypot(dx, dy, dz));
}
const directions = {
  front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0],
  top: [0, 1, 0], threequarter: [0.72, 0.48, 0.72], candidate: [0.72, 0.42, 0.72]
};
try {
  const [armsGltf, akGltf] = await Promise.all([loader.loadAsync(sources.arms), loader.loadAsync(sources.ak)]);
  const arms = armsGltf.scene, ak = akGltf.scene;
  // Add both original roots without changing their imported transforms. GLTF's
  // standard Y-up coordinate system is the shared world frame; no unit scale is assumed.
  scene.add(arms, ak);
  const armInfo = inspect(arms, armsGltf.animations), akInfo = inspect(ak, akGltf.animations);
  const union = new THREE.Box3().setFromObject(arms).union(new THREE.Box3().setFromObject(ak));
  const sphere = union.getBoundingSphere(new THREE.Sphere());
  const view = directions[requestedView] ? requestedView : "threequarter";
  const dir = new THREE.Vector3(...directions[view]).normalize();
  const distance = Math.max(0.25, sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (mode === "candidate" ? 1.22 : 1.4));
  camera.position.copy(sphere.center).addScaledVector(dir, distance);
  camera.up.set(0, 1, 0);
  if (view === "top") camera.up.set(0, 0, -1);
  camera.lookAt(sphere.center);
  camera.near = Math.max(0.001, distance / 1000); camera.far = distance + sphere.radius * 20; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  renderer.render(scene, camera);

  // These are measurable broad-phase facts, not semantic grip/handguard contacts.
  const report = {
    mode, view, coordinateSystem: "GLTF Y-up; unmodified imported object transforms; common Three.js scene world; no per-model normalization or scale/rotation/translation guesses",
    units: "GLB unit convention not established; numeric coordinates only",
    files: { arms: sources.arms, ak: sources.ak },
    transforms: { arms: armInfo.rootTransform, ak: akInfo.rootTransform },
    bounds: { arms: armInfo.bounds, ak: akInfo.bounds, combined: boxRecord(union) },
    broadPhase: { armsAkAabbDistance: worldAabbDistance(armInfo.bounds, akInfo.bounds),
      note: "AABB distance/overlap only; not mesh collision, anatomical contact, or grip confirmation. No semantic grip/handguard surfaces are assigned." },
    models: { arms: armInfo, ak: akInfo },
    gripValidation: { status: "unverified-not-implemented", reason: "No defensible grip/handguard contact points or rig-driven hand pose have been established. This viewer deliberately does not fake a hold by moving the assets together.", rightPalmToPistolGrip: null, leftPalmToHandguard: null, contactPoints: [], meshIntersectionFraction: null },
    camera: { position: vec(camera.position), quaternion: { x: round(camera.quaternion.x), y: round(camera.quaternion.y), z: round(camera.quaternion.z), w: round(camera.quaternion.w) }, fov: camera.fov, near: camera.near, far: camera.far },
    reference: "/references/IMG_1563.jpeg"
  };
  window.__VAST_ASSEMBLY__ = report;
  status.textContent = `${mode.toUpperCase()} · ${view}\nOriginal GLB transforms retained; numeric bounds are reported in GLTF Y-up world.\nAABB distance (not contact): ${report.broadPhase.armsAkAabbDistance}\nGrip status: ${report.gripValidation.status}\nRig names and classifications are diagnostic only.`;
  window.__VAST_READY__ = true;
} catch (error) {
  status.textContent = `ERROR: ${error.message}`;
  window.__VAST_ERROR__ = String(error.stack || error);
  window.__VAST_READY__ = true;
}
window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.render(scene, camera);
});
