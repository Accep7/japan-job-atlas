// Optional local visual QA. Uses the canvas package installed for PDF extraction.
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createCanvas}=require('./web-cache/metros-work/pdfjs/package/node_modules/@napi-rs/canvas');
const ctx={};vm.createContext(ctx);for(const p of ['web/vendor/d3-7.9.0.min.js','web/vendor/topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
const {d3,topojson:topo}=ctx,t=JSON.parse(fs.readFileSync('scripts/web-cache/n03-2024-metros.topo.json')),names=JSON.parse(fs.readFileSync('web/geo/metro-names.json'));
const canvas=createCanvas(1500,1050),c=canvas.getContext('2d');c.fillStyle='#f5f7fb';c.fillRect(0,0,1500,1050);c.font='bold 24px sans-serif';c.fillStyle='#17253e';c.fillText('Japan Job Atlas | 2015 census MMAs / N03 2024',24,36);
const colors=['#3375b9','#b64f75','#c28b27','#4b9768','#9864b2','#2b9baf'];
const pref=topo.feature(t,t.objects.prefectures),metros=topo.feature(t,t.objects.metros);
const frame={type:'MultiPoint',coordinates:[[129,31],[145.8,45.7]]};
const projection=d3.geoMercator().fitExtent([[30,65],[680,935]],frame),draw=d3.geoPath(projection,c);
c.save();c.beginPath();c.rect(0,50,700,925);c.clip();
for(const f of pref.features){c.beginPath();draw(f);c.fillStyle='#dce2eb';c.fill();c.strokeStyle='#fff';c.lineWidth=.7;c.stroke()}
metros.features.forEach((f,i)=>{c.beginPath();draw(f);c.fillStyle=colors[i];c.fill();c.strokeStyle='#21314a';c.lineWidth=.6;c.stroke()});c.restore();
for(let i=0;i<names.cities.length;i++){
 const city=names.cities[i],x=715+(i%4)*194,y=65+Math.floor(i/4)*221,w=180,h=190;
 const features=topo.feature(t,t.objects['wards-'+city.code]);
 const p=d3.geoMercator().fitExtent([[x+5,y+27],[x+w-5,y+h-5]],features),path=d3.geoPath(p,c);
 c.fillStyle='#fff';c.fillRect(x,y,w,h);c.fillStyle='#17253e';c.font='bold 15px sans-serif';c.fillText(`${city.en} (${city.ward_codes.length})`,x+6,y+18);
 features.features.forEach((f,j)=>{c.beginPath();path(f);c.fillStyle=d3.interpolateBlues(.30+.6*(j%7)/6);c.fill();c.strokeStyle='#243e62';c.lineWidth=.6;c.stroke()});
}
names.metros.forEach((m,i)=>{const x=20+(i%3)*235,y=978+Math.floor(i/3)*30;c.fillStyle=colors[i];c.fillRect(x,y-12,15,15);c.fillStyle='#17253e';c.font='14px sans-serif';c.fillText(m.en,x+22,y)});
fs.writeFileSync('scripts/web-cache/metros-work/preview.png',canvas.toBuffer('image/png'));console.log('scripts/web-cache/metros-work/preview.png');
