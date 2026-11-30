import fs from 'node:fs';
import vm from 'node:vm';
import {PAN_BORDER} from '../assets/config.js';
import {panBorder,insideRings} from '../assets/map-layout.js';
const ctx=vm.createContext({});
for(const f of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+f,import.meta.url),'utf8'),ctx);
const {d3,topojson}=ctx;
const projection=d3.geoMercator().scale(6371).translate([0,0]);
const registered=JSON.parse(fs.readFileSync(new URL('pan-border-registration.json',import.meta.url))).adjusted;
const raw=panBorder(registered,projection);
function resample(ring,step=3){
 const lengths=[0];for(let i=1;i<ring.length;i++)lengths.push(lengths.at(-1)+Math.hypot(...ring[i].map((v,k)=>v-ring[i-1][k])));
 const count=Math.ceil(lengths.at(-1)/step),out=[];let j=1;
 for(let i=0;i<count;i++){const s=i*lengths.at(-1)/count;while(lengths[j]<s)j++;const t=(s-lengths[j-1])/(lengths[j]-lengths[j-1]);out.push(ring[j].map((v,k)=>ring[j-1][k]+t*(v-ring[j-1][k])))}return out;
}
function smooth(ring,sigma){const n=ring.length,w=Math.ceil(sigma/3*3),out=[];for(let i=0;i<n;i++){let x=0,y=0,s=0;for(let j=-w;j<=w;j++){const a=Math.exp(-.5*(j*3/sigma)**2),p=ring[(i+j+n)%n];x+=a*p[0];y+=a*p[1];s+=a}out.push([x/s,y/s])}return [...out,out[0]]}
function radius(ring){let min=Infinity,at;for(let i=0;i<ring.length-1;i++){const a=ring[(i+ring.length-2)%(ring.length-1)],b=ring[i],c=ring[i+1],ab=Math.hypot(...a.map((v,k)=>v-b[k])),bc=Math.hypot(...b.map((v,k)=>v-c[k])),ac=Math.hypot(...a.map((v,k)=>v-c[k])),cross=Math.abs((a[0]-b[0])*(c[1]-b[1])-(a[1]-b[1])*(c[0]-b[0])),r=ab*bc*ac/(2*cross)*Math.cos(projection.invert(b)[1]*Math.PI/180);if(r<min){min=r;at=projection.invert(b)}}return {min,at}}
const topo=JSON.parse(fs.readFileSync(new URL('../geo/prefectures.topo.json',import.meta.url)));
const land=topojson.feature(topo,topo.objects.areas).features.filter(f=>f.properties.en!=='Okinawa').flatMap(f=>f.geometry.coordinates.filter(poly=>poly[0].some(p=>p[0]>=128&&p[0]<=146&&p[1]>=30.18&&p[1]<=45.7)&&!(f.properties.en==='Tokyo'&&poly[0].every(p=>p[1]<34.13))).flatMap(p=>p[0]));
if(process.argv.includes('--write')){
 const ring=smooth(resample(raw),30),points=resample(ring,15).map(p=>projection.invert(p).map(v=>+v.toFixed(7))),file=new URL('../assets/config.js',import.meta.url),source=fs.readFileSync(file,'utf8');
 fs.writeFileSync(file,source.slice(0,source.indexOf('export const PAN_BORDER'))+'export const PAN_BORDER = [\n'+points.map(p=>' ['+p.join(',')+']').join(',\n')+'\n];\n');
}
const current=panBorder(process.argv.includes('--write')?resample(smooth(resample(raw),30),15).map(projection.invert):PAN_BORDER,projection);
const regions={whole:null,'Tohoku/Hokkaido bend':[[141.5,40.5],[143.5,42.5]],'Kanmon / west Kyushu':[[127,32],[133,36]],'Kii / south Honshu':[[133,31],[140,35]]};
const regional=(ring,box)=>{
 let min=Infinity,at;
 for(let i=0;i<ring.length-1;i++){
  const p=projection.invert(ring[i]);if(box&&(p[0]<box[0][0]||p[0]>box[1][0]||p[1]<box[0][1]||p[1]>box[1][1]))continue;
  const a=ring[(i+ring.length-2)%(ring.length-1)],b=ring[i],c=ring[i+1],r=radius([a,b,c,a]);if(r.min<min){min=r.min;at=p}
 }
 return {minimumGroundKm:min,lonLat:at};
};
const report=Object.fromEntries(Object.entries(regions).map(([name,box])=>[name,{before:regional(raw,box),after:regional(current,box)}]));
report.coastlineVerticesOutside=land.filter(p=>!insideRings(projection(p),[current])).length;
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--report'))fs.writeFileSync(new URL('round7b-curvature.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
