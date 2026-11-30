// Stream the MLIT N03 2021 national GeoJSON (one feature per line), dissolving
// municipalities BEFORE simplification. Download/extract instructions: geo/SOURCES.md.
import fs from 'node:fs';
import readline from 'node:readline';
import vm from 'node:vm';
import {subsetTopology,prefectureCrossings} from './geo-topology.mjs';
const ctx={};vm.createContext(ctx);
for(const p of ['web/vendor/topojson-client-3.1.0.min.js','scripts/web-cache/topojson-server.min.cjs','scripts/web-cache/topojson-simplify.min.cjs'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
const topo=ctx.topojson;
const prefectures=[],wards={Tokyo:[],Osaka:[]},fineLimits=[];
// N03 repeats nominally identical vertices with floating point noise. A single
// national 10^-6 degree grid joins those vertices before detecting shared arcs.
// Never simplify separate municipalities: that turns microscopic cracks into holes.
function round(a){if(typeof a[0]==='number'){a[0]=Math.round(a[0]*1e6)/1e6;a[1]=Math.round(a[1]*1e6)/1e6;}else a.forEach(round)}
const area=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2;
function dissolve(features){
 const t=topo.topology({land:{type:'FeatureCollection',features}});
 const geometry=topo.merge(t,t.objects.land.geometries);
 // Remove only rings collapsed to less than a source-grid cell. Real enclaves
 // and lake holes survive. No municipality or unassigned-land outlines survive.
 geometry.coordinates=geometry.coordinates.filter(p=>area(p[0])>1e-12).map(p=>p.filter((r,i)=>!i||area(r)>1e-12));
 return geometry;
}
function flush(features){
 if(!features.length)return;
 const name=features[0].properties.N03_001;
 prefectures.push({type:'Feature',properties:{N03_001:name},geometry:dissolve(features)});
 const city=name==='東京都'?'Tokyo':name==='大阪府'?'Osaka':null;
 if(city){
  // Match or exceed round 3's 10% municipal-source detail threshold, even
  // though dissolving the other municipalities changes the weight distribution.
  const original=topo.presimplify(topo.topology({areas:{type:'FeatureCollection',features}}));
  fineLimits.push(topo.quantile(original,.10));
  const selected=features.filter(f=>city==='Tokyo'?/^131\d\d$/.test(f.properties.N03_007):f.properties.N03_003==='大阪市');
  for(const [id,parts] of Map.groupBy(selected,f=>f.properties.N03_007))wards[city].push({type:'Feature',id,properties:parts[0].properties,geometry:dissolve(parts)});
 }
 console.log(name,features.length,'parts →',prefectures.at(-1).geometry.coordinates.length,'polygons');
}
const input=process.argv[2]||'scripts/web-cache/n03-national/N03-21_210101.geojson';
const lines=readline.createInterface({input:fs.createReadStream(input),crlfDelay:Infinity});
// A few disputed areas interrupt prefecture ordering in the national file.
const partitions=new Map();
for await(const line of lines){
 if(!/^\s*\{\s*"type":\s*"Feature"\s*,/.test(line))continue;
 const f=JSON.parse(line.trim().replace(/,$/,'')),name=f.properties.N03_001;
 if(!partitions.has(name))partitions.set(name,fs.openSync(`scripts/web-cache/n03-national/${partitions.size}.jsonl`,'w'));
 fs.writeSync(partitions.get(name),JSON.stringify(f)+'\n');
}
for(const fd of partitions.values())fs.closeSync(fd);
for(let i=0;i<partitions.size;i++){
 const batch=[];
 for await(const line of readline.createInterface({input:fs.createReadStream(`scripts/web-cache/n03-national/${i}.jsonl`),crlfDelay:Infinity})){
  const f=JSON.parse(line);round(f.geometry.coordinates);batch.push(f);
 }
 flush(batch);
}
if(prefectures.length!==47||wards.Tokyo.length!==23||wards.Osaka.length!==24)throw Error('Incomplete national source');
const objects={prefectures:{type:'FeatureCollection',features:prefectures},...Object.fromEntries(Object.entries(wards).map(([k,features])=>[k,{type:'FeatureCollection',features}]))};
let t=topo.topology(objects);
const detailed=new Set(),walk=(a,fn)=>a.forEach(v=>Array.isArray(v)?walk(v,fn):fn(v<0?~v:v));
// Omit tiny offshore context islets, but keep every ward polygon and every
// shared arc (including small enclaves). This cannot open a land border.
const owners=new Map();
for(const o of Object.values(t.objects))for(const g of o.geometries){const used=new Set();walk(g.arcs,i=>used.add(i));for(const i of used)owners.set(i,(owners.get(i)||0)+1)}
for(const g of t.objects.prefectures.geometries){
 const polygons=g.type==='Polygon'?[g.arcs]:g.arcs;
 const coords=topo.feature(t,g).geometry.coordinates,ps=g.type==='Polygon'?[coords]:coords;
 g.arcs=polygons.filter((p,i)=>{let shared=false;walk(p,j=>{if(owners.get(j)>1)shared=true});return shared||area(ps[i][0])>=1e-5});g.type='MultiPolygon';
}
t=subsetTopology(t,Object.keys(t.objects).map(k=>[k,k]));
for(const g of t.objects.prefectures.geometries)if(['東京都','大阪府'].includes(g.properties.N03_001))walk(g.arcs,i=>detailed.add(i));
for(const city of Object.keys(wards))for(const g of t.objects[city].geometries)walk(g.arcs,i=>detailed.add(i));
const weighted=topo.presimplify(t);
// Shared arcs take the higher detail on BOTH sides of every boundary. Retain
// >=10% in Tokyo/Osaka, including wards; use 0.5% elsewhere, in the same topology.
const detailWeights={...weighted,arcs:weighted.arcs.filter((_,i)=>detailed.has(i))};
const fine=Math.min(topo.quantile(detailWeights,.10),...fineLimits),coarse=topo.quantile(weighted,.005);
const originalWeights=weighted.arcs.map(a=>a.map(p=>p[2]));
for(let i=0;i<weighted.arcs.length;i++)if(detailed.has(i))for(const p of weighted.arcs[i])if(p[2]>=fine)p[2]=Infinity;
t=topo.quantize(topo.simplify(weighted,coarse),1e6);
// Restore source vertices where the coarser simplification would cross a
// different prefectural arc. Shared arcs alone do not prevent these overlaps.
const refinements=new Map();
for(let pass=0;;pass++){
 const crossing=prefectureCrossings(t,t.objects.prefectures.geometries);
 if(!crossing.length)break;
 if(pass>=10)throw Error('Could not preserve planar prefecture coverage');
 console.log('Refining intersecting source arcs:',crossing.length);
 for(const i of crossing){
  const trial=(refinements.get(i)||0)+1;refinements.set(i,trial);
  const keep=Math.min(1,.02*5**(trial-1));
  const limit=topo.quantile({arcs:[originalWeights[i].map(z=>[0,0,z])]},keep);
  weighted.arcs[i].forEach((p,j)=>{if(originalWeights[i][j]>=limit)p[2]=Infinity});
 }
 t=topo.quantize(topo.simplify(weighted,coarse),1e6);
}
// Quantization may collapse a very small lake/islet ring to a point. Do not
// stroke those degenerate remnants; real rings (including enclaves) survive.
for(const o of Object.values(t.objects))for(const g of o.geometries){
 const ps=g.type==='Polygon'?[g.arcs]:g.arcs;
 const coordinates=topo.feature(t,g).geometry.coordinates,cs=g.type==='Polygon'?[coordinates]:coordinates;
 g.arcs=ps.map((p,i)=>p.filter((r,j)=>!j||area(cs[i][j])>1e-12).map(r=>r.filter(v=>t.arcs[v<0?~v:v].slice(1).some(p=>p[0]||p[1])))).filter((p,i)=>area(cs[i][0])>1e-12);g.type='MultiPolygon';
}
t=subsetTopology(t,Object.keys(t.objects).map(k=>[k,k]));
fs.writeFileSync('scripts/web-cache/n03-2021-national.topo.json',JSON.stringify(t));
console.log('National shared topology:',JSON.stringify(t).length,'bytes');
