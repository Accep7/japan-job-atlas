import {createGeography,locate,unknown,resolvePostingLocations} from '../web/assets/logic.js';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/vendor/papaparse-5.5.3.min.js','utf8'),ctx);
const parse=p=>ctx.Papa.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''),{header:true,skipEmptyLines:true}).data;
const columns='key site url title company_clean client_named location_actual_city location_actual_ward location_assumed_city location_assumed_ward prefecture region metro_area location_basis transfer_risk employment_type_jp employment_type_basis employment_source employment_source_basis workplace_owner role_family company_origin work_model work_model_basis focus_duty focus_direct_duty industry data_domain_clean seniority_clean years_min years_bucket education jp_level jlpt_required en_level toeic_required other_languages salary_min_m salary_max_m salary_band work_style location_code location_actual_code location_assumed_code'.split(' ');
const source=fs.readFileSync('data/clean/postings.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
const postings=source.map(p=>Object.fromEntries(columns.map(k=>[k,p[k.replace(/^focus_/,'pbi_')]??null])));
const skills=parse('data/clean/posting_skills.csv').map(p=>Object.fromEntries(['posting_key','kind','skill','skill_category'].map(k=>[k,p[k]||null])));
const lookup=JSON.parse(fs.readFileSync('web/data/municipalities.json'));
const names=JSON.parse(fs.readFileSync('web/geo/metro-names.json'));
names.wards=lookup.municipalities.filter(m=>m.parent_city);
for(const c of names.cities)names[c.en]=names.wards.filter(w=>w.parent_city===c.code);
const remainders=JSON.parse(fs.readFileSync('web/geo/metro-areas.topo.json')).objects.remainders.geometries.map(g=>g.properties);
const geography=createGeography(lookup,names,remainders);
let bestGuessMatches=0;const locationWarnings=[];
for(const p of postings){const r=resolvePostingLocations(p,geography);if(r.errors.length)throw Error(p.key+': '+r.errors.join('; '));if(r.bestGuess)bestGuessMatches++;locationWarnings.push(...r.warnings);for(const key of columns)if(['location_code','location_actual_code','location_assumed_code'].includes(key))p[key]=r.posting[key]??null;for(const key of ['prefecture','region','metro_area'])p[key]=r.posting[key]}
const free=new Set('key url title company_clean client_named location_actual_city location_actual_ward location_assumed_city location_assumed_ward prefecture'.split(' '));
const numeric=new Set(['years_min','salary_min_m','salary_max_m']);
const schema={columns:{},skills:{},geography};
for(const k of columns){let allowed=[...new Set(postings.flatMap(p=>Array.isArray(p[k])?p[k]:p[k]===null?[]:[p[k]]))].sort();
 // Include reviewed map outputs, never source wording or evidence.
 const path=`data/clean/maps/${k.replace(/^focus_/,'pbi_')}.csv`;if(!free.has(k)&&!numeric.has(k)&&fs.existsSync(path)){for(const r of parse(path)){const v=r[k.replace(/^focus_/,'pbi_')]??r.clean_value??r.clean;if(v&&v.length<160)allowed.push(v)}}
 const isList=postings.some(p=>Array.isArray(p[k]));
 if(isList)allowed=allowed.flatMap(v=>String(v).split(k==='other_languages'?/[,;]/:/;/).map(v=>v.trim()));
 allowed=[...new Set(allowed)].sort();schema.columns[k]={type:numeric.has(k)?'number':isList?'list (semicolon separated)':'string',required:k==='key',allowed:free.has(k)||numeric.has(k)?null:allowed};
}
schema.columns.site.allowed=null; // Source codes are open-ended for uploaded tables.
schema.columns.salary_band.allowed=null; // Custom numeric bands and unknown labels are valid for uploaded surveys.
schema.columns.prefecture.allowed=names.prefectures.map(p=>p.en);
schema.columns.region.allowed=names.regions.map(p=>p.en);
schema.columns.metro_area.allowed=names.metros.map(p=>p.en);
for(const k of ['location_actual_city','location_assumed_city','location_actual_ward','location_assumed_ward','metro_area'])schema.columns[k].allowed=null;
for(const k of ['location_code','location_actual_code','location_assumed_code'])schema.columns[k].allowed=null;
const vocabulary=parse('data/clean/maps/skills_vocabulary.csv');
schema.skills={posting_key:{type:'string',required:true},kind:{type:'string',required:true,allowed:['Must','Welcome']},skill:{type:'string',required:true,allowed:[...new Set(vocabulary.map(s=>s.skill))].sort()},skill_category:{type:'string',required:false,allowed:[...new Set(vocabulary.map(s=>s.skill_category))].sort()}};
const write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x));
write('web/data/postings.json',postings);write('web/data/skills.json',skills);write('web/data/schema.json',schema);
write('web/data/meta.json',{date:'2026-11-26',subject:{type:'keyword',label:{en:'Power BI',ja:'Power BI'}},title:{en:'{subject} job postings in Japan, Nov 2026',ja:'日本の{subject}求人・2026年11月'},postings:postings.length,skill_rows:skills.length,canonical_skills:schema.skills.skill.allowed.length});
const unmatched=[];
for(const p of postings)for(const mode of ['stated','assumed']){const prefix=mode==='stated'?'actual':'assumed',city=p['location_'+prefix+'_city'],ward=p['location_'+prefix+'_ward'],l=locate(p,mode,geography);if(!unknown(city)&&!l)unmatched.push(p.key+': city '+city);else if(l?.wards?.length&&!unknown(ward)&&!l.ward_code)unmatched.push(p.key+': '+city+'/'+ward)}
write('web/geo/match-report.json',{unmatched:[...new Set(unmatched)],best_guess_matches:bestGuessMatches,warning_count:locationWarnings.length,scope:'Municipality codes in both location variants; wards for all 16 manifest cities.'});
const csv=(cols,rows)=>ctx.Papa.unparse({fields:cols,data:rows});
fs.writeFileSync('web/templates/postings_template.csv','\uFEFF'+csv(columns,[columns.map(k=>({key:'example-1',prefecture:'Tokyo',location_assumed_city:'Tokyo',location_assumed_ward:'Minato',title:'BI Analyst',company_clean:'Example company',salary_min_m:6,salary_max_m:8,salary_band:'6-8'})[k]??'')]));
fs.writeFileSync('web/templates/posting_skills_template.csv','\uFEFF'+csv(Object.keys(schema.skills),[['example-1','Must','Power BI','BI & visualisation tool']]));
let doc='# Bring your own data\n\nUTF-8 CSV, with or without BOM. Upload both files. Data stays in browser memory. Blank optional cells become null and display as not stated. Enum values are case-insensitive and normalised on load. List cells use semicolons. Legacy pbi_duty / pbi_direct_duty headers are accepted as aliases for focus_duty / focus_direct_duty. Choose a keyword or occupation subject before loading; occupation surveys hide tool-duty controls. key and either prefecture, location_assumed_city or location are required; all other posting columns are optional. Missing actual location is excluded in stated-only mode. Salary values are millions of JPY per year. Original source links must use http(s).\n\n';
for(const [title,defs] of [['postings_template.csv',schema.columns],['posting_skills_template.csv',schema.skills]]){doc+=`## ${title}\n\n| Column | Type | Required | Allowed values |\n|---|---|---|---|\n`;for(const [k,v]of Object.entries(defs))doc+=`| ${k} | ${v.type} | ${v.required?'yes':'no'} | ${v.allowed?v.allowed.join('; '):'free text'} |\n`;doc+='\n'}
doc+='Geographic values: municipalities.json and metro-names.json. Municipality codes determine metro membership; wards for all 16 core cities. The national lookup is loaded on demand for imports. Prefecture-only locations in partially covered prefectures stay unplaced in Metro view. Canonical skill vocabulary comes from the reviewed maps.\n';
fs.writeFileSync('web/templates/COLUMNS.md',doc);
console.log(JSON.stringify({postings:postings.length,skills:skills.length,canonical_skills:schema.skills.skill.allowed.length,unmatched},null,2));

await import('./build-web-locations.mjs');
