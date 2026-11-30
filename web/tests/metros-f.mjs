import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {geography} from './geography-fixture.js';
import {createGeography,visibleAreaCounts,locate,areaRows} from '../assets/logic.js';
import {RING_EXCLUSIONS} from '../../scripts/metro-fills.mjs';
import {SPLIT_RINGS} from '../assets/config.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const lookup=read('../data/municipalities.json'),metros=read('../data/metros.json').metros,rings=read('../geo/metro-rings-2024.topo.json'),base=read('../geo/metro-areas.topo.json');
const ctx=vm.createContext({});for(const file of ['topojson-client-3.1.0.min.js','d3-7.9.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+file,import.meta.url),'utf8'),ctx);
const {topojson,d3}=ctx;

test('Part G: lazy core-neighbour links match national shared arcs; the manifest keeps only preload spans',()=>{
 const names=read('../geo/metro-names.json'),national=read('../geo/municipalities-2024.topo.json'),gs=national.objects.areas.geometries;
 const neighbors=topojson.neighbors(gs),index=new Map(gs.map((g,i)=>[g.id,i]));
 const core=new Map(names.cities.flatMap(c=>c.ward_codes.map(code=>[code,c.en])));
 for(const g of rings.objects.rings.geometries){
  const expected=[...new Set(neighbors[index.get(g.id)].map(i=>core.get(gs[i].id)).filter(Boolean))].sort();
  assert.deepEqual(g.properties.core_cities,expected,g.id);
 }
 const entry=read('../geo/metro-manifest.json').rings;
 assert.equal(entry.municipalities,undefined);
 assert.ok(entry.preload_span[2]>=entry.preload_span[1]&&entry.preload_span[1]>0);
});

test('Part F: shared-arc BFS reproduces all ring counts and known members in both lookup formats',()=>{
 assert.equal(SPLIT_RINGS,1);
 const national=read('../geo/municipalities-2024.topo.json'),gs=national.objects.areas.geometries,neighbors=topojson.neighbors(gs),byCode=new Map(lookup.municipalities.map(m=>[m.code,m]));
 const expected=[[67,47,57,83],[51,35,42,54],[16,16,15,53],[14,20,21,21],[6,10,5,0],[10,7,4,2]];
 metros.forEach((metro,i)=>{
  const members=new Set(metro.members.flatMap(m=>m.boundary_codes)),computed=new Map(gs.filter(g=>members.has(g.id)).map(g=>[g.id,byCode.get(g.id).parent_city?0:null]));
  for(const ring of [1,2]){const next=gs.flatMap((g,j)=>computed.has(g.id)&&computed.get(g.id)===null&&neighbors[j].some(k=>computed.has(gs[k].id)&&computed.get(gs[k].id)===ring-1)?[g.id]:[]);next.forEach(code=>computed.set(code,ring))}
  for(const code of RING_EXCLUSIONS)if(computed.has(code))computed.set(code,null);
  for(const [code,ring] of computed)assert.equal(byCode.get(code).ring,ring,code);
  assert.deepEqual([0,1,2,null].map(r=>[...computed.values()].filter(v=>v===r).length),expected[i]);
  for(const m of metro.members)assert.equal(m.ring,byCode.get(m.current_code).ring);
 });
 for(const code of ['13209','13201','11203','12203','23206','01217'])assert.equal(byCode.get(code).ring,1,code);
 for(const code of ['11208','25206','21204','40205','22213','01210'])assert.equal(byCode.get(code).ring,2,code);
 const compact=read('../data/location-index.json');
 for(const row of compact.municipalities)assert.equal(row[5],byCode.get(row[0]).ring);
 for(const row of compact.wards)assert.equal(row[4],byCode.get(row[0]).ring);
 const names=read('../geo/metro-names.json'),geog=createGeography(compact,names,base.objects.remainders.geometries.map(g=>g.properties));
 assert.equal(geog.find(g=>g.municipality_code==='13209').ring,1);
});

// Compare directed coordinate chains as well as area: boundary equality alone
// could hide overlapping opposite-wound geometry. No approximate raster test.
function boundary(t,gs){const result=new Map();for(const g of gs)for(const ref of g.arcs.flat(Infinity)){
 const points=topojson.feature(t,{type:'LineString',arcs:[ref]}).geometry.coordinates,a=JSON.stringify(points),b=JSON.stringify([...points].reverse()),key=a<b?a:b;result.set(key,(result.get(key)||0)+(a<b?1:-1));
}return [...result].filter(([,n])=>n).sort(([a],[b])=>a.localeCompare(b))}
test('Part F: both prepared partitions and intermediate readability states tile every metro exactly',()=>{
 assert.deepEqual(rings.transform,base.transform);
 const national=read('../geo/municipalities-2024.topo.json');
 for(const g of rings.objects.rings.geometries){const original=national.objects.areas.geometries.find(m=>m.id===g.id);assert.deepEqual(topojson.feature(rings,g).geometry,topojson.feature(national,original).geometry,g.id)}
 const area=(t,gs)=>gs.reduce((sum,g)=>sum+d3.geoArea(topojson.feature(t,g)),0);
 for(const setting of [1,2])for(const metro of metros){
  const original=base.objects.metros.geometries.find(g=>g.id===metro.id),rest=rings.objects['rest'+setting].geometries.find(g=>g.id===metro.id),leaves=rings.objects.rings.geometries.filter(g=>g.properties.metro_id===metro.id&&(g.properties.fill||(g.properties.ring!=null&&g.properties.ring<=setting)));
  for(const fraction of [0,.5,1]){
   const split=leaves.slice(0,Math.floor(leaves.length*fraction)),unsplit=leaves.slice(split.length),remainder=topojson.mergeArcs(rings,[rest,...unsplit]),pieces=[remainder,...split];
   assert.deepEqual(boundary(rings,pieces),boundary(base,[original]),metro.id+'/'+setting+'/'+fraction);
   assert.ok(Math.abs(area(rings,pieces)-area(base,[original]))<1e-10);
  }
 }
});

test('Part F: location-code counts partition once at several thresholds, settings and views',()=>{
 const rows=lookup.municipalities.filter(m=>m.metro_id&&m.kind!=='special-ward-aggregate'&&!metros.some(mt=>mt.central_cities.some(c=>c.code===m.code))).map(m=>({location_code:m.code}));
 const members=lookup.municipalities.filter(m=>[1,2].includes(m.ring));
 for(const setting of [0,1,2])for(const fraction of [0,.25,.7,1])for(const view of ['prefecture','metro_area','region']){
  const split=new Set(members.filter(m=>m.ring<=setting).filter((_,i)=>i<members.length*fraction).map(m=>m.code)),cities=new Set(fraction>.5?['13100','23100','01100']:[]);
  const counts=visibleAreaCounts(rows,view,'assumed',geography,split,cities);
  assert.equal(Object.values(counts).reduce((a,n)=>a+n,0),rows.length);
  if(view==='region')assert.ok(!Object.keys(counts).some(k=>/^(ward|municipality):/.test(k)));
 }
 const row={location_code:'13209',location_assumed_city:'Osaka'},split=new Set(['13209']);
 assert.equal(locate(row,'assumed',geography).municipality_code,'13209');
 assert.equal(visibleAreaCounts([row],'metro_area','assumed',geography,split)['municipality:13209'],1);
 assert.equal(areaRows([row],{view:'municipality',code:'13209'},'assumed',geography).length,1);
});
