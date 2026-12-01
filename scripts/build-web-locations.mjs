// Public lookup only. No employer or posting fields enter this index.
import fs from 'node:fs';
import {correctMunicipalityNames} from './municipality-names.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const lookup=read('web/data/municipalities.json');
correctMunicipalityNames(lookup.municipalities);
fs.writeFileSync('web/data/municipalities.json',JSON.stringify(lookup));
// Canonical English names cover the cleaned local export. Uploads lazily read
// the full registry for Japanese, suffix forms, aliases and ambiguous names.
const index={municipalities:lookup.municipalities.filter(m=>!m.parent_city).map(m=>[m.code,m.en,m.metro_id,m.kind,m.population_2020,m.ring??null,!!m.fill,m.full_ja,...(m.subprefecture?[m.subprefecture]:[])]),wards:lookup.municipalities.filter(m=>m.parent_city).map(m=>[m.code,m.en,m.ja,m.parent_city,m.ring??null,m.full_ja])};
index.municipality_fields=['code','en','metro_id','kind','population_2020','ring','fill','full_ja','subprefecture'];
index.ward_fields=['code','en','ja','parent_city','ring','full_ja'];
fs.writeFileSync('scripts/web-cache/location-index.json',JSON.stringify(index));
const schema=read('scripts/web-cache/schema.json');
// Location vocabularies are open: the shared resolver checks the official
// registry on demand. Avoid a second, stale geography table in the schema.
delete schema.geography;
for(const key of ['location_code','location_actual_code','location_assumed_code'])schema.columns[key]={type:'string',required:false,allowed:null};
for(const k of ['location_actual_city','location_assumed_city','location_actual_ward','location_assumed_ward','metro_area'])schema.columns[k].allowed=null;
fs.writeFileSync('scripts/web-cache/schema.json',JSON.stringify(schema));

