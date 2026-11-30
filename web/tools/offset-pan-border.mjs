// Round 7d: reproducible kilometre-normal offset and coastline audit.
import fs from 'node:fs';
import vm from 'node:vm';
import {PAN_BORDER} from '../assets/config.js';
import {panBorder,sampleBorder,nearestBorder,insideRings} from '../assets/map-layout.js';
const ctx=vm.createContext({});
for(const f of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+f,import.meta.url),'utf8'),ctx);
export const {d3,topojson}=ctx;
export const metric=d3.geoMercator().scale(6371).translate([0,0]);
export const km=(a,b)=>6371*d3.geoDistance(a,b);
const topo=JSON.parse(fs.readFileSync(new URL('../geo/prefectures.topo.json',import.meta.url)));
export const features=topojson.feature(topo,topo.objects.areas).features;
const niijima=features.find(f=>f.properties.en==='Tokyo').geometry.coordinates.find(p=>d3.geoContains({type:'Polygon',coordinates:p},[139.26,34.37]));
export const centre=metric.invert(d3.geoPath(metric).centroid({type:'Polygon',coordinates:niijima}));
const PAN_BORDER_SKETCH=JSON.parse(fs.readFileSync(new URL('../geo/pan-border-sketch.json',import.meta.url),'utf8'));
export const old=panBorder(PAN_BORDER_SKETCH,metric);
// Minimise great-circle distance on each projected spline chord; the spline's
// <=150 m Mercator chords make the residual curve/chord error negligible.
export function distance(point,ring){
 let best=Infinity,at,index=1;
 const p=metric(point);
 for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  const q=[a[0]+t*dx,a[1]+t*dy],d=(q[0]-p[0])**2+(q[1]-p[1])**2;
  if(d<best){best=d;at=q;index=i}
 }
 // Refine the closest chord and its neighbours in spherical distance below.
 const near=index;
 best=Infinity;
 for(let i=Math.max(1,near-8);i<Math.min(ring.length,near+9);i++){
  const a=ring[i-1],b=ring[i],f=t=>km(point,metric.invert(a.map((v,k)=>v+t*(b[k]-v))));
  let lo=0,hi=1;
  for(let j=0;j<24;j++){const x=lo+(hi-lo)/3,y=hi-(hi-lo)/3;if(f(x)<f(y))hi=y;else lo=x}
  const t=(lo+hi)/2,d=f(t);if(d<best){best=d;at=metric.invert(a.map((v,k)=>v+t*(b[k]-v)))}
 }
 return {km:best,at};
}
export const reference=distance(centre,old),N=reference.km;
const base=sampleBorder(old,3000).slice(0,-1),n=base.length;
const ll=base.map(metric.invert),lengths=[0];
for(let i=1;i<=n;i++)lengths.push(lengths.at(-1)+km(ll[i-1],ll[i%n]));
const total=lengths.at(-1);
function crossing(lat,west){
 const candidates=[];
 for(let i=0;i<n;i++)if((ll[i][1]-lat)*(ll[(i+1)%n][1]-lat)<=0){
  const t=(lat-ll[i][1])/(ll[(i+1)%n][1]-ll[i][1]);
  candidates.push({s:lengths[i]+t*(lengths[i+1]-lengths[i]),lon:ll[i][0]+t*(ll[(i+1)%n][0]-ll[i][0])});
 }
 return candidates.sort((a,b)=>west?a.lon-b.lon:b.lon-a.lon)[0];
}
const west=crossing(38.05,true),east=crossing(37.4,false),halfBlend=70;
const smoothstep=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
function offsetAt(s){return N*(.5+.5*smoothstep((s-west.s+halfBlend)/(2*halfBlend))-.5*smoothstep((s-east.s+halfBlend)/(2*halfBlend)))}
// The ring is counterclockwise in geographic space (clockwise in SVG space).
// Mercator is conformal: its normals have the correct local bearing. Travel
// exactly the requested kilometres along that bearing on the sphere.
let offset=base.map((p,i)=>{
 const a=base[(i+n-1)%n],b=base[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],bearing=Math.atan2(dy,dx),delta=offsetAt(lengths[i])/6371,phi=ll[i][1]*Math.PI/180,lambda=ll[i][0]*Math.PI/180;
 const lat=Math.asin(Math.sin(phi)*Math.cos(delta)+Math.cos(phi)*Math.sin(delta)*Math.cos(bearing));
 const lon=lambda+Math.atan2(Math.sin(bearing)*Math.sin(delta)*Math.cos(phi),Math.cos(delta)-Math.sin(phi)*Math.sin(lat));
 return metric([lon*180/Math.PI,lat*180/Math.PI]);
});
function gaussian(ring,sigma){
 const step=total/n,out=[],w=Math.ceil(3*sigma/step);
 for(let i=0;i<n;i++){let x=0,y=0,sum=0;for(let j=-w;j<=w;j++){const a=Math.exp(-.5*(j*step/sigma)**2),p=ring[(i+j+n)%n];x+=a*p[0];y+=a*p[1];sum+=a}out.push([x/sum,y/sum])}return out;
}
export function radius(ring){
 let min=Infinity,at;
 for(let i=0,n=ring.length-1;i<n;i++){
  const a=ring[(i+n-1)%n],b=ring[i],c=ring[(i+1)%n],ab=Math.hypot(a[0]-b[0],a[1]-b[1]),bc=Math.hypot(b[0]-c[0],b[1]-c[1]),ac=Math.hypot(a[0]-c[0],a[1]-c[1]),cross=Math.abs((a[0]-b[0])*(c[1]-b[1])-(a[1]-b[1])*(c[0]-b[0]));
  const r=ab*bc*ac/(2*cross)*Math.cos(metric.invert(b)[1]*Math.PI/180);
  if(r<min){min=r;at=metric.invert(b)}
 }return {km:min,at};
}
// Classify islands against the four largest merged land masses, not against
// prefecture fragments. Retain near-shore islands with <=10 km water gap.
const merged=topojson.merge(topo,topo.objects.areas.geometries.filter(g=>g.properties.en!=='Okinawa'));
const polygons=merged.coordinates.map(coordinates=>({type:'Polygon',coordinates})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a));
const mainRings=polygons.slice(0,4).map(p=>p.coordinates[0].map(metric));
const mainBoxes=mainRings.map(r=>[[Math.min(...r.map(p=>p[0])),Math.min(...r.map(p=>p[1]))],[Math.max(...r.map(p=>p[0])),Math.max(...r.map(p=>p[1]))]]);
export const land=polygons.filter(p=>p.coordinates[0].some(q=>q[0]>=128&&q[0]<=146&&q[1]>=30.18&&q[1]<=45.7)&&!p.coordinates[0].every(q=>q[0]>138.8&&q[0]<140.5&&q[1]<34.13)).map((p,i)=>{
 let gap=i<4?0:Infinity;
 if(i>=4)for(const r of mainRings)for(const point of p.coordinates[0]){
  const pp=metric(point),box=mainBoxes[mainRings.indexOf(r)],bound=Math.hypot(Math.max(box[0][0]-pp[0],0,pp[0]-box[1][0]),Math.max(box[0][1]-pp[1],0,pp[1]-box[1][1]))*Math.cos(point[1]*Math.PI/180);
  if(bound>Math.min(gap,11))continue;
  gap=Math.min(gap,km(point,metric.invert(nearestBorder(pp,r))));
 }
 return {coordinates:p.coordinates[0],near:gap<=10,gap,centroid:metric.invert(d3.geoPath(metric).centroid(p))};
});
export function audit(ring){ring=sampleBorder(ring,4000);return land.map(p=>{
 let max=0,at,count=0;
 for(const q of p.coordinates)if(!insideRings(metric(q),[ring])){const d=distance(q,ring).km;count++;if(d>max){max=d;at=q}}
 return {...p,coordinates:undefined,outsideKm:max,at,count};
}).filter(p=>p.count)}

if(process.argv[1]?.replaceAll('\\','/').endsWith('/offset-pan-border.mjs')){
 const sigma=Number(process.env.BORDER_SIGMA||45),count=60;
 offset=gaussian(offset,sigma);
 // Spend more of the 60 controls on bends, rather than on long straight seas.
 const weights=[0];
 for(let i=0;i<n;i++){
  const a=offset[(i+n-1)%n],b=offset[i],c=offset[(i+1)%n],ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]);
  const turn=Math.abs(Math.atan2((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]),(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])));
  weights.push(weights.at(-1)+bc+Number(process.env.BORDER_WEIGHT||140)*turn);
 }
 const controls=[];let j=1;
 for(let i=0;i<count;i++){
  const s=i*weights.at(-1)/count;while(weights[j]<s)j++;
  const t=(s-weights[j-1])/(weights[j]-weights[j-1]);controls.push(metric.invert(offset[j-1].map((v,k)=>v+t*(offset[j%n][k]-v))).map(v=>+v.toFixed(7)));
 }
 const ring=panBorder(controls,metric);
 const samples=Object.entries({'Kii peninsula':[135.8,33.45],'Kyushu west':[129.55,32.6],'Shikoku south':[133.1,32.8],'Sanriku coast':[141.9,39.3],'Hokkaido east':[145.6,43.3]}).map(([name,coast])=>{const from=distance(coast,old).at;return {name,coast,from,offsetKm:distance(from,ring).km,targetKm:name==='Sanriku coast'||name==='Hokkaido east'?N/2:N}});
 const report={date:'2026-11-28',centre,N,nearestOld:reference.at,west,east,halfBlend,sigma,controlPoints:count,denseRadius:radius([...offset,offset[0]]),radius:radius(ring),niijima:distance(centre,ring),samples,outside:process.argv.includes('--quick')?[]:audit(ring)};
 console.log(JSON.stringify(report,null,2));
 if(process.argv.includes('--write')){
  const file=new URL('../assets/config.js',import.meta.url),source=fs.readFileSync(file,'utf8'),start=source.indexOf('export const PAN_BORDER =');
  fs.writeFileSync(file,source.slice(0,start)+'export const PAN_BORDER = [\n'+controls.map(p=>' ['+p.join(',')+']').join(',\n')+'\n];\n');
  fs.writeFileSync(new URL('round7d-offset.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 }
}
