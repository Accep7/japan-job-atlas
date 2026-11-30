// Build every Part A geometry from one N03 vintage and one shared topology.
// Run with --max-old-space-size=8192; raw archives/partitions stay git-ignored.
import fs from 'node:fs';
import readline from 'node:readline';
import vm from 'node:vm';
import {subsetTopology,prefectureCrossings} from './geo-topology.mjs';
const ctx={};vm.createContext(ctx);
for(const p of ['web/vendor/topojson-client-3.1.0.min.js','scripts/web-cache/topojson-server.min.cjs','scripts/web-cache/topojson-simplify.min.cjs'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
const topo=ctx.topojson,dir='scripts/web-cache/metros-work';fs.mkdirSync(dir,{recursive:true});
const names=JSON.parse(fs.readFileSync('web/geo/metro-names.json'));
const metros=JSON.parse(fs.readFileSync('web/data/metros.json')).metros;
const lookup=JSON.parse(fs.readFileSync('web/data/municipalities.json')).municipalities;
const byCode=new Map(lookup.map(m=>[m.code,m]));
const wardCity=new Map(names.cities.flatMap(c=>c.ward_codes.map(code=>[code,c.code])));
const metroOf=new Map();for(const m of metros)for(const member of m.members)for(const c of member.boundary_codes){if(metroOf.has(c))throw Error('Metro collision '+c);metroOf.set(c,m.id)}
function round(a){if(typeof a[0]==='number'){a[0]=Math.round(a[0]*1e6)/1e6;a[1]=Math.round(a[1]*1e6)/1e6}else a.forEach(round)}
const area=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2;
const signedArea=r=>r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+(p[0]-r[0][0])*(q[1]-r[0][1])-(q[0]-r[0][0])*(p[1]-r[0][1])},0)/2;
const feature=(id,properties,geometry)=>({type:'Feature',id,properties,geometry});
const fc=features=>({type:'FeatureCollection',features});
const partitions=new Map();
const input=process.argv[2]||dir+'/national-2024.geojson';
for await(const line of readline.createInterface({input:fs.createReadStream(input),crlfDelay:Infinity})){
 if(!/^\s*\{\s*"type":\s*"Feature"\s*,/.test(line))continue;
 const f=JSON.parse(line.trim().replace(/,$/,'')),pref=f.properties.N03_001;
 if(!partitions.has(pref))partitions.set(pref,fs.openSync(`${dir}/pref-${partitions.size}.jsonl`,'w'));
 fs.writeSync(partitions.get(pref),JSON.stringify(f)+'\n');
}
for(const fd of partitions.values())fs.closeSync(fd);
const municipalities=[],unassigned=[],sourceCounts={};
for(let i=0;i<partitions.size;i++){
 const parts=[];for await(const line of readline.createInterface({input:fs.createReadStream(`${dir}/pref-${i}.jsonl`),crlfDelay:Infinity})){
  const f=JSON.parse(line);round(f.geometry.coordinates);
  // N03 2024 GeoJSON is counterclockwise outside. D3's spherical polygons
  // require clockwise outside; normalize before constructing the common arcs.
  for(const p of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates)for(let j=0;j<p.length;j++)if((signedArea(p[j])>0)===(j===0))p[j].reverse();
  parts.push(f);
 }
 const pref=names.prefectures.find(p=>p.ja===parts[0].properties.N03_001);if(!pref)throw Error('Unknown prefecture');
 const t=topo.topology({raw:fc(parts)}),groups=Map.groupBy(t.objects.raw.geometries,g=>!g.properties.N03_007||/000$/.test(g.properties.N03_007)?'unassigned-'+pref.code:g.properties.N03_007);
 for(const [code,gs] of groups){
  const g=topo.merge(t,gs);g.coordinates=g.coordinates.filter(p=>area(p[0])>1e-12).map(p=>p.filter((r,i)=>!i||area(r)>1e-12));
  const p=gs[0].properties;
  const properties={code,prefecture:pref.code,ja:p.N03_005||p.N03_004,city:p.N03_005?p.N03_004:null};
  const f=feature(code,properties,g);(code.startsWith('unassigned')?unassigned:municipalities).push(f);
 }
 sourceCounts[pref.code]={parts:parts.length,codes:groups.size};console.log('Dissolved',pref.en,parts.length,'parts',groups.size,'municipalities');
}
if(partitions.size!==47)throw Error('National input incomplete');
const sourceCodes=new Set(municipalities.map(f=>f.id));
for(const m of metros)for(const member of m.members)for(const code of member.boundary_codes)if(!sourceCodes.has(code))throw Error('Missing member polygon '+code);
for(const c of names.cities){const actual=municipalities.filter(f=>f.properties.city===c.ja||c.code==='13100'&&/^131\d\d$/.test(f.id)).map(f=>f.id).sort();if(JSON.stringify(actual)!==JSON.stringify([...c.ward_codes].sort()))throw Error('Official ward mismatch '+c.en+': '+actual)}
// All source municipalities participate in the same topology, including
// unassigned land. Aggregate by arc cancellation, never by approximate clipping.
let t=topo.topology({municipalities:fc(municipalities),unassigned:fc(unassigned)});
const leaves=[...t.objects.municipalities.geometries,...t.objects.unassigned.geometries];
const collection=geometries=>({type:'GeometryCollection',geometries});
const merged=(id,properties,gs)=>({id,properties,...topo.mergeArcs(t,gs)});
t.objects.prefectures=collection(names.prefectures.map(p=>merged(p.code,p,leaves.filter(g=>g.properties.prefecture===p.code))));
t.objects.metros=collection(metros.map(m=>merged(m.id,{id:m.id,en:m.en,ja:m.ja},leaves.filter(g=>metroOf.get(g.id)===m.id))));
t.objects.metroParts=collection(names.prefectures.flatMap(p=>metros.flatMap(m=>{const gs=leaves.filter(g=>g.properties.prefecture===p.code&&metroOf.get(g.id)===m.id);return gs.length?[merged(`${p.code}:${m.id}`,{prefecture:p.code,metro_id:m.id},gs)]:[]})));
t.objects.remainders=collection(names.prefectures.flatMap(p=>{
 const gs=leaves.filter(g=>g.properties.prefecture===p.code&&!metroOf.has(g.id));if(!gs.length)return [];
 const ms=metros.filter(m=>t.objects.metroParts.geometries.some(g=>g.properties.prefecture===p.code&&g.properties.metro_id===m.id));
 return [merged('outside-'+p.code,{id:'outside-'+p.code,prefecture:p.code,metro_ids:ms.map(m=>m.id),en:p.en,ja:p.ja},gs)];
}));
t.objects.cities=collection(names.cities.map(c=>merged(c.code,{code:c.code,en:c.en,ja:c.ja},leaves.filter(g=>wardCity.get(g.id)===c.code))));
t.objects.parentCities=collection(lookup.filter(m=>!m.parent_city&&lookup.some(w=>w.parent_city===m.code)).map(m=>merged(m.code,{code:m.code,en:m.en,ja:m.ja,prefecture:m.prefecture},leaves.filter(g=>byCode.get(g.id)?.parent_city===m.code))));
for(const c of names.cities)t.objects['wards-'+c.code]=collection(leaves.filter(g=>wardCity.get(g.id)===c.code).map(g=>({...g,properties:{code:g.id,city_code:c.code,en:byCode.get(g.id).en,ja:byCode.get(g.id).ja}})));
// Save source incidence for independent coverage checks and census resolution.
fs.writeFileSync(`${dir}/source-incidence.json`,JSON.stringify({sourceCounts,municipalities:municipalities.map(f=>({code:f.id,...f.properties,metro_id:metroOf.get(f.id)||null})),unassigned:unassigned.map(f=>f.properties)}));
const detailed=new Set();for(const c of names.cities)for(const g of t.objects['wards-'+c.code].geometries)for(const a of g.arcs.flat(Infinity))detailed.add(a<0?~a:a);
const sourceSigns=new Map([...t.objects.municipalities.geometries,...t.objects.unassigned.geometries].map(g=>{const f=topo.feature(t,g).geometry;return [g.id,(g.type==='Polygon'?[f.coordinates]:f.coordinates).map(p=>p.map(r=>Math.sign(signedArea(r))))]}));
const weighted=topo.presimplify(t),originalWeights=weighted.arcs.map(a=>a.map(p=>p[2]));
const fine=topo.quantile({...weighted,arcs:weighted.arcs.filter((_,i)=>detailed.has(i))},.10),coarse=topo.quantile(weighted,.008);
for(const i of detailed)for(const p of weighted.arcs[i])if(p[2]>=fine)p[2]=Infinity;
t=topo.quantize(topo.simplify(weighted,coarse),1e6);
const refinements=new Map();
for(let pass=0;;pass++){
 // Check every municipal boundary, including the city ward subdivisions.
 const crossings=prefectureCrossings(t,[...t.objects.municipalities.geometries,...t.objects.unassigned.geometries]);
 const flipped=new Set();
 for(const g of [...t.objects.municipalities.geometries,...t.objects.unassigned.geometries]){const f=topo.feature(t,g).geometry,ps=g.type==='Polygon'?[g.arcs]:g.arcs,cs=g.type==='Polygon'?[f.coordinates]:f.coordinates,signs=sourceSigns.get(g.id);for(let i=0;i<ps.length;i++)for(let j=0;j<ps[i].length;j++){const a=signedArea(cs[i][j]);if(Math.abs(a)>1e-12&&Math.sign(a)!==signs[i][j])for(const v of ps[i][j])flipped.add(v<0?~v:v)}}
 if(!crossings.length&&!flipped.size)break;if(pass>=10)throw Error('Nonplanar simplification');
 console.log('Refining crossing arcs',crossings.length);
 if(flipped.size)console.log('Restoring flipped coastal rings',flipped.size);
 for(const i of flipped)for(const p of weighted.arcs[i])p[2]=Infinity;
 for(const i of crossings){const trial=(refinements.get(i)||0)+1;refinements.set(i,trial);const keep=Math.min(1,.02*5**(trial-1));const limit=topo.quantile({arcs:[originalWeights[i].map(z=>[0,0,z])]},keep);weighted.arcs[i].forEach((p,j)=>{if(originalWeights[i][j]>=limit)p[2]=Infinity})}
 t=topo.quantize(topo.simplify(weighted,coarse),1e6);
}
// Remove zero-area quantized rings identically in every object. Never discard
// small real islands from only one layer, which would break coverage equality.
for(const o of Object.values(t.objects))for(const g of o.geometries){
 const ps=g.type==='Polygon'?[g.arcs]:g.arcs,geometry=topo.feature(t,g).geometry,cs=g.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
 g.arcs=ps.map((p,i)=>p.filter((r,j)=>!j||area(cs[i][j])>1e-12).map(r=>r.filter(v=>t.arcs[v<0?~v:v].slice(1).some(p=>p[0]||p[1])))).filter((p,i)=>area(cs[i][0])>1e-12&&p[0]?.length);g.type='MultiPolygon';
}
t=subsetTopology(t,Object.keys(t.objects).map(k=>[k,k]));
const write=(file,x)=>{fs.writeFileSync(file,JSON.stringify(x));console.log(file,fs.statSync(file).size,'bytes')};
// A reviewable common build cache is retained; browser layers remap arcs only.
write('scripts/web-cache/n03-2024-metros.topo.json',t);
write('web/geo/metro-areas.topo.json',subsetTopology(t,['prefectures','metros','metroParts','remainders','cities'].map(k=>[k,k])));
write('scripts/web-cache/prefectures-2024.topo.json',subsetTopology(t,[['areas','prefectures']]));
write('scripts/web-cache/municipalities-2024.topo.json',subsetTopology(t,[['areas','municipalities'],['parents','parentCities'],['unassigned','unassigned']]));
for(const c of names.cities)write('web/geo/'+c.en.toLowerCase()+'-wards-2024.topo.json',subsetTopology(t,[['areas','wards-'+c.code]]));
fs.writeFileSync('scripts/web-cache/metro-build-statistics.json',JSON.stringify({boundary_date:'2024-01-01',sourceCounts,sourceMunicipalityCount:sourceCodes.size,sourceCodes:[...sourceCodes].sort(),unassigned:unassigned.map(f=>f.id),refinedArcs:refinements.size,wardCounts:Object.fromEntries(names.cities.map(c=>[c.en,c.ward_codes.length]))},null,2));
