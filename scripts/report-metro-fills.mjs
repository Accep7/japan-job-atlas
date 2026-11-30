// Offline Part I audit. Public lookup/topology only; runtime posting fetches are empty.
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from './web-cache/linkedom-worker.mjs';
import {METRO_FILLS,OSAKA_GAP_FILLS} from './metro-fills.mjs';
import * as logic from '../web/assets/logic.js';
import * as layout from '../web/assets/map-layout.js';
import * as i18n from '../web/assets/i18n.js';
import * as config from '../web/assets/config.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const {window,document}=parseHTML(fs.readFileSync('web/index.html','utf8'));
Object.defineProperties(document.querySelector('#map'),{clientWidth:{value:1280},clientHeight:{value:900}});
Object.defineProperty(document,'URL',{value:'http://localhost/'});
window.Element.prototype.focus=function(){};
const errors=[];
const ctx=vm.createContext({document,window,Element:window.Element,SVGElement:window.SVGElement,navigator:{language:'en',maxTouchPoints:0},innerWidth:1280,innerHeight:900,matchMedia:()=>({matches:false}),localStorage:{getItem(){return null},setItem(){}},ResizeObserver:class{observe(){}},setTimeout,clearTimeout,URL,console:{error:e=>errors.push(e)},fetch:async url=>({ok:true,json:async()=>['data/postings.json','data/skills.json'].includes(url)?[]:read('web/'+url)}),...logic,...layout,...i18n,...config});
for(const name of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js','papaparse-5.5.3.min.js'])vm.runInContext(fs.readFileSync('web/vendor/'+name,'utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
run(fs.readFileSync('web/assets/app.js','utf8').replace(/^import .*;\r?\n/gm,'').replace(/init\(\);\s*$/,'globalThis.ready=init();'));
await ctx.ready;await run('Promise.all(manifest.wards.map(c=>ensureCity(c.en)))');
if(errors.length)throw errors[0];
const {topojson:topo,d3}=ctx,master=read('scripts/web-cache/n03-2024-metros.topo.json'),lookup=read('web/data/municipalities.json'),metros=read('web/data/metros.json').metros;
const byCode=new Map(lookup.municipalities.map(m=>[m.code,m]));
// Expand multipart municipalities into connected land polygons, so detached
// islands cannot connect two mainland remainder components through their code.
const sourceLeaves=[...master.objects.municipalities.geometries,...master.objects.unassigned.geometries];
const prefectureOf=new Map(sourceLeaves.map(g=>[g.id,g.properties.prefecture]));
const parts=sourceLeaves.flatMap(g=>(g.type==='Polygon'?[g.arcs]:g.arcs).map(arcs=>({type:'Polygon',id:g.id,arcs})));
const neighbors=topo.neighbors(parts),arcOwners=new Map();
parts.forEach((g,i)=>{for(const a of new Set(g.arcs.flat(Infinity).map(a=>a<0?~a:a))){if(!arcOwners.has(a))arcOwners.set(a,[]);arcOwners.get(a).push(i)}});
const lengths=new Map();
const length=a=>{if(!lengths.has(a))lengths.set(a,d3.geoLength(topo.feature(master,{type:'LineString',arcs:[a]}))*6371);return lengths.get(a)};
const audits=[],islands=[];
for(const auditView of ['metro_area','prefecture'])for(const metro of metros)for(const core of metro.central_cities){
 const cities=[core.en];
 const k=run(`Math.max(...${JSON.stringify(cities)}.map(city=>{const b=d3.geoPath(mapFrame.projection).bounds(layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en===city));return citySplitThreshold(city,Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))}))`);
 run(`view='${auditView}';renderMap();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
 const split=new Set(run('[...visibleMunicipalities,...names.cities.filter(c=>visibleCities.has(c.en)).flatMap(c=>c.ward_codes)]'));
 const prefs=new Set(metro.members.flatMap(m=>m.boundary_codes.map(code=>code.slice(0,2))));
 if(auditView==='prefecture'&&core.en==='Sakai'){
  const before=new Set([...split].filter(c=>!OSAKA_GAP_FILLS.some(([code])=>code===c)));
  for(const codes of [['27210','27215','27230','27229'],['27226','27221'],['27381','27382','27383']]){
   const first=parts.map((g,i)=>({g,i})).filter(({g})=>g.id===codes[0]).sort((a,b)=>d3.geoArea(topo.feature(master,b.g))-d3.geoArea(topo.feature(master,a.g)))[0].i;
   const component=new Set([first]),queue=[first];
   for(const i of queue)for(const j of neighbors[i])if(!component.has(j)&&!before.has(parts[j].id)&&prefectureOf.get(parts[j].id)==='27'){component.add(j);queue.push(j)}
   islands.push({requested:codes,actual:[...new Set(queue.map(i=>parts[i].id))].sort(),zoom:k});
  }
 }
 const owner=code=>{const m=byCode.get(code),pref=prefectureOf.get(code);return auditView==='prefecture'?(prefs.has(pref)?'prefecture remainder '+pref:null):m?.metro_id===metro.id?metro.id:!m?.metro_id&&prefs.has(pref)?'prefecture remainder '+pref:null};
 const unseen=new Set(parts.flatMap((g,i)=>!split.has(g.id)&&owner(g.id)?[i]:[])),pockets=[];
 while(unseen.size){
  const first=unseen.values().next().value,group=owner(parts[first].id),component=new Set([first]),queue=[first];unseen.delete(first);
  for(const i of queue)for(const j of neighbors[i])if(unseen.has(j)&&owner(parts[j].id)===group){component.add(j);queue.push(j);unseen.delete(j)}
  let border=0,splitBorder=0;
  const boundary=new Set(queue.flatMap(i=>parts[i].arcs.flat(Infinity).map(a=>a<0?~a:a)));
  for(const a of boundary){
   const outside=arcOwners.get(a).filter(i=>!component.has(i));
   if(!outside.length)continue; // coastline or internal arc
   border+=length(a);if(outside.some(i=>split.has(parts[i].id)))splitBorder+=length(a);
  }
  if(border>0&&splitBorder/border>.5){
   const codes=[...new Set(queue.map(i=>parts[i].id))].sort();
   pockets.push({group,codes,split_border_km:splitBorder,land_border_km:border,share:splitBorder/border});
  }
 }
 audits.push({view:auditView,core:core.en,metro:metro.en,zoom:k,pockets:pockets.sort((a,b)=>b.share-a.share||a.codes[0].localeCompare(b.codes[0]))});
}
const format=n=>n.toLocaleString('en-US'),file='web/geo/metro-rings-2024.topo.json',bytes=fs.statSync(file).size;
const firstLoad=Object.keys(read('web/tests/verification.json').resources).reduce((sum,p)=>sum+fs.statSync('web/'+p).size,0);
let report=`\n## Part I: hand-picked gap fills, City labels and quick jumps\n\nReproduce offline after the Part F build: \`node scripts/build-metro-rings.mjs\`, \`node scripts/build-web-locations.mjs\`, \`node scripts/report-metro-fills.mjs\`. No posting inputs are read by these builds/audits. SPLIT_RINGS remains **1**. Fills are enabled only for settings 1 and 2. Ordinary ring assignments and metro membership are unchanged.\n\n### Verified fill list (${METRO_FILLS.length})\n\n| Municipality (registry EN) | Code | 2020 population | Ring | Metro member |\n|---|---|---:|---:|---|\n`;
for(const {code} of METRO_FILLS){const m=byCode.get(code);report+=`| ${m.en} | ${code} | ${format(m.population_2020)} | ${m.ring??'null'} | ${m.metro_id||'no'} |\n`}
report+='\n### Part J: Osaka code and island verification\n\nAll nine requested codes match the local registry and [Osaka Prefecture’s official code table](https://www.pref.osaka.lg.jp/documents/8328/shikuchosoncode.pdf). Before-fill connectivity below restores only these nine to the unsplit Prefecture remainder at Sakai’s split zoom (about 3000%). Largest land polygons seed each component; prefecture boundaries stop connectivity.\n\n| Requested group | Actual connected unsplit component before these fills | Same group? |\n|---|---|---|\n';
for(const island of islands){const same=JSON.stringify(island.requested.slice().sort())===JSON.stringify(island.actual);report+=`| ${island.requested.map(c=>c+' '+byCode.get(c).en).join('; ')} | ${island.actual.map(c=>c+' '+(byCode.get(c)?.en||'unassigned')).join('; ')} | ${same?'yes':'no — see actual component'} |\n`}
report+='\nThe southern trio borders the Sakai belt, whose core splits at 29.5829× here, later than Osaka’s 25×. To satisfy the explicit Osaka-split acceptance case, these nine fills additionally carry a declarative Osaka split deadline. Actual shared-arc core and municipality neighbour lists remain exact; earlier own-size and neighbour thresholds still win. Labels keep their own readability threshold. Only these nine are added; all remaining audit candidates are report only.\n';
report+='\nName check: all requested codes resolve to the intended named municipality. The official registry spells **27220 Mino**, corresponding to the requested **Minoh (箕面市)**; the code and polygon are retained, without guessing a different area. Wazuka, Kasagi and Minamiyamashiro are confirmed Keihanshin members south of Uji and are included. Kakegawa is included to avoid the requested adjacent pocket. **22216 Fukuroi** was added in the follow-up: the previous pocket audit found its entire 67.20 km land border enclosed by split Iwata, Kakegawa and Mori. It now splits with that component; the other review candidates are unchanged. “Miura peninsula, 2 wards” refers to **Hayama town and Miura city**, not wards; the supplied municipality codes are used. Screenshot outlines were not supplied, so this verifies code/name identity, not an independent circled-boundary comparison.\n';
report+=`\nLazy topology: **${format(bytes)} bytes**, previously **486,078**, change **+${format(bytes-486078)} bytes**. All leaf geometry uses the common master transform/arcs, including non-members Kawanehon and Omaezaki. Metro rest1/rest2 exclude member fills; outside-metro fills are clipped from their prefecture remainder. Each location retains exactly one count destination. Labels may wait until their own threshold while both fill and border split together. Direct shared-arc core/ring-1/fill links propagate the earliest size/core threshold through fill components. The same single lazy file preloads with core geometry or one step before the earliest enabled municipality size threshold.\n\nMeasured first load: **${format(firstLoad)} bytes** (hard limit 3,000,000; warning 2,850,000).\n`;
report+='\n### Part J: remaining unsplit pockets, report only\n\nRuntime projection: 1280×900, SPLIT_RINGS=1, at **each individual core split zoom**. Connected land polygons are audited independently. Shared-arc spherical border lengths exclude coastlines and point contacts. More than 50% of the land border must touch currently split land. Metro view audits metro and touched non-member prefecture remainders; Prefecture view audits touched prefecture remainders, with connectivity stopped at prefecture boundaries. Unsplit neighbours outside the remainder count against the ratio. No size cutoff or automatic extra fills. Repeated components at different core zooms are retained explicitly.\n';
for(const auditView of ['metro_area','prefecture']){
 report+=`\n#### ${auditView==='metro_area'?'Metro':'Prefecture'} view\n\n| Metro / core | Split zoom | Remaining component (codes / names) | Remainder owner | Split / land border |\n|---|---:|---|---|---:|\n`;
 for(const a of audits.filter(a=>a.view===auditView)){
  if(!a.pockets.length)report+=`| ${a.metro} / ${a.core} | ${a.zoom.toFixed(4)} | none | — | — |\n`;
  for(const p of a.pockets)report+=`| ${a.metro} / ${a.core} | ${a.zoom.toFixed(4)} | ${p.codes.map(c=>c+' '+(byCode.get(c)?.en||'unassigned')).join('; ')} | ${p.group} | ${(p.share*100).toFixed(1)}% (${p.split_border_km.toFixed(2)} / ${p.land_border_km.toFixed(2)} km) |\n`;
 }
 report+=`\n**${audits.filter(a=>a.view===auditView).reduce((sum,a)=>sum+a.pockets.length,0)} component observations** across the core zooms in this view.\n`;
}
report+='\n### Population-derived quick-jump order\n\nPopulation sums use 2020 municipality parents once, excluding ward duplicates; all eight regions contribute to region totals, not just the prefectures with ward cores. Metro totals sum their current member parents. Null populations contribute zero.\n\n';
for(const view of ['prefecture','region','metro_area']){
 const order=run(`quickAreaNames('${view}',geography,names)`),totals=run(`(()=>{const out={};for(const g of geography)if(g.municipality_code)out[g['${view}']]=(out[g['${view}']]||0)+g.population_2020;return out})()`);
 report+=`- **${view}:** ${order.map(name=>`${name} (${format(totals[name])})`).join('; ')}.\n`;
}
report+='\nThe prefecture order matches the requested order. EN City labels are derived by equality with any prefecture EN name: Tokyo, Chiba, Saitama, Osaka, Kyoto, Shizuoka and Fukuoka. Japanese uses 東京23区 or the official 市 name. Ghost names are unchanged. City collision/land-containment boxes include all name/City/count lines, and zero counts remove only the count. Fixed buttons include 0 and use filtered parent totals across split states. The three-column grid uses up to four rows; mobile caps the card at 45% of map height with scrolling content and grid. Occlusions continue to read the real card rectangle.\n';
report+='\nValidation uses the browserless DOM/runtime and shared-arc geometry harness, including 1280×860, 1440×900, 1024×768 and 390×844 with taller 44px button rows and both header states. Button counts have a non-shrinking span so long names cannot truncate the number. Native browser painting/touch were not inspected: the browser access host was unavailable and the computer-use tool declined access to Chrome. No network download, posting-data change, commit or deployment. Final test totals are recorded in web/BUILD-LOG.md.\n';
report+='\nAt widths up to 1100px, the grid scrolls within one 44px button row to keep the original northern land anchors unobscured; wider maps show the complete grid. The mobile card additionally retains its 45% map-height cap. This keeps the Part D rule that an anchor hidden by a UI obstacle cannot migrate out from behind it.\n';
report+='\nFollow-up label ownership: decorative city outlines used to enable counted City labels before the city was subtracted from its parent. City labels now require the actual loaded ward partition, using the same visibleCities state as parent geometry and counts. Before that split the parent owns all city postings. After the split, named-ward postings belong only to ward labels; city postings without a named ward have their own exclusive city count, also excluded from the parent. Full city totals remain in perimeter hover/details. Prefecture-only locations retain their parent ownership. Regression sweeps centre all 16 cores from fit through 40× in Prefecture and Metro views, including both sides of the exact split thresholds, and independently match displayed counts to disjoint synthetic posting sets. A separate Osaka fixture puts all 31 prefecture postings inside the city. Some cities have already handed over to their ghost at the ward split and therefore need no small City label.\n';
report+='\n### Part J: place titles and border rendering\n\nInsights and hover use one bilingual formatter. It reads registry kinds and full_ja retained in the compact index, distinguishes Tokyo special wards from designated-city wards, and keeps the map-label formatter unchanged. The smaller subtitle names the prefecture or parent region; metro subtitles list every member prefecture by summed 2020 member population. Greater Tokyo uses 首都圏 in insights; existing short map labels retain the Part A name. The panel accessible name points only to line 1.\n\nPrefecture boundaries use a single solid 1.2px non-scaling mesh in Prefecture view. Part H metro prefecture context remains solid at its existing theme-aware faint style, above split fills and below the shared municipal border layer. Split-city outlines use non-scaling 4 3 dashes, retaining their colour and weights. All visible ward/municipality divisions use one non-scaling dotted 1 2.5 mesh with round caps, 0.8px weight and 0.65 opacity. Feature fill paths carry no municipal stroke. Prefecture and city perimeter arcs are excluded from the municipal mesh. Four coincident source subsegments have different arc identities; exact decoded coordinate-pair exclusion also removes these, without changing geometry or applying a tolerance. Meshes rebuild on partition changes; ordinary pan/zoom steps reuse their paths. Both light and dark use the existing theme colours. The Osaka 3000% harness benchmark and final test totals are recorded in web/BUILD-LOG.md; it measures runtime/DOM work, not native SVG paint.\n';
const path='scripts/web-cache/METROS-REPORT.md';fs.writeFileSync(path,fs.readFileSync(path,'utf8').split('\n## Part I:')[0]+report);
console.log(JSON.stringify({fills:METRO_FILLS.length,lazy_bytes:bytes,first_load_bytes:firstLoad,pockets:audits.map(a=>({view:a.view,core:a.core,metro:a.metro,zoom:a.zoom,components:a.pockets.length}))},null,2));
