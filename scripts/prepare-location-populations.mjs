// Public 2020 Census table 1-1. Download with fetch-metro-sources.mjs first.
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),xlsx=require('./web-cache/metros-raw/xlsx.cjs');
const workbook=xlsx.read(fs.readFileSync('scripts/web-cache/metros-raw/census2020-population.xlsx'),{type:'buffer'});
const rows=xlsx.utils.sheet_to_json(workbook.Sheets.b01_01,{header:1});
const populations=Object.fromEntries(rows.filter(r=>['0','1','2','3'].includes(r[0])&&/^\d{5}$/.test(r[5])&&Number.isFinite(r[7])).map(r=>[r[5],r[7]]));
if(populations['06201']!==247590||populations['13206']!==262790||populations['34208']!==37655)throw Error('Unexpected Census columns');
fs.writeFileSync('scripts/web-cache/census-2020-populations.json',JSON.stringify({source_url:'https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032142402&fileKind=0',table:'2020 Census population basic tabulation, table 1-1; current 2020 boundaries (excludes old-municipality rows)',census_date:'2020-10-01',retrieved:'2026-11-28',populations}));
console.log('2020 municipality/ward populations',Object.keys(populations).length);
