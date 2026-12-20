import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const files={arms:"/assets/models/free_fps_arms_gameready_-_rigged.glb",ak:"/assets/models/corrupted_ak%202.glb"};
const status=document.querySelector("#status"),hud=document.querySelector("#hud"),inspection=document.querySelector("#inspection");
const stage=document.querySelector("#stage"),reference=document.querySelector("#reference");
const scene=new THREE.Scene();scene.background=new THREE.Color(0x242a31);
const camera=new THREE.PerspectiveCamera(42,1,.001,10000);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;stage.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x596273,2));const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(4,7,6);scene.add(key);const fill=new THREE.DirectionalLight(0xb9d7ff,1.1);fill.position.set(-5,1,-4);scene.add(fill);
const grid=new THREE.GridHelper(10,40,0x657080,0x414955);grid.position.y=-1.1;scene.add(grid);scene.add(new THREE.AxesHelper(.65));
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.target.set(0,0,0);
const roots={},bones=[],original={};let activeView="reference";
const poseParams=new URLSearchParams(location.search);
const viewDirections={reference:[.72,.42,.72],front:[1,0,0],back:[-1,0,0],left:[0,0,1],right:[0,0,-1],top:[0,1,0],threequarter:[.72,.48,.72]};
const fixedView=()=>{
  scene.updateMatrixWorld(true);const box=new THREE.Box3();for(const root of Object.values(roots))box.union(new THREE.Box3().setFromObject(root));
  if(box.isEmpty())return;const sphere=box.getBoundingSphere(new THREE.Sphere());const d=Math.max(.5,sphere.radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*1.38);
  const dir=new THREE.Vector3(...(viewDirections[activeView]||viewDirections.reference)).normalize();camera.position.copy(sphere.center).addScaledVector(dir,d);camera.up.set(0,1,0);if(activeView==="top")camera.up.set(0,0,-1);camera.lookAt(sphere.center);controls.target.copy(sphere.center);camera.near=Math.max(.001,d/100);camera.far=d+Math.max(1,sphere.radius*12);camera.updateProjectionMatrix();controls.update();
};
function resize(){const r=stage.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();if(!window.__VAST_READY__)fixedView();}
new ResizeObserver(resize).observe(stage);
function vec(v){return [v.x,v.y,v.z].map(n=>+n.toFixed(5));}
function inspect(root,key){const b=new THREE.Box3().setFromObject(root),size=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3());let meshes=0,skinned=0,vertices=0,triangles=0;const boneNames=[],nodes=[];
 root.traverse(o=>{nodes.push({name:o.name||"",type:o.type});if(o.isMesh){meshes++;const p=o.geometry?.getAttribute("position");if(p)vertices+=p.count;triangles+=o.geometry?.index?o.geometry.index.count/3:(p?p.count/3:0);}if(o.isSkinnedMesh)skinned++;if(o.isBone)boneNames.push(o.name||"(unnamed)");});
 return {source:files[key],bounds:{min:vec(b.min),max:vec(b.max),size:vec(size),center:vec(center)},meshCount:meshes,skinnedMeshCount:skinned,vertexCount:vertices,triangleCount:Math.round(triangles),boneCount:boneNames.length,boneNames,nodes};}
function makeTransforms(){const host=document.querySelector("#transforms");host.replaceChildren();for(const axis of ["x","y","z"]){const p=document.createElement("label");p.className="control";p.innerHTML=`<span>Position ${axis.toUpperCase()}</span>`;const input=document.createElement("input");input.type="number";input.step="0.01";input.dataset.kind="position";input.dataset.axis=axis;p.append(input);host.append(p);}for(const axis of ["x","y","z"]){const p=document.createElement("label");p.className="control";p.innerHTML=`<span>Rotation ${axis.toUpperCase()} °</span>`;const input=document.createElement("input");input.type="number";input.step="1";input.dataset.kind="rotation";input.dataset.axis=axis;p.append(input);host.append(p);}host.addEventListener("input",()=>{const root=roots[document.querySelector("#object").value];if(!root)return;for(const i of host.querySelectorAll("input")){const a=i.dataset.axis,v=Number(i.value)||0;if(i.dataset.kind==="position")root.position[a]=v;else root.rotation[a]=THREE.MathUtils.degToRad(v);}renderOnce();});}
function syncTransforms(){const root=roots[document.querySelector("#object").value];if(!root)return;for(const i of document.querySelectorAll("#transforms input")){const a=i.dataset.axis,v=i.dataset.kind==="position"?root.position[a]:THREE.MathUtils.radToDeg(root.rotation[a]);i.value=Number(v.toFixed(3));}}
makeTransforms();document.querySelector("#object").addEventListener("change",syncTransforms);
function renderOnce(){renderer.render(scene,camera);}
function boneControl(){const host=document.querySelector("#boneControls");host.replaceChildren();for(const axis of ["x","y","z"]){const label=document.createElement("label");label.className="control";label.innerHTML=`<span>Local rotation ${axis.toUpperCase()} °</span>`;const input=document.createElement("input");input.type="number";input.step="5";input.dataset.axis=axis;label.append(input);host.append(label);}host.addEventListener("input",()=>{const bone=bones.find(b=>b.name===document.querySelector("#bone").value);if(!bone)return;for(const i of host.querySelectorAll("input"))bone.rotation[i.dataset.axis]=THREE.MathUtils.degToRad(Number(i.value)||0);renderOnce();});}
boneControl();document.querySelector("#bone").addEventListener("change",()=>{const bone=bones.find(b=>b.name===document.querySelector("#bone").value);for(const i of document.querySelectorAll("#boneControls input"))i.value=bone?THREE.MathUtils.radToDeg(bone.rotation[i.dataset.axis]).toFixed(2):"0";});
function resetRoot(key){const root=roots[key],o=original[key];if(!root||!o)return;root.position.copy(o.position);root.rotation.copy(o.rotation);root.scale.copy(o.scale);}
document.querySelector("#resetObject").addEventListener("click",()=>{resetRoot(document.querySelector("#object").value);syncTransforms();renderOnce();});
document.querySelector("#resetAll").addEventListener("click",()=>{for(const k of Object.keys(roots))resetRoot(k);for(const b of bones)b.rotation.copy(b.userData.originalRotation);document.querySelector("#bone").dispatchEvent(new Event("change"));syncTransforms();renderOnce();});
document.querySelector("#views").addEventListener("click",e=>{const btn=e.target.closest("button[data-view]");if(!btn)return;activeView=btn.dataset.view;fixedView();renderOnce();});
document.querySelector("#exportPose").addEventListener("click",()=>{const pose={reference:"/references/IMG_1563.jpeg",view:activeView,warning:"Unreviewed workbench transforms; export does not assert a correct grip.",objects:Object.fromEntries(Object.entries(roots).map(([k,r])=>[k,{position:vec(r.position),rotationDegrees:vec(r.rotation).map(THREE.MathUtils.radToDeg),scale:vec(r.scale)}])),bones:bones.filter(b=>!b.rotation.equals(b.userData.originalRotation)).map(b=>({name:b.name,rotationDegrees:vec(b.rotation).map(THREE.MathUtils.radToDeg)}))};const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(pose,null,2)+"\n"],{type:"application/json"}));a.download="assembly-pose.json";a.click();URL.revokeObjectURL(a.href);});
const loaded={};const loader=new GLTFLoader();
async function load(key){const gltf=await loader.loadAsync(files[key]);const root=new THREE.Group();root.name=`${key}-editable-transform`;const model=gltf.scene;model.name=model.name||key;root.add(model);scene.add(root);roots[key]=root;original[key]={position:root.position.clone(),rotation:root.rotation.clone(),scale:root.scale.clone()};const report=inspect(model,key);loaded[key]=report;model.traverse(o=>{if(o.isBone){o.userData.originalRotation=o.rotation.clone();bones.push(o);}});return report;}
reference.addEventListener("error",()=>{reference.replaceWith(Object.assign(document.createElement("div"),{className:"ref-fail",textContent:"ERROR: repository reference image failed to load."}));window.__VAST_REFERENCE_ERROR__="Reference image failed to load";});
try{
 await Promise.all([load("arms"),load("ak")]);
 const allBones=document.querySelector("#bone");allBones.replaceChildren(new Option("Select a bone", ""));for(const b of bones)allBones.add(new Option(`${b.name} (${b.parent?.name||"root"})`,b.name));
 const summary={reference:"/references/IMG_1563.jpeg",models:{arms:loaded.arms,ak:loaded.ak},placement:{arms:{position:[0,0,0],rotationDegrees:[0,0,0],scale:[1,1,1]},ak:{position:[0,0,0],rotationDegrees:[0,0,0],scale:[1,1,1]}},note:"Both untouched GLB scenes are loaded simultaneously. No normalization or authored grip transforms are applied."};
 inspection.textContent=JSON.stringify(summary,null,2);window.__VAST_ASSEMBLY__=summary;
 activeView=poseParams.get("view")||"reference";if(!viewDirections[activeView])activeView="reference";resize();fixedView();syncTransforms();status.textContent=`READY · arms + AK loaded · ${bones.length} bones · source scales/transforms preserved`;hud.textContent=`Both GLBs loaded simultaneously\nUnmodified source scales · root placement at origin\nUse controls to pose and inspect; no approved grip is asserted`;
 window.__VAST_READY__=true;
}catch(error){status.textContent=`LOAD ERROR · ${error.message}`;hud.textContent=`Could not load both models\n${error.message}`;window.__VAST_ERROR__=String(error.stack||error);window.__VAST_READY__=true;}
function frame(){requestAnimationFrame(frame);controls.update();renderer.render(scene,camera);}frame();
