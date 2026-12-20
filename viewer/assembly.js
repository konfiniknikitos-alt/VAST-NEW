import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ASSETS = {
  arms: "/assets/models/free_fps_arms_gameready_-_rigged.glb",
  ak: "/assets/models/corrupted_ak%202.glb"
};
// Deliberately staged apart; these are not a measured grip candidate.
const DEFAULT = {
  arms: { position: [-0.45, 0, 0], rotation: [0, 0, 0], scale: 1 },
  ak: { position: [0.45, 0, 0], rotation: [0, 0, 0], scale: 1 }
};
const fields = ["x", "y", "z"];
const $ = selector => document.querySelector(selector);
const status = $("#status");
const controlsPanel = $("#controls");
const readout = $("#readout");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x252a32);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.001, 10000);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
$("#stage").appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x596273, 2.1));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
keyLight.position.set(4, 7, 6);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xb9d7ff, 1.1);
fillLight.position.set(-5, 1, -4);
scene.add(fillLight);
scene.add(new THREE.GridHelper(10, 40, 0x657080, 0x414955));
scene.add(new THREE.AxesHelper(0.5));
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = false;

const objects = {};
const sourceScenes = {};
const boundsHelpers = {};
const meta = {};
const params = new URLSearchParams(location.search);
const num = (v, fallback) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const fmt = v => +v.toFixed(6);
const vec = v => ({ x: fmt(v.x), y: fmt(v.y), z: fmt(v.z) });
const isFiniteArray = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);

function parsePose(name) {
  let source;
  try { source = JSON.parse(params.get(name) || "null"); } catch { source = null; }
  const fallback = DEFAULT[name];
  return {
    position: isFiniteArray(source?.position) ? source.position : [...fallback.position],
    rotation: isFiniteArray(source?.rotation) ? source.rotation : [...fallback.rotation],
    scale: Number.isFinite(source?.scale) && source.scale > 0 ? source.scale : fallback.scale
  };
}
function poseOf(name) {
  const o = objects[name];
  return {
    position: [fmt(o.position.x), fmt(o.position.y), fmt(o.position.z)],
    rotation: [fmt(THREE.MathUtils.radToDeg(o.rotation.x)), fmt(THREE.MathUtils.radToDeg(o.rotation.y)), fmt(THREE.MathUtils.radToDeg(o.rotation.z))],
    scale: fmt(o.scale.x)
  };
}
function setPose(name, pose) {
  const obj = objects[name];
  obj.position.fromArray(pose.position);
  obj.rotation.order = "XYZ";
  obj.rotation.set(...pose.rotation.map(THREE.MathUtils.degToRad));
  obj.scale.setScalar(pose.scale);
  obj.updateMatrixWorld(true);
  updateBoundsHelper(name);
}
function createInputs(name) {
  const title = document.createElement("h2");
  title.textContent = name === "arms" ? "Hands / arms" : "AK";
  controlsPanel.append(title);
  const makeRow = (key, label, values, type) => {
    const row = document.createElement("div");
    row.className = type === "scale" ? "scale" : "row";
    const caption = document.createElement("label"); caption.textContent = label; row.append(caption);
    if (type !== "scale") row.append(document.createElement("span"), document.createElement("span"), document.createElement("span"));
    fields.forEach((axis, i) => {
      if (type === "scale" && i > 0) return;
      const input = document.createElement("input");
      input.type = "number"; input.step = "0.01";
      input.setAttribute("aria-label", `${name} ${label} ${axis}`);
      input.dataset.key = key; input.dataset.axis = String(i);
      input.value = String(values[i] ?? values[0]);
      input.addEventListener("input", () => {
        const pose = poseOf(name);
        if (key === "scale") pose.scale = Math.max(0.000001, num(input.value, pose.scale));
        else pose[key][i] = num(input.value, pose[key][i]);
        setPose(name, pose); sync();
      });
      row.append(input);
    });
    controlsPanel.append(row);
  };
  const pose = poseOf(name);
  makeRow("position", "pos", pose.position, "vec");
  makeRow("rotation", "rot°", pose.rotation, "vec");
  makeRow("scale", "scale", [pose.scale], "scale");
}
function boundsOf(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  return { min: vec(box.min), max: vec(box.max), size: vec(box.getSize(new THREE.Vector3())), center: vec(box.getCenter(new THREE.Vector3())) };
}
function updateBoundsHelper(name) {
  if (!boundsHelpers[name] || !objects[name]) return;
  boundsHelpers[name].box.setFromObject(objects[name]);
  boundsHelpers[name].updateMatrixWorld(true);
}
function matrix(matrix4) { return matrix4.elements.map(fmt); }
function collectEvidence() {
  scene.updateMatrixWorld(true);
  const result = {
    schema: "vast-static-grip-pose-evidence/v2",
    capturedAt: new Date().toISOString(),
    disclaimer: "Transforms, bounds and rig data are measured scene data; they do not prove hand contact, a correct grip, or visual similarity. The default offsets intentionally stage the assets apart.",
    coordinateConvention: "Three.js world coordinates; Y up; editable wrapper rotations are XYZ Euler degrees; translations and bounds use source GLB units (not assumed metres). No normalization is applied. GLB scene-root and rig transforms are preserved beneath editable wrappers.",
    camera: { position: vec(camera.position), quaternionXYZW: camera.quaternion.toArray().map(fmt), up: vec(camera.up), target: vec(orbit.target), fovDegrees: fmt(camera.fov), near: fmt(camera.near), far: fmt(camera.far) },
    assets: {}
  };
  for (const name of ["arms", "ak"]) {
    const obj = objects[name];
    const source = sourceScenes[name];
    obj.updateMatrixWorld(true);
    source.updateMatrixWorld(true);
    const nodes = [];
    const bones = [];
    const skinnedMeshes = [];
    let meshCount = 0, vertexCount = 0, triangleCount = 0;
    source.traverse(o => {
      const item = {
        name: o.name || "", type: o.type, parent: o.parent?.name || null,
        localPosition: vec(o.position), localRotationXYZRadians: [fmt(o.rotation.x), fmt(o.rotation.y), fmt(o.rotation.z)], localScale: vec(o.scale),
        localMatrix: matrix(o.matrix), worldMatrix: matrix(o.matrixWorld)
      };
      nodes.push(item);
      if (o.isBone) bones.push({ ...item, worldPosition: vec(o.getWorldPosition(new THREE.Vector3())), worldQuaternionXYZW: o.getWorldQuaternion(new THREE.Quaternion()).toArray().map(fmt) });
      if (o.isMesh) {
        meshCount++;
        const geometry = o.geometry;
        const vertices = geometry?.attributes?.position?.count || 0;
        vertexCount += vertices;
        const indexCount = geometry?.index?.count ?? vertices;
        triangleCount += Math.floor(indexCount / 3);
      }
      if (o.isSkinnedMesh) {
        const skeleton = o.skeleton;
        skinnedMeshes.push({ name: o.name || "", bindMode: o.bindMode, bindMatrix: matrix(o.bindMatrix), bindMatrixInverse: matrix(o.bindMatrixInverse), boneNames: skeleton.bones.map(b => b.name || "(unnamed)"), boneInverses: skeleton.boneInverses.map(matrix) });
      }
    });
    result.assets[name] = {
      source: ASSETS[name], nativeBounds: meta[name].nativeBounds,
      originalNodeTransform: meta[name].originalNodeTransform,
      sourceSceneLocalMatrix: matrix(source.matrix), appliedRootPose: poseOf(name),
      wrapperWorldMatrix: matrix(obj.matrixWorld), sourceSceneWorldMatrix: matrix(source.matrixWorld),
      worldPosition: vec(obj.getWorldPosition(new THREE.Vector3())),
      worldQuaternionXYZW: obj.getWorldQuaternion(new THREE.Quaternion()).toArray().map(fmt),
      worldScale: vec(obj.getWorldScale(new THREE.Vector3())), worldBounds: boundsOf(obj),
      meshCount, vertexCount, triangleCount, nodes, bones, skinnedMeshes,
      animations: meta[name].animations
    };
  }
  return result;
}
function sync() {
  for (const name of ["arms", "ak"]) {
    const pose = poseOf(name);
    for (const input of controlsPanel.querySelectorAll(`input[aria-label^="${name} "]`)) {
      const key = input.dataset.key;
      const axis = Number(input.dataset.axis);
      const value = key === "scale" ? pose.scale : pose[key][axis];
      if (document.activeElement !== input) input.value = String(value);
    }
    updateBoundsHelper(name);
  }
  const evidence = collectEvidence();
  readout.textContent = JSON.stringify(evidence, null, 2);
  $("#download").disabled = false;
  $("#copy").disabled = false;
  window.__VAST_ASSEMBLY__ = evidence;
  renderer.render(scene, camera);
}
function framing() {
  const all = new THREE.Box3();
  for (const object of Object.values(objects)) all.expandByObject(object);
  if (all.isEmpty()) return null;
  const sphere = all.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.1);
  const verticalDistance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
  const horizontalFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  const horizontalDistance = radius / Math.sin(horizontalFov / 2);
  return { center: sphere.center, distance: Math.max(verticalDistance, horizontalDistance) };
}
function setView(direction, up = new THREE.Vector3(0, 1, 0)) {
  const fit = framing();
  if (!fit) return;
  orbit.target.copy(fit.center);
  camera.up.copy(up);
  camera.position.copy(fit.center).addScaledVector(direction.clone().normalize(), fit.distance);
  camera.lookAt(fit.center);
  camera.near = Math.max(0.001, fit.distance / 1000);
  camera.far = Math.max(100, fit.distance * 20);
  camera.updateProjectionMatrix();
  orbit.update();
  sync();
}
function frameScene() { setView(new THREE.Vector3(1.6, 0.9, 2.2)); }
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  frameScene();
}

try {
  const loader = new GLTFLoader();
  for (const name of ["arms", "ak"]) {
    const gltf = await loader.loadAsync(ASSETS[name]);
    const source = gltf.scene;
    source.updateMatrixWorld(true);
    const nativeBounds = boundsOf(source);
    const hierarchy = [];
    source.traverse(o => hierarchy.push({ name: o.name || "", type: o.type, parent: o.parent?.name || null }));
    meta[name] = {
      nativeBounds,
      originalNodeTransform: { position: vec(source.position), rotationXYZRadians: [fmt(source.rotation.x), fmt(source.rotation.y), fmt(source.rotation.z)], scale: vec(source.scale) },
      hierarchy,
      animations: gltf.animations.map(c => ({ name: c.name, duration: fmt(c.duration), tracks: c.tracks.length }))
    };
    const wrapper = new THREE.Group();
    wrapper.name = `editable-${name}-pose-wrapper`;
    wrapper.add(source);
    sourceScenes[name] = source;
    objects[name] = wrapper;
    scene.add(wrapper);
    setPose(name, parsePose(name));
    const helper = new THREE.Box3Helper(new THREE.Box3().setFromObject(wrapper), name === "arms" ? 0x67c9ff : 0xffbb65);
    boundsHelpers[name] = helper;
    scene.add(helper);
    updateBoundsHelper(name);
  }
  createInputs("arms"); createInputs("ak");
  frameScene();
  status.textContent = "Loaded. Default offsets are staging only, not a grip. Inspect the rig and record transforms; no contact is inferred.";
  sync();
  window.__VAST_READY__ = true;
  $("#frame").addEventListener("click", frameScene);
  for (const button of document.querySelectorAll("[data-view]")) {
    button.addEventListener("click", () => {
      const directions = { front: [1, 0, 0], rear: [-1, 0, 0], left: [0, 0, 1], right: [0, 0, -1], top: [0, 1, 0] };
      const direction = new THREE.Vector3(...directions[button.dataset.view]);
      setView(direction, button.dataset.view === "top" ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0));
    });
  }
  orbit.addEventListener("change", () => { sync(); });
  $("#download").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(collectEvidence(), null, 2) + "\n"], { type: "application/json" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "vast-grip-pose-evidence.json"; link.click(); URL.revokeObjectURL(link.href);
  });
  $("#copy").addEventListener("click", async () => {
    const current = collectEvidence();
    const query = new URLSearchParams();
    for (const name of ["arms", "ak"]) query.set(name, JSON.stringify(current.assets[name].appliedRootPose));
    const url = `${location.origin}${location.pathname}?${query}`;
    try { await navigator.clipboard.writeText(url); status.textContent = "Pose URL copied (camera view is not encoded)."; }
    catch { status.textContent = "Clipboard unavailable; pose URL: " + url; }
  });
} catch (error) {
  status.textContent = "ERROR: " + error.message;
  window.__VAST_ERROR__ = String(error.stack || error);
  window.__VAST_READY__ = true;
}
window.addEventListener("resize", resize);
