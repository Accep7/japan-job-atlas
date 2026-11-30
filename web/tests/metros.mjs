import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {geography,metroNames as names} from './geography-fixture.js';
import {locate,groupCounts,cityNotStated,parseLocation,validateUpload,areaRows} from '../assets/logic.js';
import {PAN_BORDER,ADAPTIVE_PAN_LIMIT} from '../assets/config.js';
import {panBorder,insideRings,sampleBorder} from '../assets/map-layout.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const context=vm.createContext({});for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js','papaparse-5.5.3.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+file,import.meta.url),'utf8'),context);
const {d3,topojson,Papa}=context,topo=read('../geo/metro-areas.topo.json');
test('six metro counts use municipality membership and leave partial-prefecture unknowns unplaced',()=>{
 const fixture=[['Hachioji','Tokyo'],['Kanagawa','Kanagawa'],[null,'Osaka'],['Asahikawa','Hokkaido'],['Tosu','Saga'],['Nagoya','Aichi'],['Shizuoka','Shizuoka'],['Sapporo','Hokkaido']].map(([city,prefecture])=>({location_assumed_city:city,prefecture}));
 const counts=groupCounts(fixture,'metro_area','assumed',geography);
 assert.deepEqual(counts,{'Greater Tokyo':1,Keihanshin:1,'Hokkaido':1,'Fukuoka–Kitakyushu':1,'Chūkyō (Nagoya)':1,'Shizuoka–Hamamatsu':1,Sapporo:1});
 assert.deepEqual(cityNotStated(fixture,'assumed',geography),{Kanagawa:1});
 assert.equal(Object.values(counts).reduce((a,n)=>a+n,0)+1,fixture.length);
 assert.equal(groupCounts(fixture,'prefecture','assumed',geography).Kanagawa,1);
 assert.equal(locate({location_assumed_city:'Tokyo'},'assumed',geography).municipality_code,'13100');
 assert.equal(locate({location_assumed_city:'Atlantis',prefecture:'Tokyo'},'assumed',geography),null);
});
test('all 16 city ward codes resolve; Japanese, suffix forms and imports share the resolver',()=>{
 for(const city of names.cities){const ward=names[city.en][0];for(const value of [ward.en,ward.ja,ward.code])assert.equal(locate({location_assumed_city:city.en,location_assumed_ward:value},'assumed',geography).ward_code,ward.code)}
 assert.equal(parseLocation('神奈川県横浜市西区',geography).ward_code,'14103');
 assert.equal(parseLocation('Minato-ku, Tokyo',geography).ward_code,'13103');
 assert.equal(parseLocation('東京都八王子市',geography).municipality_code,'13201');
 assert.equal(parseLocation('Tokyo / Osaka',geography).city,'Tokyo');
 assert.equal(parseLocation('Yokohama',geography).municipality_code,'14100');
 assert.equal(parseLocation('Kawasaki',geography).municipality_code,'14130');
 const schema={...read('../data/schema.json'),geography};
 const result=validateUpload('key,location\na,愛知県名古屋市中区\nb,北海道札幌市北区','posting_key,kind,skill',schema,names,Papa);
 assert.deepEqual(result.errors,[]);assert.equal(result.postings[0].location_assumed_city,'Nagoya');assert.equal(result.postings[1].location_assumed_ward,'Kita');
 const prefOnly=validateUpload('key,prefecture\na,Tokyo','posting_key,kind,skill',schema,names,Papa);
 assert.deepEqual(prefOnly.errors,[]);assert.equal(locate(prefOnly.postings[0],'assumed',geography).municipality_code,null);assert.deepEqual(cityNotStated(prefOnly.postings,'assumed',geography),{Tokyo:1});
 const rawPref=validateUpload('key,location\na,東京都','posting_key,kind,skill',schema,names,Papa);
 assert.deepEqual(rawPref.errors,[]);assert.equal(locate(rawPref.postings[0],'stated',geography).municipality_code,null);
 assert.equal(areaRows([{prefecture:'Kanagawa',location_assumed_city:'Yokohama'}],{view:'elsewhere',city:'Yokohama',code:'14100'},'assumed',geography,names).length,1);
});
test('2024 metro/remainder tiling has the same directed national boundary and area as prefectures',()=>{
 const pieces=[...topo.objects.metros.geometries,...topo.objects.remainders.geometries];
 assert.equal(topo.objects.metros.geometries.length,6);assert.equal(topo.objects.remainders.geometries.length,46);
 // Canonicalise coordinate-identical arcs, including reversed sub-grid slivers.
 const boundary=gs=>{const out=new Map();for(const g of gs)for(const ref of g.arcs.flat(Infinity)){const points=topojson.feature(topo,{type:'LineString',arcs:[ref]}).geometry.coordinates,a=JSON.stringify(points),b=JSON.stringify([...points].reverse()),key=a<b?a:b;out.set(key,(out.get(key)||0)+(a<b?1:-1))}return [...out].filter(([,n])=>n).sort(([a],[b])=>a.localeCompare(b))};
 assert.deepEqual(boundary(pieces),boundary(topo.objects.prefectures.geometries));
 const area=gs=>gs.reduce((sum,g)=>sum+d3.geoArea(topojson.feature(topo,g)),0);
 assert.ok(Math.abs(area(pieces)-area(topo.objects.prefectures.geometries))<1e-10);
 for(const city of names.cities){const wards=read(`../geo/${city.en.toLowerCase()}-wards-2024.topo.json`);assert.deepEqual(wards.transform,topo.transform);assert.equal(wards.objects.areas.geometries.length,city.ward_codes.length)}
 assert.equal(names.Hamamatsu.length,3);
});
test('unchanged round-7d pan border contains the four main islands in the 2024 geometry',()=>{
 assert.equal(ADAPTIVE_PAN_LIMIT,false);
 const projection=d3.geoMercator(),border=sampleBorder(panBorder(PAN_BORDER,projection),4000);
 const national=topojson.merge(topo,topo.objects.prefectures.geometries),polygons=national.coordinates.map(coordinates=>({type:'Polygon',coordinates})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a));
 for(const polygon of polygons.slice(0,4))for(const p of polygon.coordinates[0])assert.ok(insideRings(projection(p),[border]),p.join(','));
});
