// One cached W09 archive. Node-only ZIP, shapefile and dBase readers.
import fs from 'node:fs';
import vm from 'node:vm';
import {inflateRawSync} from 'node:zlib';
import {subsetTopology} from './geo-topology.mjs';
const dir='scripts/web-cache/w09';fs.mkdirSync(dir,{recursive:true});
const zip=fs.readFileSync('scripts/web-cache/W09-05_GML.zip');
let end=zip.length-22;while(zip.readUInt32LE(end)!==0x06054b50)end--;
let pos=zip.readUInt32LE(end+16);const files=[];
for(let n=0;n<zip.readUInt16LE(end+10);n++){
 const method=zip.readUInt16LE(pos+10),size=zip.readUInt32LE(pos+20),nameSize=zip.readUInt16LE(pos+28),extra=zip.readUInt16LE(pos+30),comment=zip.readUInt16LE(pos+32),offset=zip.readUInt32LE(pos+42),name=zip.subarray(pos+46,pos+46+nameSize).toString();
 const start=offset+30+zip.readUInt16LE(offset+26)+zip.readUInt16LE(offset+28),data=zip.subarray(start,start+size);
 if(/\.(shp|dbf|prj|xml)$/i.test(name)){const file=dir+'/'+name.split('/').at(-1);fs.writeFileSync(file,method===8?inflateRawSync(data):data);files.push(file)}
 pos+=46+nameSize+extra+comment;
}
const shp=fs.readFileSync(files.find(p=>p.endsWith('.shp'))),dbf=fs.readFileSync(files.find(p=>p.endsWith('.dbf')));
const decoder=new TextDecoder('shift_jis'),header=dbf.readUInt16LE(8),recordSize=dbf.readUInt16LE(10),fields=[];
for(let p=32;dbf[p]!==13;p+=32)fields.push({name:dbf.subarray(p,p+11).toString().replace(/\0.*$/,''),size:dbf[p+16]});
const rows=[];for(let i=0;i<dbf.readUInt32LE(4);i++){let p=header+i*recordSize+1;const row={};for(const f of fields){row[f.name]=decoder.decode(dbf.subarray(p,p+f.size)).trim();p+=f.size}rows.push(row)}
const ctx=vm.createContext({});for(const p of ['web/vendor/d3-7.9.0.min.js','web/vendor/topojson-client-3.1.0.min.js','scripts/web-cache/topojson-server.min.cjs','scripts/web-cache/topojson-simplify.min.cjs'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
const {topojson:topo,d3}=ctx,features=[];
const required=['琵琶湖','霞ヶ浦','霞ケ浦','猪苗代湖','サロマ湖','支笏湖','洞爺湖','屈斜路湖','十和田湖','浜名湖','宍道湖','中海','諏訪湖','中禅寺湖','芦ノ湖','山中湖','河口湖','西湖','精進湖','本栖湖'];
const signed=r=>r.slice(1).reduce((s,p,i)=>s+r[i][0]*p[1]-p[0]*r[i][1],0);
for(let p=100,i=0;p<shp.length;i++){
 const bytes=shp.readInt32BE(p+4)*2,b=shp.subarray(p+8,p+8+bytes);p+=8+bytes;if(b.readInt32LE(0)!==5)throw Error('Expected polygon shapefile');
 const count=b.readInt32LE(36),points=b.readInt32LE(40),starts=Array.from({length:count},(_,j)=>b.readInt32LE(44+j*4));starts.push(points);
 const rings=starts.slice(0,-1).map((start,j)=>Array.from({length:starts[j+1]-start},(_,k)=>[b.readDoubleLE(44+count*4+(start+k)*16),b.readDoubleLE(52+count*4+(start+k)*16)]));
 const polygons=[];for(const ring of rings){if(signed(ring)<0||!polygons.length)polygons.push([ring]);else polygons.at(-1).push(ring)}
 const geometry={type:'MultiPolygon',coordinates:polygons},area=d3.geoArea(geometry)*6371**2,name=rows[i].W09_001;
 if(area>=5||required.some(n=>name.startsWith(n)))features.push({type:'Feature',properties:{name,area_km2:+area.toFixed(3)},geometry});
}
const names=new Set(features.map(f=>f.properties.name));for(const name of required.filter(n=>!['霞ヶ浦','霞ケ浦'].includes(n)))if(![...names].some(n=>n.startsWith(name)))throw Error('Missing required lake '+name);
let t=topo.topology({lakes:{type:'FeatureCollection',features}});t=topo.quantize(topo.simplify(topo.presimplify(t),1e-6),1e6);
fs.writeFileSync('web/geo/lakes.topo.json',JSON.stringify(t));
t.objects.fit={type:'GeometryCollection',geometries:t.objects.lakes.geometries.filter(g=>['琵琶湖','霞ヶ浦'].includes(g.properties.name))};
fs.writeFileSync('web/geo/lakes-fit.topo.json',JSON.stringify(subsetTopology(t,[['lakes','fit']])));
fs.writeFileSync('scripts/web-cache/lake-report.json',JSON.stringify({threshold_km2:5,count:features.length,bytes:fs.statSync('web/geo/lakes.topo.json').size,lakes:features.map(f=>f.properties)},null,2));
console.log(fs.readFileSync('scripts/web-cache/lake-report.json','utf8'));
