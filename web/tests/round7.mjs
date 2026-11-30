import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PAN_BORDER} from '../assets/config.js';
import {land} from '../tools/offset-pan-border.mjs';
import {panBorder,panConstraint,nearestBorder,insideRings,rubberBand,springBack,countryLayout,visibleBox} from '../assets/map-layout.js';

const context=vm.createContext({});
for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+file,import.meta.url),'utf8'),context);
const {d3,topojson}=context,topo=JSON.parse(fs.readFileSync(new URL('../geo/prefectures.topo.json',import.meta.url)));
const features=topojson.feature(topo,topo.objects.areas).features;
const mainland=features.filter(f=>f.properties.en!=='Okinawa').map(f=>({...f,geometry:{type:'MultiPolygon',coordinates:f.geometry.coordinates.filter(poly=>
 poly[0].some(p=>p[0]>=128&&p[0]<=146&&p[1]>=30.18&&p[1]<=45.7)&&!(f.properties.en==='Tokyo'&&poly[0].every(p=>p[1]<34.13)))}}));
const viewport=countryLayout(1440,900).viewport,projection=d3.geoMercator().fitExtent(viewport,{type:'FeatureCollection',features:mainland});
const border=panBorder(PAN_BORDER,projection),bounds=d3.geoPath(projection).bounds({type:'FeatureCollection',features:mainland});
const centre=[720,450],visible=()=>[[0,0],[1440,900]],hard=panConstraint(border,viewport,{x:0,y:0},visible);
const camera=(p,k)=>d3.zoomIdentity.translate(centre[0]-p[0]*k,centre[1]-p[1]*k).scale(k);
const distance=p=>Math.hypot(...p.map((v,i)=>v-nearestBorder(p,border)[i]));

test('freeform border contains main islands and islands within 10 km, plus prefecture anchors',()=>{
 const failures=[];let vertices=0;
 for(const island of land.filter(p=>p.near))for(const point of island.coordinates){
  vertices++;if(!insideRings(projection(point),[border]))failures.push(point);
 }
 for(const f of mainland){
  const primary=f.geometry.coordinates.map(coordinates=>({type:'Polygon',coordinates})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0];
  assert.ok(insideRings(d3.geoPath(projection).centroid(primary),[border]),f.properties.en+' anchor');
 }
 assert.ok(vertices>10000);assert.deepEqual(failures.slice(0,20),[],'coastline vertices outside border');
 for(const point of [[135,40],[150,35],[139.53,34.08],[139.6,33.88],[139.8,33.1],[142.2,27.1]])assert.equal(insideRings(projection(point),[border]),false,point.join('/'));
 assert.equal(insideRings(projection([139.53,34.25]),[border]),false,'new arc reaches Niijima, north of Miyake-jima');
});

test('Ibaraki diagonal slides change heading by at most 25 degrees per 100 px, without step jumps',()=>{
 for(const k of [8,32,80])for(const lat of [36.1,36.3,36.6,37,37.6])for(const offshore of [0,600,1500,4000]){
  const anchor=projection([141.2,lat]),angles=[];let previous;
  // A fixed top-right to bottom-left vector, with 2 px path-length steps.
  for(let drag=-300;drag<=300;drag+=2){
   const raw=camera(anchor,k).translate((-offshore-drag/Math.SQRT2)/k,(drag/Math.SQRT2)/k),next=hard(raw,null,bounds);
   const clamped=Math.hypot(next.x-raw.x,next.y-raw.y)>1e-4;
   if(previous){
    const dx=next.x-previous.x,dy=next.y-previous.y,step=Math.hypot(dx,dy);
    assert.ok(step<=6+1e-5,`${k}/${lat}/${offshore}: jump ${step}`);
    angles.push(clamped&&previous.clamped&&step>1e-5?Math.atan2(dy,dx)*180/Math.PI:null);
    const window=angles.slice(-50).filter(a=>a!==null);
    if(window.length)assert.ok(Math.max(...window)-Math.min(...window)<=25,`${k}/${lat}/${offshore}: heading swing ${Math.max(...window)-Math.min(...window)}`);
   }
   previous={x:next.x,y:next.y,clamped};
  }
 }
});

test('coastlines can reach the visible centre at every detailed zoom and with open panels',()=>{
 const box=visibleBox([[0,0],[1440,900]],[{x:18,y:18,w:430,h:864},{x:1130,y:0,w:310,h:900},{x:28,y:16,w:390,h:240}]);
 const constrain=panConstraint(border,viewport,{x:0,y:0},()=>box),c=box[0].map((v,i)=>(v+box[1][i])/2);
 for(const k of [2,4,8,10,32,80])for(const island of land.filter(p=>p.near))for(let i=0;i<island.coordinates.length;i+=19){
  const p=projection(island.coordinates[i]),raw=d3.zoomIdentity.translate(c[0]-p[0]*k,c[1]-p[1]*k).scale(k),result=constrain(raw,null,bounds);
  assert.ok(Math.hypot(result.x-raw.x,result.y-raw.y)<1e-6,island.centroid+' edge at '+k);
 }
});

test('rubber overshoot is bounded, diminishing, and spring settles exactly without requestAnimationFrame',()=>{
 for(const k of [1,32,80]){
  let previous=0;
  for(const overshoot of [10,100,1000,1e6]){
   const raw=camera(projection([142,36.3]),k).translate(-overshoot/k,overshoot/k),target=hard(raw,null,bounds),soft=rubberBand(raw,target,visible());
   const d=Math.hypot(soft.x-target.x,soft.y-target.y);
   assert.ok(d<=108&&d<=.35*Math.hypot(raw.x-target.x,raw.y-target.y)+1e-6);assert.ok(d>=previous);previous=d;
   let now=0,callback,cancelled=false,frames=[];
   springBack(soft,target,t=>frames.push(t),{now:()=>now,schedule:fn=>{callback=fn;return 1},cancel:()=>{cancelled=true}});
   for(now=16;now<256;now+=16)callback();now=256;callback();
   assert.deepEqual(frames.at(-1),target);assert.equal(cancelled,false);assert.ok(frames.length>10);
   if(k>1&&Math.hypot(raw.x-target.x,raw.y-target.y)>1e-6)assert.ok(distance(target.invert(centre))*k<1);
  }
 }
 let callback,applied=false,cancelled=false;
 const stop=springBack(d3.zoomIdentity,d3.zoomIdentity.translate(10,10),()=>{applied=true},{schedule:fn=>{callback=fn;return 1},cancel:()=>{cancelled=true}});
 stop();callback();assert.equal(applied,false);assert.equal(cancelled,true);
});

test('programmatic constraints are idempotent and centres stay in the polygon',()=>{
 for(const k of [1,1.5,2,10,32,80])for(const p of [[1e6,1e6],[-1e6,1e6],[1e6,-1e6],[-1e6,-1e6],projection([150,35])]){
  const result=hard(camera(p,k),null,bounds),point=result.invert(centre),again=hard(result,null,bounds);
  assert.ok(insideRings(point,[border])||distance(point)<1e-7);
  assert.ok(Math.hypot(again.x-result.x,again.y-result.y)<1e-6);
  if(k===1)assert.ok(Math.hypot(result.x,result.y)<108);
 }
});
