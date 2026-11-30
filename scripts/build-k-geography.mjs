// Offline public geography only. N03_002 membership and shared master arcs.
import fs from 'node:fs';
import readline from 'node:readline';
import vm from 'node:vm';
import {subsetTopology} from './geo-topology.mjs';
import {correctMunicipalityNames} from './municipality-names.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x));
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync('web/vendor/topojson-client-3.1.0.min.js','utf8'),ctx);
const topo=ctx.topojson,t=read('scripts/web-cache/n03-2024-metros.topo.json');
const en=['Ishikari','Sorachi','Shiribeshi','Iburi','Hidaka','Oshima','Hiyama','Kamikawa','Rumoi','Soya','Okhotsk','Tokachi','Kushiro','Nemuro'];
const ja=['石狩','空知','後志','胆振','日高','渡島','檜山','上川','留萌','宗谷','オホーツク','十勝','釧路','根室'];
const groups=en.map((name,i)=>({en:name,ja:ja[i]+'振興局',code:'01-'+name.toLowerCase()})),membership=new Map();
for await(const line of readline.createInterface({input:fs.createReadStream('scripts/web-cache/metros-work/pref-0.jsonl'),crlfDelay:Infinity})){
 const p=JSON.parse(line).properties;if(!p.N03_007)continue;
 const sub=groups.find(g=>p.N03_002?.replace('総合','')===g.ja);if(!sub)throw Error('Unknown N03_002 '+p.N03_002);
 if(membership.has(p.N03_007)&&membership.get(p.N03_007)!==sub)throw Error('Ambiguous subprefecture');membership.set(p.N03_007,sub);
}
const lookup=read('web/data/municipalities.json');
correctMunicipalityNames(lookup.municipalities);
const northern=['01695','01696','01697','01698','01699','01700'];
for(const m of lookup.municipalities)if(m.prefecture==='01'){
 const sub=membership.get(m.code)||membership.get(lookup.municipalities.find(w=>w.parent_city===m.code)?.code);
 if(!sub)throw Error('No subprefecture '+m.code);if(northern.includes(m.code))delete m.subprefecture;else m.subprefecture=sub;
}
write('web/data/municipalities.json',lookup);
const leaves=[...t.objects.municipalities.geometries,...t.objects.unassigned.geometries];
const collection=geometries=>({type:'GeometryCollection',geometries});
const merged=(id,properties,gs)=>({id,properties,...topo.mergeArcs(t,gs)});
// Unassigned Northern Territories source land belongs to Nemuro; keep every arc.
const subOf=g=>northern.includes(g.id)?null:membership.get(g.id)||groups.find(g=>g.en==='Nemuro');
t.objects.subprefectures=collection(groups.map(s=>merged(s.code,{...s,prefecture:'01'},leaves.filter(g=>g.properties.prefecture==='01'&&subOf(g)===s))));
const metros=read('web/data/metros.json').metros,metroCodes=new Set(metros.find(m=>m.id==='sapporo').members.flatMap(m=>m.boundary_codes));
t.objects.subprefectureRest=collection(groups.flatMap(s=>{
 const gs=leaves.filter(g=>g.properties.prefecture==='01'&&subOf(g)===s&&!metroCodes.has(g.id));
 return gs.length?[merged(s.code,{...s,prefecture:'01'},gs)]:[];
}));
t.objects.northernIslands=collection(leaves.filter(g=>northern.includes(g.id)));
write('web/geo/hokkaido-subprefectures.topo.json',subsetTopology(t,[['areas','subprefectures'],['metroRest','subprefectureRest'],['islands','northernIslands']]));
const islands=['13361','13362','13363','13364','13381','13382','13401','13402','13421',...northern];
t.objects.islands=collection(islands.map(code=>{const g=leaves.find(g=>g.id===code),m=lookup.municipalities.find(m=>m.code===code);return {...g,properties:{code,en:m.en,ja:m.ja,prefecture:code.slice(0,2)}}}));
const names=read('web/geo/metro-names.json');
for(const g of t.objects.remainders.geometries){const p=names.prefectures.find(p=>p.code===g.properties.prefecture);g.properties.en=p.en;g.properties.ja=p.ja}
// Regenerate from the common master to preserve the shared arc grid.
write('web/geo/metro-areas.topo.json',subsetTopology(t,[['prefectures','prefectures'],['metros','metros'],['metroParts','metroParts'],['remainders','remainders'],['cities','cities'],['islands','islands']]));
const counts=groups.map(s=>({...s,municipalities:lookup.municipalities.filter(m=>!m.parent_city&&m.subprefecture?.code===s.code).length,leaves:leaves.filter(g=>g.properties.prefecture==='01'&&subOf(g)===s).length}));
write('scripts/web-cache/subprefecture-counts.json',counts);console.log(counts);
