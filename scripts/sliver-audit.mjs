// Offline shared-arc land-component helpers (read, land index, pocket search); no posting inputs.
import fs from 'node:fs';
export const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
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
