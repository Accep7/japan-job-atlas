export const MISSING='Not stated';
export const fold=v=>String(v??'').trim().toLowerCase();
// Shared by charts and checkbox options, from highest to lowest where applicable.
export const ORDINAL_SCALES={
 salary_band:['10+','8-10','6-8','4-6','<4'],
 years_bucket:['5+','3-4','1-2','<1'],
 jp_level:['Native','Fluent','Business','Conversational','Basic','None required'],
 en_level:['Native','Fluent','Business','Conversational','Basic','None required'],
 jlpt_required:['N1','N2','N3','N4','N5'],
 toeic_required:['865+','735-860','475-730','0-470'],
 work_style:['Remote','Hybrid','On-site'],
 seniority_clean:['Manager+','Senior','Mid','Junior'],
 transfer_risk:['No','Possible','High-risk']
};
export const FILTER_FIELDS=['role_family','industry','data_domain_clean','years_bucket','jp_level','jlpt_required','en_level','toeic_required','salary_band','employment_type_jp','employment_source','company_origin','work_style','transfer_risk'];
const alphabetical=(a,b)=>fold(a).localeCompare(fold(b),'en');
const categoryValue=v=>v==null||!fold(v)?MISSING:String(v).trim();
const uniqueCategories=values=>{const m=new Map();for(const v of values)if(!m.has(fold(v)))m.set(fold(v),v);return [...m.values()]};
export function categoryValues(value){const values=(Array.isArray(value)?value:[value]).map(categoryValue);return uniqueCategories(values.length?values:[MISSING])}
export function categoryOrder(key,a,b,label=v=>v,locale='en'){
 const missing=Number(fold(a)===fold(MISSING))-Number(fold(b)===fold(MISSING));if(missing)return missing;
 const scale=ORDINAL_SCALES[key];
 if(scale){
  // Language exceptions remain just ahead of missing, even with uploaded values.
  const rank=v=>{if(['jp_level','en_level'].includes(key)&&fold(v)==='none required')return scale.length+1;const i=scale.findIndex(s=>fold(s)===fold(v));return i<0?scale.length:i};
  return rank(a)-rank(b)||alphabetical(a,b);
 }
 return fold(label(a)).localeCompare(fold(label(b)),locale);
}
export function filterOptions(rows,key,selected=[],label=v=>v,locale='en'){
 const atoms=rows.flatMap(p=>categoryValues(p[key]));
 // A stale selection must not keep an absent judgement column visible.
 if(!atoms.some(v=>fold(v)!==fold(MISSING)))return [];
 return uniqueCategories([...atoms,...selected.map(categoryValue)]).sort((a,b)=>categoryOrder(key,a,b,label,locale));
}
export const unknown=v=>v==null||['','undisclosed','unknown','not stated','n/a','remote'].includes(fold(v));
export const TOKYO_ISLANDS=new Set(['13361','13362','13363','13364','13381','13382','13401','13402','13421']);
export const NORTHERN_ISLANDS=new Set(['01695','01696','01697','01698','01699','01700']);
export const SEPARATE_ISLANDS=new Set([...TOKYO_ISLANDS,...NORTHERN_ISLANDS]);
const northernIsland=code=>code==='01695'?{en:'Shikotan',ja:'色丹島'}:['01696','01697'].includes(code)?{en:'Kunashiri',ja:'国後島'}:NORTHERN_ISLANDS.has(code)?{en:'Etorofu',ja:'択捉島'}:null;
export function postingMeta(p,lang,translate=v=>v){
 const ja=lang==='ja';return `${unknown(p.company_clean)?(ja?'企業名非公開':'Employer not disclosed'):translate(p.company_clean)} · ${unknown(p.salary_band)?(ja?'給与記載なし':'Salary not stated'):translate(p.salary_band)+(ja?' 百万円/年':' M JPY/year')}`;
}
const SOURCE_NAMES={'careercross':'CareerCross','daijob':'Daijob','daijob-specialists':'Daijob Specialists','linkedin':'LinkedIn','indeed':'Indeed','doda':'doda','bizreach':'BizReach','green':'Green','wantedly':'Wantedly','en-japan':'en Japan','rikunabi':'Rikunabi','mynavi':'Mynavi','recruit-agent':'Recruit Agent'};
export const sourceName=site=>SOURCE_NAMES[fold(site)]||String(site).replace(/[-_]+/g,' ').toLowerCase().replace(/\b\p{L}/gu,c=>c.toUpperCase());
export function sourceStats(rows){const counts=new Map();for(const p of rows){if(!p.site?.trim())continue;const code=fold(p.site.trim());counts.set(code,(counts.get(code)||0)+1)}return [...counts].map(([code,count])=>({code,name:sourceName(code),count,share:rows.length?count/rows.length*100:0})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))}
// The compact build-time index and the on-demand official lookup use one resolver.
export function createGeography(lookup,names,remainders){
 const prefs=lookup.prefectures||names.prefectures,metros=new Map(names.metros.map(m=>[m.id,m.en]));
 const rest=new Map(remainders.map(r=>[r.prefecture,r.en]));
 const members=lookup.municipalities.map(m=>Array.isArray(m)?{code:m[0],en:m[1],metro_id:m[2],prefecture:m[0].slice(0,2),kind:m[3],population_2020:m[4],ring:m[5]??null,full_ja:m[7],subprefecture:m[8],...(m[6]?{fill:true}:{})}:m);
 const byCode=new Map(members.map(m=>[m.code,m]));
 const allWards=lookup.wards?lookup.wards.map(w=>Array.isArray(w)?{code:w[0],en:w[1],ja:w[2],parent_city:w[3],ring:w[4]??null,full_ja:w[5]}:w):members.some(m=>m.parent_city)?members.filter(m=>m.parent_city):names.wards;
 const rows=members.filter(m=>!m.parent_city).map(m=>{
  const pref=prefs.find(p=>p.code===m.prefecture),core=names.cities.find(c=>c.code===m.code);
  const kind=m.kind||(/-shi$/.test(m.romaji)?'city':/-(cho|machi)$/.test(m.romaji)?'town':'village');
  return {city:core?.en||m.en,kind,full_ja:m.full_ja,subprefecture:NORTHERN_ISLANDS.has(m.code)?null:m.subprefecture,island:northernIsland(m.code),ring:m.ring??null,...(m.fill?{fill:true}:{}),municipality_code:m.code,location_code:m.code,city_rank:core||kind==='city'||kind==='special-ward-aggregate'?3:kind==='town'?2:1,population_2020:m.population_2020||0,prefecture:pref.en,prefecture_code:pref.code,region:pref.region,metro_area:metros.get(m.metro_id)||rest.get(pref.code),aliases:[m.code,m.en,m.ja,m.full_ja,m.full_ja?.replace(/[市町村区]$/,''),m.romaji,...(m.aliases||[])].filter(Boolean),wards:allWards.filter(w=>w.parent_city===m.code).map(w=>({...w,aliases:byCode.get(w.code)?.aliases||[]}))};
 });
 for(const pref of prefs){const parts=remainders.find(r=>r.prefecture===pref.code);rows.push({city:pref.en,prefecture:pref.en,prefecture_code:pref.code,region:pref.region,municipality_code:null,location_code:pref.code+'000',metro_area:pref.in_metro==='partial'||(!pref.in_metro&&parts?.metro_ids.length)?null:rest.get(pref.code),aliases:[pref.code,pref.code+'000',pref.ja]})}
 // A prefecture with no remainder is wholly contained in one metro.
 for(const pref of prefs)if(!rest.has(pref.code)){
  const metro=rows.find(r=>r.prefecture_code===pref.code)?.metro_area;
  rows.find(r=>r.prefecture_code===pref.code&&!r.municipality_code).metro_area=metro;
 }
 // Qualify only actual name/kind collisions inside one prefecture.
 const groups=new Map();for(const g of rows)if(g.municipality_code){const key=[g.prefecture_code,g.city,g.kind].join('/');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(g)}
 for(const group of groups.values())if(group.length>1)for(const g of group){
  const qualifier=g.island||g.subprefecture;if(!qualifier)throw Error('Missing place qualifier '+g.municipality_code);
  g.qualifier={en:qualifier.en,ja:qualifier.ja.replace(/支庁|振興局$/g,'')};
  g.qualifyJa=group.filter(other=>other.full_ja===g.full_ja).length>1;
  g.aliases.push(`${g.city} (${g.qualifier.en})`,`${g.city} ${kindName(g.kind)} (${g.qualifier.en})`,`${g.full_ja}（${g.qualifier.ja}）`,`${g.full_ja}(${g.qualifier.ja})`);
 }
 return rows;
}
const kindName=kind=>({city:'City',town:'Town',village:'Village'}[kind]||'City');
export function municipalityName(g,lang,typed=false){
 if(lang==='ja')return g.full_ja+(g.qualifyJa?`（${g.qualifier.ja}）`:'');
 return g.city+(typed?' '+kindName(g.kind):'')+(g.qualifier?` (${g.qualifier.en})`:'');
}
// Geography has one population row per municipality parent, never parent + wards.
export function quickAreaNames(view,geography,names){
 const totals=key=>{const out={};for(const g of geography)if(g.municipality_code)out[g[key]]=(out[g[key]]||0)+g.population_2020;return out};
 const regions=totals('region'),prefs=totals('prefecture'),metros=totals('metro_area');
 const descending=totals=>(a,b)=>(totals[b.en]||0)-(totals[a.en]||0)||a.en.localeCompare(b.en);
 if(view==='region')return names.regions.slice().sort(descending(regions)).map(n=>n.en);
 if(view==='metro_area')return names.metros.slice().sort(descending(metros)).map(n=>n.en);
 const codes=new Set(names.cities.map(c=>c.code.slice(0,2)));
 return names.prefectures.filter(p=>codes.has(p.code)).sort((a,b)=>(regions[b.region]||0)-(regions[a.region]||0)||descending(prefs)(a,b)).map(p=>p.en);
}
export const cityHasPrefectureName=(city,names)=>names.cities.some(c=>c.en===city)&&names.prefectures.some(p=>p.en===city);
// Long place names belong to insights/hover; map labels keep their short names.
export function placeTitle(selection,lang,names,geography){
 const {view,name,city,code,remainder=false}=selection,ja=lang==='ja';
 const prefName=p=>ja?p.ja:['Tokyo','Hokkaido'].includes(p.en)?p.en:p.en+' Prefecture';
 const regionName=r=>names.regions.find(n=>n.en===r)?.ja||r;
 if(view==='subprefecture'){
  const sub=geography.find(g=>g.subprefecture?.code===code)?.subprefecture;
  const title=ja?sub?.ja:(sub?.en||name)+' Subprefecture';
  return {line1:remainder?(ja?title+'（その他）':'Rest of '+title):title,line2:ja?'北海道':'Hokkaido'};
 }
 const parent=locationByCode(code,geography);
 if(view==='city'||view==='municipality'||view==='ward'){
  const pref=names.prefectures.find(p=>p.code===parent?.prefecture_code);
  if(!parent||!pref)return {line1:name,line2:''};
  const ward=view==='ward'?parent.wards.find(w=>w.code===code):null;
  const special=parent.municipality_code==='13100';
  const line1=ward?(ja?ward.ja:ward.en+(special?' City':' Ward')):special?(ja?'東京23区':'Tokyo City (23 wards)'):municipalityName(parent,lang,true);
  const parentCity=ward&&!special?(ja?parent.full_ja:parent.city+' City'):'';
  return {line1,parentCity,line2:prefName(pref),oneLine:parentCity?(ja?parentCity+line1:line1+', '+parentCity):line1};
 }
 if(view==='region')return {line1:ja?regionName(name)+'地方':name+' Region',line2:''};
 const metro=names.metros.find(m=>m.en===name);
 if(view==='metro_area'&&metro){
  const totals=new Map();for(const g of geography)if(g.municipality_code&&g.metro_area===name)totals.set(g.prefecture,(totals.get(g.prefecture)||0)+g.population_2020);
  const prefs=[...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([en])=>names.prefectures.find(p=>p.en===en));
  const title=ja?(metro.id==='greater-tokyo'?'首都圏':metro.ja):metro.en;
  return {line1:remainder?(ja?title+'（その他）':'Rest of '+title):title,line2:(ja?'大都市圏 · ':'Metro area · ')+prefs.map(p=>ja?p.ja:p.en).join(ja?'、':', ')};
 }
 const pref=names.prefectures.find(p=>code||selection.prefecture?p.code===(code||selection.prefecture):p.en===name);
 if(pref){const title=prefName(pref);return {line1:remainder?(ja?title+'（その他）':'Rest of '+title):title,line2:ja?regionName(pref.region)+(pref.en==='Hokkaido'?'地方':''):pref.region+(pref.en==='Hokkaido'?' region':'')};}
 return {line1:name,line2:''};
}
export function displayCityName(city,lang,names){
 const c=names.cities.find(c=>c.en===city);
 return lang==='ja'?(c?.code==='13100'?'東京23区':c?.ja||city):city+(cityHasPrefectureName(city,names)?' City':'');
}
// Propagate only through hand-picked fills. Ordinary ring 1 keeps its Part H rule.
export function fillSplitThresholds(items,thresholds){
 let changed=true;
 while(changed){changed=false;for(const m of items)if(m.fill){
  const next=Math.min(thresholds.get(m.code),...(m.split_neighbors||[]).map(code=>thresholds.get(code)??Infinity));
  if(next<thresholds.get(m.code)){thresholds.set(m.code,next);changed=true}
 }}return thresholds;
}
const geographyIndexes=new WeakMap();
function geographyIndex(geography){
 let index=geographyIndexes.get(geography);
 if(!index){
  index=new Map();index.prefectures=new Map();index.codes=new Map();index.wards=[];
  for(const g of geography){
   index.codes.set(g.location_code||g.municipality_code,g);
   for(const k of new Set([g.city,...(g.aliases||[])].map(fold))){if(!index.has(k))index.set(k,[]);index.get(k).push(g);if(!g.municipality_code)index.prefectures.set(k,g)}
   for(const w of g.wards||[]){index.codes.set(w.code,{...g,ward:w.en,ward_code:w.code,location_code:w.code});index.wards.push({g,w})}
  }
  geographyIndexes.set(geography,index);
 }
 return index;
}
const wardAliases=w=>[w.code,w.en,w.ja,...(w.aliases||[])];
export const locationByCode=(code,geography)=>geographyIndex(geography).codes.get(String(code||''))||null;
const withWard=(g,w)=>({...g,ward:w?.en||null,ward_code:w?.code||null,location_code:w?.code||g.location_code});
const larger=(a,b)=>(b.city_rank||0)-(a.city_rank||0)||(b.population_2020||0)-(a.population_2020||0)||a.municipality_code.localeCompare(b.municipality_code);
export function resolveLocation(city,ward,prefecture,geography){
 return parseLocation(city,geography,{prefecture,ward});
}
export function cityNotStated(rows,mode,geography){const counts={};for(const p of rows){const l=locate(p,mode,geography);if(l&&!l.metro_area)counts[l.prefecture]=(counts[l.prefecture]||0)+1}return counts}
// Free-text location hook, also used for read-only showcase reporting.
export function parseLocation(value,geography,{prefecture,ward,city:cityContext}={}){
 const text=String(value||'').normalize('NFKC').split(/\s+又は\s+|\s*\/\s*|\s*;\s*/)[0].trim();
 const index=geographyIndex(geography),exact=index.get(fold(text))||[];
 let matchText=text;
 const contains=(alias)=>{if(!alias)return false;const a=fold(alias),s=fold(matchText);if(/[^\x00-\x7f]/.test(a))return s.includes(a);const i=s.indexOf(a);return i>=0&&!/[a-z]/.test(s[i-1]||'')&&!/[a-z]/.test(s[i+a.length]||'')};
 const prefs=geography.filter(g=>g.municipality_code===null);
 // A bare ambiguous city/prefecture name is not prefecture evidence. Explicit
 // Japanese suffixes, and names alongside a city/address, are evidence.
 const mentions=[];
 if(!exact.some(e=>e.municipality_code))for(const g of prefs)for(const alias of [g.city,...g.aliases]){
  if(/^\d+$/.test(alias))continue;
  const s=fold(text),a=fold(alias);let i=s.indexOf(a);
  while(i>=0){const after=s.slice(i+a.length),latin=!/[^\x00-\x7f]/.test(a);
   if(!latin||(!/[a-z]/.test(s[i-1]||'')&&!/[a-z]/.test(after[0]||'')&&!/^[- ](?:shi|city|ku|ward|cho|machi|town|mura|son|village)\b/.test(after)))mentions.push({g,i,alias});
   i=s.indexOf(a,i+1);
  }
 }
 const mentionRank=m=>/[^\x00-\x7f]/.test(m.alias)||/^\s+prefecture\b/i.test(text.slice(m.i+m.alias.length))?2:text.slice(0,m.i).includes(',')?1:0;
 mentions.sort((a,b)=>mentionRank(b)-mentionRank(a)||(mentionRank(a)===1?b.i-a.i:a.i-b.i)||b.alias.length-a.alias.length);
 const mention=mentions[0],embedded=mention?.g;
 const pref=embedded||index.prefectures.get(fold(prefecture));
 if(mention)matchText=text.slice(0,mention.i)+' '+text.slice(mention.i+mention.alias.length);
 const pool=geography.filter(g=>g.municipality_code&&(!pref||g.prefecture===pref.prefecture)).map(g=>({g,length:Math.max(0,...[g.city,...g.aliases].filter(contains).map(a=>a.length))})).filter(c=>c.length).sort((a,b)=>b.length-a.length||larger(a.g,b.g));
 const exactCities=exact.filter(g=>g.municipality_code&&g.wards?.length&&(!pref||g.prefecture===pref.prefecture));
 const namedCity=pool[0]?.g.wards?.length&&pool.filter(c=>c.length===pool[0].length).length===1?pool[0].g:null;
 const contextCity=namedCity||(exactCities.length===1?exactCities[0]:null)||(index.get(fold(cityContext))||[]).filter(g=>g.municipality_code&&(!pref||g.prefecture===pref.prefecture)).sort(larger)[0];
 const exactPref=index.prefectures.get(fold(text));
 if(exactPref&&!exact.some(g=>g.municipality_code)&&unknown(ward)&&!contextCity)return exactPref;
 const wardText=ward||(/(?:-ku|\s+ku|区)$/i.test(text)?text:null);
 const wardMatches=index.wards.filter(({g,w})=>(!pref||g.prefecture===pref.prefecture)&&(!contextCity||g.municipality_code===contextCity.municipality_code)&&(ward?wardAliases(w).some(a=>fold(a)===fold(ward)):wardAliases(w).some(contains)));
 // Don't interpret an ambiguous bare ward (or the city-name substring in it)
 // as a settlement. Tokyo's special wards still resolve with Tokyo context.
 if((wardText||(!exact.some(g=>g.municipality_code)&&wardMatches.length))&&!contextCity){
  if(wardMatches.length===1)return withWard(wardMatches[0].g,wardMatches[0].w);
  if(wardMatches.length>1||wardText)return {...(pref||{}),location_code:pref?.location_code||null,unmapped:true,warning:'ambiguous-ward'};
 }
 const g=pool[0]?.g||(!text&&contextCity?contextCity:null);
 if(g){
  const w=g.wards?.filter(w=>ward?wardAliases(w).some(a=>fold(a)===fold(ward)):wardAliases(w).some(contains)).sort((a,b)=>Math.max(...wardAliases(b).filter(contains).map(a=>a.length),0)-Math.max(...wardAliases(a).filter(contains).map(a=>a.length),0))[0];
  const tied=pool.filter(c=>c.length===pool[0]?.length);
  return {...withWard(g,w),best_guess:tied.length>1,unmapped:!unknown(ward)&&!w,warning:!unknown(ward)&&!w?'unknown-ward':null};
 }
 if(contextCity&&wardMatches.length===1)return withWard(wardMatches[0].g,wardMatches[0].w);
 // Only recognised prefecture-only text may fall back. A fabricated city is
 // still an error, even when the row supplies a valid prefecture.
 if(!text)return pref||null;
 if(!exact.some(g=>g.municipality_code))return exactPref||null;
 return null;
}
export function locate(p,mode,geography){
 const actual=mode==='stated',city=p[actual?'location_actual_city':'location_assumed_city'],ward=p[actual?'location_actual_ward':'location_assumed_ward'];
 const codeKey=actual?'location_actual_code':'location_assumed_code';
 if(Object.hasOwn(p,codeKey))return locationByCode(p[codeKey],geography);
 if(p.location_code)return locationByCode(p.location_code,geography);
 if(actual&&unknown(city))return null;
 const other=p[actual?'location_assumed_city':'location_actual_city'];
 const context=!unknown(other)?parseLocation(other,geography):null;
 const g=!actual&&unknown(city)?resolveLocation(null,ward,p.prefecture,geography):resolveLocation(city,ward,p.prefecture||context?.prefecture,geography)||(actual?resolveLocation(city,ward,null,geography):null);
 if(!g)return null;
 return g.location_code?g:null;
}
// One import/build entry point. Codes preserve the precision of both evidence
// modes; location_code is the assumed (or otherwise stated) finest known key.
export function resolvePostingLocations(row,geography){
 const posting={...row},errors=[],warnings=[];let bestGuess=false;
 if(!unknown(row.location_code)){
  const g=locationByCode(row.location_code,geography);
  if(!g)return {posting,errors:['Invalid location_code: '+row.location_code],warnings,bestGuess};
  for(const prefix of ['actual','assumed']){
   const key=`location_${prefix}_code`,part=Object.hasOwn(row,key)?(unknown(row[key])?null:locationByCode(row[key],geography)):g;
   if(!unknown(row[key])&&!part)errors.push('Invalid '+key+': '+row[key]);
   Object.assign(posting,{[key]:part?.location_code||null,[`location_${prefix}_city`]:part?.municipality_code?part.city:null,[`location_${prefix}_ward`]:part?.ward||null});
  }
  Object.assign(posting,{location_code:g.location_code,prefecture:g.prefecture,region:g.region,metro_area:g.metro_area});
  return {posting,errors,warnings,bestGuess};
 }
 if(!unknown(row.prefecture)&&!geographyIndex(geography).prefectures.has(fold(row.prefecture)))errors.push('Unknown prefecture: '+row.prefecture);
 const texts={actual:row.location_actual_city||row.location,assumed:row.location_assumed_city||row.location_assumed||row.location||row.location_actual_city};
 const results={};
 for(const prefix of ['actual','assumed']){
  const value=texts[prefix],other=texts[prefix==='actual'?'assumed':'actual'];
  const otherMatch=unknown(other)?null:parseLocation(other,geography),counterpart=otherMatch&&!otherMatch.best_guess&&!otherMatch.unmapped?otherMatch:null;
  const context={prefecture:row.prefecture||counterpart?.prefecture,city:counterpart?.city,ward:row[`location_${prefix}_ward`]};
  let g=unknown(value)?(prefix==='assumed'?parseLocation('',geography,context):null):parseLocation(value,geography,context);
  // A unique, explicit stated city may differ from an assumed headquarters.
  if(!g&&prefix==='actual'&&!unknown(value))g=parseLocation(value,geography,{ward:context.ward});
  if(g?.warning==='ambiguous-ward'){warnings.push({field:`location_${prefix}`,value:context.ward||value,reason:g.warning});if(!g.location_code)g=null}
  else if(g?.warning==='unknown-ward')errors.push(`Unknown ${g.city} ward: ${context.ward}`);
  if(!g&&!unknown(value)&&!warnings.some(w=>w.field===`location_${prefix}`))errors.push(`Unknown ${prefix==='actual'?'actual city':'city'}: ${value}`);
  if(g?.best_guess)bestGuess=true;
  results[prefix]=g;
  posting[`location_${prefix}_code`]=g?.location_code||null;
  posting[`location_${prefix}_city`]=g?(g.municipality_code?g.city:null):null;
  posting[`location_${prefix}_ward`]=g?.ward||null;
 }
 if(row.location&&results.actual?.ward_code&&results.actual.municipality_code===results.assumed?.municipality_code&&!results.assumed.ward_code){results.assumed=results.actual;posting.location_assumed_code=results.actual.location_code;posting.location_assumed_ward=results.actual.ward}
 const g=results.assumed||results.actual;
 const finest=results.actual?.ward_code&&results.actual.municipality_code===g?.municipality_code?results.actual:g;
 Object.assign(posting,{location_code:finest?.location_code||null,prefecture:g?.prefecture||row.prefecture||null,region:g?.region||null,metro_area:g?.metro_area||null});
 return {posting,errors:[...new Set(errors)],warnings:warnings.filter((w,i)=>warnings.findIndex(v=>v.value===w.value&&v.reason===w.reason)===i),bestGuess};
}
export function filterPostings(rows,filters,geography){return rows.filter(p=>{
 if(filters.direct&&fold(p.focus_direct_duty??p.pbi_direct_duty)!=='yes')return false;
 if(filters.worst===false&&[p.employment_type_basis,p.employment_source_basis].some(v=>fold(v)==='assumed worst'))return false;
 if(!locate(p,filters.location||'assumed',geography))return false;
 return Object.entries(filters.categories||{}).every(([k,values])=>!values.length||categoryValues(p[k]).some(atom=>values.some(v=>fold(v)===fold(atom))));
})}
export function groupCounts(rows,view,mode,geography){const out={};for(const p of rows){const l=locate(p,mode,geography);if(l){const k=l[view];if(k!=null)out[k]=(out[k]||0)+1}}return out}
// One destination per resolved posting, shared by camera counts and details.
export function visibleAreaKey(l,view,municipalities=new Set(),cities=new Set()){
 if(view!=='region'){
  if(SEPARATE_ISLANDS.has(l.municipality_code)||municipalities.has(l.municipality_code))return 'municipality:'+l.municipality_code;
  if(l.municipality_code&&cities.has(l.municipality_code))return (cities.wards||cities).has(l.municipality_code)?(l.ward_code?'ward:'+l.ward_code:'ward-not-stated:'+l.municipality_code):'city:'+l.municipality_code;
  if(cities.subprefectures&&l.subprefecture&&(view!=='metro_area'||l.metro_area!=='Sapporo'))return 'subprefecture:'+l.subprefecture.code;
 }
 return l[view];
}
export function visibleAreaCounts(rows,view,mode,geography,municipalities=new Set(),cities=new Set()){
 const out={};for(const p of rows){const l=locate(p,mode,geography);if(!l)continue;const key=visibleAreaKey(l,view,municipalities,cities);if(key!=null)out[key]=(out[key]||0)+1}return out;
}
export function areaRows(rows,selection,mode,geography,names){if(!selection)return rows;return rows.filter(p=>{
 const l=locate(p,mode,geography);if(!l)return false;
 if(['city','municipality'].includes(selection.view))return l.municipality_code===selection.code;
 if(selection.visibleKey!=null&&!selection.whole)return visibleAreaKey(l,selection.mapView||selection.view,selection.municipalities,selection.cities)===selection.visibleKey;
 if(selection.view==='subprefecture')return l.subprefecture?.code===selection.code;
 if(selection.view==='ward')return l.ward_code===selection.code;
 if(selection.view==='elsewhere'){const parent=locationByCode(selection.code,geography);return l.prefecture_code===parent?.prefecture_code&&!(l.municipality_code===parent.municipality_code&&l.ward_code)}
 if(selection.view==='prefecture')return l.prefecture_code===selection.code;
 return l[selection.view]===selection.name;
})}
export function wardNotStatedCounts(rows,mode,geography){const out={};for(const p of rows){const l=locate(p,mode,geography);if(l?.wards?.length&&!l.ward_code)out[l.municipality_code]=(out[l.municipality_code]||0)+1}return out}
export function salaryBandOrder(a,b){
 return categoryOrder('salary_band',a,b);
}
export function frequencies(rows,key){
 const m=new Map();for(const p of rows)for(const v of categoryValues(p[key])){const id=fold(v),entry=m.get(id)||[v,0];entry[1]++;m.set(id,entry)}
 return [...m.values()].sort((a,b)=>ORDINAL_SCALES[key]?categoryOrder(key,a[0],b[0]):Number(fold(a[0])===fold(MISSING))-Number(fold(b[0])===fold(MISSING))||b[1]-a[1]||alphabetical(a[0],b[0]));
}
export function skillStats(rows,skills,kind){const keys=new Set(rows.map(p=>p.key)),m=new Map();for(const s of skills)if(fold(s.kind)===fold(kind)&&keys.has(s.posting_key)){if(!m.has(s.skill))m.set(s.skill,new Set());m.get(s.skill).add(s.posting_key)}return [...m].map(([skill,set])=>({skill,count:set.size,percent:rows.length?set.size/rows.length*100:0})).sort((a,b)=>b.count-a.count||a.skill.localeCompare(b.skill))}
export function thresholdSkills(stats,mode,value=10){value=Math.max(0,Number(value)||0);if(mode==='percent')return stats.filter(s=>s.percent>=value);if(mode==='pareto'){const total=stats.reduce((a,s)=>a+s.count,0),target=total*Math.min(value,100)/100;let sum=0;return stats.filter(s=>{if(sum>=target)return false;sum+=s.count;return true})}return stats.slice(0,Math.floor(value))}
export function median(rows,key){const a=rows.map(p=>p[key]).filter(v=>typeof v==='number'&&Number.isFinite(v)).sort((a,b)=>a-b);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null}
export function validateUpload(postingCsv,skillCsv,schema,names,Papa){
 const errors=[],warnings=[];let bestGuessMatches=0;
 const parse=(text,file)=>{const result=Papa.parse(text.replace(/^\uFEFF/,''),{header:true,skipEmptyLines:'greedy'});for(const e of result.errors)errors.push({file,row:(e.row??0)+2,message:e.message});if(result.meta.renamedHeaders&&Object.keys(result.meta.renamedHeaders).length)errors.push({file,row:1,message:'Duplicate column headers'});return result};
 const p=parse(postingCsv,'postings'),s=parse(skillCsv,'skills');
 let ignoredRawColumns=0;
 // Discard private source text before validation; only schema fields reach the app.
 for(const result of [p,s]){const raw=(result.meta.fields||[]).filter(k=>/^raw[_]/i.test(k)||['transfer_evidence','jlpt_source','toeic_source'].includes(k));ignoredRawColumns+=raw.length;for(const row of result.data)for(const k of raw)delete row[k];result.meta.fields=(result.meta.fields||[]).filter(k=>!raw.includes(k))}

 // Legacy survey headers are accepted; canonical headers take precedence if both occur.
 for(const [old,key] of [['pbi_duty','focus_duty'],['pbi_direct_duty','focus_direct_duty']]){
  if(p.meta.fields?.includes(old)){for(const row of p.data){row[key]=row[key]||row[old];delete row[old]}p.meta.fields=p.meta.fields.filter(k=>k!==old);if(!p.meta.fields.includes(key))p.meta.fields.push(key)}
 }
 // Free-text columns are resolved with the canonical columns below.
 const locationFields=['location','location_assumed'];
 const inputFields=p.meta.fields||[];
 p.meta.fields=inputFields.filter(k=>!locationFields.includes(k));
 if(inputFields.some(k=>locationFields.includes(k)))p.meta.fields=[...new Set([...p.meta.fields,'location_assumed_city'])];
 const required=(r,cols,file)=>{for(const c of cols)if(!r.meta.fields?.includes(c))errors.push({file,row:1,message:`Missing required column: ${c}`})};
 required(p,['key'],'postings');if(!p.meta.fields?.some(k=>['prefecture','location_assumed_city','location_code'].includes(k)))errors.push({file:'postings',row:1,message:'Requires prefecture or location_assumed_city column'});
 required(s,['posting_key','kind','skill'],'skills');
 if(!p.data.length)errors.push({file:'postings',row:2,message:'At least one posting is required'});
 for(const [r,defs,file]of [[p,schema.columns,'postings'],[s,schema.skills,'skills']])for(const k of r.meta.fields||[])if(!Object.hasOwn(defs,k))errors.push({file,row:1,message:`Unsupported column: ${k}`});
 const keys=new Set();
 const convert=(row,defs,file,i)=>{const out={};for(const [k,d]of Object.entries(defs)){let v=(row[k]??'').trim();if(!v){out[k]=null;if(d.required)errors.push({file,row:i+2,message:`${k} must not be blank`});continue}if(d.type==='number'){const n=Number(v);if(!Number.isFinite(n)||n<0)errors.push({file,row:i+2,message:`${k} must be a non-negative number`});out[k]=n;continue}let values=d.type.startsWith('list')?v.split(/[;,]/).map(v=>v.trim()).filter(Boolean):[v];if(d.allowed)values=values.map(x=>d.allowed.find(a=>fold(a)===fold(x))??x);v=values[0];if(d.allowed&&k!=='salary_band')for(const x of values)if(!d.allowed.includes(x))errors.push({file,row:i+2,message:`Unknown ${k}: ${x}`});out[k]=d.type.startsWith('list')?values:v}return out};
 const postings=p.data.map((r,i)=>{
 const resolved=resolvePostingLocations(r,schema.geography);
 const o=convert({...r,...resolved.posting},schema.columns,'postings',i),err=message=>errors.push({file:'postings',row:i+2,message});
 for(const message of resolved.errors)err(message);
 warnings.push(...resolved.warnings.map(w=>({...w,file:'postings',row:i+2})));
 if(resolved.bestGuess)bestGuessMatches++;
 if(keys.has(o.key))err(`Duplicate key: ${o.key}`);keys.add(o.key);
 if(!o.location_code&&!warnings.some(w=>w.row===i+2)&&!resolved.errors.length)err('Requires prefecture or location_assumed_city');
 if(o.salary_min_m!=null&&o.salary_max_m!=null&&o.salary_min_m>o.salary_max_m)err('Salary minimum exceeds maximum');
 if(o.url){try{if(!['https:','http:'].includes(new URL(o.url).protocol))throw Error()}catch{err('URL must be an absolute http(s) link')}}
 return o;
 });
 const skills=s.data.map((r,i)=>{const o=convert(r,schema.skills,'skills',i);if(!keys.has(o.posting_key))errors.push({file:'skills',row:i+2,message:`Orphan posting_key: ${o.posting_key}`});return o});
 return {errors,warnings,bestGuessMatches,postings,skills,ignoredRawColumns};
}
// Geometry-only owners: this never adds source codes to count visibility sets.
export function displaySliverOwners(slivers,municipalities,cities,coreCities){
 const wardCity=new Map(coreCities.flatMap(c=>c.ward_codes.map(code=>[code,c.code])));
 const splitCode=code=>{if(municipalities.has(code))return code;const city=wardCity.get(code);return city&&cities.has(city)?cities.wards?.has(city)?code:city:null};
 const owners=new Map(),claimed=new Set();
 // A connected component can shrink after one source municipality splits.
 // Prefer the whole unsplit component, never paint overlapping variants.
 for(const g of [...slivers].sort((a,b)=>b.properties.source_parts.length-a.properties.source_parts.length)){
  const p=g.properties;
  if(p.source_parts.some(i=>claimed.has(i))||p.source_codes.some(splitCode))continue;
  const borders=new Map();let split=0;
  for(const [code,km] of p.neighbors){const target=splitCode(code);if(target){split+=km;borders.set(target,(borders.get(target)||0)+km)}}
  if(split+1e-9<.95*p.land_border_km)continue;
  const target=[...borders].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];
  if(target){owners.set(g.id,target);for(const i of p.source_parts)claimed.add(i)}
 }
 return owners;
}
