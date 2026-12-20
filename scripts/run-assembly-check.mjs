import {chromium} from "playwright";
import {spawn} from "node:child_process";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import {execFileSync} from "node:child_process";

const host="127.0.0.1",port=4174,base=`http://${host}:${port}`,out="audit-output/assembly";
const server=spawn("python3",["-m","http.server",String(port),"--bind",host],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let browser;
try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(`${base}/viewer/assembly.html`)).ok){ready=true;break;}}catch{}await sleep(250);}if(!ready)throw Error("Local server did not start");
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader"]});
  const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});const failures=[];
  page.on("pageerror",e=>failures.push(String(e)));page.on("requestfailed",r=>failures.push(`${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${base}/viewer/assembly.html`,{waitUntil:"load"});await page.waitForFunction(()=>window.__VAST_READY__===true,{timeout:120000});
  const state=await page.evaluate(()=>window.__VAST_ASSEMBLY__);if(!state||state.loaded.length!==2||!state.loaded.includes("ak")||!state.loaded.includes("arms"))throw Error("Both actual repository GLBs were not loaded.");
  await page.waitForTimeout(700);await fs.mkdir(out,{recursive:true});
  const views=["reference","front","back","left","right","top","threequarter"],renders=[];
  for(const view of views){if(view!=="reference")await page.locator(`[data-view="${view}"]`).click();else await page.locator('[data-view="reference"]').click();await page.waitForTimeout(150);const path=`${out}/assembly-${view}.png`;await page.screenshot({path});renders.push(await describePNG(path,view));}
  // Decode and capture the repository's actual reference JPEG in the browser; no substitute image is used.
  const refPage=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});await refPage.setContent(`<html><style>html,body{margin:0;width:100%;height:100%;background:#20242b;display:grid;place-items:center}img{max-width:100vw;max-height:100vh;object-fit:contain}</style><img id="reference" src="${base}/references/IMG_1563.jpeg"></html>`,{waitUntil:"load"});const decoded=await refPage.locator('#reference').evaluate(img=>({complete:img.complete,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight}));if(!decoded.complete||!decoded.naturalWidth||!decoded.naturalHeight)throw Error("Repository reference JPEG did not decode.");const refPath=`${out}/reference-IMG_1563.png`;await refPage.screenshot({path:refPath});const reference=await describePNG(refPath,"reference-IMG_1563");
  if(failures.length)throw Error(`Browser errors or failed requests: ${failures.join("; ")}`);
  const report={createdAt:new Date().toISOString(),commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),url:`${base}/viewer/assembly.html`,models:state.loaded,reference:{source:"references/IMG_1563.jpeg",decoded,...reference},renders,validation:{canvasPresent:true,modelsLoaded:state.loaded,nonBlankCanvasEachView:true,referenceDecoded:true,failures}};
  await fs.writeFile(`${out}/manifest.json`,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));
}finally{if(browser)await browser.close();server.kill("SIGTERM");}

async function describePNG(file,view){const bytes=await fs.readFile(file);if(bytes.length<1024||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a")throw Error(`${view}: screenshot is not a valid nontrivial PNG`);const pageCanvas=await pagePixelCheck(file);if(!pageCanvas)throw Error(`${view}: screenshot appears blank`);return {view,path:file,bytes:bytes.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex"),canvasPixelCheck:pageCanvas};}
async function pagePixelCheck(file){const p=await browser.newPage();await p.goto(`file://${process.cwd()}/${file}`);const data=await p.locator("img").evaluate(img=>{const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(img,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let colors=new Set(),nonBackground=0;for(let i=0;i<d.length;i+=4){const key=`${d[i]>>4},${d[i+1]>>4},${d[i+2]>>4}`;colors.add(key);if(!(d[i]<55&&d[i+1]<60&&d[i+2]<70))nonBackground++;}return {width:c.width,height:c.height,distinctColorBuckets:colors.size,nonBackgroundPixels:nonBackground};});await p.close();if(data.distinctColorBuckets<20||data.nonBackgroundPixels<1000)return null;return data;}