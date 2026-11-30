// Offline shared-arc land-component audit; no posting inputs.
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from './web-cache/linkedom-worker.mjs';
import * as logic from '../web/assets/logic.js';
import * as layout from '../web/assets/map-layout.js';
import * as i18n from '../web/assets/i18n.js';
import * as config from '../web/assets/config.js';
export const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
export async function runtime(width,height){
 const {window,document}=parseHTML(fs.readFileSync('web/index.html','utf8'));
 Object.defineProperties(document.querySelector('#map'),{clientWidth:{value:width},clientHeight:{value:height}});
 Object.defineProperty(document,'URL',{value:'http://localhost/'});window.Element.prototype.focus=function(){};
 const errors=[],ctx=vm.createContext({document,window,Element:window.Element,SVGElement:window.SVGElement,navigator:{language:'en',maxTouchPoints:0},innerWidth:width,innerHeight:height,matchMedia:()=>({matches:false}),localStorage:{getItem(){return null},setItem(){}},ResizeObserver:class{observe(){}},setTimeout,clearTimeout,URL,console:{error:e=>errors.push(e)},fetch:async url=>({ok:true,json:async()=>['data/postings.json','data/skills.json'].includes(url)?[]:read('web/'+url)}),...logic,...layout,...i18n,...config});
 for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js','papaparse-5.5.3.min.js'])vm.runInContext(fs.readFileSync('web/vendor/'+file,'utf8'),ctx);
 const run=code=>vm.runInContext(code,ctx);
 run(fs.readFileSync('web/assets/app.js','utf8').replace(/^import .*;\r?\n/gm,'').replace(/init\(\);\s*$/,'globalThis.ready=init();'));
 await ctx.ready;await run('Promise.all([...manifest.wards.map(c=>ensureCity(c.en)),ensureRings()])');
 if(errors.length)throw errors[0];
 return {ctx,run,document};
}
export function landIndex(master,topo,d3){
 const leaves=[...master.objects.municipalities.geometries,...master.objects.unassigned.geometries];
 const parts=leaves.flatMap(g=>(g.type==='Polygon'?[g.arcs]:g.arcs).map((arcs,part)=>({type:'Polygon',id:g.id,part,properties:g.properties,arcs})));
 const neighbors=topo.neighbors(parts),owners=new Map(),lengths=new Map();
 parts.forEach((g,i)=>{for(const a of new Set(g.arcs.flat(Infinity).map(a=>a<0?~a:a))){if(!owners.has(a))owners.set(a,[]);owners.get(a).push(i)}});
 const length=a=>{if(!lengths.has(a))lengths.set(a,d3.geoLength(topo.feature(master,{type:'LineString',arcs:[a]}))*6371);return lengths.get(a)};
 const area=i=>d3.geoArea(topo.feature(master,parts[i]))*6371**2;
 function component(queue,split,absorbed=new Set()){
  const inside=new Set(queue),borders=new Map();let land=0,splitLand=0;
  for(const a of new Set(queue.flatMap(i=>parts[i].arcs.flat(Infinity).map(a=>a<0?~a:a)))){
   const outside=owners.get(a).filter(i=>!inside.has(i));if(!outside.length)continue;
   const km=length(a);land+=km;if(outside.some(i=>split.has(parts[i].id)||absorbed.has(i)))splitLand+=km;
   for(const code of new Set(outside.map(i=>parts[i].id)))borders.set(code,(borders.get(code)||0)+km);
  }
  return {parts:queue,codes:[...new Set(queue.map(i=>parts[i].id))].sort(),land_border_km:land,split_border_km:splitLand,share:land?splitLand/land:0,area_km2:queue.reduce((s,i)=>s+area(i),0),neighbors:[...borders].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))};
 }
 return {parts,neighbors,component,area};
}
// 95% enclosure plus <5 km of land border, or <=0.01 km² of land.
export const isSliver=p=>p.share>=.95&&(p.land_border_km<5||p.area_km2<=.01);
export function pockets(index,split,owner,absorbed=new Set(),minimumShare=.5){
 const {parts,neighbors,component}=index,unseen=new Set(parts.flatMap((g,i)=>!split.has(g.id)&&owner(g.id)&&!absorbed.has(i)?[i]:[])),out=[];
 while(unseen.size){
  const first=unseen.values().next().value,group=owner(parts[first].id),queue=[first];unseen.delete(first);
  for(const i of queue)for(const j of neighbors[i])if(unseen.has(j)&&owner(parts[j].id)===group){queue.push(j);unseen.delete(j)}
  const p=component(queue,split,absorbed);if(p.share>minimumShare)out.push({...p,group});
 }
 return out;
}
export async function audit(width,height){
 const {ctx,run}=await runtime(width,height),master=read('scripts/web-cache/n03-2024-metros.topo.json'),index=landIndex(master,ctx.topojson,ctx.d3);
 const lookup=new Map(read('web/data/municipalities.json').municipalities.map(m=>[m.code,m])),metros=read('web/data/metros.json').metros,rows=[];
 for(const view of ['metro_area','prefecture'])for(const metro of metros)for(const core of metro.central_cities){
  run(`view='${view}';zoomState=d3.zoomIdentity;renderMap()`);
  const zoom=run(`(()=>{const b=d3.geoPath(mapFrame.projection).bounds(layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en===${JSON.stringify(core.en)}));return citySplitThreshold(${JSON.stringify(core.en)},Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()`);
  run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${zoom}))`);
  const split=new Set(run('[...visibleMunicipalities,...names.cities.filter(c=>visibleCities.has(c.code)).flatMap(c=>c.ward_codes)]'));
  const prefs=new Set(metro.members.flatMap(m=>m.boundary_codes.map(c=>c.slice(0,2))));
  const prefOf=new Map(index.parts.map(g=>[g.id,g.properties.prefecture]));
  const owner=code=>{const m=lookup.get(code),pref=prefOf.get(code);return view==='prefecture'?(prefs.has(pref)?'prefecture '+pref:null):m?.metro_id===metro.id?metro.id:!m?.metro_id&&prefs.has(pref)?'prefecture '+pref:null};
  const absorbed=run(`(topologies.rings.objects.slivers?.geometries||[]).filter(g=>mapFrame.displaySliverOwners?.has(g.id)).map(g=>({id:g.id,target:mapFrame.displaySliverOwners.get(g.id),parts:g.properties.source_parts}))`);
  // Check actual painted path data, rather than accepting a metadata flag.
  for(const g of absorbed){
   const points=g.parts.map(i=>ctx.d3.geoCentroid(ctx.topojson.feature(master,index.parts[i])));
   const painted=run(`(()=>{const p=[...document.querySelectorAll('.municipality-area,.ward-area,.city-stage')].find(p=>p.__data__.properties.code===${JSON.stringify(g.target)}&&p.getAttribute('display')!=='none'&&p.closest('.semantic-wards [data-city]')?.getAttribute('display')!=='none');return p&&${JSON.stringify(points)}.every(point=>d3.geoContains(p.__data__,point))})()`);
   if(!painted)throw Error(`Sliver not painted by owner: ${width}/${view}/${core.en}/${g.id}/${g.target}`);
  }
  rows.push({width,height,view,metro:metro.en,core:core.en,zoom,split:[...split],pockets:pockets(index,split,owner),absorbed,visible_pockets:pockets(index,split,owner,new Set(absorbed.flatMap(g=>g.parts)))});
 }
 run('stopCamera()');return {rows,index,master,ctx};
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/sliver-audit.mjs')){
 const rows=[];for(const [w,h] of [[1280,860],[2560,1440]])rows.push(...(await audit(w,h)).rows);
 const file=process.argv[2]||'scripts/web-cache/o-pocket-before.json';fs.writeFileSync(file,JSON.stringify(rows,null,2)+'\n');
 console.log(JSON.stringify({file,states:rows.length,observations:rows.reduce((s,r)=>s+r.pockets.length,0),visible_slivers:rows.reduce((s,r)=>s+r.visible_pockets.filter(isSliver).length,0),original_slivers:[...new Set(rows.flatMap(r=>r.pockets.filter(isSliver).map(p=>p.codes.join(',')+' '+p.parts.join(','))))]},null,2));
}
