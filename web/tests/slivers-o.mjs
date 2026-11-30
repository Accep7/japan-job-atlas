import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,isSliver,read,runtime} from '../../scripts/sliver-audit.mjs';
import {displaySliverOwners,visibleAreaCounts} from '../assets/logic.js';

for(const [width,height] of [[1280,860],[2560,1440]])test(`Part O: no enclosed sliver remains at every effective core split, both views, ${width}x${height}`,async()=>{
 const {rows,ctx}=await audit(width,height),before=read('scripts/web-cache/o-pocket-before.json').filter(r=>r.width===width);
 const shapes=read('web/geo/metro-rings-2024.topo.json').objects.slivers.geometries;
 const names=read('web/geo/metro-names.json'),remainders=read('web/geo/metro-areas.topo.json').objects.remainders.geometries.map(g=>g.properties);
 const geography=ctx.createGeography(read('web/data/location-index.json'),names,remainders);
 const postings=geography.filter(g=>g.municipality_code).map((g,i)=>({key:String(i),location_code:g.municipality_code}));
 assert.equal(rows.length,32);
 for(const row of rows){
  const where=`${row.view}/${row.core}/${row.zoom}`,old=before.find(r=>r.view===row.view&&r.core===row.core);
  assert.equal(row.zoom,old.zoom,where+' split timing unchanged');assert.deepEqual(row.split,old.split,where+' count destinations unchanged');
  assert.deepEqual(row.visible_pockets.filter(isSliver),[],where+' visible land components');
  for(const p of old.pockets.filter(isSliver))assert.ok(p.parts.every(i=>row.absorbed.some(g=>g.parts.includes(i))),where+' every original sliver is painted by a split neighbour');
  const municipalities=new Set(row.split),cities=new Set(),counts=visibleAreaCounts(postings,row.view,'assumed',geography,municipalities,cities),snapshot=[...municipalities];
  displaySliverOwners(shapes,municipalities,cities,names.cities);
  assert.deepEqual([...municipalities],snapshot);assert.equal(cities.size,0);
  assert.deepEqual(visibleAreaCounts(postings,row.view,'assumed',geography,municipalities,cities),counts,where+' geometry does not move postings');
 }
});

test('Part O: component variants are exclusive; longest visible land border wins and fit restores the source',()=>{
 const shapes=read('web/geo/metro-rings-2024.topo.json').objects.slivers.geometries,names=read('web/geo/metro-names.json');
 const combined=shapes.find(g=>g.properties.source_codes.includes('12203')),single=shapes.find(g=>g.properties.source_codes.length===1&&g.properties.source_codes[0]==='unassigned-12');
 const m=new Set(['12204']);let owners=displaySliverOwners(shapes,m,new Set(),names.cities);
 assert.equal(owners.get(combined.id),'12204');assert.ok(!owners.has(single.id));
 m.add('12203');owners=displaySliverOwners(shapes,m,new Set(),names.cities);
 assert.ok(!owners.has(combined.id));assert.equal(owners.get(single.id),'12204');
 assert.equal(displaySliverOwners(shapes,new Set(),new Set(),names.cities).size,0);
 const tokyo=shapes.find(g=>g.properties.neighbors.some(([code])=>code==='13111')),cities=new Set(['13100']);
 assert.equal(displaySliverOwners(shapes,new Set(),cities,names.cities).get(tokyo.id),'13100');
 cities.wards=new Set(['13100']);assert.equal(displaySliverOwners(shapes,new Set(),cities,names.cities).get(tokyo.id),'13108');
});

test('Part O: absorbed land uses its neighbour path, hover and click while source counts remain exclusive',async()=>{
 const {document,run,ctx}=await runtime(1280,860);
 document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width:1280,height:860});
 run("postings=[{key:'source1',location_code:'12210'},{key:'source2',location_code:'12210'},{key:'target',location_code:'12105'}];filters=defaultFilters();view='prefecture';zoomState=d3.zoomIdentity.scale(25);update()");
 const p=[...document.querySelectorAll('.ward-area')].find(p=>p.__data__.properties.code==='12105');
 const sliver=read('scripts/web-cache/o-sliver-diagnosis.json').find(g=>g.source_codes[0]==='12210');
 assert.ok(ctx.d3.geoContains(p.__data__,sliver.source.point));
 assert.ok(ctx.d3.geoContains(document.querySelector('[data-city-count=Chiba]').__data__,sliver.source.point),'the city perimeter target no longer traces the old sliver hole');
 assert.match(p.getAttribute('aria-label'),/: 1 /);
 const event=new document.defaultView.Event('pointermove');Object.assign(event,{clientX:30,clientY:30,pointerType:'mouse'});p.dispatchEvent(event);
 assert.match(document.querySelector('#map-tooltip').textContent,/ · 1$/);
 p.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
 assert.equal(run('selection.code'),'12105');assert.equal(document.querySelector('.area-total strong').textContent,'1');
 assert.equal(run("visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities).Chiba"),2);
 run('closeDetails();d3.select("#map").call(zoom.transform,d3.zoomIdentity)');
 assert.equal(run('mapFrame.displaySliverOwners.size'),0);assert.equal(run("visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities).Chiba"),3);
 run('stopCamera()');
});

test('Part O: Tokyo and Kanagawa names stay plain at 1200% while aria, hover and panels describe the remainder, EN/JA',async()=>{
 const {document,run}=await runtime(1280,860);
 document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width:1280,height:860});
 run("postings=[...Array(2).fill('13000'),...Array(17).fill('14000'),...Array(243).fill('13101')].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();update()");
 const rest=s=>/^Rest of /i.test(s)||s.includes('（その他）');
 for(const lang of ['en','ja'])for(const view of ['prefecture','region','metro_area']){
  run(`lang='${lang}';view='${view}';zoomState=d3.zoomIdentity.scale(12);renderMap()`);
  for(const button of document.querySelectorAll('#quick-areas button'))assert.ok(!rest(button.textContent));
  for(const ghost of document.querySelectorAll('.parent-watermark'))assert.ok(!rest(ghost.dataset.name));
  if(view!=='prefecture')continue;
  for(const [name,code,count] of [['Tokyo','13',2],['Kanagawa','14',17]]){
   run(`(()=>{const point=mapFrame.labelAnchors.get(JSON.stringify([view,drill,'${code}',''])).point;d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(750-point[0]*12,400-point[1]*12).scale(12))})()`);
   const label=document.querySelector(`.map-label[data-label-kind=area][data-area=${name}]`);
   assert.ok(label,`${lang}/${name} visible map label`);assert.ok(!rest(label.textContent));assert.equal(label.querySelector('.label-count').textContent,String(count));
   assert.ok(rest(label.parentNode.getAttribute('aria-label')));
   const p=[...document.querySelectorAll('.area')].find(p=>p.__data__.properties.code===code);
   assert.ok(rest(p.getAttribute('aria-label')));
   const event=new document.defaultView.Event('pointermove');Object.assign(event,{clientX:30,clientY:30,pointerType:'mouse'});p.dispatchEvent(event);
   assert.ok(rest(document.querySelector('#map-tooltip').textContent));
   run(`selectArea('${name}',null,'prefecture','${code}');stopCamera()`);
   assert.ok(rest(document.querySelector('#detail-title').textContent));run('closeDetails()');
  }
 }
 run('stopCamera()');
});
