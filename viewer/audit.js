import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const params = new URLSearchParams(location.search);
const asset = params.get("asset") || "arms";
const view = params.get("view") || "front";
const assets = {
  arms: "/assets/models/free_fps_arms_gameready_-_rigged.glb",
  ak: "/assets/models/corrupted_ak%202.glb"
};
const status = document.querySelector("#status");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x252a32);
const camera = new THREE.PerspectiveCamera(38, innerWidth/innerHeight, 0.001, 1000);
const renderer = new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.querySelector("#stage").appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x596273,2.1));
const key = new THREE.DirectionalLight(0xffffff,2.5); key.position.set(4,7,6); scene.add(key);
const fill = new THREE.DirectionalLight(0xb9d7ff,1.1); fill.position.set(-5,1,-4); scene.add(fill);
const grid = new THREE.GridHelper(4,20,0x657080,0x414955); grid.position.y=-0.95; scene.add(grid);
const axes = new THREE.AxesHelper(0.7); scene.add(axes);

function vec(v){return {x:+v.x.toFixed(5),y:+v.y.toFixed(5),z:+v.z.toFixed(5)}}
function inspect(root, clips, box) {
  let meshes=0,skinnedMeshes=0,vertices=0,triangles=0;
  const bones=[],materials=new Set(),nodes=[];
  root.traverse(o=>{
    nodes.push({name:o.name||"",type:o.type,parent:o.parent?.name||null,position:o.position.toArray().map(v=>+v.toFixed(6)),quaternionXYWZ:o.quaternion.toArray().map(v=>+v.toFixed(6)),scale:o.scale.toArray().map(v=>+v.toFixed(6)),...(o.isSkinnedMesh?{bindMode:o.bindMode,bindMatrix:o.bindMatrix.toArray().map(v=>+v.toFixed(6)),bindMatrixInverse:o.bindMatrixInverse.toArray().map(v=>+v.toFixed(6))}:{})});
    if(o.isMesh){meshes++;const p=o.geometry?.getAttribute("position");if(p)vertices+=p.count;
      const idx=o.geometry?.index;triangles+=idx?idx.count/3:(p?p.count/3:0);
      for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m)materials.add(m.name||m.type);
    }
    if(o.isSkinnedMesh)skinnedMeshes++;
    if(o.isBone)bones.push(o.name||"(unnamed)");
  });
  return {asset,source:assets[asset],view,bounds:{min:vec(box.min),max:vec(box.max),size:vec(box.getSize(new THREE.Vector3())),center:vec(box.getCenter(new THREE.Vector3()))},
    meshCount:meshes,skinnedMeshCount:skinnedMeshes,vertexCount:vertices,triangleCount:Math.round(triangles),
    materialNames:[...materials],boneCount:bones.length,boneNames:bones,
    animations:clips.map(c=>({name:c.name,duration:+c.duration.toFixed(4),tracks:c.tracks.length})),nodeCount:nodes.length,nodeSample:nodes.slice(0,100)};
}
const loader=new GLTFLoader();
try{
 const gltf=await loader.loadAsync(assets[asset]);
 const root=gltf.scene;
 const originalBox=new THREE.Box3().setFromObject(root);
 const originalSize=originalBox.getSize(new THREE.Vector3());
 const originalCenter=originalBox.getCenter(new THREE.Vector3());
 const maxDim=Math.max(originalSize.x,originalSize.y,originalSize.z)||1;
 const scale=1.8/maxDim;

 // Scale first, then translate by the scaled center. Object3D position is
 // not multiplied by its own scale, so the translation must include scale.
 root.scale.setScalar(scale);
 root.position.copy(originalCenter).multiplyScalar(-scale);
 scene.add(root);

 // Fit the camera to the transformed bounds instead of using a fixed distance.
 const fittedBox=new THREE.Box3().setFromObject(root);
 const fittedSphere=fittedBox.getBoundingSphere(new THREE.Sphere());
 const d=Math.max(0.25,fittedSphere.radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*1.25);
 const directions={
   front:[1,0,0],back:[-1,0,0],left:[0,0,1],right:[0,0,-1],
   top:[0,1,0],threequarter:[0.72,0.48,0.72]
 };
 const direction=new THREE.Vector3(...(directions[view]||directions.front)).normalize();
 camera.position.copy(fittedSphere.center).addScaledVector(direction,d);
 camera.up.set(0,1,0);
 if(view==="top")camera.up.set(0,0,-1);
 camera.lookAt(fittedSphere.center);
 camera.near=Math.max(0.001,d/100);
 camera.far=d+fittedSphere.radius*10;
 camera.updateProjectionMatrix();
 camera.updateMatrixWorld(true);
 const data=inspect(root,gltf.animations,originalBox);
 window.__VAST_AUDIT__=data;
 status.textContent=`${asset.toUpperCase()} · ${view} · meshes ${data.meshCount} · bones ${data.boneCount} · animations ${data.animations.length}`;
 renderer.render(scene,camera);
 window.__VAST_READY__=true;
}catch(e){status.textContent="ERROR: "+e.message;window.__VAST_ERROR__=String(e.stack||e);window.__VAST_READY__=true;}
