import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const base='scripts/web-cache/metros-work/pdfjs/package/';
const pdfjs=await import(pathToFileURL(process.cwd()+'/'+base+'legacy/build/pdf.mjs'));
const doc=await pdfjs.getDocument({data:new Uint8Array(fs.readFileSync('scripts/web-cache/metros-raw/census-membership.pdf')),cMapUrl:process.cwd()+'/'+base+'cmaps/',cMapPacked:true,standardFontDataUrl:process.cwd()+'/'+base+'standard_fonts/'}).promise;
const pages=[];
for(let i=1;i<=doc.numPages;i++){
 const p=await doc.getPage(i),c=await p.getTextContent();
 pages.push(c.items.map(x=>({text:x.str,x:x.transform[4],y:x.transform[5]})));
 if(i<=5){const viewport=p.getViewport({scale:2});const {createCanvas}=await import(pathToFileURL(process.cwd()+'/'+base+'node_modules/@napi-rs/canvas/index.js'));const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;fs.writeFileSync(`scripts/web-cache/metros-raw/membership-page${i}.png`,canvas.toBuffer('image/png'));}
 console.log(i,c.items.map(x=>x.str).join(' ').slice(0,300));
}
fs.writeFileSync('scripts/web-cache/metros-raw/membership-text.json',JSON.stringify(pages,null,2));
