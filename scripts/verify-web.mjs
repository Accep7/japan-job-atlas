import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('web');
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const files=walk(root),privatePrefix='raw'+'_',forbidden=[privatePrefix,'job'+'_description'];
const hits=files.filter(f=>forbidden.some(s=>fs.readFileSync(f,'utf8').includes(s)));
assert.deepEqual(hits,[],'Disallowed identifiers in public files');
const columns=JSON.parse(fs.readFileSync('web/data/schema.json')).columns;
const postings=JSON.parse(fs.readFileSync('web/data/postings.json'));
for(const p of postings){assert.deepEqual(Object.keys(p),Object.keys(columns));for(const k of Object.keys(p))assert.ok(!k.startsWith(privatePrefix))}
for(const s of JSON.parse(fs.readFileSync('web/data/skills.json')))assert.deepEqual(Object.keys(s),['posting_key','kind','skill','skill_category']);
const html=fs.readFileSync('web/index.html','utf8');
const firstLoad=['index.html','assets/style.css','assets/app.js','assets/config.js','assets/i18n.js','assets/logic.js','assets/map-layout.js','vendor/d3-7.9.0.min.js','vendor/topojson-client-3.1.0.min.js','vendor/papaparse-5.5.3.min.js','data/schema.json','data/meta.json','data/postings.json','data/skills.json','geo/metro-names.json','geo/metro-areas.topo.json','geo/metro-manifest.json','data/location-index.json','geo/lakes-fit.topo.json'];
for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g)){const url=match[1];if(url.startsWith('#')||url.startsWith('data:'))continue;assert.ok(!url.startsWith('http'),'HTML must have relative resources');assert.ok(fs.existsSync(path.join(root,url)),url)}
const resources=Object.fromEntries(firstLoad.map(p=>[p,fs.statSync(path.join(root,p)).size]));
const total=Object.values(resources).reduce((a,n)=>a+n,0);assert.ok(total<=3_000_000,`${total} exceeds 3 MB`);
if(total>2_850_000)console.warn(`First load ${total} exceeds the 2.85 MB warning threshold (3 MB hard budget)`);
// One national shared-arc source; every ward resource stays lazy.
for(const[file,limit]of [['metro-areas.topo.json',1_200_000],...JSON.parse(fs.readFileSync('web/geo/metro-manifest.json')).wards.map(w=>[w.url,250_000])])assert.ok(fs.statSync('web/geo/'+file).size<limit);
const ringEntry=JSON.parse(fs.readFileSync('web/geo/metro-manifest.json')).rings;
assert.ok(!ringEntry.municipalities,'Ring lists stay in the lazy topology');
assert.ok(!firstLoad.includes('geo/pan-border-sketch.json'),'Debug trace stays lazy');
const ringFile=path.join(root,'geo',ringEntry.url),lazyRingBytes=fs.statSync(ringFile).size;
assert.ok(lazyRingBytes<750_000,'Lazy rings resource exceeds its budget');
assert.ok(!firstLoad.includes('geo/'+ringEntry.url),'Rings must remain lazy');
const ringTopology=JSON.parse(fs.readFileSync(ringFile));
for(const object of [ringEntry.object,...Object.values(ringEntry.remainders)])assert.ok(ringTopology.objects[object],object);
const result={date:'2026-11-29',public_field_scan_hits:hits.length,public_export_columns:Object.keys(columns).length,postings:postings.length,unmatched:JSON.parse(fs.readFileSync('web/geo/match-report.json')).unmatched,first_load_budget_bytes:3_000_000,first_load_warning_bytes:2_850_000,first_load_bytes:total,first_load_MB:Number((total/1_000_000).toFixed(3)),resources,browser_visual_QA:'Browserless DOM, geometry and camera regression tests; native browser painting and touch were not inspected.'};
result.lazy_municipality_bytes=lazyRingBytes;
fs.writeFileSync('web/tests/verification.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
