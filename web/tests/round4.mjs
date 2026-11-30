import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {luminance} from '../assets/map-layout.js';
import {prefectureCrossings} from '../../scripts/geo-topology.mjs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const c={};vm.createContext(c);vm.runInContext(read('../vendor/topojson-client-3.1.0.min.js'),c);
const t=json('../geo/prefectures.topo.json'),gs=t.objects.areas.geometries;
const ids=g=>g.arcs.flat(Infinity).map(v=>v<0?~v:v);
const owners=new Map();for(const g of gs)for(const i of new Set(ids(g))){if(!owners.has(i))owners.set(i,[]);owners.get(i).push(g.id)}
const planarArea=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+(p[0]-r[0][0])*(q[1]-r[0][1])-(q[0]-r[0][0])*(p[1]-r[0][1])},0))/2;
const polygons=g=>g.type==='Polygon'?[g.arcs]:g.arcs;

test('Round 4: all known neighbouring prefectures share arcs, including the three reported borders',()=>{
 for(const [a,b] of [['Tokyo','Kanagawa'],['Tokyo','Saitama'],['Osaka','Hyogo']]){
  const left=new Set(ids(gs.find(g=>g.properties.en===a))),right=new Set(ids(gs.find(g=>g.properties.en===b)));
  assert.ok([...left].some(i=>right.has(i)),`${a}–${b} must use identical arcs`);
 }
 // Check every land-neighbour pair in the former national source, not just
 // three sampled pairs. Offshore prefectures remain intentionally disconnected.
 const old=json('../../scripts/web-cache/prefectures-s0010.json'),oldGs=Object.values(old.objects)[0].geometries;
 const oldNeighbours=c.topojson.neighbors(oldGs),neighbours=c.topojson.neighbors(gs);
 for(let i=0;i<oldGs.length;i++)for(const j of oldNeighbours[i]){
  const a=gs.findIndex(g=>g.properties.ja===oldGs[i].properties.N03_001),b=gs.findIndex(g=>g.properties.ja===oldGs[j].properties.N03_001);
  assert.ok(neighbours[a].includes(b),`${gs[a].properties.en}–${gs[b].properties.en}`);
 }
 // Every shared arc has opposite orientation, so neither side can independently
 // simplify, recede from or overlap the other side of a land boundary.
 const signed=new Map();for(const g of gs)for(const v of g.arcs.flat(Infinity)){const i=v<0?~v:v;if(!signed.has(i))signed.set(i,[]);signed.get(i).push(Math.sign(v+.5))}
 for(const [i,list] of signed)if(owners.get(i).length===2)assert.equal(list.reduce((a,b)=>a+b,0),0,`overlap at arc ${i}`);
});

test('Round 4: national coverage has no inter-prefecture sliver wider than one quantization step',()=>{
 assert.deepEqual(prefectureCrossings(t,gs),[],'simplification must never cross another prefecture boundary');
 const merged=c.topojson.mergeArcs(t,gs);
 for(const poly of merged.arcs)for(const ring of poly.slice(1)){
  const refs=ring.map(v=>v<0?~v:v),prefs=new Set(refs.flatMap(i=>owners.get(i)));
  // A genuine lake/water hole has only one owner. A crack between prefectures
  // would have boundary arcs from multiple owners and survive this dissolve.
  if(prefs.size<=1)continue;
  const f=c.topojson.feature(t,{type:'Polygon',arcs:[ring]}),r=f.geometry.coordinates[0];
  const width=Math.max(...r.map(p=>p[0]))-Math.min(...r.map(p=>p[0])),height=Math.max(...r.map(p=>p[1]))-Math.min(...r.map(p=>p[1]));
  assert.ok(width<=t.transform.scale[0]||height<=t.transform.scale[1],`sliver between ${[...prefs]}`);
 }
});

test('Round 4: Tokyo/Osaka interior rings are real prefectural enclaves, never municipal remnants',()=>{
 for(const name of ['Tokyo','Osaka']){
  const g=gs.find(g=>g.properties.en===name);
  for(const poly of polygons(g))for(const ring of poly.slice(1)){
   const feature=c.topojson.feature(t,{type:'Polygon',arcs:[ring]});
   assert.ok(planarArea(feature.geometry.coordinates[0])>0,'no collapsed stroked holes');
   for(const v of ring)assert.equal(owners.get(v<0?~v:v).length,2,`${name}: hole must be filled by another prefecture`);
  }
 }
 assert.equal(polygons(gs.find(g=>g.properties.en==='Tokyo')).reduce((n,p)=>n+p.length-1,0),1,'retain the small Kanagawa enclave');
 assert.equal(polygons(gs.find(g=>g.properties.en==='Osaka')).reduce((n,p)=>n+p.length-1,0),0);
});

test('Round 4: every ward/prefecture coastline arc is byte-identical in the compact resources',()=>{
 const key=a=>JSON.stringify(a),prefArcs=new Set(t.arcs.map(key));
 for(const city of ['Tokyo','Osaka']){
  const w=json(`../geo/${city.toLowerCase()}-wards.topo.json`),shared=json('../../scripts/web-cache/n03-2021-national.topo.json');
  assert.deepEqual(w.transform,t.transform);
  const source=shared.objects[city].geometries,allRefs=new Set(source.flatMap(ids));
  const pg=shared.objects.prefectures.geometries.find(g=>g.properties.N03_001===(city==='Tokyo'?'東京都':'大阪府'));
  const common=ids(pg).filter(i=>allRefs.has(i));assert.ok(common.length>10);
  for(const i of common){assert.ok(prefArcs.has(key(shared.arcs[i])));assert.ok(w.arcs.some(a=>key(a)===key(shared.arcs[i])))}
 }
});

test('Round 4: opaque header has AA text contrast in both themes',()=>{
 const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
 for(const theme of [{surface:'#ffffff',text:'#243447',muted:'#617185',blue:'#0078d4',selected:'#ffffff'},{surface:'#252423',text:'#e2eaf2',muted:'#a5b4c5',blue:'#55aeef',selected:'#102536'}]){
  for(const ink of [theme.text,theme.muted])assert.ok(contrast(ink,theme.surface)>=4.5,`${ink} on ${theme.surface}`);
  assert.ok(contrast(theme.selected,theme.blue)>=4.5);
 }
 const css=read('../assets/style.css');assert.match(css,/\.map-card\{[^}]*background:var\(--surface\)[^}]*border-radius:10px;box-shadow:var\(--shadow\)/);
 for(const rule of css.matchAll(/[^{}]*\.map-card[^{}]*\{([^}]*)\}/g))assert.doesNotMatch(rule[1],/backdrop-filter|color-mix|opacity:/);
 assert.match(css,/\.header-fold\{[^}]*grid-template-rows:1fr[^}]*200ms/);
 assert.match(css,/\.header-collapsed \.header-fold\{[^}]*grid-template-rows:0fr/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.map-card[^}]*transition:none/);
 assert.match(css,/\.header-collapsed #dataset-title\{[^}]*text-overflow:ellipsis;white-space:nowrap/);
});
