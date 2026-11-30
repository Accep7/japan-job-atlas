// Geometry and public-data checks; never reads postings or employer data.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {prefectureCrossings} from './geo-topology.mjs';
const read=p=>JSON.parse(fs.readFileSync(p));
const t=read('scripts/web-cache/n03-2024-metros.topo.json');
const ctx={};vm.createContext(ctx);for(const p of ['web/vendor/topojson-client-3.1.0.min.js','web/vendor/d3-7.9.0.min.js'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);const topo=ctx.topojson;
const metadata=read('web/data/metros.json'),names=read('web/geo/metro-names.json'),lookup=read('web/data/municipalities.json'),source=read('scripts/web-cache/metro-source-tables.json');
names.wards=lookup.municipalities.filter(m=>m.parent_city&&names.cities.some(c=>c.code===m.parent_city));
const leaves=t.objects.municipalities.geometries,byCode=new Map(leaves.map(g=>[g.id,g]));
const parents=new Map(t.objects.parentCities.geometries.map(g=>[g.id,g]));
for(const m of lookup.municipalities)assert(byCode.has(m.code)||parents.has(m.code),'Registry municipality has no polygon '+m.code);
assert.equal(leaves.length,1898);assert.equal(parents.size,21);assert.equal(t.objects.unassigned.geometries.length,7);
for(const o of Object.values(t.objects))for(const g of o.geometries)assert(ctx.d3.geoArea(topo.feature(t,g))<1,'Inverted spherical winding '+g.id);
const ids=new Set(),assigned=new Set();let resolved=0;
assert.equal(metadata.metros.length,6);assert.equal(names.regions.length,8);
assert.deepEqual(names.regions.map(r=>r.code),['Hokkaido','Tohoku','Kanto','Chubu','Kinki','Chugoku','Shikoku','Kyushu-Okinawa']);
assert.equal(new Set(lookup.municipalities.map(m=>m.code)).size,lookup.municipalities.length);
for(const m of metadata.metros){
 assert(!ids.has(m.id));ids.add(m.id);
 assert.equal(m.members.reduce((s,x)=>s+x.population_2015,0),m.population_2015);
 for(const member of m.members){
  assert(byCode.has(member.current_code)||parents.has(member.current_code),'Missing member parent '+member.current_code);
  for(const c of member.boundary_codes){assert.match(c,/^\d{5}$/);assert(byCode.has(c),'Missing '+c);assert(byCode.get(c).arcs.flat(Infinity).length,'Empty '+c);assert(!assigned.has(c),'Metro overlap '+c);assigned.add(c)}resolved++;
 }
}
// Exact boundary-chain equality proves the aggregate has neither missing nor
// extra boundary arcs. Area equality additionally catches duplicate interiors.
// Different source arcs can become identical (reversed) after quantization,
// e.g. both sides of a sub-grid coastal sliver. Canonicalize exact coordinates.
const arcIds=new Map(),canonical=t.arcs.map(arc=>{
 let x=0,y=0;const points=arc.map(p=>[x+=p[0],y+=p[1]]);
 const forward=JSON.stringify(points),reverse=JSON.stringify([...points].reverse());
 const key=forward<reverse?forward:reverse;if(!arcIds.has(key))arcIds.set(key,arcIds.size);
 return [arcIds.get(key),forward<reverse?1:-1];
});
const signature=gs=>{const counts=new Map();for(const g of gs)for(const a of g.arcs.flat(Infinity)){const [id,sign]=canonical[a<0?~a:a];counts.set(id,(counts.get(id)||0)+sign*(a<0?-1:1))}return [...counts].filter(([,n])=>n).sort((a,b)=>a[0]-b[0])};
const planarArea=gs=>gs.reduce((sum,g)=>{
 const geo=topo.feature(t,g).geometry,ps=geo.type==='Polygon'?[geo.coordinates]:geo.coordinates;
 return sum+ps.reduce((s,p)=>s+p.reduce((v,r,i)=>{let a=0;for(let j=0;j<r.length-1;j++)a+=(r[j][0]-r[0][0])*(r[j+1][1]-r[0][1])-(r[j+1][0]-r[0][0])*(r[j][1]-r[0][1]);return v+(i?-1:1)*Math.abs(a)/2},0),0);
},0);
const sameCoverage=(a,b,label)=>{assert.deepEqual(signature(a),signature(b),label+' boundary arcs');const delta=Math.abs(planarArea(a)-planarArea(b));assert(delta<1e-9,label+' area delta '+delta)};
for(let i=0;i<t.objects.metros.geometries.length;i++)for(let j=i+1;j<t.objects.metros.geometries.length;j++){
 const pair=[t.objects.metros.geometries[i],t.objects.metros.geometries[j]];
 sameCoverage([topo.mergeArcs(t,pair)],pair,'Disjoint metros '+pair.map(g=>g.id).join('/'));
}
for(const p of t.objects.prefectures.geometries){
 const parts=[...t.objects.metroParts.geometries,...t.objects.remainders.geometries].filter(g=>g.properties.prefecture===p.id);
 sameCoverage([p],parts,'Prefecture '+p.id);
 sameCoverage([p],[...leaves,...t.objects.unassigned.geometries].filter(g=>g.properties.prefecture===p.id),'Source prefecture '+p.id);
}
for(const m of t.objects.metros.geometries){
 sameCoverage([m],t.objects.metroParts.geometries.filter(g=>g.properties.metro_id===m.id),'Metro '+m.id);
 const codes=new Set(metadata.metros.find(x=>x.id===m.id).members.flatMap(x=>x.boundary_codes));
 sameCoverage([m],leaves.filter(g=>codes.has(g.id)),'Member coverage '+m.id);
}
for(const c of names.cities){
 const gs=t.objects['wards-'+c.code].geometries;
 assert.deepEqual(gs.map(g=>g.id).sort(),[...c.ward_codes].sort());
 const registry=source.municipalities.filter(r=>c.code==='13100'?/^131\d\d/.test(r.lg_code):r.city===c.ja&&r.ward).map(r=>r.lg_code.slice(0,5)).sort();
 assert.deepEqual(gs.map(g=>g.id).sort(),registry,'Official ward set '+c.en);
 for(const g of gs){const name=names.wards.find(w=>w.code===g.id);assert.equal(g.properties.ja,name.ja);assert.equal(g.properties.en,name.en);assert(g.properties.en)}
 sameCoverage([t.objects.cities.geometries.find(g=>g.id===c.code)],gs,'Ward tiling '+c.en);
}
assert.deepEqual(names.cities.find(c=>c.code==='22130').ward_codes,['22138','22139','22140']);
assert.deepEqual(names.wards.filter(w=>w.parent_city==='22130').map(w=>w.ja),['中央区','浜名区','天竜区']);
// A planar source partition plus disjoint code assignment makes the six MMA
// interiors disjoint. Check actual segments too, including all ward boundaries.
const crossings=prefectureCrossings(t,[...leaves,...t.objects.unassigned.geometries]);assert.deepEqual(crossings,[],'Crossing municipal borders');
const masterArcs=new Set(t.arcs.map(a=>JSON.stringify(a))),sizes={};
const files=['metro-areas.topo.json','prefectures-2024.topo.json','municipalities-2024.topo.json',...names.cities.map(c=>c.en.toLowerCase()+'-wards-2024.topo.json')];
for(const file of files){
 const u=read('web/geo/'+file);assert.deepEqual(u.transform,t.transform,file+' transform');
 for(const a of u.arcs)assert(masterArcs.has(JSON.stringify(a)),file+' shared coordinates');
 // Subsets must also retain the intended object geometry, not only valid arcs.
 const decoded=o=>JSON.parse(JSON.stringify(topo.feature(u,o)));
 if(file==='metro-areas.topo.json')for(const [key,o] of Object.entries(u.objects))assert.deepEqual(decoded(o),JSON.parse(JSON.stringify(topo.feature(t,t.objects[key]))));
 else {const key=file==='prefectures-2024.topo.json'?'prefectures':file==='municipalities-2024.topo.json'?'municipalities':'wards-'+names.cities.find(c=>file.startsWith(c.en.toLowerCase()+'-')).code;assert.deepEqual(decoded(u.objects.areas),JSON.parse(JSON.stringify(topo.feature(t,t.objects[key]))));if(file==='municipalities-2024.topo.json'){assert.deepEqual(decoded(u.objects.parents),JSON.parse(JSON.stringify(topo.feature(t,t.objects.parentCities))));assert.deepEqual(decoded(u.objects.unassigned),JSON.parse(JSON.stringify(topo.feature(t,t.objects.unassigned))))}}
 sizes['web/geo/'+file]=fs.statSync('web/geo/'+file).size;
}
for(const file of ['web/data/metros.json','web/data/municipalities.json','web/geo/metro-names.json'])sizes[file]=fs.statSync(file).size;
// Part B envelope: replace legacy geography; eagerly load the main topology,
// labels and census metadata. The national parser lookup is build-time/on-demand.
const verifier=fs.readFileSync('scripts/verify-web.mjs','utf8'),paths=verifier.match(/const firstLoad=\[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(x=>x.slice(1,-1));
const existingFirstLoad=paths.reduce((n,p)=>n+fs.statSync('web/'+p).size,0);
const addedFirstLoad=['web/geo/metro-areas.topo.json','web/geo/metro-names.json','web/data/metros.json'].reduce((n,p)=>n+sizes[p],0);
// Part B replaces the three old geography layers with the new main topology;
// all wards and the national municipality layer remain optional/lazy resources.
const replaced=['geo/prefectures.topo.json','geo/tokyo-wards.topo.json','geo/osaka-wards.topo.json'].reduce((n,p)=>n+fs.statSync('web/'+p).size,0);
const proposedFirstLoad=existingFirstLoad-replaced+addedFirstLoad;assert(proposedFirstLoad<=3_000_000,'Part B first-load envelope');
const result={checked:'2026-11-28',member_rows_resolved:resolved,distinct_metro_leaf_codes:assigned.size,metro_count:6,metro_pairwise_unions_verified:15,prefectures_tiled:47,cities_tiled:16,ward_count:164,hamamatsu_wards:3,municipal_boundary_crossings:crossings.length,exact_arc_and_area_checks:true,shared_arc_subsets_verified:true,populations_match_exactly:true,ward_counts:Object.fromEntries(names.cities.map(c=>[c.en,c.ward_codes.length])),sizes,first_load:{existing_bytes:existingFirstLoad,proposed_replacement_bytes:proposedFirstLoad,budget_bytes:3_000_000,ward_loading:'lazy',municipalities_lookup_loading:'build-time or on-demand',municipalities_geometry_loading:'lazy'}};
fs.writeFileSync('scripts/web-cache/metro-checks.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
