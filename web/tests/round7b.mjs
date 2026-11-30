import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PAN_BORDER,ADAPTIVE_PAN_LIMIT} from '../assets/config.js';
import {panBorder,adaptivePanBorder,panConstraint,sampleBorder,minimumBorderRadius,nearestBorder,insideRings,countryLayout,fitData} from '../assets/map-layout.js';

const context=vm.createContext({});
for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+file,import.meta.url),'utf8'),context);
const {d3,topojson}=context,topo=JSON.parse(fs.readFileSync(new URL('../geo/prefectures.topo.json',import.meta.url)));
const mainland=topojson.feature(topo,topo.objects.areas).features.filter(f=>f.properties.en!=='Okinawa').map(f=>({...f,geometry:{type:'MultiPolygon',coordinates:f.geometry.coordinates.filter(poly=>
 poly[0].some(p=>p[0]>=128&&p[0]<=146&&p[1]>=30.18&&p[1]<=45.7)&&!(f.properties.en==='Tokyo'&&poly[0].every(p=>p[1]<34.13)))}}));
const viewport=countryLayout(1440,900).viewport,projection=d3.geoMercator().fitExtent(viewport,{type:'FeatureCollection',features:mainland});
const sketch=panBorder(PAN_BORDER,projection),bounds=d3.geoPath(projection).bounds({type:'FeatureCollection',features:mainland}),unitsPerKm=projection.scale()/6371/Math.cos(37*Math.PI/180);
const box=[[200,160],[1200,810]],centre=[700,485],rings=mainland.flatMap(f=>f.geometry.coordinates.map(poly=>poly.map(r=>r.map(projection))));
let contourCalls=0,dragMeasurements,wheelMaximumCorrection=0;
const family=adaptivePanBorder(sketch,rings,{width:1000,height:650,unitsPerKm,adaptive:true,contours:()=>{contourCalls++;return d3.contours()},project:projection});
const hard=panConstraint(k=>family.at(k),viewport,{x:0,y:0},()=>box),camera=(p,k)=>d3.zoomIdentity.translate(centre[0]-p[0]*k,centre[1]-p[1]*k).scale(k);
const distance=(p,ring)=>Math.hypot(...nearestBorder(p,ring).map((v,i)=>v-p[i]));

test('adaptive limit defaults off: k=32 uses only the sketch clamp without precomputation',()=>{
 assert.equal(ADAPTIVE_PAN_LIMIT,false);
 const limit=adaptivePanBorder(sketch,null,{contours:()=>{assert.fail('adaptive precompute is off')}});
 assert.equal(limit.at(32),sketch);
 const clamp=panConstraint(k=>limit.at(k),viewport,{x:0,y:0},()=>box);
 const sketchClamp=panConstraint(sketch,viewport,{x:0,y:0},()=>box);
 for(const p of [[-1e5,-1e5],[1e5,1e5],projection([139.7,35.7])]){
  const raw=camera(p,32);
  assert.deepEqual(clamp(raw,null,bounds),sketchClamp(raw,null,bounds));
 }
});

test('smoothed sketch has at least 60 ground km of curvature radius everywhere',()=>{
 const metric=d3.geoMercator().scale(6371).translate([0,0]),ring=panBorder(PAN_BORDER,metric);
 // Mercator scale increases northwards. The conservative northern cosine
 // bounds the ground radius for every latitude on the complete sketch.
 const radius=minimumBorderRadius(ring)*Math.cos(46.1*Math.PI/180);
 assert.ok(radius>=60,`${radius} km`);
 assert.equal(family.at(1),sketch);assert.equal(family.at(2),sketch);
});

test('adaptive diagonal drags slide continuously near Ibaraki and the Pacific Tohoku/Hokkaido bend',()=>{
 const stats=[];
 for(const k of [8,32,80])for(const location of [[141.2,36.1],[141.2,36.6],[142,40.5],[142.5,41],[143,42]])for(const offshore of [0,600,1500,4000]){
  const dragHard=panConstraint(z=>family.at(z),viewport,{x:0,y:0},()=>box,{continuous:true});
  const anchor=projection(location),angles=[];let previous,maxTurn=0,maxStep=0;
  for(let drag=-300;drag<=300;drag+=2){
   const raw=camera(anchor,k).translate((-offshore-drag/Math.SQRT2)/k,(drag/Math.SQRT2)/k),next=dragHard(raw,null,bounds),clamped=Math.hypot(next.x-raw.x,next.y-raw.y)>1e-4;
   if(previous){
    const dx=next.x-previous.x,dy=next.y-previous.y,step=Math.hypot(dx,dy);maxStep=Math.max(maxStep,step);
    angles.push(clamped&&previous.clamped&&step>1e-5?Math.atan2(dy,dx):null);
    const window=angles.slice(-50).filter(a=>a!==null);if(window.length){const origin=window[0],turn=window.map(a=>Math.atan2(Math.sin(a-origin),Math.cos(a-origin))*180/Math.PI);maxTurn=Math.max(maxTurn,Math.max(...turn)-Math.min(...turn))}
   }
   previous={x:next.x,y:next.y,clamped};
  }
  stats.push({k,location,offshore,maxTurn,maxStep});
 }
 const failures=stats.filter(s=>s.maxTurn>25+1e-5||s.maxStep>6+1e-5);
 dragMeasurements={cases:stats.length,maximumHeadingChangeDegrees:Math.max(...stats.map(s=>s.maxTurn)),maximumStepPx:Math.max(...stats.map(s=>s.maxStep))};
 assert.deepEqual(failures,[]);
});

test('Kyushu, Shikoku, Honshu and Hokkaido remain connected at detailed zooms',()=>{
 for(const k of [32,80])for(const route of family.routes)for(let i=1;i<route.length;i++)for(let j=0;j<=30;j++){
  const p=route[i].map((v,axis)=>route[i-1][axis]+(v-route[i-1][axis])*j/30),result=hard(camera(p,k),null,bounds);
  assert.ok(Math.hypot(result.x-camera(p,k).x,result.y-camera(p,k).y)<1e-5,`${k}/${projection.invert(p)}`);
 }
});

test('log zoom blends have no discontinuity at a ladder level and wheel quarter-steps stay bounded',()=>{
 for(const k of [4,8,16,32,64,80])for(const p of sampleBorder(family.at(k),48).slice(0,-1)){
  const left=hard(camera(p,k-1e-6),null,bounds),right=hard(camera(p,k+1e-6),null,bounds);
  assert.ok(Math.hypot(left.x-right.x,left.y-right.y)<.02,`${k}: ladder jump`);
 }
 for(const start of [8,32,79])for(const p of sampleBorder(family.at(start),48).slice(0,-1)){
  let previous=hard(camera(p,start),null,bounds);
  for(const offset of [.25,.5,.75,1,.75,.5,.25,0,-.25,-.5,-.75,-1,-.75,-.5,-.25,0]){
   const k=start+offset,raw=camera(previous.invert(centre),k),next=hard(raw,null,bounds),correction=Math.hypot(next.x-raw.x,next.y-raw.y);
   wheelMaximumCorrection=Math.max(wheelMaximumCorrection,correction);
   assert.ok(correction<25,`${start}/${k}: wheel correction ${correction}`);previous=next;
  }
 }
});

test('clamping and zoom interpolation do no raster work on pointer input',()=>{
 const count=contourCalls;
 for(let i=0;i<1000;i++)hard(camera(projection([142,36]),2+78*i/999),null,bounds);
 assert.equal(contourCalls,count);
 assert.equal(adaptivePanBorder(sketch,rings,{width:1000,height:650,unitsPerKm,adaptive:true,contours:d3.contours,project:projection}),family);
});

test('effective walls stay in the sketch, hard moves are idempotent and small prefectures can be framed',()=>{
 for(const k of [1,2,3,4,6,8,12,16,24,32,48,64,72,80]){
  const ring=family.at(k);
  for(const p of ring)assert.ok(insideRings(p,[sketch])||distance(p,sketch)<1e-6,`${k}: outside sketch`);
  for(const p of [[-1e5,-1e5],[1e5,1e5],projection([142,41])]){
   const a=hard(camera(p,k),null,bounds),b=hard(a,null,bounds);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6);
  }
 }
 for(const name of ['Kagawa','Tokyo','Osaka']){
  const f=mainland.find(f=>f.properties.en===name),primary=f.geometry.coordinates.map(coordinates=>({type:'Polygon',coordinates})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0],b=d3.geoPath(projection).bounds(primary),fit=fitData(b,box,{maxZoom:80}),result=hard(d3.zoomIdentity.translate(fit.x,fit.y).scale(fit.k),null,bounds);
  for(const p of b){const q=result.apply(p);assert.ok(q[0]>=box[0][0]&&q[0]<=box[1][0]&&q[1]>=box[0][1]&&q[1]<=box[1][1],`${name} at ${fit.k}`)}
 }
});

// Independent vector oracle: clip each real land ring to the visible rectangle,
// sum its planar area, and subtract holes. No generator raster is reused.
function clippedArea(ring,rect){
 let out=ring.slice(0,-1);
 for(const axis of [0,1])for(const side of [0,1]){
  const cut=rect[side][axis],inside=p=>side?p[axis]<=cut:p[axis]>=cut,next=[];
  for(let i=0;i<out.length;i++){
   const a=out[(i+out.length-1)%out.length],b=out[i];
   if(inside(a)!==inside(b)){const t=(cut-a[axis])/(b[axis]-a[axis]);next.push(a.map((v,j)=>v+t*(b[j]-v)))}if(inside(b))next.push(b);
  }
  out=next;
 }
 return Math.abs(out.reduce((s,b,i)=>{const a=out[(i+out.length-1)%out.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;
}
const land=rings.map(polygon=>({polygon,bounds:[[Math.min(...polygon[0].map(p=>p[0])),Math.min(...polygon[0].map(p=>p[1]))],[Math.max(...polygon[0].map(p=>p[0])),Math.max(...polygon[0].map(p=>p[1]))]]}));
function landShare(p,k,width=1000,height=650){
 const w=width/k,h=height/k,rect=[[p[0]-w/2,p[1]-h/2],[p[0]+w/2,p[1]+h/2]];let area=0;
 for(const {polygon,bounds:b} of land){if(b[1][0]<rect[0][0]||b[0][0]>rect[1][0]||b[1][1]<rect[0][1]||b[0][1]>rect[1][1])continue;area+=polygon.reduce((s,r,i)=>s+(i?-1:1)*clippedArea(r,rect),0)}
 return area/(w*h);
}
test('land share is measured on 96 evenly spread limit positions at each requested scale',()=>{
 const report=[];
 for(const k of [1,4,16,32,80]){
  const samples=sampleBorder(family.at(k),96).slice(0,-1).map((p,index)=>({index,lonLat:projection.invert(p).map(v=>+v.toFixed(6)),share:+landShare(p,k).toFixed(6)})),values=samples.map(p=>p.share).sort((a,b)=>a-b),median=(values[47]+values[48])/2;
  const maximumShare=family.levels.find(level=>level.k===k).maximumShare;
  report.push({k,median,maximumShare,excluded:[],samples});
  if(k>=16)assert.ok(median>=.55&&median<=.75,`${k}: ${median}`);
  else assert.ok(maximumShare<.55,'country-fit / wide-box geometric exception must remain visible');
 }
 if(process.env.BORDER_REPORT)fs.writeFileSync(new URL('../tools/round7b-measurements.json',import.meta.url),JSON.stringify({stage:[1440,900],visibleBox:box,method:'Independent vector clipping of the real projected land (holes subtracted). All 96 positions included at every zoom; no strait or end exclusions.',drag:dragMeasurements,wheelMaximumCorrection,zooms:report},null,2)+'\n');
 console.log('land-share medians',report.map(({k,median})=>[k,+(median*100).toFixed(2)]));
});

test('coverage guideline follows visible-box dimensions with panels and a narrow viewport',()=>{
 for(const [width,height] of [[1440,900],[680,650],[375,520]]){
  const adapted=adaptivePanBorder(sketch,rings,{width,height,unitsPerKm,adaptive:true,contours:d3.contours,project:projection});
  for(const k of [16,32,80]){
   const values=sampleBorder(adapted.at(k),64).slice(0,-1).map(p=>landShare(p,k,width,height)).sort((a,b)=>a-b),median=(values[31]+values[32])/2;
   assert.ok(median>=.55&&median<=.75,`${width}/${height}/${k}: ${median}`);
  }
 }
});
