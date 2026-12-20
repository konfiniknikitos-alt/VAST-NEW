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
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});const failed=[];let referenceResponse=null;
 page.on("pageerror",e=>failed.push(`pageerror: ${e.message}`));
 page.on("response",r=>{if(r.status()>=400)failed.push(`HTTP ${r.status()} ${r.url()}`);if(new URL(r.url()).pathname==="/references/IMG_1563.jpeg")referenceResponse={status:r.status(),contentType:r.headers()["content-type"]||""};});
 await page.goto(`${base}/viewer/assembly.html?view=reference`,{waitUntil:"load"});
 await page.waitForFunction(()=>window.__VAST_READY__===true,undefined,{timeout:90000});
 const state=await page.evaluate(async()=>{
   const image=document.querySelector("#reference");if(image)await image.decode().catch(()=>{});
   return {error:window.__VAST_ERROR__||null,referenceError:window.__VAST_REFERENCE_ERROR__||null,reference:{complete:image?.complete||false,naturalWidth:image?.naturalWidth||0,naturalHeight:image?.naturalHeight||0,src:image?.getAttribute("src")||null},assembly:window.__VAST_ASSEMBLY__||null,boneOptions:document.querySelectorAll("#bone option").length,viewOptions:[...document.querySelectorAll("#views button[data-view]")].map(b=>b.dataset.view)};
 });
 if(state.error)throw new Error(`Models failed: ${state.error}`);if(state.referenceError||state.reference.naturalWidth===0)throw new Error("Repository reference image failed to load.");
 if(state.reference.src!=="/references/IMG_1563.jpeg"||referenceResponse?.status!==200||!referenceResponse.contentType.includes("image/jpeg"))throw new Error("The required repository JPEG was not served directly as an image/jpeg response.");
 if(!state.assembly?.models?.arms||!state.assembly?.models?.ak)throw new Error("Both model reports were not produced.");
 for(const name of ["arms","ak"]){const m=state.assembly.models[name];if(m.meshCount<1||m.bounds.size.some(v=>!Number.isFinite(v)||v<=0))throw new Error(`${name} model appears empty or has invalid bounds.`);}
 if(!state.assembly.models.arms.skinnedMeshCount||!state.assembly.models.arms.boneCount||state.boneOptions<2)throw new Error("Expected skinned arms and selectable bones were not found.");
 for(const [name,t] of Object.entries(state.assembly.placement)){if(t.position.some(v=>v!==0)||t.rotation.some(v=>v!==0)||t.scale.some(v=>v!==1))throw new Error(`${name} source root transform was changed or normalized.`);}
 const expectedViews=["reference","front","back","left","right","top","threequarter"];
 if(expectedViews.some(v=>!state.viewOptions.includes(v)))throw new Error("One or more required reproducible camera viewpoints are missing.");
 // Exercise pose export/import with a temporary transform, then reset before capturing evidence.
 await page.locator("#object").selectOption("ak");
 await page.locator('#transforms input[data-kind="position"][data-axis="x"]').fill("0.137");
 const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#savePose").click()]);
 const downloadPath=await download.path();if(!downloadPath)throw new Error("Pose export did not produce a downloadable file.");const savedPose=JSON.parse(await fs.readFile(downloadPath,"utf8"));
 if(savedPose.format!=="vast-new-assembly-pose"||Math.abs(savedPose.rootTransforms.ak.position[0]-.137)>.001)throw new Error("Pose export did not preserve the edited AK root transform.");
 await page.locator("#poseFile").setInputFiles({name:"assembly-check.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(savedPose))});
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("POSE LOADED"),undefined,{timeout:10000});
 const imported=await page.locator('#transforms input[data-kind="position"][data-axis="x"]').inputValue();
 if(Math.abs(Number(imported)-.137)>.001)throw new Error("Pose import did not restore the AK root transform.");
 await page.locator("#resetAll").click();
 await fs.mkdir(path.join(out,"renders"),{recursive:true});const screenshots=[];
 for(const view of expectedViews){if(view!=="reference")await page.locator(`#views button[data-view="${view}"]`).click();await page.waitForTimeout(100);const file=`renders/${view}.png`,absolute=path.join(out,file);await page.screenshot({path:absolute,fullPage:true});const stat=await fs.stat(absolute);if(stat.size===0)throw new Error(`Screenshot output is empty: ${file}`);screenshots.push({path:file,bytes:stat.size});}
 const result={generatedAt:new Date().toISOString(),check:"PASS",reference:{path:"references/IMG_1563.jpeg",servedUrl:state.reference.src,contentType:referenceResponse.contentType,loaded:state.reference.naturalWidth>0,width:state.reference.naturalWidth,height:state.reference.naturalHeight},models:state.assembly.models,initialPlacement:state.assembly.placement,poseRoundTrip:"PASS (temporary AK root position edit exported, imported and reset)",screenshots};
 await fs.writeFile(path.join(out,"assembly-report.json"),JSON.stringify(result,null,2)+"\n");
 const md=["# Assembly scene load / capture check","",`Generated: ${result.generatedAt}`,"","## Checks",`- Repository reference loaded from the direct source path ${result.reference.path} (${result.reference.width}×${result.reference.height}; ${result.reference.contentType}).`,`- Both source GLBs loaded together: arms (${result.models.arms.meshCount} meshes, ${result.models.arms.skinnedMeshCount} skinned meshes, ${result.models.arms.boneCount} bones) and AK (${result.models.ak.meshCount} meshes, ${result.models.ak.skinnedMeshCount} skinned meshes, ${result.models.ak.boneCount} bones).`,`- Source-space bounds, node transforms, hierarchy, bone parent/path/local transforms and animation metadata are included in the JSON report.`,`- Pose JSON export/import round trip: ${result.poseRoundTrip}.`,`- Source root transforms at load: ${JSON.stringify(result.initialPlacement)}. No scale normalization or authored grip transform is applied.`,"- Full-workbench screenshots (including the actual repository reference):",...screenshots.map(f=>`  - \`${f.path}\` (${f.bytes} bytes)`),"","## Visual review limitations","","This automated check proves assets load together, the repository JPEG is served and decoded, the pose file round-trips, and reproducible screenshots can be captured. It does not establish a natural two-hand grip or visual match to the reference. The source transforms are intentionally unchanged: no right-hand pistol grip or left-hand fore-end support has been authored or approved. Use the workbench controls and save a pose JSON after human visual iteration. No animation is included.",""];
 await fs.writeFile(path.join(out,"ASSEMBLY-REPORT.md"),md.join("\n")+"\n");
 if(failed.length)throw new Error(`Browser emitted errors:\n${failed.join("\n")}`);
 console.log(`Assembly checks passed; report and ${screenshots.length} screenshots written to ${out}`);
}finally{if(browser)await browser.close();server.kill("SIGTERM");}
