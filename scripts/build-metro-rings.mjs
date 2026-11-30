// Public geography only. Run after build-metro-data and build-metro-geometry.
import fs from 'node:fs';
import vm from 'node:vm';
import {subsetTopology} from './geo-topology.mjs';
import {METRO_FILLS,RING_EXCLUSIONS} from './metro-fills.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x));
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync('web/vendor/topojson-client-3.1.0.min.js','utf8'),ctx);
const topo=ctx.topojson,t=read('scripts/web-cache/n03-2024-metros.topo.json');
const lookup=read('web/data/municipalities.json'),metros=read('web/data/metros.json'),names=read('web/geo/metro-names.json');
const leaves=t.objects.municipalities.geometries,neighbors=topo.neighbors(leaves);
const byCode=new Map(lookup.municipalities.map(m=>[m.code,m])),rings=new Map(),reports=[];
const fills=new Set(METRO_FILLS.map(m=>m.code));
for(const expected of METRO_FILLS){const actual=byCode.get(expected.code);if(!actual||actual.en!==expected.en)throw Error('Fill code/name mismatch: '+JSON.stringify({expected,actual}));if(!leaves.some(g=>g.id===expected.code))throw Error('Missing fill geometry '+expected.code)}
for(const metro of metros.metros){
 const members=new Set(metro.members.flatMap(m=>m.boundary_codes));
 const core=new Set(names.cities.filter(c=>metro.central_cities.some(x=>x.code===c.code)).flatMap(c=>c.ward_codes));
 const indexes=leaves.flatMap((g,i)=>members.has(g.id)?[i]:[]);
 for(const i of indexes)rings.set(leaves[i].id,core.has(leaves[i].id)?0:null);
 for(const ring of [1,2]){
  const next=indexes.filter(i=>rings.get(leaves[i].id)===null&&neighbors[i].some(j=>members.has(leaves[j].id)&&rings.get(leaves[j].id)===ring-1));
  for(const i of next)rings.set(leaves[i].id,ring);
 }
 for(const code of RING_EXCLUSIONS)if(members.has(code))rings.set(code,null);
 for(const member of metro.members)member.ring=core.has(member.boundary_codes[0])?0:rings.get(member.current_code);
 const groups=[0,1,2,null].map(r=>indexes.filter(i=>rings.get(leaves[i].id)===r).map(i=>leaves[i].id).sort());
 reports.push({id:metro.id,en:metro.en,groups});
 console.log(metro.en,...groups.map(g=>g.length));
}
for(const m of lookup.municipalities){m.ring=m.metro_id?(rings.get(m.code)??(names.cities.some(c=>c.code===m.code)?0:null)):null;delete m.fill;if(fills.has(m.code))m.fill=true}
write('web/data/municipalities.json',lookup);write('web/data/metros.json',metros);
const collection=geometries=>({type:'GeometryCollection',geometries});
const ringLeaves=leaves.filter(g=>[1,2].includes(rings.get(g.id))||fills.has(g.id));
const coreCity=new Map(names.cities.flatMap(c=>c.ward_codes.map(code=>[code,c.en])));
const leafIndex=new Map(leaves.map((g,i)=>[g.id,i]));
t.objects.rings=collection(ringLeaves.map(g=>({...g,properties:{code:g.id,en:byCode.get(g.id).en,ja:byCode.get(g.id).ja,prefecture:g.id.slice(0,2),metro_id:byCode.get(g.id).metro_id,ring:rings.get(g.id)??null,...(fills.has(g.id)?{fill:true,...(METRO_FILLS.find(m=>m.code===g.id)?.split_core?{fill_split_core:METRO_FILLS.find(m=>m.code===g.id).split_core}:{}),split_neighbors:neighbors[leafIndex.get(g.id)].map(i=>leaves[i].id).filter(code=>rings.get(code)===1||fills.has(code)).sort()}:{}),core_cities:[...new Set(neighbors[leafIndex.get(g.id)].map(i=>coreCity.get(leaves[i].id)).filter(Boolean))].sort()}})));
for(const setting of [1,2])t.objects['rest'+setting]=collection(metros.metros.flatMap(m=>{
 const members=new Set(m.members.flatMap(x=>x.boundary_codes)),gs=leaves.filter(g=>members.has(g.id)&&!(fills.has(g.id)||([1,2].includes(rings.get(g.id))&&rings.get(g.id)<=setting)));
 return gs.length?[{id:m.id,properties:{id:m.id,en:m.en,ja:m.ja},...topo.mergeArcs(t,gs)}]:[];
}));
const file='web/geo/metro-rings-2024.topo.json';
write(file,subsetTopology(t,['rings','rest1','rest2'].map(k=>[k,k])));
await import('./build-display-slivers.mjs');
// Only the largest projected span is needed before the lazy topology arrives.
// Bounds, names and shared-arc core neighbours stay with the ring geometry.
const manifest=read('web/geo/metro-manifest.json');
const mercatorY=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360));
const spans=t.objects.rings.geometries.map(g=>{const b=bounds(topo.feature(t,g).geometry);return {ring:g.properties.ring,fill:g.properties.fill,span:Math.max((b[1][0]-b[0][0])*Math.PI/180,mercatorY(b[1][1])-mercatorY(b[0][1]))}});
manifest.rings={url:'metro-rings-2024.topo.json',object:'rings',remainders:{1:'rest1',2:'rest2'},loading:'lazy',preload_span:Object.fromEntries([1,2].map(setting=>[setting,Math.max(...spans.filter(m=>m.fill||(m.ring!=null&&m.ring<=setting)).map(m=>m.span))]))};
fs.writeFileSync('web/geo/metro-manifest.json',JSON.stringify(manifest,null,2)+'\n');
function bounds(g){const points=g.coordinates.flat(g.type==='Polygon'?1:2);return [[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1]))],[Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))]]}
let report=fs.readFileSync('scripts/web-cache/METROS-REPORT.md','utf8').split('\n## Part F:')[0];
report+='\n## Part F: municipality rings\n\nReproduce offline: `node scripts/build-metro-rings.mjs`, then `node scripts/build-web-locations.mjs`. Run these after rebuilding Part A data/geometry or regenerating its manifest/report. Membership uses the same-metro shared-arc neighbors of the common N03 2024 topology, with simultaneous breadth-first steps; point contacts and water-separated coastlines cannot create an edge. Core counts are boundary leaves (wards), not parent cities.\n\n| Metro | Core | Ring 1 | Ring 2 | Rest |\n|---|---:|---:|---:|---:|\n';
for(const r of reports)report+=`| ${r.en} | ${r.groups.map(g=>g.length).join(' | ')} |\n`;
report+=`\nLazy ring topology: **${fs.statSync(file).size.toLocaleString('en-US')} bytes**. Objects: rings (both rings), rest1 and rest2 (metro unions minus the enabled rings, including the core). All coordinates/quantization/arcs are copied from the common master; no clipping, resimplification or new coastline. Runtime unions add not-yet-split municipalities back to the selected remainder. In Prefecture view, shared-boundary subtraction clips only the split land from its prefecture. Shared-arc core-neighbour links live in the lazy topology. Each ring fill splits at the earlier of its own size threshold and its earliest bordering core ward threshold; tiny labels wait for their own size threshold. The manifest carries only two maximum Mercator spans for one-step-early loading, and ward preloads start ring loading concurrently. Saitama shares the Tokyo ward threshold so Warabi joins the continuous belt by k=25. Default SPLIT_RINGS=1; 0 and 2 need only the config change. No ring ghosts or drill buttons.\n`;
const firstLoad=Object.keys(read('web/tests/verification.json').resources).reduce((n,p)=>n+fs.statSync('web/'+p).size,0);
if(firstLoad>3_000_000)throw Error('First-load budget exceeded: '+firstLoad);
if(firstLoad>2_850_000)console.warn('First load above 2.85 MB: '+firstLoad);
report+=`\nCurrent uncompressed first load: **${firstLoad.toLocaleString('en-US')} bytes**, below 3,000,000 bytes (warning above 2,850,000). Lazy rings are excluded from that load. These are public geometry/lookup artifacts only; no posting inputs are read.\n`;
for(const r of reports){report+=`\n### ${r.en}\n`;for(const [i,label] of ['Core','Ring 1','Ring 2','Rest'].entries())report+=`\n**${label} (${r.groups[i].length}):** ${r.groups[i].map(code=>`${code} ${byCode.get(code).en}`).join('; ')}.\n`}
fs.writeFileSync('scripts/web-cache/METROS-REPORT.md',report);
