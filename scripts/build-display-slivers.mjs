// Display-only land reassignment. Code/count destinations are never changed.
import fs from 'node:fs';
import vm from 'node:vm';
import readline from 'node:readline';
import {read,landIndex,isSliver} from './sliver-audit.mjs';
import {subsetTopology} from './geo-topology.mjs';
const ctx=vm.createContext({});
for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync('web/vendor/'+file,'utf8'),ctx);
const {d3,topojson:topo}=ctx,master=read('scripts/web-cache/n03-2024-metros.topo.json'),index=landIndex(master,topo,d3);
const observations=read('scripts/web-cache/o-pocket-before.json'),groups=new Map();
for(const row of observations)for(const p of row.pockets.filter(isSliver))groups.set(p.parts.join(','),p);
const slivers=[...groups.values()].map((p,i)=>({id:'sliver-'+i,properties:{source_codes:p.codes,source_parts:p.parts,land_border_km:p.land_border_km,area_km2:p.area_km2,neighbors:p.neighbors},...topo.mergeArcs(master,p.parts.map(i=>index.parts[i]))}));
// Diagnose against the unsimplified, local N03 input, not just the subtracted
// screen shape. A source polygon containing the interior point establishes
// that these are genuine source land pieces rather than clipping artefacts.
const evidence=new Map(),diagnosisFile='scripts/web-cache/o-sliver-diagnosis.json';
const cached=fs.existsSync(diagnosisFile)?read(diagnosisFile):[];
for(const pref of new Set(slivers.flatMap(g=>g.properties.source_codes.map(c=>index.parts.find(g=>g.id===c).properties.prefecture)))){
 const candidates=slivers.filter(g=>g.properties.source_codes.some(c=>index.parts.find(g=>g.id===c).properties.prefecture===pref));
 const points=new Map(candidates.map(g=>[g.id,d3.geoCentroid(topo.feature(master,g))]));
 const sourceFile=`scripts/web-cache/metros-work/pref-${Number(pref)-1}.jsonl`;
 // A public-cache-only rebuild can reuse the checked source evidence. Refuse
 // stale evidence if the component identity or its interior point changed.
 if(!fs.existsSync(sourceFile)){
  for(const g of candidates){
   const prior=cached.find(d=>JSON.stringify(d.source_parts)===JSON.stringify(g.properties.source_parts)&&JSON.stringify(d.source_codes)===JSON.stringify(g.properties.source_codes));
   if(prior&&points.get(g.id).every((n,i)=>Math.abs(n-prior.source.point[i])<1e-10))evidence.set(g.id,prior.source);
  }
  continue;
 }
 for await(const line of readline.createInterface({input:fs.createReadStream(sourceFile),crlfDelay:Infinity})){
  const f=JSON.parse(line),code=f.properties.N03_007&&!/000$/.test(f.properties.N03_007)?f.properties.N03_007:'unassigned-'+pref;
  if(!candidates.some(g=>g.properties.source_codes.includes(code)))continue;
  const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  // Raw source uses counterclockwise exteriors; D3 uses clockwise exteriors.
  for(const polygon of polygons)for(const ring of polygon)ring.reverse();
  for(const g of candidates)if(g.properties.source_codes.includes(code)&&d3.geoContains(f,points.get(g.id)))evidence.set(g.id,{code,source_area_km2:d3.geoArea(f)*6371**2,point:points.get(g.id)});
 }
}
for(const g of slivers)if(!evidence.has(g.id))throw Error('No original source land at '+g.id+' '+g.properties.source_codes);
const rings=read('web/geo/metro-rings-2024.topo.json');
// Remap the two existing arc domains without touching coordinates or winding.
const arcs=rings.arcs.slice(),arcIndex=new Map(arcs.map((a,i)=>[JSON.stringify(a),i])),ids=master.arcs.map(a=>{const key=JSON.stringify(a);if(!arcIndex.has(key)){arcIndex.set(key,arcs.length);arcs.push(a)}return arcIndex.get(key)});
const remap=a=>Array.isArray(a)?a.map(remap):a<0?~ids[~a]:ids[a];
rings.arcs=arcs;rings.objects.slivers={type:'GeometryCollection',geometries:slivers.map(g=>({...g,arcs:remap(g.arcs)}))};
const result=subsetTopology(rings,Object.keys(rings.objects).map(k=>[k,k]));
fs.writeFileSync('web/geo/metro-rings-2024.topo.json',JSON.stringify(result));
fs.writeFileSync(diagnosisFile,JSON.stringify(slivers.map(g=>({id:g.id,...g.properties,diagnosis:'b',source:evidence.get(g.id)})),null,2)+'\n');
console.log(JSON.stringify({slivers:slivers.length,lazy_bytes:fs.statSync('web/geo/metro-rings-2024.topo.json').size}));
