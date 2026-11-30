import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {geography,metroNames as names} from './geography-fixture.js';
import {parseLocation,resolvePostingLocations,validateUpload,locate,groupCounts,createGeography} from '../assets/logic.js';
import {labelAnchor,insideRings,placeLabels,areaNameOpacity} from '../assets/map-layout.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const context=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../vendor/papaparse-5.5.3.min.js',import.meta.url),'utf8'),context);
const schema={...read('../data/schema.json'),geography},skills='posting_key,kind,skill';

test('Part D: shared upload resolver narrows by embedded prefecture, row prefecture, counterpart, then size',()=>{
 const fixtures=[
  [{location_actual_city:'Yamagata',location_assumed_city:'Yamagata',prefecture:'Yamagata'},'06201',false],
  [{location_actual_city:'Yamagata-shi',prefecture:'Yamagata'},'06201',false],
  [{location:'山形県山形市'},'06201',false],
  [{location:'Yamagata'},'06201',true],
  [{location:'Fuchu'},'13206',true],
  [{location:'Fuchu',prefecture:'Hiroshima'},'34208',true],
  [{location:'Fuchu, Tokyo'},'13206',false],
  [{location:'Tokyo, Fuchu'},'13206',false],
  [{location:'Yamagata-shi, Yamagata'},'06201',false],
  [{location:'府中市, Hiroshima'},'34208',false],
  [{location:'府中市, 東京都',prefecture:'Hiroshima'},'13206',false],
  [{location_assumed_city:'Fuchu',location_actual_city:'Hiroshima'},'34208',true],
  [{location:'Chuo-ku',location_assumed_city:'Sapporo'},'01101',false],
  [{location:'Chuo-ku, Sapporo'},'01101',false],
  [{location:'札幌市中央区'},'01101',false],
  [{location_assumed_city:'Sapporo',location_assumed_ward:'Chuo-ku'},'01101',false],
  [{location:'東京都港区'},'13103',false],
  [{location:'Minato-ku, Tokyo'},'13103',false],
  [{prefecture:'Yamagata'},'06000',false],
  [{location_code:'01101',location:'Atlantis',prefecture:'Unknown'},'01101',false],
  [{location_code:'04101',location:'Atlantis'},'04101',false]
 ];
 for(const [row,code,guess] of fixtures){
  const result=validateUpload(context.Papa.unparse([{key:'example',...row}]),skills,schema,names,context.Papa);
  assert.deepEqual(result.errors,[],JSON.stringify(row));assert.equal(result.postings[0].location_code,code,JSON.stringify(row));assert.equal(result.bestGuessMatches,Number(guess),JSON.stringify(row));
  assert.equal(resolvePostingLocations(row,geography).posting.location_code,code,'build/import entry point');
  assert.equal(locate(result.postings[0],'assumed',geography).location_code,code,'counts use stored precision');
 }
 assert.equal(parseLocation('山形県山形市',geography).location_code,'06201');
 assert.equal(parseLocation('Yamagata, Gifu',geography).prefecture,'Gifu');
 const evidence=resolvePostingLocations({location_actual_city:'Tokyo',location_actual_ward:'Chiyoda',location_assumed_city:'Tokyo',prefecture:'Tokyo'},geography).posting;
 assert.equal(evidence.location_actual_code,'13101');assert.equal(evidence.location_assumed_code,'13100');assert.equal(evidence.location_code,'13101');
});

test('Part D: unresolved ward names load with warnings; invalid codes and fabricated cities remain errors',()=>{
 for(const row of [{location:'Chuo-ku'},{location:'Kita-ku',prefecture:'Osaka'},{location:'Chuo-ku',prefecture:'Yamagata'}]){
  const result=validateUpload(context.Papa.unparse([{key:'example',...row}]),skills,schema,names,context.Papa);
  assert.deepEqual(result.errors,[]);assert.equal(result.warnings.length,1);assert.equal(result.postings.length,1);
  assert.equal(result.postings[0].location_code,row.prefecture==='Osaka'?'27000':row.prefecture==='Yamagata'?'06000':null);
 }
 for(const row of [{location_code:'99999'},{location:'Atlantis',prefecture:'Tokyo'}])assert.ok(validateUpload(context.Papa.unparse([{key:'example',...row}]),skills,schema,names,context.Papa).errors.length);
 const result=validateUpload('key,location\na,Yamagata\nb,Fuchu\nc,Chuo-ku',skills,schema,names,context.Papa);
 assert.equal(result.bestGuessMatches,2);assert.equal(result.warnings.length,1);
});

test('Part D: explicit prefecture coverage and 2020 census populations agree with membership',()=>{
 const lookup=read('../data/municipalities.json');
 assert.equal(lookup.population_source.census_date,'2020-10-01');assert.match(lookup.population_source.url,/e-stat/);
 for(const [code,n]of [['06201',247590],['13206',262790],['34208',37655]])assert.equal(lookup.municipalities.find(m=>m.code===code).population_2020,n);
 for(const pref of lookup.prefectures){
  assert.ok(['none','partial','full'].includes(pref.in_metro));
  const rows=lookup.municipalities.filter(m=>m.prefecture===pref.code&&!m.parent_city),ids=[...new Set(rows.map(m=>m.metro_id).filter(Boolean))];
  assert.deepEqual(pref.metros,ids);assert.equal(pref.in_metro,ids.length?(rows.every(m=>m.metro_id)?'full':'partial'):'none');
 }
 const remainder=read('../geo/metro-areas.topo.json').objects.remainders.geometries.map(g=>g.properties);
 for(const r of remainder){const p=lookup.prefectures.find(p=>p.code===r.prefecture);assert.equal(r.en,p.en);assert.equal(r.ja,p.ja)}
 const compact=createGeography(read('../data/location-index.json'),names,remainder);
 assert.equal(parseLocation('Fuchu',compact).location_code,'13206');
 assert.equal(locate({location_code:'04101'},'assumed',compact).prefecture,'Miyagi');
 assert.deepEqual(groupCounts([{location_code:'34208',location_assumed_city:'Tokyo'}],'metro_area','assumed',geography),{Hiroshima:1});
});

test('Part D: pole anchor is inside a concave feature and avoids holes',()=>{
 const rings=[[[0,0],[100,0],[100,20],[20,20],[20,100],[0,100],[0,0]],[[5,5],[15,5],[15,15],[5,15],[5,5]]];
 const point=labelAnchor(rings);assert.ok(insideRings(point,rings,8));
});

test('Part D: large areas beat smaller neighbours and every label avoids UI obstacles',()=>{
 const large={name:'metro',count:1,priority:2,point:[100,100],width:100},small={name:'ward',count:100,point:[100,100],width:40};
 assert.deepEqual(placeLabels([small,large],[[0,0],[500,500]]).map(c=>c.name),['metro']);
 const obstacles=[{x:30,y:20,w:100,h:60},{x:0,y:450,w:500,h:50},{x:400,y:100,w:80,h:180},{x:0,y:300,w:130,h:100},{x:200,y:200,w:100,h:200}];
 const candidates=Array.from({length:25},(_,i)=>({name:String(i),count:1,point:[20+i%5*100,30+Math.floor(i/5)*100],width:50,reposition:true,keepInside:true,containsPoint:()=>true}));
 const placed=placeLabels(candidates,[[0,0],[500,500]],obstacles);assert.ok(placed.length);
 for(const c of placed)for(const o of obstacles)assert.ok(!(c.box.x<o.x+o.w&&c.box.x+c.box.w>o.x&&c.box.y<o.y+o.h&&c.box.y+c.box.h>o.y));
 assert.equal(placeLabels([{...small,reposition:true}],[[0,0],[500,500]],[{x:90,y:90,w:20,h:20}]).length,0,'occluded anchors never shift out');
});

test('Part D: dense labels can move a chain of neighbours without losing names or crossing obstacles',()=>{
 const base={width:40,keepInside:true,containsPoint:()=>true};
 const placed=placeLabels([{...base,name:'A',count:3,point:[50,50],alternativePoints:[[50,80]]},{...base,name:'B',count:2,point:[50,80],alternativePoints:[[50,110]]},{...base,name:'C',count:1,point:[50,50]}],[[0,0],[200,200]]);
 assert.equal(placed.length,3);assert.deepEqual(placed.map(c=>c.point),[[50,80],[50,110],[50,50]]);
});

test('Part E: metro/region priority beats prefectures, then descending count beats constraint',()=>{
 const base={point:[100,100],width:100};
 const large={...base,name:'Greater Tokyo',count:128,priority:2},small={...base,name:'Keihanshin',count:70,priority:2,constraint:10};
 const pref={...base,name:'prefecture',count:200,priority:1};
 assert.deepEqual(placeLabels([pref,small,large],[[0,0],[300,300]]).map(c=>c.name),['Greater Tokyo']);
 assert.deepEqual(placeLabels([pref,{...large,priority:3,count:0}],[[0,0],[300,300]]).map(c=>c.name),['Greater Tokyo']);
});

test('Part E: area-name opacity smoothly enters at screen fill and leaves at unreadable extent',()=>{
 const bounds=[[0,0],[10,10]],box=[[0,0],[100,100]];
 const opacity=k=>areaNameOpacity(bounds,box,k*10);
 assert.equal(opacity(.5),0);assert.ok(opacity(.55)>0);assert.ok(opacity(.6)>opacity(.55));
 assert.equal(opacity(.7),1);assert.equal(opacity(2.5),1);
 assert.ok(opacity(3)<1&&opacity(3)>opacity(3.5));assert.equal(opacity(3.5),0);assert.equal(opacity(32),0);
 assert.ok(Math.abs(opacity(.5001)-opacity(.5))<.00001,'smooth lower endpoint');
 assert.ok(Math.abs(opacity(3.4999)-opacity(3.5))<.00001,'smooth upper endpoint');
});
