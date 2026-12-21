import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ASSETS={arms:new URL("../assets/models/free_fps_arms_gameready_-_rigged.glb",import.meta.url).href,ak:new URL("../assets/models/corrupted_ak%202.glb",import.meta.url).href};
const DEFAULT={arms:{position:[-.45,0,0],rotation:[0,0,0],scale:1},ak:{position:[-0.466269,0.304564,-0.23204],rotation:[0,180,0],scale:0.1}};
const $=s=>document.querySelector(s), params=new URLSearchParams(location.search), candidateMode=params.get("candidate")==="landmark-fit", fields=["x","y","z"];
const status=$("#status"),controls=$("#controls"),readout=$("#readout"),bones=new Map(),meta={},objects={},landmarks={},landmarkMarkers={},raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let captureTarget=null,showBoneAxes=false,showSkinInfluence=false;let skinInfluencePoints=null;const boneAxesHelper=new THREE.AxesHelper(.12);boneAxesHelper.visible=true;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x252a32);
const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.001,10000);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;$("#stage").appendChild(renderer.domElement);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.dampingFactor=0.08;orbit.screenSpacePanning=true;orbit.addEventListener("change",()=>renderer.render(scene,camera));
scene.add(new THREE.HemisphereLight(0xffffff,0x596273,2.1));const key=new THREE.DirectionalLight(0xffffff,2.5);key.position.set(4,7,6);scene.add(key);const fill=new THREE.DirectionalLight(0xb9d7ff,1.1);fill.position.set(-5,1,-4);scene.add(fill);scene.add(new THREE.GridHelper(10,40,0x657080,0x414955));scene.add(new THREE.AxesHelper(.5));
const fmt=n=>Number.isFinite(n)?+n.toFixed(6):0, vec=v=>({x:fmt(v.x),y:fmt(v.y),z:fmt(v.z)});
function safeJson(text){try{return JSON.parse(text)}catch{return null}}
function initial(){const data=safeJson(params.get("pose")||"");return data&&data.schema==="vast-static-grip-pose/v1"?data:null}
let startup=initial();
function rootPose(name){const p=candidateMode?DEFAULT[name]:(startup?.roots?.[name]||safeJson(params.get(name)||"")||{});const d=DEFAULT[name];return{position:Array.isArray(p.position)&&p.position.length===3?p.position:d.position,rotation:Array.isArray(p.rotation)&&p.rotation.length===3?p.rotation:d.rotation,scale:Number.isFinite(p.scale)&&p.scale>0?p.scale:d.scale}}
function setRoot(name,p){const o=objects[name];o.position.fromArray(p.position);o.rotation.order="XYZ";o.rotation.set(...p.rotation.map(THREE.MathUtils.degToRad));o.scale.setScalar(p.scale);o.updateMatrixWorld(true)}
function rootPoseOf(name){const o=objects[name];return{position:o.position.toArray().map(fmt),rotation:[o.rotation.x,o.rotation.y,o.rotation.z].map(x=>fmt(THREE.MathUtils.radToDeg(x))),scale:fmt(o.scale.x)}}
function category(b){const n=b.name.toLowerCase();if(/thumb/.test(n))return"Thumb (name-identified)";if(/index|forefinger/.test(n))return"Index (name-identified)";if(/middle/.test(n))return"Middle (name-identified)";if(/ring/.test(n))return"Ring (name-identified)";if(/pinky|little/.test(n))return"Pinky (name-identified)";const finger=n.match(/finger[_ .-]?([1-5])/);if(finger)return`Finger chain ${finger[1]} (anatomy unverified)`;if(/wrist/.test(n))return"Wrist";if(/hand|palm/.test(n))return"Palm";if(/forearm|lowerarm|arm_2/.test(n))return"Forearm";if(/upperarm|shoulder|arm_1/.test(n))return"Upper arm";if(/arm/.test(n))return"Arm";return"Other"}
function sideFor(b){const n=b.name.toLowerCase();if(/left|[0-9]l(?:_|$)|_l(?:_|$)|\.l(?:\.|$)/.test(n))return"Left";if(/right|[0-9]r(?:_|$)|_r(?:_|$)|\.r(?:\.|$)/.test(n))return"Right";return"Unlabelled"}
function groupFor(b){return`${sideFor(b)} · ${category(b)}`}
function setBoneDelta(entry,deg){const e=new THREE.Euler(...deg.map(THREE.MathUtils.degToRad),"XYZ");entry.bone.quaternion.copy(entry.rest).multiply(new THREE.Quaternion().setFromEuler(e));entry.bone.updateMatrixWorld(true);entry.delta=deg.map(fmt)}
function poseData(){const localBones={};for(const [name,e]of bones)if(e.delta.some(v=>Math.abs(v)>1e-7))localBones[name]={rotationDeltaEulerXYZDegrees:e.delta.map(fmt),rotationDeltaQuaternionXYZW:e.rest.clone().invert().multiply(e.bone.quaternion).toArray().map(fmt)};return{schema:"vast-static-grip-pose/v1",description:"Static local rotation deltas relative to imported GLB rest quaternions; no animation. This calibration document is not a measured contact pose.",coordinateConvention:"Three.js/GLTF local bone axes. Bone rotations are XYZ Euler-degree deltas post-multiplied onto each imported rest quaternion. Root rotations are XYZ Euler degrees; translations and bounds retain source GLB units; Y up. Quaternion arrays are [x,y,z,w].",roots:Object.fromEntries(["arms","ak"].map(n=>[n,rootPoseOf(n)])),bones:localBones,landmarks:Object.fromEntries(Object.entries(landmarks))}}
function applyPose(data){for(const k of Object.keys(landmarks))delete landmarks[k];for(const [k,v] of Object.entries(data?.landmarks||{}))if(v?.assetLocal&&v?.world)landmarks[k]=v;if(candidateMode){for(const n of ["arms","ak"])setRoot(n,DEFAULT[n])}else if(data?.roots)for(const n of ["arms","ak"])if(data.roots[n])setRoot(n,data.roots[n]);for(const [name,e]of bones)setBoneDelta(e,[0,0,0]);for(const [name,v]of Object.entries(data?.bones||{})){const entry=bones.get(name),rot=v.rotationDeltaEulerXYZDegrees;if(entry&&Array.isArray(rot)&&rot.length===3&&rot.every(Number.isFinite))setBoneDelta(entry,rot)}populateBoneSelect();sync()}
function makeRootInputs(name){const title=document.createElement("h2");title.textContent=name==="arms"?"Arms wrapper":"AK wrapper";controls.append(title);const p=rootPoseOf(name);for(const [key,label,values]of [["position","pos",p.position],["rotation","rot°",p.rotation],["scale","scale",[p.scale]]]){const row=document.createElement("div");row.className=key==="scale"?"scale":"row";const caption=document.createElement("label");caption.textContent=label;row.append(caption);if(key!=="scale")for(let i=0;i<3;i++)row.append(document.createElement("span"));fields.forEach((axis,i)=>{if(key==="scale"&&i) return;const input=document.createElement("input");input.type="number";input.step="0.01";input.disabled=candidateMode;input.title=candidateMode?"Locked in grip-candidate mode; edit armature bones only.":"";input.setAttribute("aria-label",`${name} ${label} ${axis}`);input.dataset.root=name;input.dataset.key=key;input.dataset.axis=String(i);input.value=String(values[i]);input.addEventListener("input",()=>{const value=rootPoseOf(name);if(key==="scale")value.scale=Math.max(.000001,Number(input.value)||value.scale);else value[key][i]=Number(input.value)||0;setRoot(name,value);sync()});row.append(input)});controls.append(row)}}
function fillGroups(){const select=$("#bone-group"),groups=["All",...new Set([...bones.values()].map(e=>groupFor(e.bone)))];select.replaceChildren(...groups.map(s=>{const o=document.createElement("option");o.value=s;o.textContent=s;return o}));select.addEventListener("change",populateBoneSelect);$("#bone-select").addEventListener("change",showBone)}
function populateBoneSelect(){const group=$("#bone-group").value||"All",select=$("#bone-select"),entries=[...bones.values()].filter(e=>group==="All"||groupFor(e.bone)===group);select.replaceChildren(...entries.map(e=>{const o=document.createElement("option");o.value=e.bone.name;o.textContent=e.bone.name;return o}));showBone()}
function clearSkinInfluencePoints(){if(skinInfluencePoints){scene.remove(skinInfluencePoints);skinInfluencePoints.geometry.dispose();skinInfluencePoints.material.dispose();skinInfluencePoints=null}}
function buildSkinInfluencePoints(boneName){
 clearSkinInfluencePoints();window.__VAST_SKIN_POINTS__=0;window.__VAST_SKIN_BONES__=[];window.__VAST_SKIN_SAMPLES__={originalVertices:0,surfaceSamples:0,perMesh:[]};if(!showSkinInfluence)return;
 const match=boneName.match(/^(Finger_\d+)_.*([LR])_\d+$/),chainPrefix=match?match[1]+"_":boneName,side=params.get("side")||match?.[2]||null,skinMode=params.get("skin"),worldPoints=[],sampleThreshold=.02,subdivisions=8;
 objects.arms.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!mesh.skeleton)return;
  const boneIndices=new Set();mesh.skeleton.bones.forEach((b,index)=>{
   const sideMatch=b.name.match(/([LR])_\d+$/),isFingerBone=/^Finger_[1-5]_/.test(b.name)&&!!sideMatch,isArmChain=/^(Arm|Hand)_/.test(b.name)&&!!sideMatch,matchesSide=sideMatch?.[1]===side;
   if(skinMode==="bone"?b.name===boneName:skinMode==="hand"?(matchesSide&&(isFingerBone||isArmChain)):(b.name.startsWith(chainPrefix)&&(!side||b.name.includes(side+"_")))){boneIndices.add(index);window.__VAST_SKIN_BONES__.push(b.name)}
  });
  if(!boneIndices.size)return;
  const pos=mesh.geometry.getAttribute("position"),indices=mesh.geometry.index,skinIndices=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");
  if(!pos||!skinIndices||!weights)return;
  const vertexInfluence=new Float32Array(pos.count),deformedWorld=new Array(pos.count),p=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
   let influence=0;for(let j=0;j<4;j++)if(boneIndices.has(skinIndices.getComponent(i,j)))influence+=weights.getComponent(i,j);
   vertexInfluence[i]=influence;
   if(influence>=sampleThreshold){p.fromBufferAttribute(pos,i);mesh.applyBoneTransform(i,p);mesh.localToWorld(p);deformedWorld[i]=p.clone();worldPoints.push(p.x,p.y,p.z);window.__VAST_SKIN_SAMPLES__.originalVertices++}
  }
  const triangleCount=indices?Math.floor(indices.count/3):Math.floor(pos.count/3);let meshSamples=0;
  const vertexAt=(n)=>indices?indices.getX(n):n;
  for(let tri=0;tri<triangleCount;tri++){
   const a=vertexAt(tri*3),b=vertexAt(tri*3+1),c=vertexAt(tri*3+2),wa=vertexInfluence[a],wb=vertexInfluence[b],wc=vertexInfluence[c];
   if(Math.max(wa,wb,wc)<sampleThreshold)continue;
   const pa=deformedWorld[a]||(p.fromBufferAttribute(pos,a),mesh.applyBoneTransform(a,p),mesh.localToWorld(p),p.clone());
   const pb=deformedWorld[b]||(p.fromBufferAttribute(pos,b),mesh.applyBoneTransform(b,p),mesh.localToWorld(p),p.clone());
   const pc=deformedWorld[c]||(p.fromBufferAttribute(pos,c),mesh.applyBoneTransform(c,p),mesh.localToWorld(p),p.clone());
   for(let i=0;i<=subdivisions;i++)for(let j=0;j<=subdivisions-i;j++){
    const k=subdivisions-i-j,u=i/subdivisions,v=j/subdivisions,w=k/subdivisions,influence=wa*u+wb*v+wc*w;
    if(influence<sampleThreshold)continue;
    const point=pa.clone().multiplyScalar(u).addScaledVector(pb,v).addScaledVector(pc,w);worldPoints.push(point.x,point.y,point.z);meshSamples++;
   }
  }
  window.__VAST_SKIN_SAMPLES__.perMesh.push({mesh:mesh.name||"",originalVertices:[...vertexInfluence].filter(v=>v>=sampleThreshold).length,surfaceSamples:meshSamples});
 });
 window.__VAST_SKIN_POINTS__=worldPoints.length/3;window.__VAST_SKIN_SAMPLES__.surfaceSamples=worldPoints.length/3-window.__VAST_SKIN_SAMPLES__.originalVertices;window.__VAST_SKIN_CHAIN__=chainPrefix+(side||"");
 if(!worldPoints.length)return;
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(worldPoints,3));
 const material=new THREE.PointsMaterial({color:0xffc247,size:.0045,sizeAttenuation:true,depthTest:false,transparent:true,opacity:.95});
 skinInfluencePoints=new THREE.Points(geometry,material);skinInfluencePoints.renderOrder=20;scene.add(skinInfluencePoints)
}
function showBone(){if(boneAxesHelper.parent)boneAxesHelper.parent.remove(boneAxesHelper);const e=bones.get($("#bone-select").value);if(!e){clearSkinInfluencePoints();return}if(showBoneAxes)e.bone.add(boneAxesHelper);buildSkinInfluencePoints(e.bone.name);const influence=skinInfluenceEvidence(objects.arms).flatMap(m=>m.boneInfluences.filter(x=>x.bone===e.bone.name).map(x=>({mesh:m.mesh,...x})));const influenceText=influence.length?influence.map(x=>`\nSkin mesh ${x.mesh}: weight sum ${x.totalWeight}; influence samples ${x.influencedVertices}; geometry-local centroid [${x.weightedCentroid.x}, ${x.weightedCentroid.y}, ${x.weightedCentroid.z}]`).join(""):"\nNo skin-weight influence found under this exact bone name.";$("#bone-info").textContent=`${groupFor(e.bone)}\nParent: ${e.bone.parent?.name||"none"}\nRest local position: [${e.bone.position.toArray().map(fmt).join(", ")}]\nRest quaternion XYZW: [${e.rest.toArray().map(fmt).join(", ")}]${influenceText}\nFinger chain numbers are rig labels, not confirmed anatomical identities.`;fields.forEach((a,i)=>$("#bone-"+a).value=String(e.delta[i]));}
function landmarkVector(value){if(Array.isArray(value)&&value.length===3&&value.every(Number.isFinite))return new THREE.Vector3(...value);if(value&&[value.x,value.y,value.z].every(Number.isFinite))return new THREE.Vector3(value.x,value.y,value.z);return null}
function syncLandmarkMarkers(){const colors={ak_foregrip:0x39d98a,ak_pistol_grip:0xffb020,left_palm:0x4da6ff,right_palm:0xff5d73};for(const [name,marker]of Object.entries(landmarkMarkers)){scene.remove(marker);marker.geometry.dispose();marker.material.dispose();delete landmarkMarkers[name]}for(const [name,data]of Object.entries(landmarks)){const asset=objects[data.asset],local=landmarkVector(data.assetLocal);if(!asset||!local)continue;const marker=new THREE.Mesh(new THREE.SphereGeometry(.018,16,12),new THREE.MeshBasicMaterial({color:colors[name]||0xffffff,depthTest:false}));marker.renderOrder=10;marker.position.copy(asset.localToWorld(local));scene.add(marker);landmarkMarkers[name]=marker}}
function boundsOf(root){root.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(root);return{min:vec(b.min),max:vec(b.max),size:vec(b.getSize(new THREE.Vector3())),center:vec(b.getCenter(new THREE.Vector3()))}}
function skinInfluenceEvidence(root){const result=[];root.traverse(mesh=>{if(!mesh.isSkinnedMesh||!mesh.skeleton)return;const pos=mesh.geometry.getAttribute("position"),indices=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");if(!pos||!indices||!weights)return;const accum=mesh.skeleton.bones.map(b=>({bone:b.name,totalWeight:0,influencedVertices:0,weightedPosition:new THREE.Vector3(),min:new THREE.Vector3(Infinity,Infinity,Infinity),max:new THREE.Vector3(-Infinity,-Infinity,-Infinity)}));const p=new THREE.Vector3();for(let i=0;i<pos.count;i++){p.fromBufferAttribute(pos,i);for(let j=0;j<4;j++){const bi=indices.getComponent(i,j),w=weights.getComponent(i,j),a=accum[bi];if(!a||w<=1e-8)continue;a.totalWeight+=w;a.influencedVertices++;a.weightedPosition.addScaledVector(p,w);a.min.min(p);a.max.max(p)}}const bones=accum.filter(a=>a.totalWeight>1e-6).map(a=>({bone:a.bone,totalWeight:fmt(a.totalWeight),influencedVertices:a.influencedVertices,weightedCentroid:vec(a.weightedPosition.multiplyScalar(1/(a.totalWeight||1))),localBounds:{min:vec(a.min),max:vec(a.max)}})).sort((a,b)=>b.totalWeight-a.totalWeight);result.push({mesh:mesh.name||"",vertexCount:pos.count,skeletonBoneCount:mesh.skeleton.bones.length,boneInfluences:bones})});return result}

function sampleSurfacePoints(root,{skinnedOnly=false,meshName=null,maxSamples=5000}={}){
 const points=[];
 root.traverse(mesh=>{
  if(!mesh.isMesh||(skinnedOnly&&!mesh.isSkinnedMesh)||(meshName&&mesh.name!==meshName))return;
  const pos=mesh.geometry.getAttribute("position"),idx=mesh.geometry.index;if(!pos)return;
  const triCount=idx?Math.floor(idx.count/3):Math.floor(pos.count/3),stride=Math.max(1,Math.ceil(triCount/(maxSamples/4))),p=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  mesh.updateWorldMatrix(true,false);
  const at=n=>idx?idx.getX(n):n;
  for(let tri=0;tri<triCount;tri+=stride){
   for(let j=0;j<3;j++){p[j].fromBufferAttribute(pos,at(tri*3+j));if(mesh.isSkinnedMesh)mesh.applyBoneTransform(at(tri*3+j),p[j]);mesh.localToWorld(p[j]);}
   points.push(p[0].clone().add(p[1]).add(p[2]).multiplyScalar(1/3));
   points.push(p[0].clone().lerp(p[1],.5),p[1].clone().lerp(p[2],.5),p[2].clone().lerp(p[0],.5));
  }
 });
 return points;
}
function sampleHandSurfacePointsBySide(root,side,{meshName="Object_8",maxSamples=6000,threshold=.2,bonePrefix=null}={}){
 const points=[],sideIndices=new Set();
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!mesh.skeleton||(meshName&&mesh.name!==meshName))return;
  mesh.skeleton.bones.forEach((bone,index)=>{const match=bone.name.match(/([LR])_\d+$/);if(match?.[1]===side&&(!bonePrefix||bone.name.startsWith(bonePrefix)))sideIndices.add(index)});
  if(!sideIndices.size)return;
  const pos=mesh.geometry.getAttribute("position"),idx=mesh.geometry.index,skinIndex=mesh.geometry.getAttribute("skinIndex"),skinWeight=mesh.geometry.getAttribute("skinWeight");
  if(!pos||!skinIndex||!skinWeight)return;
  const triCount=idx?Math.floor(idx.count/3):Math.floor(pos.count/3),stride=Math.max(1,Math.ceil(triCount/(maxSamples/4))),p=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],weights=[0,0,0],at=n=>idx?idx.getX(n):n;
  mesh.updateWorldMatrix(true,false);
  for(let tri=0;tri<triCount;tri+=stride){
   for(let j=0;j<3;j++){
    const vi=at(tri*3+j);p[j].fromBufferAttribute(pos,vi);mesh.applyBoneTransform(vi,p[j]);mesh.localToWorld(p[j]);
    let w=0;for(let k=0;k<4;k++)if(sideIndices.has(skinIndex.getComponent(vi,k)))w+=skinWeight.getComponent(vi,k);weights[j]=w;
   }
   for(let i=0;i<=8;i++)for(let j=0;j<=8-i;j++){
    const k=8-i-j,u=i/8,v=j/8,w=k/8,sideWeight=weights[0]*u+weights[1]*v+weights[2]*w;
    if(sideWeight<threshold)continue;
    points.push(p[0].clone().multiplyScalar(u).addScaledVector(p[1],v).addScaledVector(p[2],w));
   }
  }
 });
 return points;
}
function nearestSurfaceSummary(targetPoints,handPoints){
 if(!handPoints.length)return{sampleCount:0,min:null,p10:null,median:null,p90:null,closestPairs:[]};
 const build=(points,depth=0)=>{
  if(!points.length)return null;
  const axis=depth%3,sorted=points.slice().sort((a,b)=>[a.x,a.y,a.z][axis]-[b.x,b.y,b.z][axis]),mid=sorted.length>>1;
  return{point:sorted[mid],axis,left:build(sorted.slice(0,mid),depth+1),right:build(sorted.slice(mid+1),depth+1)};
 };
 const nearest=(node,target,best={distanceSq:Infinity,point:null})=>{
  if(!node)return best;
  const p=node.point,dx=target.x-p.x,dy=target.y-p.y,dz=target.z-p.z,d=dx*dx+dy*dy+dz*dz;
  if(d<best.distanceSq)best={distanceSq:d,point:p};
  const delta=[target.x-p.x,target.y-p.y,target.z-p.z][node.axis],near=delta<0?node.left:node.right,far=delta<0?node.right:node.left;
  nearest(near,target,best);
  if(delta*delta<best.distanceSq)nearest(far,target,best);
  return best;
 };
 const tree=build(handPoints),distances=[];
 for(const p of targetPoints){
  const hit=nearest(tree,p);
  if(hit.point)distances.push({distance:fmt(Math.sqrt(hit.distanceSq)),akPoint:vec(p),handPoint:vec(hit.point)});
 }
 distances.sort((a,b)=>a.distance-b.distance);
 const ds=distances.map(x=>x.distance),pct=q=>ds.length?ds[Math.min(ds.length-1,Math.floor((ds.length-1)*q))]:null;
 return{sampleCount:distances.length,min:ds[0]??null,p10:pct(.1),median:pct(.5),p90:pct(.9),withinDistance:Object.fromEntries([.01,.02,.05,.1].map(limit=>[`${Math.round(limit*100)}cm`,{sampleCount:ds.filter(d=>d<=limit).length,ratio:ds.length?fmt(ds.filter(d=>d<=limit).length/ds.length):0}])),closestPairs:distances.slice(0,12)};
}

function findRigBone(prefix,side){
 const entry=[...bones.entries()].find(([name])=>name.replaceAll(".","").startsWith(prefix+side+"_"));
 return entry?.[1]||null;
}
function solveHandTarget(side,targetArray){
 const upper=findRigBone("Arm_1",side),fore=findRigBone("Arm_2",side),wrist=findRigBone("Hand_1",side),palm=findRigBone("Hand_2",side);
 if(!upper||!fore||!wrist||!palm)throw new Error("Missing "+side+" arm chain for IK");
 const target=new THREE.Vector3(...targetArray),worldPos=o=>o.getWorldPosition(new THREE.Vector3());
 // Hand_2 is the palm pivot; Hand_1 is the wrist joint upstream of it.
 // Solving to Hand_1 leaves the palm offset uncontrolled and can put the wrist on target
 // while the visible hand remains away from the weapon.
 const shoulder=worldPos(upper.bone),elbow=worldPos(fore.bone),hand=worldPos(palm.bone);
 const upperLength=shoulder.distanceTo(elbow),foreLength=elbow.distanceTo(hand);
 if(upperLength<1e-5||foreLength<1e-5)throw new Error("Invalid "+side+" arm segment lengths");
 const axis=target.clone().sub(shoulder),distance=axis.length();
 if(distance<1e-5)throw new Error("Invalid "+side+" IK target");
 axis.normalize();
 // Keep elbows below the weapon line. The imported rest pose flares both elbows sideways;
 // preserving that pole reproduces the bad flare even when the wrist target is exact.
 const pole=new THREE.Vector3(0,-1,0);
 pole.addScaledVector(axis,-pole.dot(axis));
 if(pole.lengthSq()<1e-8){
  const fallback=new THREE.Vector3(0,0,1);
  pole.copy(fallback.addScaledVector(axis,-fallback.dot(axis)));
 }
 pole.normalize();
 const reach=Math.min(upperLength+foreLength-1e-5,Math.max(Math.abs(upperLength-foreLength)+1e-5,distance));
 const along=(upperLength*upperLength-foreLength*foreLength+reach*reach)/(2*reach);
 const height=Math.sqrt(Math.max(0,upperLength*upperLength-along*along));
 const desiredElbow=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,height);
 const desiredHand=shoulder.clone().addScaledVector(axis,reach);
 const rotateSegment=(entry,child,desiredVector)=>{
  entry.bone.updateWorldMatrix(true,true);child.updateWorldMatrix(true,true);
  const origin=worldPos(entry.bone),current=worldPos(child).sub(origin),desired=desiredVector.clone();
  if(current.lengthSq()<1e-10||desired.lengthSq()<1e-10)return;
  const worldDelta=new THREE.Quaternion().setFromUnitVectors(current.normalize(),desired.normalize());
  const parent=entry.bone.parent,parentWorld=parent?parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion();
  const localDelta=parentWorld.clone().invert().multiply(worldDelta).multiply(parentWorld);
  entry.bone.quaternion.premultiply(localDelta).normalize();
  entry.bone.updateWorldMatrix(true,true);
 };
 rotateSegment(upper,fore.bone,desiredElbow.clone().sub(shoulder));
 rotateSegment(fore,palm.bone,desiredHand.clone().sub(desiredElbow));
 const actual=worldPos(palm.bone),error=actual.distanceTo(target);
 for(const entry of [upper,fore]){
  const delta=entry.rest.clone().invert().multiply(entry.bone.quaternion);
  const euler=new THREE.Euler().setFromQuaternion(delta,"XYZ");
  entry.delta=[euler.x,euler.y,euler.z].map(THREE.MathUtils.radToDeg).map(fmt);
 }
 return{side,target:vec(target),end:vec(actual),error:fmt(error),elbow:vec(worldPos(fore.bone)),method:"two-bone-analytic-pole",segmentLengths:{upper:fmt(upperLength),forearm:fmt(foreLength)},reachable:distance<=upperLength+foreLength};
}
function autoFitGrip(){
 const grip=landmarks.ak_pistol_grip?.world,foregrip=landmarks.ak_foregrip?.world;
 if(!grip||!foregrip)throw new Error("AK grip landmarks are missing");
 // Palm pivots are placed just behind/below the manually marked weapon surfaces.
 const rightTarget=[grip.x-0.018,grip.y-0.012,grip.z-0.028];
 const leftTarget=[foregrip.x-0.006,foregrip.y-0.030,foregrip.z+0.012];
 const result=[solveHandTarget("R",rightTarget),solveHandTarget("L",leftTarget)];
 sync();
 status.textContent="IK first-pass applied · right error "+result[0].error+" m · left error "+result[1].error+" m. Finger curl and palm orientation still require fitting.";
 window.__VAST_IK_RESULT__=result;
 return result;
}

function measureContactSurfaces(){
 scene.updateMatrixWorld(true);
 const sides={R:sampleHandSurfacePointsBySide(objects.arms,"R"),L:sampleHandSurfacePointsBySide(objects.arms,"L")};
 const meshes=[];
 objects.ak.traverse(mesh=>{if(mesh.isMesh){
  const ak=sampleSurfacePoints(mesh,{maxSamples:6000});
  const byHandSide=Object.fromEntries(Object.entries(sides).map(([side,hand])=>[side,{handSampleCount:hand.length,...nearestSurfaceSummary(ak,hand)}]));
  const byFingerSide=Object.fromEntries(["R","L"].map(side=>[side,Object.fromEntries([1,2,3,4,5].map(finger=>{
   const points=sampleHandSurfacePointsBySide(objects.arms,side,{maxSamples:1200,threshold:.1,bonePrefix:"Finger_"+finger+"_"});
   return["Finger_"+finger,{handSampleCount:points.length,...nearestSurfaceSummary(ak,points)}];
  }))]));
  meshes.push({mesh:mesh.name||"",akSampleCount:ak.length,byHandSide,byFingerSide});
 }});
 return{method:"triangle centroid/edge samples for AK; side- and finger-chain-weighted barycentric samples on deformed Object_8; exact nearest-neighbor queries using a 3D k-d tree",handMesh:"Object_8",handSampleCounts:Object.fromEntries(Object.entries(sides).map(([side,points])=>[side,points.length])),akMeshes:meshes,warning:"Approximate sampled-surface distances, not exact continuous triangle-to-triangle distances. Finger attribution uses interpolated skin weights for each named finger chain; chain labels are rig names and anatomical identity still requires visual verification."};
}
function collectEvidence(){scene.updateMatrixWorld(true);const pose=poseData();return{...pose,capturedAt:new Date().toISOString(),limitations:"Transforms and bounds do not prove contact. No measured landmark/contact fit has been established.",assets:Object.fromEntries(["arms","ak"].map(n=>[n,{source:ASSETS[n],nativeBounds:meta[n].nativeBounds,originalRootTransform:meta[n].originalRootTransform,worldBounds:boundsOf(objects[n]),meshCount:meta[n].meshCount,skinnedMeshCount:meta[n].skinnedMeshCount,vertexCount:meta[n].vertexCount,boneNames:meta[n].boneNames,hierarchy:meta[n].hierarchy,skinInfo:meta[n].skinInfo,skinInfluenceEvidence:skinInfluenceEvidence(objects[n]),meshEvidence:(()=>{const out=[];objects[n].traverse(o=>{if(o.isMesh){o.updateWorldMatrix(true,false);const local=o.geometry?.boundingBox|| (o.geometry?.computeBoundingBox(),o.geometry?.boundingBox);out.push({name:o.name||"",type:o.type,skinned:!!o.isSkinnedMesh,worldBounds:boundsOf(o),geometryBounds:local?{min:vec(local.min),max:vec(local.max),size:vec(local.getSize(new THREE.Vector3())),center:vec(local.getCenter(new THREE.Vector3()))}:null,worldPosition:vec(o.getWorldPosition(new THREE.Vector3())),worldQuaternionXYWZ:o.getWorldQuaternion(new THREE.Quaternion()).toArray().map(fmt)})}});return out})(),animations:meta[n].animations}])),boneAssignments:[...bones.values()].map(e=>({name:e.bone.name,group:groupFor(e.bone),parent:e.bone.parent?.name||null,restLocalPosition:vec(e.bone.position),restLocalQuaternionXYWZ:e.rest.toArray().map(fmt),worldPosition:vec(e.bone.getWorldPosition(new THREE.Vector3())),worldQuaternionXYWZ:e.bone.getWorldQuaternion(new THREE.Quaternion()).toArray().map(fmt),restLocalAxesXYZ:[[1,0,0],[0,1,0],[0,0,1]].map(v=>vec(new THREE.Vector3(...v).applyQuaternion(e.rest))),worldAxesXYZ:[[1,0,0],[0,1,0],[0,0,1]].map(v=>vec(new THREE.Vector3(...v).applyQuaternion(e.bone.getWorldQuaternion(new THREE.Quaternion()))))}))}}
function updateLandmarkList(){const list=$("#landmark-list");if(!list)return;const labels={ak_foregrip:"AK · цевьё",ak_pistol_grip:"AK · пистолетная рукоятка",left_palm:"Левая ладонь",right_palm:"Правая ладонь"};list.replaceChildren(...Object.entries(labels).map(([key,label])=>{const item=document.createElement("li");const point=landmarks[key];item.textContent=point?label+" — сохранена ("+point.mesh+")":label+" — не отмечена";item.style.color=point?"#8fe0ae":"#aeb8c4";return item}))}
function sync(){syncLandmarkMarkers();updateLandmarkList();for(const name of ["arms","ak"]){const p=rootPoseOf(name);for(const input of controls.querySelectorAll(`input[data-root="${name}"]`)){const v=input.dataset.key==="scale"?p.scale:p[input.dataset.key][Number(input.dataset.axis)];if(document.activeElement!==input)input.value=String(v)}}const e=collectEvidence();readout.textContent=JSON.stringify({roots:e.roots,editedBones:Object.keys(e.bones),landmarks:e.landmarks,assetSummary:Object.fromEntries(Object.entries(e.assets).map(([n,a])=>[n,{bounds:a.worldBounds,meshes:a.meshCount,skinnedMeshes:a.skinnedMeshCount,bones:a.boneNames.length}]))},null,2);$("#download").disabled=false;$("#copy").disabled=false;window.__VAST_ASSEMBLY__=e;renderer.render(scene,camera)}
function frameAsset(name){const box=new THREE.Box3().setFromObject(objects[name]);if(box.isEmpty())return;const s=box.getBoundingSphere(new THREE.Sphere()),r=Math.max(s.radius,.1),hfov=2*Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect),d=Math.max(r/Math.sin(THREE.MathUtils.degToRad(camera.fov/2)),r/Math.sin(hfov/2));camera.position.copy(s.center).add(new THREE.Vector3(1.6,.9,2.2).normalize().multiplyScalar(d*1.25));camera.up.set(0,1,0);camera.lookAt(s.center);orbit.target.copy(s.center);orbit.update();camera.near=Math.max(.001,r/1000);camera.far=Math.max(100,r*20);camera.updateProjectionMatrix();renderer.render(scene,camera)}
function frameScene(){const box=new THREE.Box3();Object.values(objects).forEach(o=>box.expandByObject(o));if(box.isEmpty())return;const s=box.getBoundingSphere(new THREE.Sphere()),r=Math.max(s.radius,.1),hfov=2*Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect),d=Math.max(r/Math.sin(THREE.MathUtils.degToRad(camera.fov/2)),r/Math.sin(hfov/2));camera.position.copy(s.center).add(new THREE.Vector3(1.6,.9,2.2).normalize().multiplyScalar(d));camera.up.set(0,1,0);camera.lookAt(s.center);orbit.target.copy(s.center);orbit.update();camera.near=Math.max(.001,r/1000);camera.far=Math.max(100,r*20);camera.updateProjectionMatrix();renderer.render(scene,camera)}
function namedView(view){const box=new THREE.Box3();Object.values(objects).forEach(o=>box.expandByObject(o));const s=box.getBoundingSphere(new THREE.Sphere()),r=Math.max(s.radius,.1);let dir,up=new THREE.Vector3(0,1,0);if(view==="front")dir=new THREE.Vector3(0,0,1);else if(view==="side")dir=new THREE.Vector3(1,0,0);else{dir=new THREE.Vector3(.8,.5,1);up.set(0,1,0)}camera.position.copy(s.center).addScaledVector(dir.normalize(),r*2.8);camera.up.copy(up);camera.lookAt(s.center);orbit.target.copy(s.center);orbit.update();camera.near=.001;camera.far=Math.max(100,r*20);camera.updateProjectionMatrix();renderer.render(scene,camera)}
function animate(){requestAnimationFrame(animate);orbit.update()}
animate();
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);frameScene()}
try{
 if(!startup){try{const candidateMode=params.get("candidate")==="landmark-fit";const poseUrl=candidateMode?new URL("./landmark-fit-candidate.json",import.meta.url):new URL("../vast-static-grip-pose.json",import.meta.url);const response=await fetch(poseUrl);if(response.ok){const candidate=await response.json();if(candidate?.schema==="vast-static-grip-pose/v1")startup=candidate}}catch{}}
 const loader=new GLTFLoader();for(const name of ["arms","ak"]){const gltf=await loader.loadAsync(ASSETS[name]),root=gltf.scene,nativeBounds=boundsOf(root),hierarchy=[],boneNames=[],meshes=[];root.traverse(o=>{hierarchy.push({name:o.name||"",type:o.type,parent:o.parent?.name||null,position:o.position.toArray().map(fmt),quaternion:o.quaternion.toArray().map(fmt),scale:o.scale.toArray().map(fmt)});if(o.isBone)boneNames.push(o.name||"");if(o.isMesh){const p=o.geometry?.getAttribute("position");meshes.push({name:o.name,skinned:!!o.isSkinnedMesh,vertices:p?.count||0,material:o.material?.name||"",bindMode:o.isSkinnedMesh?o.bindMode:null,bindMatrix:o.isSkinnedMesh?o.bindMatrix.toArray().map(fmt):null,bindMatrixInverse:o.isSkinnedMesh?o.bindMatrixInverse.toArray().map(fmt):null})}});meta[name]={nativeBounds,hierarchy,boneNames,meshCount:meshes.length,skinnedMeshCount:meshes.filter(m=>m.skinned).length,vertexCount:meshes.reduce((a,m)=>a+m.vertices,0),meshDetails:meshes,skinInfo:meshes.filter(m=>m.skinned),originalRootTransform:{position:root.position.toArray().map(fmt),quaternion:root.quaternion.toArray().map(fmt),scale:root.scale.toArray().map(fmt)},animations:gltf.animations.map(c=>({name:c.name,duration:fmt(c.duration),tracks:c.tracks.length}))};objects[name]=root;scene.add(root);setRoot(name,rootPose(name));root.traverse(o=>{if(o.isBone){const rest=o.quaternion.clone();bones.set(o.name,{bone:o,rest,delta:[0,0,0]})}})}
 for(const [name,data]of Object.entries(startup?.bones||{})){const e=bones.get(name);if(e&&Array.isArray(data.rotationDeltaEulerXYZDegrees))setBoneDelta(e,data.rotationDeltaEulerXYZDegrees)}
 for(const [name,value]of Object.entries(startup?.landmarks||{}))if(value?.assetLocal&&value?.world)landmarks[name]=value;
 makeRootInputs("arms");makeRootInputs("ak");fillGroups();if(params.get("bone")&&bones.has(params.get("bone"))){$("#bone-group").value="All";populateBoneSelect();$("#bone-select").value=params.get("bone")}showSkinInfluence=["1","bone","hand"].includes(params.get("skin"));$("#skin-toggle").textContent=showSkinInfluence?"Скрыть область влияния кожи":"Показать область влияния кожи";showBone();frameScene();window.__VAST_MEASURE_CONTACT__=measureContactSurfaces;window.__VAST_FOCUS_BONE__=name=>{const entry=bones.get(name);if(!entry)return false;const target=entry.bone.getWorldPosition(new THREE.Vector3());const direction=camera.position.clone().sub(orbit.target).normalize();camera.position.copy(target).addScaledVector(direction,.22);orbit.target.copy(target);camera.near=.001;camera.far=100;camera.updateProjectionMatrix();orbit.update();renderer.render(scene,camera);return true;};
 if(params.get("axes")==="1"){showBoneAxes=true;$("#axes-toggle").textContent="Скрыть оси выбранной кости";showBone()}if(params.get("focus")==="1"&&params.get("bone"))window.__VAST_FOCUS_BONE__(params.get("bone"));
 fields.forEach((a,i)=>$("#bone-"+a).addEventListener("input",()=>{const e=bones.get($("#bone-select").value);if(e){e.delta=fields.map(x=>Number($("#bone-"+x).value)||0);setBoneDelta(e,e.delta);sync()}}));
 const mode=candidateMode?" · candidate mode: AK and asset roots locked; edit armature bones only":"";status.textContent=`Loaded original assets · ${bones.size} named armature bones${mode}. Side labels are name-derived only; verify hand identity visually.`;sync();window.__VAST_READY__=true;
 $("#axes-toggle").onclick=()=>{showBoneAxes=!showBoneAxes;$("#axes-toggle").textContent=showBoneAxes?"Скрыть оси выбранной кости":"Показать оси выбранной кости";showBone();renderer.render(scene,camera)};$("#skin-toggle").onclick=()=>{showSkinInfluence=!showSkinInfluence;$("#skin-toggle").textContent=showSkinInfluence?"Скрыть область влияния кожи":"Показать область влияния кожи";showBone();renderer.render(scene,camera)};$("#frame").onclick=frameScene;$("#auto-fit").onclick=()=>{try{autoFitGrip()}catch(error){status.textContent="IK fit failed: "+error.message;window.__VAST_IK_ERROR__=String(error.stack||error)}};$("#frame-arms").onclick=()=>frameAsset("arms");$("#frame-ak").onclick=()=>frameAsset("ak");$("#capture-landmark").onclick=()=>{captureTarget=$("#landmark-target").value;$("#landmark-status").textContent=`Click the ${captureTarget} surface in the 3D view.`;};$("#clear-landmarks").onclick=()=>{for(const k of Object.keys(landmarks))delete landmarks[k];captureTarget=null;$("#landmark-status").textContent="Landmarks cleared.";sync()};renderer.domElement.addEventListener("pointerdown",ev=>{if(!captureTarget)return;const asset=captureTarget.startsWith("ak_")?"ak":"arms";pointer.x=(ev.clientX/innerWidth)*2-1;pointer.y=-(ev.clientY/innerHeight)*2+1;raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObject(objects[asset],true);if(!hits.length){$("#landmark-status").textContent=`No ${asset} surface hit; choose a visible ${asset} point.`;return;}const hit=hits[0],world=hit.point.clone(),local=objects[asset].worldToLocal(world.clone());landmarks[captureTarget]={asset,mesh:hit.object.name||"",assetLocal:vec(local),world:vec(world),capturedAt:new Date().toISOString()};$("#landmark-status").textContent=`Saved ${captureTarget} on ${hit.object.name||"unnamed mesh"} · local ${JSON.stringify(vec(local))}`;captureTarget=null;sync()});$("#reset").onclick=()=>{for(const n of ["arms","ak"])setRoot(n,DEFAULT[n]);for(const e of bones.values())setBoneDelta(e,[0,0,0]);history.replaceState(null,"",location.pathname);namedView("front");sync()};
 $("#download-evidence").onclick=()=>{const blob=new Blob([JSON.stringify(collectEvidence(),null,2)+"\\n"],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="vast-grip-diagnostics.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$("#download-evidence").disabled=false;
 $("#download").onclick=()=>{const blob=new Blob([JSON.stringify(poseData(),null,2)+"\n"],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="vast-static-grip-pose.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 $("#import").onclick=()=>$("#pose-file").click();$("#pose-file").onchange=async ev=>{const file=ev.target.files[0];if(file){const d=safeJson(await file.text());if(d?.schema==="vast-static-grip-pose/v1")applyPose(d);else status.textContent="Import rejected: expected vast-static-grip-pose/v1"}};
 $("#copy").onclick=async()=>{const q=new URLSearchParams();q.set("pose",JSON.stringify(poseData()));const url=location.origin+location.pathname+"?"+q;try{await navigator.clipboard.writeText(url);status.textContent="Pose URL copied (full edit state)."}catch{status.textContent="Clipboard unavailable: "+url}};
 $("#compare").onclick=()=>document.body.classList.toggle("compare");document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>namedView(b.dataset.view));
}catch(error){status.textContent="ERROR: "+error.message;window.__VAST_ERROR__=String(error.stack||error);window.__VAST_READY__=true}
window.addEventListener("resize",resize);
