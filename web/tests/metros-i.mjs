import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {METRO_FILLS} from '../../scripts/metro-fills.mjs';
import {geography,metroNames} from './geography-fixture.js';
import {quickAreaNames,displayCityName,cityHasPrefectureName,fillSplitThresholds,visibleAreaCounts} from '../assets/logic.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const lookup=read('../data/municipalities.json'),compact=read('../data/location-index.json'),rings=read('../geo/metro-rings-2024.topo.json');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../vendor/topojson-client-3.1.0.min.js',import.meta.url),'utf8'),ctx);
const topo=ctx.topojson;

test('Part I: all 48 fills resolve by code/name with population, unchanged rings and exact shared-arc neighbours',()=>{
 assert.equal(METRO_FILLS.length,48);assert.equal(new Set(METRO_FILLS.map(m=>m.code)).size,48);
 const national=read('../geo/municipalities-2024.topo.json'),gs=national.objects.areas.geometries,adj=topo.neighbors(gs),index=new Map(gs.map((g,i)=>[g.id,i]));
 assert.deepEqual(lookup.municipalities.filter(m=>m.fill).map(m=>m.code).sort(),METRO_FILLS.map(m=>m.code).sort());
 for(const expected of METRO_FILLS){
  const m=lookup.municipalities.find(m=>m.code===expected.code),g=rings.objects.rings.geometries.find(g=>g.id===m.code);
  assert.equal(m.en,expected.en);assert.ok(m.fill&&m.population_2020>0);assert.equal(compact.municipalities.find(r=>r[0]===m.code)[6],true);
  assert.equal(geography.find(g=>g.municipality_code===m.code).fill,true);
  assert.deepEqual(topo.feature(rings,g).geometry,topo.feature(national,gs[index.get(m.code)]).geometry);
  const neighbors=adj[index.get(m.code)].map(i=>gs[i].id).filter(code=>{const n=lookup.municipalities.find(m=>m.code===code);return n.ring===1||n.fill}).sort();
  assert.deepEqual(g.properties.split_neighbors,Array.from(neighbors));
 }
 for(const code of ['22429','22223'])assert.equal(lookup.municipalities.find(m=>m.code===code).metro_id,null);
 for(const code of ['26343','26214','26366','26365','26364','26367'])assert.equal(lookup.municipalities.find(m=>m.code===code).ring,null);
});

test('Part I: fill propagation uses earliest source transitively and keeps earlier own thresholds',()=>{
 const items=[{code:'a',fill:true,split_neighbors:['b']},{code:'b',fill:true,split_neighbors:['a','c','core']},{code:'c',fill:true,split_neighbors:['b']},{code:'ordinary',split_neighbors:['c']}];
 const thresholds=fillSplitThresholds(items,new Map([['a',40],['b',35],['core',25],['c',18],['ordinary',50]]));
 assert.equal(thresholds.get('a'),18);assert.equal(thresholds.get('b'),18);assert.equal(thresholds.get('c'),18);assert.equal(thresholds.get('ordinary'),50);
});

test('Part I: quick jumps use summed 2020 populations, independent of postings',()=>{
 assert.deepEqual(quickAreaNames('prefecture',geography,metroNames),['Tokyo','Kanagawa','Saitama','Chiba','Osaka','Hyogo','Kyoto','Aichi','Shizuoka','Fukuoka','Hokkaido']);
 assert.deepEqual(quickAreaNames('region',geography,metroNames),['Kanto','Kinki','Chubu','Kyushu-Okinawa','Tohoku','Chugoku','Hokkaido','Shikoku']);
 assert.deepEqual(quickAreaNames('metro_area',geography,metroNames),metroNames.metros.map(m=>m.en));
 const changed=geography.map(g=>({...g,population_2020:g.prefecture==='Hokkaido'?1e9:g.population_2020}));
 assert.equal(quickAreaNames('prefecture',changed,metroNames)[0],'Hokkaido');
 assert.equal(quickAreaNames('metro_area',changed,metroNames)[0],'Sapporo');
});

test('Part I: city disambiguation is derived from prefecture names; Japanese Tokyo is explicit',()=>{
 assert.deepEqual(metroNames.cities.filter(c=>cityHasPrefectureName(c.en,metroNames)).map(c=>c.en).sort(),['Tokyo','Osaka','Kyoto','Chiba','Saitama','Shizuoka','Fukuoka'].sort());
 for(const city of ['Tokyo','Osaka'])assert.equal(displayCityName(city,'en',metroNames),city+' City');
 assert.equal(displayCityName('Nagoya','en',metroNames),'Nagoya');
 assert.equal(displayCityName('Tokyo','ja',metroNames),'東京23区');assert.equal(displayCityName('Osaka','ja',metroNames),'大阪市');
});

test('Part I: outside-metro fills count in the prefecture remainder until they split',()=>{
 const rows=['22429','22223'].map(location_code=>({location_code}));
 const pref=geography.find(g=>g.municipality_code==='22429').metro_area;
 assert.ok(pref.includes('Shizuoka')&&!metroNames.metros.some(m=>m.en===pref));
 for(const view of ['metro_area','prefecture'])for(const split of [new Set(),new Set(['22429']),new Set(['22429','22223'])]){
  const counts=visibleAreaCounts(rows,view,'assumed',geography,split);assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),2);
  assert.equal(counts[view==='metro_area'?pref:'Shizuoka']||0,2-split.size);
  for(const code of split)assert.equal(counts['municipality:'+code],1);
 }
});

test('Part I follow-up: split cities own only unassigned-ward postings, preserving prefecture-only locations',()=>{
 const rows=['27100','27102','27000','27207','13100','13101','13000'].map(location_code=>({location_code}));
 for(const view of ['prefecture','metro_area']){
  const before=visibleAreaCounts(rows,view,'assumed',geography);
  const total=view==='prefecture'?7:6; // Tokyo-prefecture-only has no metro.
  assert.equal(Object.values(before).reduce((sum,n)=>sum+n,0),total);
  const after=visibleAreaCounts(rows,view,'assumed',geography,new Set(),new Set(['27100','13100']));
  assert.equal(after['ward-not-stated:27100'],1);assert.equal(after['ward:27102'],1);
  assert.equal(after['ward-not-stated:13100'],1);assert.equal(after['ward:13101'],1);
  assert.equal(after[view==='prefecture'?'Osaka':'Keihanshin'],2);
  assert.equal(Object.values(after).reduce((sum,n)=>sum+n,0),total);
 }
});
