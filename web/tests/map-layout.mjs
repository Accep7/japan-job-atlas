import {geography as registryGeography} from './geography-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {PALETTES,luminance,labelInk,dataBounds,fitData,areaTarget,placeLabels,semanticOpacity,countryLayout,panConstraint} from '../assets/map-layout.js';
import {frequencies,salaryBandOrder,validateUpload} from '../assets/logic.js';
import fs from 'node:fs';
import vm from 'node:vm';

test('salary bands sort by shared scale, independently of frequency; missing last',()=>{
 const rows=['not stated','<4','4-6','4-6','6-8','8-10','10+'].map(salary_band=>({salary_band}));
 assert.deepEqual(frequencies(rows,'salary_band').map(([v])=>v),['10+','8-10','6-8','4-6','<4','not stated']);
 assert.deepEqual(['unknown','12.5–15','≥20','2.5 - 4','<2.5','not stated','negotiable'].sort(salaryBandOrder),['<2.5','≥20','12.5–15','2.5 - 4','negotiable','unknown','not stated']);
});
test('uploaded odd salary bands validate and sort alphabetically after known bands',()=>{
 const root=new URL('../../',import.meta.url),schema=JSON.parse(fs.readFileSync(new URL('web/data/schema.json',root))),names=JSON.parse(fs.readFileSync(new URL('web/geo/names.json',root)));
 const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('web/vendor/papaparse-5.5.3.min.js',root),'utf8'),ctx);
 schema.geography=registryGeography;const r=validateUpload('key,prefecture,salary_band\na,Tokyo,12.5–15\nb,Osaka,<2.5\nc,Tokyo,negotiable\nd,Tokyo,not stated\ne,Tokyo,≥20','posting_key,kind,skill',schema,names,ctx.Papa);
 assert.deepEqual(r.errors,[]);assert.deepEqual(frequencies(r.postings,'salary_band').map(([v])=>v),['<2.5','≥20','12.5–15','negotiable','not stated']);
});
test('zoom-to-data bounds include only populated main areas; Okinawa remains a fixed inset',()=>{
 const items=[{name:'Tokyo',bounds:[[100,200],[140,230]]},{name:'Osaka',bounds:[[50,240],[70,260]]},{name:'Hokkaido',bounds:[[300,10],[390,100]]},{name:'Okinawa',bounds:[[10,700],[90,780]],inset:true}];
 assert.deepEqual(dataBounds(items,{Tokyo:5,Osaka:1,Okinawa:1}),[[50,200],[140,260]]);
 assert.equal(dataBounds(items,{Okinawa:1}),null);assert.equal(dataBounds(items,{}),null);
 const viewport=[[0,0],[800,600]],fit=fitData(dataBounds(items,{Tokyo:1}),viewport);
 assert.equal(fit.k,4,'a single area retains country context');
 assert.deepEqual([fit.x+120*fit.k,fit.y+215*fit.k],[400,300]);
 assert.deepEqual(fitData(null,viewport),{k:1,x:0,y:0});
 const large=fitData([[0,0],[600,500]],viewport);assert.ok(large.k>=1&&large.k<4);
});
test('small prefecture labels and enlarged targets retain the correct identity',()=>{
 for(const name of ['Tokyo','Osaka','Kanagawa','Kagawa']){
  const target=areaTarget({name},[80,90],[[77,85],[83,95]]);assert.equal(target.name,name);assert.equal(target.radius*2,44);assert.deepEqual(target.point,[80,90]);
 }
 const placed=placeLabels([{name:'Tokyo',count:245,point:[100,100],width:70},{name:'Kanagawa',count:17,point:[102,104],width:90},{name:'Osaka',count:31,point:[230,130],width:70}],[[0,0],[400,300]]);
 assert.deepEqual(placed.map(p=>p.name),['Tokyo','Osaka']);assert.ok(placed.every(p=>p.box.x+p.box.w/2===p.point[0]),'labels never move across the map');
});

test('Part P: explicit fits can use a small visible region while retaining the offshore wall',()=>{
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../vendor/d3-7.9.0.min.js',import.meta.url),'utf8'),ctx);
 const transform=({k,x,y})=>ctx.d3.zoomIdentity.translate(x,y).scale(k);
 const viewport=[[0,0],[400,800]],box=[[0,200],[400,320]],bounds=[[100,100],[300,300]];
 const fit=fitData(bounds,box,{minZoom:.01,maxZoom:80});
 assert.ok(fit.k<1);assert.equal(fit.k,(120-56)/200);
 const wall=[[50,50],[350,50],[350,350],[50,350],[50,50]];
 const explicit=panConstraint(wall,viewport,{x:0,y:0},()=>box,{countryFit:false});
 const constrained=explicit(transform(fit),null,bounds);
 for(const key of ['k','x','y'])assert.equal(constrained[key],fit[key]);
 const outside={k:1,x:-10000,y:-10000},bounded=explicit(transform(outside),null,bounds);
 assert.deepEqual([200-bounded.x,260-bounded.y],[350,350],'target still obeys offshore pan limit');
 const ordinary=panConstraint(wall,viewport,{x:0,y:0},()=>box);
 const country=ordinary(transform({...fit,k:1}),null,bounds);
 assert.equal(country.x,0);assert.equal(country.y,0,'ordinary country fit keeps its existing pin');
});
test('Fluent ramp direction and label contrast work in both themes',()=>{
 for(const theme of ['light','dark']){const p=PALETTES[theme],lum=p.ramp.map(luminance);assert.ok(theme==='light'?lum[0]>lum[1]&&lum[1]>lum[2]:lum[0]<lum[1]&&lum[1]<lum[2]);for(const fill of [...p.ramp,p.zero]){const ink=labelInk(fill).fill;assert.ok((Math.max(luminance(fill),luminance(ink))+.05)/(Math.min(luminance(fill),luminance(ink))+.05)>4.5)}}
 assert.ok(luminance(PALETTES.dark.zero)>luminance(PALETTES.dark.background));
});
test('semantic ward names follow borders after the split floor and reverse smoothly',()=>{
 assert.deepEqual(semanticOpacity(9,20),{borders:0,labels:0});
 assert.equal(semanticOpacity(10,8).borders,15/35);assert.equal(semanticOpacity(10,8).labels,0);
 assert.ok(semanticOpacity(15,8).labels>0);assert.equal(semanticOpacity(20,8).labels,1);
});

test('colliding wards and prefectures keep highest counts, then alphabetical names',()=>{
 const wards=[['Sumida',1,100],['Itabashi',3,220],['Nakano',3,340],['Chuo',50,100],['Shinjuku',14,220],['Shibuya',13,340]];
 const candidates=wards.map(([name,count,x])=>({name,count,point:[x,100],width:90}));
 assert.deepEqual(placeLabels(candidates,[[0,0],[500,300]]).map(c=>c.name),['Chuo','Shinjuku','Shibuya']);
 const prefs=[['Osaka',31],['Tokyo',245],['Kanagawa',17]].map(([name,count])=>({name,count,point:[100,100],width:90}));
 assert.deepEqual(placeLabels(prefs,[[0,0],[500,300]]).map(c=>c.name),['Tokyo']);
 const ties=candidates.slice(1,3).map(c=>({...c,point:[100,100]}));
 for(const order of [ties,[...ties].reverse()])assert.deepEqual(placeLabels(order,[[0,0],[500,300]]).map(c=>c.name),['Itabashi']);
});

test('ward zoom places Minato 69, Chiyoda 68 and Chuo 50 before dropping neighbours',()=>{
 const wards=[['Minato',69,[180,180]],['Chiyoda',68,[177,153]],['Chuo',50,[205,162]]].map(([name,count,point])=>({name,count,point,textBounds:{x:-28,y:-8,w:56,h:16},reposition:true,containsPoint:()=>false}));
 const placed=placeLabels(wards,[[0,0],[500,400]]);
 assert.deepEqual(placed.map(c=>c.name),['Minato','Chiyoda','Chuo']);
 assert.ok(placed.some(c=>c.leader),'outside fallback has a leader');
 for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++){
  const a=placed[i].box,b=placed[j].box;
  assert.ok(!(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y));
 }
});

test('collision uses measured text plus 3px padding while 44px touch targets may overlap',()=>{
 const placed=placeLabels([{name:'Minato',count:69,point:[100,100]},{name:'Chiyoda',count:68,point:[100,124]}].map(c=>({...c,width:300,height:44,textBounds:{x:-27,y:-8,w:54,h:16}})),[[0,0],[400,300]]);
 assert.equal(placed.length,2,'overlapping hit areas must not drop a label');
 assert.deepEqual(placed[0].box,{x:70,y:89,w:60,h:22});
 assert.equal(placed[0].hitBox.h,44);
 assert.ok(placed[0].hitBox.y+44>placed[1].hitBox.y);
});

test('ward fallback hides occluded anchors and keeps collision moves inside the ward',()=>{
 const ward={name:'Chuo',count:50,point:[100,100],textBounds:{x:-25,y:-8,w:50,h:16},reposition:true,containsPoint:()=>true};
 for(const obstacle of [{x:70,y:89,w:60,h:22},{x:70,y:65,w:60,h:46},{x:70,y:0,w:60,h:300},{x:0,y:0,w:130,h:300}]){
  const placed=placeLabels([ward],[[0,0],[300,300]],[obstacle]);
  assert.equal(placed.length,0);
 }
 const placed=placeLabels([{...ward,name:'first',count:100},ward],[[0,0],[300,300]]);
 assert.equal(placed.length,2);assert.equal(placed[1].leader,null);
});
test('country viewport clears inset, legend and zoom rail across viewport sizes',()=>{
 for(const [width,height,mobile] of [[375,756,true],[704,702,false],[960,702,false],[1600,900,false]]){
  for(const legendHeight of [44,100,180]){
   const legend={x:mobile?118:155,y:height-12-legendHeight,w:mobile?177:220,h:legendHeight};
   const {inset,viewport}=countryLayout(width,height,{mobile,overlays:[legend]});
   assert.ok(inset.y+inset.h<=height-12);
   assert.ok(viewport[1][1]+12<=inset.y);
   assert.ok(viewport[1][1]+12<=legend.y);
   assert.ok(viewport[1][0]<width-(mobile?56:48));
   assert.ok(viewport[1][1]>viewport[0][1]);
  }
 }
});
