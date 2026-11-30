// Reproduce the sketch registration with Node built-ins only. Run from repo root.
import fs from 'node:fs';
import vm from 'node:vm';
import {inflateSync} from 'node:zlib';

export function decodePNG(bytes){
 let width,height,channels;const chunks=[];
 for(let p=8;p<bytes.length;){
  const size=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8),data=bytes.subarray(p+8,p+8+size);p+=size+12;
  if(type==='IHDR'){
   width=data.readUInt32BE(0);height=data.readUInt32BE(4);
   if(data[8]!==8||![2,6].includes(data[9])||data[12])throw Error('Expected non-interlaced 8-bit RGB/RGBA PNG');
   channels=data[9]===6?4:3;
  }
  if(type==='IDAT')chunks.push(data);
 }
 const packed=inflateSync(Buffer.concat(chunks)),stride=width*channels,pixels=Buffer.alloc(height*stride);
 const paeth=(a,b,c)=>{const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c};
 for(let y=0;y<height;y++){
  const mode=packed[y*(stride+1)];if(mode>4)throw Error('Unknown PNG filter');
  for(let x=0;x<stride;x++){
   const i=y*stride+x,a=x>=channels?pixels[i-channels]:0,b=y?pixels[i-stride]:0,c=y&&x>=channels?pixels[i-stride-channels]:0;
   pixels[i]=(packed[y*(stride+1)+1+x]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][mode])&255;
  }
 }
 return {width,height,channels,pixels};
}

const context=vm.createContext({});
for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync('web/vendor/'+file,'utf8'),context);
const {d3,topojson}=context,topo=JSON.parse(fs.readFileSync('web/geo/prefectures.topo.json'));
// Include small islands through Yakushima; exclude the southern chain beyond
// the screenshot and Tokyo's Miyake-jima/southern chain, as in the coast audit.
const features=topojson.feature(topo,topo.objects.areas).features;
const polygons=features.filter(f=>f.properties.en!=='Okinawa').flatMap(f=>f.geometry.coordinates.filter(poly=>
 poly[0].some(p=>p[0]>=128&&p[0]<=146&&p[1]>=30.18&&p[1]<=45.7)&&
 !(f.properties.en==='Tokyo'&&poly[0].every(p=>p[1]<34.13))));
const projection=d3.geoMercator().scale(1).translate([0,0]);
const rings=polygons.flatMap(poly=>poly.map(r=>r.map(projection)));
const points=rings.flat(),bounds=[[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1]))],[Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))]];
const target=[[128,57],[1032,1042]],span=bounds[1].map((n,i)=>n-bounds[0][i]),sizes=[904,985];
const scale=span.reduce((s,n,i)=>s+n*sizes[i],0)/span.reduce((s,n)=>s+n*n,0);
const offset=[0,1].map(i=>(target[0][i]+target[1][i]-scale*(bounds[0][i]+bounds[1][i]))/2);
const image=decodePNG(fs.readFileSync('prompts/pan-border-sketch.png')),{width,height,channels,pixels}=image;
const raster=new Uint8Array(width*height),mask=new Uint8Array(width*height);
// Scanline even-odd rasterisation keeps holes and tiny offshore islands.
for(const poly of polygons){
 const rs=poly.map(r=>r.map(p=>projection(p).map((v,i)=>v*scale+offset[i])));
 const ys=rs.flat().map(p=>p[1]);
 for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<=Math.min(height-1,Math.ceil(Math.max(...ys)));y++){
  const cuts=[];
  for(const ring of rs)for(let i=1;i<ring.length;i++){
   const a=ring[i-1],b=ring[i];if((a[1]>y+.5)!==(b[1]>y+.5))cuts.push(a[0]+(b[0]-a[0])*(y+.5-a[1])/(b[1]-a[1]));
  }
  cuts.sort((a,b)=>a-b);
  for(let i=0;i+1<cuts.length;i+=2)for(let x=Math.max(0,Math.ceil(cuts[i]-.5));x<Math.min(width,cuts[i+1]-.5);x++)raster[y*width+x]=1;
 }
}
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 const i=(y*width+x)*channels,[r,g,b]=pixels.subarray(i,i+3);
 const geo=projection.invert([(x-offset[0])/scale,(y-offset[1])/scale]);
 // Exclude removed Tokyo islands from both masks and the score.
 if(geo[0]>138.8&&geo[0]<141&&geo[1]<34.13&&geo[1]>29)continue;
 mask[y*width+x]=+(r>=30&&r<110&&g>=30&&g<140&&b>=30&&b<170&&r<g*1.5);
}
const score=(s,tx,ty,step=2)=>{
 let intersection=0,union=0,measured=0,predicted=0;
 for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
  const rx=Math.round((x-tx)/s),ry=Math.round((y-ty)/s),a=mask[y*width+x],b=rx>=0&&rx<width&&ry>=0&&ry<height?raster[ry*width+rx]:0;
  intersection+=a&&b;union+=a||b;measured+=a;predicted+=b;
 }
 return {iou:intersection/union,dice:2*intersection/(measured+predicted),measured,predicted};
};
let best={s:1,tx:0,ty:0,...score(1,0,0)};
for(const [ds,dt] of [[.004,3],[.001,1],[.00025,.25]]){
 let improved=true,iterations=0;
 while(improved&&iterations++<80){
  improved=false;const base={...best};
  for(const s of [base.s-ds,base.s,base.s+ds])for(const tx of [base.tx-dt,base.tx,base.tx+dt])for(const ty of [base.ty-dt,base.ty,base.ty+dt]){
   const trial={s,tx,ty,...score(s,tx,ty)};if(trial.iou>best.iou){best=trial;improved=true}
  }
 }
}
const fittedScale=scale*best.s,fittedOffset=offset.map((v,i)=>v*best.s+[best.tx,best.ty][i]);
const traced=JSON.parse(fs.readFileSync('prompts/pan-border-sketch-points.json')).points;
const border=traced.map(p=>projection.invert(p.map((v,i)=>(v-fittedOffset[i])/fittedScale)).map(v=>+v.toFixed(3)));
// Every other traced point removes pen-stroke wiggles without changing the
// broad shape. Lift the south-Tokyo arc with a smooth, tapered adjustment.
const adjusted=border.filter((_,i)=>i%2===0).map(([lon,lat])=>[lon,+(
 lat+(lon>137&&lon<141&&lat>32&&lat<35?.35*Math.exp(-(((lon-139.5)/1.05)**2)):0)
).toFixed(3)]);
const report={method:'Uniform scale + translation; bbox least squares, then three-level land-mask IoU search (no rotation)',excluded:'Okinawa, islands south of Yakushima (30.18 N), and Tokyo islands south of 34.13 N',imageBounds:target,projectedBounds:bounds,initial:{scale,offset,...score(1,0,0,1)},fit:{scale:fittedScale,offset:fittedOffset,...score(best.s,best.tx,best.ty,1)},border,adjusted};
if(process.argv.includes('--write'))fs.writeFileSync('web/tools/pan-border-registration.json',JSON.stringify(report,null,2)+'\n');
else console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--write-config')){
 const file='web/assets/config.js',config=fs.readFileSync(file,'utf8');
 fs.writeFileSync(file,config.slice(0,config.indexOf('export const PAN_BORDER'))+'export const PAN_BORDER = [\n'+adjusted.map(p=>' ['+p.join(',')+']').join(',\n')+'\n];\n');
}
