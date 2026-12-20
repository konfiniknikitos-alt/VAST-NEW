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
    nodes.push({name:o.name||"",type:o.type});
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
 const size=originalBox.getSize(new THREE.Vector3());
 const center=originalBox.getCenter(new THREE.Vector3());
 const maxDim=Math.max(size.x,size.y,size.z)||1;
 root.position.sub(center);
 root.scale.setScalar(1.8/maxDim);
 scene.add(root);
 const d=2.8;
 // Both supplied assets have their longest axis along Z. Use side-on views
 // for front/back so the models are not viewed end-on. For the top view,
 // use Z as camera-up; Y would be parallel to the viewing direction.
 const positions={front:[d,0,0],back:[-d,0,0],left:[0,0,d],right:[0,0,-d],top:[0,d,0],threequarter:[d*.72,d*.48,d*.72]};
 const p=positions[view]||positions.front;
 camera.position.set(...p);
 camera.up.set(0,1,0);
 if(view==="top")camera.up.set(0,0,-1);
 camera.lookAt(0,0,0);
 camera.near=0.001;camera.far=100;camera.updateProjectionMatrix();
 const data=inspect(root,gltf.animations,originalBox);
 window.__VAST_AUDIT__=data;
 status.textContent=`${asset.toUpperCase()} · ${view} · meshes ${data.meshCount} · bones ${data.boneCount} · animations ${data.animations.length}`;
 renderer.render(scene,camera);
 window.__VAST_READY__=true;
}catch(e){status.textContent="ERROR: "+e.message;window.__VAST_ERROR__=String(e.stack||e);window.__VAST_READY__=true;}
