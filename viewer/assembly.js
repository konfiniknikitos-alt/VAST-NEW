import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Diagnostic assembly only: source roots are not translated, rotated, scaled, or posed.
const query = new URLSearchParams(location.search);
const mode = query.get("mode") === "candidate" ? "candidate" : "inspection";
const requestedView = query.get("view") || (mode === "candidate" ? "candidate" : "threequarter");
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
scene.add(new THREE.HemisphereLight(0xffffff, 0x5b6572, 2));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 7, 6); scene.add(key);
const fill = new THREE.DirectionalLight(0xb9d7ff, 1); fill.position.set(-5, 2, -4); scene.add(fill);

const sources = {
  arms: "/assets/models/free_fps_arms_gameready_-_rigged.glb",
  ak: "/assets/models/corrupted_ak%202.glb"
};
const loader = new GLTFLoader();
const rounded = n => Number.isFinite(n) ? Number(n.toFixed(6)) : null;
const vec = v => ({ x: rounded(v.x), y: rounded(v.y), z: rounded(v.z) });
const quat = q => ({ x: rounded(q.x), y: rounded(q.y), z: rounded(q.z), w: rounded(q.w) });
function boxRecord(box) {
  return { min: vec(box.min), max: vec(box.max), size: vec(box.getSize(new THREE.Vector3())), center: vec(box.getCenter(new THREE.Vector3())) };
}
function transformRecord(root) {
  root.updateWorldMatrix(true, true);
  return {
    position: vec(root.position), quaternion: quat(root.quaternion), scale: vec(root.scale),
    matrix: root.matrix.elements.map(rounded), matrixWorld: root.matrixWorld.elements.map(rounded)
  };
}
function nameHint(name) {
  const n = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/thumb|index|middle|ring|pinky|little|finger|digit/.test(n)) return "finger-name-hint";
  if (/hand|wrist/.test(n)) return "hand-wrist-name-hint";
  if (/forearm|lowerarm|ulna|radius/.test(n)) return "forearm-name-hint";
  if (/clavicle|shoulder|upperarm|humerus/.test(n)) return "shoulder-upperarm-name-hint";
  return "unclassified-name";
}
function inspect(root, clips) {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  const bones = [], nodes = [];
  let meshCount = 0, skinnedMeshCount = 0, vertexCount = 0, triangleCount = 0;
  root.traverse(object => {
    nodes.push({ name: object.name || "", type: object.type, parent: object.parent?.name || null });
    if (object.isMesh) {
      meshCount++;
      if (object.isSkinnedMesh) skinnedMeshCount++;
      const position = object.geometry?.getAttribute("position");
      if (position) vertexCount += position.count;
      triangleCount += object.geometry?.index ? object.geometry.index.count / 3 : (position?.count || 0) / 3;
    }
    if (object.isBone) {
      const ancestors = [];
      for (let parent = object.parent; parent && parent !== root; parent = parent.parent) ancestors.unshift(parent.name || "(unnamed)");
      const worldPosition = new THREE.Vector3();
      const worldQuaternion = new THREE.Quaternion();
      object.getWorldPosition(worldPosition);
      object.getWorldQuaternion(worldQuaternion);
      bones.push({
        name: object.name || "(unnamed)", nameHint: nameHint(object.name || ""),
        parent: object.parent?.name || null, ancestorPath: ancestors,
        localPosition: vec(object.position), localQuaternion: quat(object.quaternion),
        worldPosition: vec(worldPosition), worldQuaternion: quat(worldQuaternion)
      });
    }
  });
  return {
    bounds: boxRecord(box), rootTransform: transformRecord(root), meshCount, skinnedMeshCount,
    vertexCount, triangleCount: Math.round(triangleCount), boneCount: bones.length, bones,
    animations: clips.map(clip => ({ name: clip.name, duration: rounded(clip.duration), trackCount: clip.tracks.length })), nodes
  };
}
function aabbSeparation(a, b) {
  const axisGap = ["x", "y", "z"].map(axis => Math.max(a.min[axis] - b.max[axis], b.min[axis] - a.max[axis], 0));
  const overlapSize = ["x", "y", "z"].map(axis => Math.max(0, Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis])));
  return {
    minimumAabbDistance: rounded(Math.hypot(...axisGap)),
    aabbOverlapVolume: rounded(overlapSize[0] * overlapSize[1] * overlapSize[2]),
    interpretation: "Broad-phase axis-aligned bounding-box measurements only; neither confirms surface contact nor measures mesh intersections."
  };
}
const views = {
  front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0],
  top: [0, 1, 0], threequarter: [0.72, 0.48, 0.72], candidate: [0.72, 0.42, 0.72]
};
try {
  const [armsGltf, akGltf] = await Promise.all([loader.loadAsync(sources.arms), loader.loadAsync(sources.ak)]);
  const armsRoot = armsGltf.scene;
  const akRoot = akGltf.scene;
  // GLTF Y-up world; units and semantic alignment of the separate authoring origins are unknown.
  scene.add(armsRoot, akRoot);
  const arms = inspect(armsRoot, armsGltf.animations);
  const ak = inspect(akRoot, akGltf.animations);
  const combinedBox = new THREE.Box3().setFromObject(armsRoot).union(new THREE.Box3().setFromObject(akRoot));
  const combinedSphere = combinedBox.getBoundingSphere(new THREE.Sphere());
  const view = views[requestedView] ? requestedView : "threequarter";
  const direction = new THREE.Vector3(...views[view]).normalize();
  const distance = Math.max(0.25, combinedSphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (mode === "candidate" ? 1.2 : 1.4));
  camera.position.copy(combinedSphere.center).addScaledVector(direction, distance);
  camera.up.set(0, 1, 0);
  if (view === "top") camera.up.set(0, 0, -1);
  camera.lookAt(combinedSphere.center);
  camera.near = Math.max(0.001, distance / 1000);
  camera.far = distance + combinedSphere.radius * 20;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  renderer.render(scene, camera);

  const report = {
    mode, view,
    coordinateSystem: "GLTF Y-up; both unmodified source roots in one shared Three.js scene. The separate assets' authoring origins are not proven to be semantically aligned.",
    units: "GLB unit convention unknown; bounds are numeric imported world coordinates",
    sourceUrls: sources,
    transforms: { arms: arms.rootTransform, ak: ak.rootTransform },
    bounds: { arms: arms.bounds, ak: ak.bounds, combined: boxRecord(combinedBox) },
    broadPhase: aabbSeparation(arms.bounds, ak.bounds),
    models: { arms, ak },
    gripValidation: {
      status: "not-confirmed",
      reason: "No verified semantic palm/grip/handguard anchors or validated rig pose are established. AABB measurements cannot establish a hold; no guessed transforms are applied.",
      rightPalmToPistolGrip: null, leftPalmToHandguard: null, controlPoints: [],
      meshIntersectionFraction: null, collisionMethod: "not available"
    },
    camera: { position: vec(camera.position), quaternion: quat(camera.quaternion), fov: camera.fov, near: camera.near, far: camera.far },
    reference: "/references/IMG_1563.jpeg"
  };
  window.__VAST_ASSEMBLY__ = report;
  status.textContent = `${mode.toUpperCase()} · ${view}\nOriginal roots in shared GLTF Y-up coordinates; authoring-origin alignment unknown.\nAABB separation: ${report.broadPhase.minimumAabbDistance} (not contact)\nGrip: NOT CONFIRMED · no verified contact anchors or pose`;
  window.__VAST_READY__ = true;
} catch (error) {
  status.textContent = `ERROR: ${error.message}`;
  window.__VAST_ERROR__ = String(error.stack || error);
  window.__VAST_READY__ = true;
}
window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.render(scene, camera);
});
