import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {geography,metroNames as names} from './geography-fixture.js';
import {visibleAreaCounts,areaRows,postingMeta,locate,TOKYO_ISLANDS} from '../assets/logic.js';
import {animateCamera,PALETTES} from '../assets/map-layout.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const ctx=vm.createContext({});for(const p of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+p,import.meta.url),'utf8'),ctx);
const {d3,topojson}=ctx;
test('Part K: all 16 intermediate city stages own wards together; ward stage and whole panels partition both views',()=>{
 const rows=names.cities.flatMap(c=>[c.code,...c.ward_codes,c.code.slice(0,2)+'000']).map(location_code=>({location_code}));
 for(const view of ['prefecture','metro_area'])for(const core of names.cities){
  const cities=new Set([core.code]);cities.wards=new Set();
  const stage=visibleAreaCounts(rows,view,'assumed',geography,new Set(),cities);
  assert.equal(stage['city:'+core.code],core.ward_codes.length+1);
  assert.equal(Object.values(stage).reduce((a,b)=>a+b,0),rows.filter(p=>view!=='metro_area'||locate(p,'assumed',geography).metro_area).length);
  cities.wards.add(core.code);const wards=visibleAreaCounts(rows,view,'assumed',geography,new Set(),cities);
  assert.equal(wards['city:'+core.code],undefined);assert.equal(wards['ward-not-stated:'+core.code],1);for(const code of core.ward_codes)assert.equal(wards['ward:'+code],1);
  assert.equal(areaRows(rows,{view:'city',name:core.en,code:core.code,whole:true},'assumed',geography,names).length,core.ward_codes.length+1);
  const pref=geography.find(g=>g.municipality_code===core.code).prefecture;
  const whole=areaRows(rows,{view:'prefecture',name:pref,code:core.code.slice(0,2),whole:true},'assumed',geography,names);
  assert.equal(whole.length,rows.filter(p=>locate(p,'assumed',geography).prefecture===pref).length);
 }
});
test('Part K: Tokyo islands always own their postings in both views and regions stay pure',()=>{
 const rows=['13101','13000',...TOKYO_ISLANDS].map(location_code=>({location_code}));
 for(const view of ['prefecture','metro_area']){const counts=visibleAreaCounts(rows,view,'assumed',geography);assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),view==='metro_area'?10:11);assert.equal(counts['municipality:13401'],1);assert.equal(areaRows(rows,{view:'prefecture',name:'Tokyo',code:'13',whole:true},'assumed',geography,names).length,11)}
 assert.deepEqual(visibleAreaCounts(rows,'region','assumed',geography),{Kanto:11});
});
test('Part K: 14 shared-arc subprefectures plus six island areas tile Hokkaido exactly; municipality membership survives compact lookup',()=>{
 const sub=read('../geo/hokkaido-subprefectures.topo.json'),base=read('../geo/metro-areas.topo.json');
 const boundary=(t,gs)=>{const out=new Map();for(const g of gs)for(const a of g.arcs.flat(Infinity)){const r=topojson.feature(t,{type:'LineString',arcs:[a]}).geometry.coordinates,x=JSON.stringify(r),y=JSON.stringify([...r].reverse()),key=x<y?x:y;out.set(key,(out.get(key)||0)+(x<y?1:-1))}return [...out].filter(([,n])=>n).sort(([a],[b])=>a.localeCompare(b))};
 const h=base.objects.prefectures.geometries.find(g=>g.id==='01');assert.equal(sub.objects.areas.geometries.length,14);assert.deepEqual(sub.transform,base.transform);assert.deepEqual(boundary(sub,[...sub.objects.areas.geometries,...sub.objects.islands.geometries]),boundary(base,[h]));
 const area=[...sub.objects.areas.geometries,...sub.objects.islands.geometries].reduce((n,g)=>n+d3.geoArea(topojson.feature(sub,g)),0);assert.ok(Math.abs(area-d3.geoArea(topojson.feature(base,h)))<1e-10);
 for(const [city,en] of [['Asahikawa','Kamikawa'],['Hakodate','Oshima'],['Obihiro','Tokachi']])assert.equal(geography.find(g=>g.city===city).subprefecture.en,en);
});
test('Part K: Sapporo never counts twice with subprefectures; prefecture-only evidence retains its parent',()=>{
 const rows=geography.filter(g=>g.prefecture==='Hokkaido').flatMap(g=>[g.location_code,...(g.wards||[]).map(w=>w.code)]).map(location_code=>({location_code}));
 for(const view of ['prefecture','metro_area'])for(const wardSplit of [false,true]){
  const cities=new Set(['01100']);cities.wards=new Set(wardSplit?['01100']:[]);cities.subprefectures=true;
  const counts=visibleAreaCounts(rows,view,'assumed',geography,new Set(['01217']),cities);assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),rows.length-(view==='metro_area'?1:0));
  assert.equal(counts.Hokkaido,view==='metro_area'?undefined:1);assert.equal(counts['subprefecture:01-kamikawa'],23);
  if(view==='metro_area')assert.equal(counts['subprefecture:01-ishikari']||0,0);
 }
});
test('Part K: explicit posting placeholders use shared normalization in EN and JA',()=>{
 for(const value of [null,'',' Unknown ','Undisclosed','Not stated','n/a']){
  assert.equal(postingMeta({company_clean:value,salary_band:value},'en'),'Employer not disclosed · Salary not stated');
  assert.equal(postingMeta({company_clean:value,salary_band:value},'ja'),'企業名非公開 · 給与記載なし');
 }
 assert.equal(postingMeta({company_clean:'Smart Partners',salary_band:'8-10'},'en'),'Smart Partners · 8-10 M JPY/year');
});
test('Part K: timer camera animates scale and translation without animation frames',()=>{
 let time=0,next,stopped=false;const values=[];
 const stop=animateCamera({k:40,x:10,y:20},{k:5,x:100,y:200},v=>values.push(v),{duration:100,now:()=>time,schedule:f=>(next=f,1),cancel:()=>{stopped=true}});
 time=50;next();assert.ok(values[0].k>5&&values[0].k<40);time=100;next();assert.ok(Math.abs(values.at(-1).k-5)<1e-10);assert.equal(values.at(-1).x,100);stop();assert.ok(stopped);
});
test('Part K: lake dataset keeps every required family plus the chosen threshold, with fit lakes separate',()=>{
 const t=read('../geo/lakes.topo.json'),fit=read('../geo/lakes-fit.topo.json'),fsLake=topojson.feature(t,t.objects.lakes).features;
 assert.equal(fsLake.length,56);assert.equal(fit.objects.lakes.geometries.length,2);
 for(const name of ['琵琶湖','浜名湖','霞ヶ浦','十和田湖','本栖湖','精進湖','山中湖','西湖','河口湖'])assert.ok(fsLake.some(f=>f.properties.name.startsWith(name)));
 assert.ok(fsLake.some(f=>f.properties.name==='琵琶湖'&&d3.geoContains(f,[136.1,35.25])));
 for(const theme of ['light','dark'])assert.ok(PALETTES[theme].background);
});
