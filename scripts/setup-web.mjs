import fs from 'node:fs/promises';
const dirs=['web/assets','web/data','web/geo','web/templates','web/tests/fixtures','web/vendor','scripts/web-cache'];
for(const d of dirs) await fs.mkdir(d,{recursive:true});
const files=[
 ['https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js','web/vendor/d3-7.9.0.min.js'],
 ['https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js','web/vendor/topojson-client-3.1.0.min.js'],
 ['https://cdn.jsdelivr.net/npm/papaparse@5.5.3/papaparse.min.js','web/vendor/papaparse-5.5.3.min.js'],
 ['https://cdn.jsdelivr.net/npm/d3@7.9.0/LICENSE','web/vendor/D3-LICENSE.txt'],
 ['https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/LICENSE','web/vendor/TOPOJSON-LICENSE.txt'],
 ['https://cdn.jsdelivr.net/npm/papaparse@5.5.3/LICENSE','web/vendor/PAPAPARSE-LICENSE.txt'],
 ...['s0001/prefectures.json','s0010/N03-21_13_210101.json','s0010/N03-21_27_210101.json'].map(p=>['https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/topojson/'+p,'scripts/web-cache/'+p.split('/').at(-1)])
];
await Promise.all(files.map(async([u,p])=>{const r=await fetch(u);if(!r.ok)throw Error(`${r.status} ${u}`);const b=Buffer.from(await r.arrayBuffer());await fs.writeFile(p,b);console.log(p,b.length)}));
