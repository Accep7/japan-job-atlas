// Offline conversion. No source rows or posting-specific decisions belong here.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const json=p=>JSON.parse(read(p));
const ctx={}; vm.createContext(ctx);
vm.runInContext(read('web/vendor/papaparse-5.5.3.min.js'),ctx);
const csv=text=>{
  const r=ctx.Papa.parse(text.replace(/^\uFEFF/,''),{header:true,skipEmptyLines:'greedy'});
  assert.equal(r.errors.length,0,'Invalid CSV');
  assert(!Object.keys(r.meta.renamedHeaders||{}).length,'Duplicate headers');
  return {rows:r.data,fields:r.meta.fields};
};
const sourceText=read('data/clean/postings.csv'), skillText=read('data/clean/posting_skills.csv');
const {rows:postings,fields:sourceFields}=csv(sourceText);
const {rows:skills,fields:skillFields}=csv(skillText);
const guide=read('web/templates/IMPORT-GUIDE.md').split(/^## 7\./m)[0];
// Uses the app's geography module read-only; never invoke a build script.
const logicText=read('web/src/data/geography.js');
const logic=await import(new URL('../web/src/data/geography.js',import.meta.url));
const lookup=json('web/data/municipalities.json'), index=json('scripts/web-cache/location-index.json');
const names=json('web/geo/metro-names.json');
names.wards=lookup.municipalities.filter(m=>m.parent_city);
const remainders=json('web/geo/metro-areas.topo.json').objects.remainders.geometries.map(g=>g.properties);
const geography=logic.createGeography(lookup,names,remainders);
const indexCodes=new Set([...index.municipalities,...index.wards].map(m=>String(m.code||m[0])));
const fold=v=>String(v??'').normalize('NFKC').trim().toLowerCase();
const missing=v=>['','not stated','undisclosed','unknown','n/a','none','-','—','非公開','不明','応相談','negotiable'].includes(fold(v));
const clean=v=>missing(v)?'':String(v).trim();
const norm=v=>clean(v)||null;
const num=v=>clean(v)===''?null:Number(v);
const prefByName=new Map(lookup.prefectures.flatMap(p=>[p.en,p.ja,p.code].map(n=>[fold(n),p])));
const aliases=m=>[m.en,m.ja,m.full_ja,m.romaji,...(m.aliases||[])].filter(Boolean).map(fold);
const issues=[], locationIssues=[];
function resolve(row,mode){
  const city=clean(row[`location_${mode}_city`]), ward=clean(row[`location_${mode}_ward`]);
  if(!city||['remote','japan','全国'].includes(fold(city)))return '';
  const pref=prefByName.get(fold(row.prefecture));
  let candidates=lookup.municipalities.filter(m=>!m.parent_city&&aliases(m).includes(fold(city)));
  const within=candidates.filter(m=>m.prefecture===pref?.code);
  if(within.length)candidates=within;
  // Never use population ranking or the importer's best-guess resolver.
  if(candidates.length===1){
    const m=candidates[0];
    if(ward&&fold(ward)!=='remote'){
      const wards=lookup.municipalities.filter(w=>w.parent_city===m.code&&aliases(w).includes(fold(ward)));
      if(wards.length===1)return wards[0].code;
      locationIssues.push({id:row.key,mode,reason:'Ward not exact; retained municipality precision',city,ward});
    }
    return m.code;
  }
  // Only an explicit prefecture name can become a prefecture-only code.
  const explicit=prefByName.get(fold(city));
  if(explicit&&!candidates.length)return explicit.code+'000';
  locationIssues.push({id:row.key,mode,reason:'No unique exact municipality; code left blank',city,ward});
  return '';
}
function locationText(row,mode,code){
  const city=clean(row[`location_${mode}_city`]),ward=clean(row[`location_${mode}_ward`]);
  if(!city)return mode==='actual'?'Undisclosed':'';
  const g=logic.locationByCode(code,geography);
  return [...new Set([city,ward&&fold(ward)!=='remote'?ward+'-ku':'',g?.prefecture].filter(Boolean))].join(', ');
}
const exclusion=row=>/業務委託|freelance/i.test(row.employment_type_jp)?'Freelance / 業務委託':/パート|アルバイト|バイト|part[ -]?time/i.test(row.employment_type_jp)?'Part-time / arubaito':null;
const excluded=postings.filter(exclusion), kept=postings.filter(p=>!exclusion(p));
assert(kept.length<=10000,'Import exceeds 10,000 rows');
const keys=new Set(postings.map(p=>p.key)); assert.equal(keys.size,postings.length,'Duplicate source keys');
const kindPresent=skillFields.includes('kind');
const skillMap=new Map(); let duplicates=0;
const skillInputCounts={Must:0,Welcome:0};
for(const s of skills){
  assert(keys.has(s.posting_key),'Orphan skill posting_key');
  const kind=kindPresent?({must:'Must',welcome:'Welcome'}[fold(s.kind)]):'Must';
  assert(kind,'Unrecognised skill kind'); assert(s.skill.trim(),'Empty skill');
  assert(!s.skill.includes('|'),'Skill name contains the list delimiter');
  skillInputCounts[kind]++;
  if(!skillMap.has(s.posting_key))skillMap.set(s.posting_key,{Must:new Map(),Welcome:new Map()});
  const group=skillMap.get(s.posting_key)[kind], k=fold(s.skill);
  if(group.has(k))duplicates++; else group.set(k,s.skill);
}
const mappings=[
 ['id','key','Unchanged unique ID'],['title','title','Required; unchanged'],['location','location_actual_city, location_actual_ward','Actual text only; Undisclosed when absent'],
 ['location_assumed','location_assumed_city, location_assumed_ward','Assumed evidence kept separate'],
 ['location_code','location columns','Finest assumed code; finer actual ward if same municipality'],
 ['location_actual_code','location_actual_city, location_actual_ward','Unique exact official match only'],
 ['location_assumed_code','location_assumed_city, location_assumed_ward','Unique exact official match only'],
 ['prefecture','prefecture','Optional context; unchanged'],['url','url','Unchanged http(s) URL'],['site','site','Unchanged'],['company','company_clean','Unchanged, including anonymous placeholders'],
 ['salary','salary_min_m, salary_max_m','Annual XM–YM / from XM; no invented numeric bounds'],
 ['salary_min','salary_min_m','Millions JPY; preserves a missing lower bound'],['salary_max','salary_max_m','Millions JPY; preserves a missing upper bound'],
 ['experience','years_min','No experience or N+ years'],['jp_level','jp_level, jlpt_required','Explicit level followed by JLPT Nx'],
 ['en_level','en_level, toeic_required','Explicit level followed by representative TOEIC bucket lower bound'],
 ['employment_type','employment_type_jp','Unchanged Japanese full-time employment category'],['work_style','work_style','Canonical value; missing blank'],
 ['skills_must','posting_skills: Must','Pipe list; deduplicated per posting/kind by case and width'],['skills_welcome','posting_skills: Welcome','Pipe list; same rule'],
 ['role_family','role_family','As-is'],['industry','industry','As-is'],['data_domain','data_domain_clean','Semicolons become pipes'],
 ...['company_origin','employment_source','employment_type_basis','employment_source_basis'].map(k=>[k,k,'Canonical value; missing blank']),
 ['required_keywords','posting_skills: Must','"Power BI" when it is among the required skills; else blank'],
 ['transfer_risk','transfer_risk, transfer_evidence','Stated values only; worst-case guesses (evidence "not mentioned") become blank'],
 ['seniority','seniority_clean','Guide value (Junior/Mid/Senior/Manager+); missing blank'],['education','education','Guide value; Not stated becomes blank'],['work_model','work_model','Guide value (In-house/Client projects/Dispatch); missing blank'],
 ['focus_duty','pbi_duty','Guide keyword-duty name'],['focus_direct_duty','pbi_direct_duty','Guide keyword-duty name']
];
const headers=mappings.map(m=>m[0]);
// The guide mentions separate codes without spelling out their headers; use the
// existing logic.js / COLUMNS.md actual/assumed code names, explicitly reported.
for(const h of headers.filter(h=>!['location_actual_code','location_assumed_code'].includes(h)))assert(guide.includes('`'+h+'`'),'Column absent from guide: '+h);
const consumed=new Set(mappings.flatMap(m=>m[1].split(', ')).filter(k=>sourceFields.includes(k)));
consumed.add('salary_band'); consumed.add('years_bucket'); // audited derived classifications
const dropped=sourceFields.filter(k=>!consumed.has(k));
const toeicScore={'0-470':0,'475-730':475,'735-860':735,'865+':865};
// The clean data keeps the old buckets; the atlas now uses the official TOEIC levels (2026-12-02).
const toeicNow={'0-470':'<470','475-730':'470-725','735-860':'730-855','865+':'860+'};
const output=kept.map(p=>{
  assert(clean(p.title),'Missing title'); assert(p.key,'Missing key');
  if(p.url)assert(['https:','http:'].includes(new URL(p.url).protocol),'Invalid URL');
  const actual=resolve(p,'actual'),assumed=resolve(p,'assumed');
  for(const code of [actual,assumed].filter(Boolean))assert(/^\d{5}$/.test(code)&& (indexCodes.has(code)||code.endsWith('000')),'Invalid official code');
  const a=logic.locationByCode(actual,geography),b=logic.locationByCode(assumed,geography);
  const code=a?.ward_code&&a.municipality_code===b?.municipality_code?actual:assumed||actual;
  const lo=num(p.salary_min_m),hi=num(p.salary_max_m);
  for(const n of [lo,hi,num(p.years_min)])assert(n===null||(Number.isFinite(n)&&n>=0),'Invalid numeric source');
  assert(lo===null||hi===null||lo<=hi,'Reversed salary');
  const jp=clean(p.jp_level),en=clean(p.en_level),jlpt=clean(p.jlpt_required),toeic=clean(p.toeic_required);
  if(toeic)assert(Object.hasOwn(toeicScore,toeic),'Unknown TOEIC bucket');
  const r={id:p.key,title:p.title,location:locationText(p,'actual',actual),location_assumed:locationText(p,'assumed',assumed),location_code:code,location_actual_code:actual,location_assumed_code:assumed,prefecture:p.prefecture,url:p.url,site:p.site,company:p.company_clean,
    salary:lo===null?'':hi===null?`from ${lo}M`:`${lo}M–${hi}M`,salary_min:lo??'',salary_max:hi??'',experience:clean(p.years_min)===''?'':Number(p.years_min)===0?'No experience':`${p.years_min}+ years`,
    jp_level:[jp,jlpt?'JLPT '+jlpt:''].filter(Boolean).join('; '),en_level:[en,toeic?'TOEIC '+toeicScore[toeic]:''].filter(Boolean).join('; '),employment_type:p.employment_type_jp,work_style:clean(p.work_style),
    skills_must:[...(skillMap.get(p.key)?.Must.values()||[])].join('|'),skills_welcome:[...(skillMap.get(p.key)?.Welcome.values()||[])].join('|'),
    role_family:p.role_family,industry:p.industry,data_domain:p.data_domain_clean.split(';').map(clean).filter(Boolean).join('|'),focus_duty:p.pbi_duty,focus_direct_duty:p.pbi_direct_duty};
  for(const k of ['company_origin','employment_source','transfer_risk','employment_type_basis','employment_source_basis'])r[k]=clean(p[k]);
  // Transfer risk: stated values only. The survey filled silence with a worst-case guess from the location basis; those rows become blank (Not stated).
  if(/^(?:not mentioned|not stated)?$/i.test(clean(p.transfer_evidence)))r.transfer_risk='';
  // Required keyword: Power BI listed among the posting's required skills (spelled "Power BI" in all of them).
  r.required_keywords=(skillMap.get(p.key)?.Must ? [...skillMap.get(p.key).Must.values()] : []).some(s=>/^power ?bi$/i.test(String(s).trim()))?'Power BI':'';
  r.seniority=clean(p.seniority_clean);r.education=clean(p.education);r.work_model=clean(p.work_model);
  for(const [k,ok] of [['seniority',['Junior','Mid','Senior','Manager+']],['education',['High school','Associate / vocational','Bachelor','Master','Doctorate','None required']],['work_model',['In-house','Client projects','Dispatch']]])assert(r[k]===''||ok.includes(r[k]),`Unexpected ${k} value: ${r[k]}`);
  return r;
});
const outDir=path.join(root,'datasets'); fs.mkdirSync(outDir,{recursive:true});
const outputPath=path.join(outDir,'powerbi.csv');
fs.writeFileSync(outputPath,'\uFEFF'+ctx.Papa.unparse({fields:headers,data:output.map(r=>headers.map(h=>r[h]??''))},{newline:'\r\n'})+'\r\n','utf8');
const bytes=fs.readFileSync(outputPath); assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');
const decoded=csv(bytes.toString('utf8')); assert.equal(decoded.rows.length,kept.length); assert.deepEqual([...decoded.fields],headers);
for(let i=0;i<output.length;i++)for(const h of headers)assert.equal(decoded.rows[i][h],String(output[i][h]??''),'CSV cell failed to round-trip');

// Independent decoder for the deliberately narrow, canonical syntax emitted
// above. This is a guide-rules audit, not a claim to implement a general parser.
const salaryBand=(lo,hi)=>{const n=lo??hi;return n===null?null:n<4?'<4':n<6?'4-6':n<8?'6-8':n<10?'8-10':'10+'};
const yearsBucket=n=>n===null?null:n<1?'<1':n<3?'1-2':n<5?'3-4':'5+';
const levels=['None required','Basic','Conversational','Business','Fluent','Native'];
function language(text){const parts=text.split(';').map(s=>s.trim());return levels.find(l=>parts.includes(l))||null}
const set=v=>[...new Set(v.map(fold))].sort();
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const mismatch={};
function compare(p,field,before,after,reason){
  mismatch[field]??=0;
  if(!equal(before,after)){mismatch[field]++;issues.push({id:p.key,field,before,after,reason});}
}
for(let i=0;i<kept.length;i++){
  const p=kept[i],r=decoded.rows[i]; assert.equal(r.id,p.key);
  const lo=num(r.salary_min),hi=num(r.salary_max);
  compare(p,'salary_min_m',num(p.salary_min_m),lo,''); compare(p,'salary_max_m',num(p.salary_max_m),hi,'');
  // Check annual text as well as the documented numeric alternative.
  if(r.salary){const vals=[...r.salary.matchAll(/(\d+(?:\.\d+)?)M/g)].map(m=>Number(m[1]));assert.equal(vals[0],lo);assert.equal(vals[1]??null,hi);}
  compare(p,'salary_band',norm(p.salary_band),salaryBand(lo,hi),'Existing source band versus lower numeric bound (upper if lower absent); guide does not specify band calculation. Band-only source rows cannot be reconstructed without inventing pay.');
  const years=r.experience==='No experience'?0:r.experience?Number(r.experience.match(/^(\d+(?:\.\d+)?)\+ years$/)[1]):null;
  compare(p,'years_min',num(p.years_min),years,'');compare(p,'years_bucket',norm(p.years_bucket),yearsBucket(years),'');
  compare(p,'jp_level',norm(p.jp_level),language(r.jp_level),'Explicit classified level takes priority over certification; guide does not specify precedence.');
  compare(p,'jlpt_required',norm(p.jlpt_required),r.jp_level.match(/JLPT (N[1-5])/i)?.[1]||null,'');
  compare(p,'en_level',norm(p.en_level),language(r.en_level),'Explicit classified level takes priority over score; guide does not specify precedence.');
  const score=r.en_level.match(/TOEIC (\d+)/)?.[1];
  compare(p,'toeic_required',toeicNow[norm(p.toeic_required)]??norm(p.toeic_required),score===undefined?null:+score<470?'<470':+score<730?'470-725':+score<860?'730-855':'860+','Representative score preserves bucket only; original exact score unavailable in clean column.');
  for(const [kind,col] of [['Must','skills_must'],['Welcome','skills_welcome']]){
    const expected=skills.filter(s=>s.posting_key===p.key&&(!kindPresent?kind==='Must':fold(s.kind)===fold(kind))).map(s=>s.skill);
    compare(p,col,set(expected),set(r[col]?r[col].split('|'):[]),'Case/width normalized sets; original spellings retained in output.');
  }
  const primary=logic.locationByCode(r.location_code,geography);
  for(const field of ['prefecture','region','metro_area'])compare(p,field,norm(p[field]),primary?.[field]||null,'Official municipality-code geography replaces old assumed geography labels.');
  for(const mode of ['actual','assumed']){
    const g=logic.locationByCode(r[`location_${mode}_code`],geography);
    compare(p,`location_${mode}_city`,norm(p[`location_${mode}_city`]),g?.municipality_code?g.city:null,'Exact actual and assumed municipality contexts preserved separately.');
    compare(p,`location_${mode}_ward`,fold(p[`location_${mode}_ward`])==='remote'?null:norm(p[`location_${mode}_ward`]),g?.ward||null,'Remote is a work-style marker, not a ward; no ward code invented.');
    const baseline=logic.locate(p,mode==='actual'?'stated':'assumed',geography);
    for(const field of ['prefecture','region','metro_area'])compare(p,`${mode}_${field}`,baseline?.[field]||null,g?.[field]||null,'Exact code lookup versus existing clean-format geography resolver; ambiguous or conflicting evidence is not guessed.');
  }
  // Exercise the real location-code import path on the actual emitted columns.
  const resolved=logic.resolvePostingLocations(r,geography); assert.equal(resolved.errors.length,0,'Real location resolver rejected output');
  for(const k of ['location_code','location_actual_code','location_assumed_code'])compare(p,`real_resolver_${k}`,r[k]||null,resolved.posting[k]||null,'');
}
const realParserAvailable=Object.keys(logic).filter(k=>/import|upload|parse/i.test(k));
for(const field of ['salary_min_m','salary_max_m','salary_band','years_min','years_bucket','jp_level','jlpt_required','en_level','toeic_required','skills_must','skills_welcome'])assert.equal(mismatch[field],0,'Unexpected classified-field mismatch: '+field);
const md=v=>String(v??'∅').replaceAll('|','\\|').replaceAll('\n',' ');
const table=(heads,rows)=>[heads,heads.map(()=>'---'),...rows].map(row=>'| '+row.map(md).join(' | ')+' |').join('\n');
const counts={Must:0,Welcome:0};for(const p of kept)for(const kind of ['Must','Welcome'])counts[kind]+=skillMap.get(p.key)?.[kind].size||0;
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const report=`# Power BI conversion report

Run offline with \`node scripts/convert-powerbi-to-import.mjs\`. Only datasets/powerbi.csv and datasets/powerbi-conversion-report.md are written. No network or commits. Source rows and exception details stay in this ignored directory.

## Counts and exclusions

- Source postings: ${postings.length}; source skill rows: ${skills.length}.
- Output postings: ${output.length}; excluded: ${excluded.length}; no other rows dropped.
- Row limit: ${output.length} <= 10,000 (asserted).
- UTF-8 BOM (EF BB BF), CRLF CSV; re-read successfully with ${headers.length} columns, unique IDs and valid http(s) URLs.

${table(['ID','Employment type','Exclusion reason'],excluded.map(p=>[p.key,p.employment_type_jp,exclusion(p)]))}

## Column mapping

${table(['Import column','Clean source','Conversion'],mappings)}

Separate location_actual_code / location_assumed_code headers are implied by guide section 2's “separate actual/assumed codes” and use the established COLUMNS.md / logic.js names. No location_actual_city/ward or location_assumed_city/ward columns are emitted. A missing actual location is represented by the accepted Undisclosed placeholder, with an empty actual code; assumed evidence never fills the actual column. Source prefecture is context, often for the assumed location; a globally unique actual municipality can resolve in a different prefecture. Exact ward matches use their official five-digit codes; Remote in a ward cell is not a ward. All generated codes are checked against local references. No population-based or fuzzy matching.

Salary uses explicit annual text and numeric salary_min / salary_max alternatives (millions JPY). Numeric columns preserve open bounds, including an upper-bound-only value without inventing a minimum. JLPT is appended to the explicit Japanese level. TOEIC uses the lower endpoint of the existing bucket, not an assertion of the original exact score.

## Columns kept out

These source columns are not carried as import columns (renamed/combined fields appear in the mapping above). salary_band and years_bucket are derived and audited rather than exported:

${dropped.map(k=>'- '+k).join('\n')}

Guide section 6 now defines seniority, education and work_model (added 2026-11-29); they are carried as fixed categories. workplace_owner, other_languages, location_basis and client_named have no guide columns and are omitted. Missing fixed categories become blank. Private raw/evidence columns are never copied into the CSV. Skills skill_category and raw_text have no target columns and are omitted.

## Skills

- Source columns: ${skillFields.join(', ')}.
- Must/welcome marker: ${kindPresent?'kind = Must / Welcome':'absent; all assigned to Must'}.
- Source counts: Must ${skillInputCounts.Must}, Welcome ${skillInputCounts.Welcome}.
- Repeated posting × kind × case/width-normalized skill entries removed: ${duplicates} (across all source postings).
- Output unique memberships: Must ${counts.Must}, Welcome ${counts.Welcome}; total ${counts.Must+counts.Welcome}.
- Skill rows attached to excluded postings: ${skills.filter(s=>excluded.some(p=>p.key===s.posting_key)).length}.
- Orphan skill rows: 0 (asserted). Skill names preserve first source spelling; no synonym mapping; lists use pipes. Deduplication applies independently to Must and Welcome.

## Round-trip verification

Each emitted CSV row is re-read and interpreted using the canonical subset of guide syntax emitted here. Missing source categories are compared as null. Skills comparisons use sets normalized for case/width as the guide requires. Location fields are decoded with the real local locationByCode function. Per-mode geography is additionally compared against the current clean-format locate function. Global geography compares to the source's stored prefecture/region/metro fields.

${table(['Field','Mismatch count'],Object.entries(mismatch))}

### Intentional differences and specification limits

The guide does not define salary-band boundary selection (minimum versus midpoint), or precedence between explicit language level and certification/score. This audit follows the source's lower-bound salary rule and preserves the explicit language category alongside JLPT/TOEIC; these checks are conditional on that interpretation. No general raw-text parser result is claimed.

All nonzero comparisons are listed below. Salary/experience/language/skill classifications have zero mismatches (asserted). Differences are limited to geography: old metro labels are replaced by current code-derived labels; unique actual cities in a different prefecture from assumed evidence use their own prefecture; two ambiguous actual municipality names retain text with no code. The existing clean-format resolver can instead fall back to the assumed prefecture when actual-city context conflicts. That baseline behavior is reported, not reproduced by inventing an actual code. Case/width deduplication, missing-value normalization, and Remote ward-marker removal are intentional. No postings are removed for these differences.

${table(['ID','Field','Source','Decoded','Explanation'],issues.map(x=>[x.id,x.field,Array.isArray(x.before)?JSON.stringify(x.before):x.before,Array.isArray(x.after)?JSON.stringify(x.after):x.after,x.reason]))}

### Location resolution diagnostics

${locationIssues.length?table(['ID','Mode','City','Ward','Decision'],locationIssues.map(x=>[x.id,x.mode,x.city,x.ward,x.reason])):'No unresolved exact municipality/ward matches.'}

### Real importer

Current logic.js exports matching parse/import/upload names: ${realParserAvailable.join(', ')}. Its validateUpload requires key and a separate posting_key/kind/skill table and does not parse salary/experience/skills_must/id as the new format. A single-CSV guide-format parser is not implemented there, so a real full importer round-trip is unavailable. The real resolvePostingLocations path WAS run read-only on every output row and its code results compared above. No browser was used.

## Reproducibility

SHA-256 postings.csv: ${hash(sourceText)}

SHA-256 posting_skills.csv: ${hash(skillText)}

SHA-256 guide sections 1–6: ${hash(guide)}

SHA-256 geography.js: ${hash(logicText)}

SHA-256 municipalities.json: ${hash(read('web/data/municipalities.json'))}

SHA-256 location-index.json: ${hash(read('scripts/web-cache/location-index.json'))}

SHA-256 output CSV: ${hash(bytes)}
`;
fs.writeFileSync(path.join(outDir,'powerbi-conversion-report.md'),report,'utf8');
// Log aggregate counts only. Individual rows belong exclusively in ignored data.
console.log(JSON.stringify({postings:postings.length,skills:skills.length,excluded:excluded.length,output:output.length,skillsOutput:counts,mismatches:mismatch},null,2));
