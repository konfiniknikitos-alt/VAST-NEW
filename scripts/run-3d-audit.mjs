import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const server=spawn("python3",["-m","http.server","4173","--bind","127.0.0.1"],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try{
  let ready=false;
  for(let i=0;i<40;i++){try{const r=await fetch("http://127.0.0.1:4173/viewer/audit.html");if(r.ok){ready=true;break;}}catch{}await sleep(250);}
  if(!ready)throw new Error("Local static server did not start.");
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader"]});
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  await fs.mkdir("audit-output/renders",{recursive:true});
  const results=[];
  for(const asset of ["arms","ak"]){
    for(const view of ["front","back","left","right","top","threequarter"]){
      const url=`http://127.0.0.1:4173/viewer/audit.html?asset=${asset}&view=${view}`;
      await page.goto(url,{waitUntil:"load"});
      await page.waitForFunction(()=>window.__VAST_READY__===true,{timeout:60000});
      const error=await page.evaluate(()=>window.__VAST_ERROR__||null);
      if(error)throw new Error(`${asset}/${view}: ${error}`);
      const data=await page.evaluate(()=>window.__VAST_AUDIT__);
      results.push(data);
      await page.screenshot({path:`audit-output/renders/${asset}-${view}.png`});
    }
  }
  await fs.writeFile("audit-output/asset-audit.json",JSON.stringify({generatedAt:new Date().toISOString(),results},null,2));
  const md=["# VAST-NEW — первичный аудит GLB","","> Автоматический технический осмотр через Three.js. Это не оценка правильности хвата и не сравнение с референсом.",""];
  for(const asset of ["arms","ak"]){
    const d=results.find(x=>x.asset===asset);
    md.push(`## ${asset==="arms"?"Модель рук":"Модель AK"}`, "",`- Исходные габариты: ${d.bounds.size.x} × ${d.bounds.size.y} × ${d.bounds.size.z}`,`- Meshes: ${d.meshCount}; skinned meshes: ${d.skinnedMeshCount}`,`- Vertices: ${d.vertexCount}; triangles: ${d.triangleCount}`,`- Bones: ${d.boneCount}`,`- Materials: ${d.materialNames.join(", ")||"нет данных"}`,`- Animations: ${d.animations.map(a=>a.name+" ("+a.duration+"s)").join(", ")||"не обнаружены"}`, "");
    if(d.boneNames.length){
      md.push("Кости: "+d.boneNames.join(", "),"");
      const hierarchy=d.nodeSample.filter(n=>n.type==="Bone");
      md.push("### Иерархия костей (parent → child)","","| Кость | Родитель | Локальная позиция |","|---|---|---|");
      for(const b of hierarchy)md.push(`| ${b.name} | ${b.parent||"—"} | ${b.position.join(", ")} |`);
      md.push("");
    }
    md.push("Рендеры: "+["front","back","left","right","top","threequarter"].map(v=>`renders/${asset}-${v}.png`).join(", "),"");
  }
  md.push("## Ограничения","", "- Модели показаны по отдельности, автоматически центрированы и нормализованы по габаритам только для удобства осмотра; исходные GLB не изменялись.","- Автоматический аудит не подтверждает корректность анатомии, IK, хвата или соответствие единственному фото-референсу.","- Для оценки совместного хвата нужна следующая отдельная сцена, в которой оружие и руки будут установлены вместе с проверяемыми трансформациями.");
  await fs.writeFile("audit-output/REPORT.md",md.join("\n")+"\n");
  console.log("3D asset audit completed.");
}finally{if(browser)await browser.close();server.kill("SIGTERM");}
