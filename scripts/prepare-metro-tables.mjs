// Extract official public tables into a small, reviewable build input.
// First run extract-metro-pdf.mjs; see METROS-REPORT.md for source downloads.
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),xlsx=require('./web-cache/metros-raw/xlsx.cjs');
export function csv(text){
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(!quoted&&(c===','||c==='\n')){row.push(value.replace(/\r$/,''));value='';if(c==='\n'){rows.push(row);row=[]}}else value+=c}
 if(value||row.length){row.push(value);rows.push(row)}return rows;
}
const workbook=name=>{const w=xlsx.read(fs.readFileSync('scripts/web-cache/metros-raw/'+name),{type:'buffer'});return xlsx.utils.sheet_to_json(w.Sheets[w.SheetNames[0]],{header:1})};
const population=Object.fromEntries(workbook('municipality-populations.xls').filter(r=>/^\d{5}$/.test(r[0])).map(r=>[r[0],{ja:r[1],population:r[2]}]));
const totals=Object.fromEntries(workbook('metro-populations.xls').filter(r=>r[2]?.includes('大都市圏')).map(r=>[r[2].trim(),r[10]]));
const pages=JSON.parse(fs.readFileSync('scripts/web-cache/metros-raw/membership-text.json'));
// The PDF's malformed ToUnicode table returns glyph IDs. These ten consecutive
// digit glyphs and the alternate fullwidth 7 were checked against rendered pages.
const codes=(page,predicate)=>[...pages[page-1].filter(predicate).map(x=>x.text).join('').replace(/[㻜-㻥]/g,c=>String(c.charCodeAt(0)-0x3edc)).replaceAll('䠓','7').matchAll(/\d{5}/g)].map(m=>m[0]);
const specs=[
 ['greater-tokyo','Greater Tokyo','関東大都市圏',193,['13100','14100','14130','14150','12100','11100'],[...codes(1,x=>x.y<300),...codes(2,()=>true)]],
 ['keihanshin','Keihanshin','近畿大都市圏',135,['27100','27140','28100','26100'],codes(4,()=>true)],
 ['chukyo','Chūkyō (Nagoya)','中京大都市圏',85,['23100'],codes(3,x=>x.y<400)],
 ['fukuoka-kitakyushu','Fukuoka–Kitakyushu','北九州・福岡大都市圏',64,['40130','40100'],codes(5,x=>x.y<400)],
 ['shizuoka-hamamatsu','Shizuoka–Hamamatsu','静岡・浜松大都市圏',17,['22100','22130'],codes(3,x=>x.y>400&&x.y<610)],
 ['sapporo','Sapporo','札幌大都市圏',14,['01100'],codes(1,x=>x.y>540)],
];
const metros=specs.map(([id,en,ja,count,central,c])=>{
 if(c.length!==count||new Set(c).size!==count)throw Error(`${id}: expected ${count}, got ${c.length}`);
 const members=c.sort().map(code=>{if(!population[code])throw Error('Missing census code '+code);return {code,...population[code]}});
 const sum=members.reduce((s,m)=>s+m.population,0);
 if(sum!==totals[ja])throw Error(`${id} population ${sum} != ${totals[ja]}`);
 return {id,en,ja,central,members,population:sum};
});
const rows=csv(fs.readFileSync('scripts/web-cache/metros-work/abr/mt_city_all.csv','utf8'));
const fields=rows.shift();const municipalities=rows.filter(r=>r[0]&&!r[14]).map(r=>Object.fromEntries(fields.map((k,i)=>[k,r[i]||''])));
fs.writeFileSync('scripts/web-cache/metro-source-tables.json',JSON.stringify({retrieved:'2026-11-28',censusDate:'2015-10-01',membershipSource:'https://www.stat.go.jp/data/kokusei/2015/final/pdf/r03-01.pdf',municipalitySource:'https://data.address-br.digital.go.jp/mt_city/mt_city_all.csv.zip',populationSource:'https://www.stat.go.jp/data/kokusei/2015/final/excel/01-06.xls',totalsSource:'https://www.e-stat.go.jp/stat-search/file-download?statInfId=000031784290&fileKind=0',metros,municipalities}));
console.log(metros.map(m=>[m.id,m.members.length,m.population]));console.log('Official ABR records',municipalities.length);
