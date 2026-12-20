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
 page.on("response",r=>{if(r.status()>=400)failed.push(`HTTP ${r.status()} ${r.url()}`);});
 await page.goto(`${base}/viewer/assembly.html?view=reference`,{waitUntil:"load"});
 await page.waitForFunction(()=>window.__VAST_READY__===true,{timeout:90000});
 const state=await page.evaluate(async()=>{
   const image=document.querySelector("#reference");if(image)await image.decode().catch(()=>{});
   return {error:window.__VAST_ERROR__||null,referenceError:window.__VAST_REFERENCE_ERROR__||null,reference:{complete:image?.complete||false,naturalWidth:image?.naturalWidth||0,naturalHeight:image?.naturalHeight||0},assembly:window.__VAST_ASSEMBLY__||null};
 });
 if(state.error)throw new Error(`Models failed: ${state.error}`);if(state.referenceError||state.reference.naturalWidth===0)throw new Error("Repository reference image failed to load.");
 if(!state.assembly?.models?.arms||!state.assembly?.models?.ak)throw new Error("Both model reports were not produced.");
 for(const name of ["arms","ak"]){const m=state.assembly.models[name];if(m.meshCount<1||m.bounds.size.some(v=>!Number.isFinite(v)||v<=0))throw new Error(`${name} model appears empty or has invalid bounds.`);}
 await fs.mkdir(path.join(out,"renders"),{recursive:true});const views=["reference","front","back","left","right","top","threequarter"],screenshots=[];
 for(const view of views){if(view!=="reference")await page.locator(`#views button[data-view="${view}"]`).click();await page.waitForTimeout(100);const file=`renders/${view}.png`;await page.screenshot({path:path.join(out,file),fullPage:true});screenshots.push(file);}
 const result={generatedAt:new Date().toISOString(),check:"PASS",reference:{path:"references/IMG_1563.jpeg",loaded:state.reference.naturalWidth>0,width:state.reference.naturalWidth,height:state.reference.naturalHeight},models:state.assembly.models,initialPlacement:state.assembly.placement,screenshots};
 await fs.writeFile(path.join(out,"assembly-report.json"),JSON.stringify(result,null,2)+"\n");
 const md=["# Assembly scene load / capture check","",`Generated: ${result.generatedAt}`,"","## Checks",`- Repository reference loaded: ${result.reference.path} (${result.reference.width}×${result.reference.height}).`,`- Both source GLBs loaded together: arms (${result.models.arms.meshCount} meshes, ${result.models.arms.skinnedMeshCount} skinned meshes, ${result.models.arms.boneCount} bones) and AK (${result.models.ak.meshCount} meshes, ${result.models.ak.skinnedMeshCount} skinned meshes, ${result.models.ak.boneCount} bones).`,`- Source root transforms at load: ${JSON.stringify(result.initialPlacement)}. No scale normalization or authored grip transform is applied.`,"- Screenshot outputs (full workbench including the actual reference image):",...screenshots.map(f=>`  - \`${f}\``),"","## Important scope note","","This automated check proves assets load and screenshots can be captured; it does not establish a natural two-hand grip or a visual match to the reference. Default transforms are intentionally left untouched because no transforms were guessed without inspecting the model/reference together. Use the assembly workbench's controls for visual iteration, then record verified transforms only after visual review. No animation is included.",""].join("\n");
 await fs.writeFile(path.join(out,"ASSEMBLY-REPORT.md"),md);
 if(failed.length)throw new Error(`Browser emitted errors:\n${failed.join("\n")}`);
 console.log(`Assembly checks passed; report and ${screenshots.length} screenshots written to ${out}`);
}finally{if(browser)await browser.close();server.kill("SIGTERM");}
