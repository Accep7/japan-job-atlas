import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {geography,metroNames as names} from './geography-fixture.js';
import {createGeography,locationByCode,placeTitle,areaRows,visibleAreaCounts,wardNotStatedCounts,parseLocation,NORTHERN_ISLANDS,municipalityName} from '../assets/logic.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const compact=createGeography(read('../data/location-index.json'),names,names.remainders||[]);

for(const [city,ward,en,ja,pref] of [
 ['14100','14101','Yokohama','横浜市','Kanagawa'],
 ['14130','14131','Kawasaki','川崎市','Kanagawa'],
 ['27140','27141','Sakai','堺市','Osaka']
])for(const lang of ['en','ja'])test(`Place codes: ${city} city and ward titles in ${lang}`,()=>{
 for(const geo of [geography,compact]){
  const c=placeTitle({view:'city',code:city,name:'ignored'},lang,names,geo);
  assert.equal(c.line1,lang==='en'?en+' City':ja);
  const w=placeTitle({view:'ward',code:ward,name:'ignored'},lang,names,geo);
  const expected=geo.find(g=>g.municipality_code===city).wards.find(w=>w.code===ward);
  assert.equal(w.line1,lang==='en'?expected.en+' Ward':expected.ja);
  assert.equal(w.parentCity,lang==='en'?en+' City':ja);
  assert.equal(w.oneLine,lang==='en'?`${expected.en} Ward, ${en} City`:ja+expected.ja);
  assert.equal(w.line2,lang==='en'?pref+' Prefecture':pref==='Osaka'?'大阪府':'神奈川県');
 }
});

test('Place codes: all 16 core counts and city-only panel notes partition both views and evidence modes',()=>{
 assert.equal(new Set(names.cities.map(c=>c.en)).size,16,'resource catalogue names are unique');
 for(const c of names.cities)assert.equal(new Set(c.ward_codes.map(code=>locationByCode(code,geography).ward)).size,c.ward_codes.length,'ward-name compatibility adapter is unique inside '+c.code);
 const rows=[...names.cities.flatMap(c=>[c.code,...c.ward_codes]),'02406','04324','40605','08546','18210'].map(code=>({location_assumed_code:code,location_actual_code:code}));
 for(const view of ['prefecture','metro_area'])for(const mode of ['assumed','stated'])for(const c of names.cities){
  const cities=new Set([c.code]);cities.wards=new Set();
  const counts=visibleAreaCounts(rows,view,mode,geography,new Set(),cities);
  assert.equal(counts['city:'+c.code],c.ward_codes.length+1);
  assert.equal(areaRows(rows,{view:'city',code:c.code},mode,geography,names).length,c.ward_codes.length+1);
  cities.wards.add(c.code);
  const split=visibleAreaCounts(rows,view,mode,geography,new Set(),cities);
  assert.equal(split['city:'+c.code],undefined);
  const panels=wardNotStatedCounts(rows,mode,geography);
  assert.equal(panels[c.code],1);
  const mapTotal=Object.entries(split).filter(([key])=>!key.startsWith('ward-not-stated:')).reduce((n,[,v])=>n+v,0);
  assert.equal(mapTotal+panels[c.code],rows.filter(p=>view!=='metro_area'||locationByCode(p.location_assumed_code,geography).metro_area).length);
 }
});

test('Place codes: real duplicate Yokohama town and city codes never share a bucket or panel',()=>{
 const rows=['02406','14100','14101'].map(location_code=>({location_code}));
 assert.equal(areaRows(rows,{view:'city',code:'14100'},'assumed',geography,names).length,2);
 assert.equal(areaRows(rows,{view:'municipality',code:'02406'},'assumed',geography,names).length,1);
 assert.equal(areaRows(rows,{view:'prefecture',code:'02'},'assumed',geography,names).length,1);
 const cities=new Set(['14100']);cities.wards=new Set();
 assert.deepEqual(visibleAreaCounts(rows,'prefecture','assumed',geography,new Set(),cities),{Aomori:1,'city:14100':2});
});

test('Registry corrections preserve legacy aliases and agree in full and compact titles',()=>{
 for(const [code,en,kind,legacy] of [['13381','Miyake','village','Miyakejima Miyake'],['13401','Hachijo','town','Hachijojima Hachijo'],['19346','Ichikawamisato','town','Ichikawamisato-'],['01697','Ruyobetsu','village','Ruyabetsu']]){
  const g=locationByCode(code,geography);assert.equal(g.city,en);assert.equal(g.kind,kind);
  assert.equal(parseLocation(legacy,geography).municipality_code,code);
  for(const lang of ['en','ja'])assert.deepEqual(placeTitle({view:'municipality',code},lang,names,geography),placeTitle({view:'municipality',code},lang,names,compact));
 }
});

test('Qualifiers derive exactly the two expected Hokkaido pairs, with qualified upload aliases',()=>{
 const qualified=geography.filter(g=>g.qualifier);
 assert.deepEqual(qualified.map(g=>g.municipality_code),['01361','01403','01514','01696']);
 for(const [code,title,ja,alias] of [
  ['01361','Esashi Town (Hiyama)','江差町','Esashi (Hiyama)'],
  ['01514','Esashi Town (Soya)','枝幸町','Esashi (Soya)'],
  ['01403','Tomari Village (Shiribeshi)','泊村（後志）','Tomari (Shiribeshi)'],
  ['01696','Tomari Village (Kunashiri)','泊村（国後島）','Tomari (Kunashiri)']
 ]){
  const g=locationByCode(code,geography);assert.equal(municipalityName(g,'en',true),title);assert.equal(municipalityName(g,'ja'),ja);
  assert.equal(parseLocation(alias,geography).municipality_code,code);
  assert.equal(parseLocation(title,geography).municipality_code,code);
  assert.equal(parseLocation(ja,geography).municipality_code,code);
  assert.deepEqual(placeTitle({view:'municipality',code},'en',names,geography),placeTitle({view:'municipality',code},'en',names,compact));
 }
 assert.equal(parseLocation('枝幸',geography).municipality_code,'01514');
 for(const value of ['Esashi','Tomari'])assert.equal(parseLocation(value,geography).best_guess,true);
});

test('Northern islands own six separate areas; Nemuro geometry and counts exclude them',()=>{
 const base=read('../geo/metro-areas.topo.json'),sub=read('../geo/hokkaido-subprefectures.topo.json');
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../vendor/topojson-client-3.1.0.min.js',import.meta.url),'utf8'),ctx);
 const north=base.objects.islands.geometries.filter(g=>NORTHERN_ISLANDS.has(g.id));assert.equal(north.length,6);
 const nemuro=sub.objects.areas.geometries.find(g=>g.id==='01-nemuro');
 const arcs=g=>new Set(g.arcs.flat(Infinity).map(a=>a<0?~a:a)),owned=arcs(nemuro);
 for(const g of sub.objects.islands.geometries)assert.ok([...arcs(g)].every(a=>!owned.has(a)));
 const rows=[...NORTHERN_ISLANDS,'01223'].map(location_code=>({location_code}));
 for(const view of ['prefecture','metro_area']){
  const cities=new Set();cities.subprefectures=true;
  const counts=visibleAreaCounts(rows,view,'assumed',geography,new Set(),cities);
  assert.equal(counts['subprefecture:01-nemuro'],1);
  for(const code of NORTHERN_ISLANDS){assert.equal(counts['municipality:'+code],1);assert.equal(locationByCode(code,geography).subprefecture,null)}
  assert.equal(areaRows(rows,{view:'prefecture',code:'01',whole:true},'assumed',geography,names).length,7);
 }
});
