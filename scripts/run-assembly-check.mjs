import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const port=4174,base=`http://127.0.0.1:${port}`,out=path.resolve("assets/generated/assembly");
const server=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{stdio:"ignore"});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{const r=await fetch(`${base}/viewer/assembly.html`);if(r.ok){ready=true;break;}}catch{}await sleep(200);}if(!ready)throw new Error("Static server did not start.");
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader"]});
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});const failed=[];
 page.on("pageerror",e=>failed.push(`pageerror: ${e.message}`));
 page.on("response",r=>{if(r.status()>=400&&!new URL(r.url()).pathname.endsWith("/favicon.ico"))failed.push(`HTTP ${r.status()} ${r.url()}`);});
 await page.goto(`${base}/viewer/assembly.html?view=reference`,{waitUntil:"load"});
 await page.waitForFunction(()=>window.__VAST_READY__===true,{timeout:90000});
 await page.waitForFunction(()=>{const i=document.querySelector("#reference");return !i||i.complete;},{timeout:15000});
 const state=await page.evaluate(()=>{
   const image=document.querySelector("#reference");
   return {error:window.__VAST_ERROR__||null,referenceError:window.__VAST_REFERENCE_ERROR__||null,reference:{complete:image?.complete||false,naturalWidth:image?.naturalWidth||0,naturalHeight:image?.naturalHeight||0},assembly:window.__VAST_ASSEMBLY__||null};
 });
 if(state.error)throw new Error(`Models failed: ${state.error}`);if(state.referenceError||state.reference.naturalWidth===0)throw new Error("Repository reference image failed to load.");
 if(!state.assembly?.models?.arms||!state.assembly?.models?.ak)throw new Error("Both model reports were not produced.");
 for(const name of ["arms","ak"]){const m=state.assembly.models[name];if(m.meshCount<1||m.bounds.size.some(v=>!Number.isFinite(v)||v<=0))throw new Error(`${name} model appears empty or has invalid bounds.`);if(!m.nodes?.length)throw new Error(`${name} hierarchy inspection is missing.`);}
 if(!state.assembly.models.arms.skinnedMeshCount||!state.assembly.models.arms.boneCount)throw new Error("Expected skinned arms and a bone hierarchy were not found.");
 for(const [name,t] of Object.entries(state.assembly.placement))if(t.position.some(v=>Math.abs(v)>1e-9)||t.rotation.some(v=>Math.abs(v)>1e-9)||t.scale.some(v=>Math.abs(v-1)>1e-9))throw new Error(`${name} editable root was not left at the identity transform.`);
 // Exercise actual root and bone controls plus pose JSON export/import before restoring the originals.
 await page.locator("#object").selectOption("ak");
 await page.locator('#transforms input[data-kind="position"][data-axis="x"]').fill("0.137");
 const boneSelect=page.locator("#bone");if(await boneSelect.locator("option").count()<2)throw new Error("No selectable skeleton bones were exposed.");
 await boneSelect.selectOption({index:1});
 await page.locator('#boneControls input[data-axis="z"]').fill("12");
 const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#exportPose").click()]);
 const downloadPath=await download.path(),savedPose=JSON.parse(await fs.readFile(downloadPath,"utf8"));
 if(savedPose.format!=="vast-new-assembly-pose"||Math.abs(savedPose.rootTransforms.ak.position[0]-.137)>.001)throw new Error("Pose export did not preserve the edited AK root transform.");
 if(!Object.values(savedPose.bones).some(b=>Math.abs(b.rotation[2]-12)<.01))throw new Error("Pose export did not preserve the edited bone rotation.");
 await page.locator("#poseFile").setInputFiles({name:"assembly-check.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(savedPose))});
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("POSE LOADED"));
 if(Math.abs(Number(await page.locator('#transforms input[data-kind="position"][data-axis="x"]').inputValue())-.137)>.001)throw new Error("Pose import did not restore the AK root transform.");
 await page.locator("#resetAll").click();
 await fs.mkdir(path.join(out,"renders"),{recursive:true});const views=["reference","front","back","left","right","top","threequarter"],screenshots=[];
 for(const view of views){if(view!=="reference")await page.locator(`#views button[data-view="${view}"]`).click();await page.waitForTimeout(100);const file=`renders/${view}.png`,fullPath=path.join(out,file);await page.screenshot({path:fullPath,fullPage:true});const stat=await fs.stat(fullPath);if(stat.size<1024)throw new Error(`Screenshot ${file} is unexpectedly small (${stat.size} bytes).`);screenshots.push(file);}
 if(failed.length)throw new Error(`Browser emitted errors:\n${failed.join("\n")}`);
 const result={generatedAt:new Date().toISOString(),check:"PASS",reference:{path:"references/IMG_1563.jpeg",loaded:state.reference.naturalWidth>0,width:state.reference.naturalWidth,height:state.reference.naturalHeight},models:state.assembly.models,initialPlacement:state.assembly.placement,poseRoundTrip:"PASS (temporary AK root position and skeleton bone rotation edits exported, imported and reset)",screenshots};
 await fs.writeFile(path.join(out,"assembly-report.json"),JSON.stringify(result,null,2)+"\n");
 const md=["# Assembly scene load / capture check","",`Generated: ${result.generatedAt}`,"","## Automated checks",`- Repository reference loaded: ${result.reference.path} (${result.reference.width}×${result.reference.height}).`,`- Both source GLBs loaded together: arms (${result.models.arms.meshCount} meshes, ${result.models.arms.skinnedMeshCount} skinned meshes, ${result.models.arms.boneCount} bones) and AK (${result.models.ak.meshCount} meshes, ${result.models.ak.skinnedMeshCount} skinned meshes, ${result.models.ak.boneCount} bones).`,`- Bounds, node hierarchy, node transforms, bone names/hierarchy, and animation clip metadata are in JSON in original model scene coordinates.`,`- Pose JSON export/import round trip: ${result.poseRoundTrip}.`,`- Initial editable root transforms: ${JSON.stringify(result.initialPlacement)}. No normalization or authored grip transform is applied.`,"- Seven non-empty screenshot outputs (full workbench including the repository reference):",...screenshots.map(f=>`  - \`${f}\``),"","## Visual review limitation","","The automated check proves loading, reference decoding, pose-control round-trip, and screenshot capture. It does not establish a natural two-hand grip or visual match to the reference. No static grip pose is asserted: these assets and reference have not been visually inspected in this run, so root transforms remain at their unchanged source origins. Use the workbench and the actual reference for human visual iteration. No animation is included.",""].join("\n");
 await fs.writeFile(path.join(out,"ASSEMBLY-REPORT.md"),md);
 console.log(`Assembly checks passed; report and ${screenshots.length} screenshots written to ${out}`);
}finally{if(browser)await browser.close();server.kill("SIGTERM");}
