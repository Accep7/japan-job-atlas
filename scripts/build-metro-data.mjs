// Public lookup tables only. No job/posting inputs are read by this build.
import fs from 'node:fs';
import {correctMunicipalityNames} from './municipality-names.mjs';
const source=JSON.parse(fs.readFileSync('scripts/web-cache/metro-source-tables.json'));
const oldNames=JSON.parse(fs.readFileSync('scripts/web-cache/names.json'));
const population=JSON.parse(fs.readFileSync('scripts/web-cache/census-2020-populations.json'));
const cities=[['13100','Tokyo','東京都特別区部'],['14100','Yokohama'],['14130','Kawasaki'],['14150','Sagamihara'],['12100','Chiba'],['11100','Saitama'],['27100','Osaka'],['27140','Sakai'],['28100','Kobe'],['26100','Kyoto'],['23100','Nagoya'],['40130','Fukuoka'],['40100','Kitakyushu'],['22100','Shizuoka'],['22130','Hamamatsu'],['01100','Sapporo']];
const rows=source.municipalities;
const parentByName=new Map(rows.filter(r=>!r.ward).map(r=>[r.pref+r.city,r.lg_code.slice(0,5)]));
const changes={
 '40305':{code:'40231',date:'2018-10-01',from:'那珂川町',to:'那珂川市',type:'town-to-city'},
 '28221':{code:'28221',date:'2019-05-01',from:'篠山市',to:'丹波篠山市',type:'rename'},
};
const metroOf=new Map(),reconciliations=[];
for(const m of source.metros)for(const member of m.members){const c=changes[member.code]?.code||member.code;if(metroOf.has(c))throw Error('Overlapping metro code '+c);metroOf.set(c,m.id);if(changes[member.code])reconciliations.push({metro_id:m.id,census_code:member.code,...changes[member.code]})}
const ascii=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const base=s=>ascii(s).replace(/-(shi|ku|cho|machi|mura|son)$/i,'');
const municipalities=rows.map(r=>{
 const code=r.lg_code.slice(0,5),tokyo=/^131\d\d$/.test(code),parent=r.ward?parentByName.get(r.pref+r.city):tokyo?'13100':null;
 const romaji=ascii(r.ward?r.ward_roma:r.city_roma),en=base(romaji),ja=r.ward||r.city;
 if(!romaji)throw Error('Missing official romanization '+code);
 const fullRoma=r.ward?`${r.city_roma} ${r.ward_roma}`:romaji;
 const history=Object.entries(changes).filter(([,c])=>c.code===code).map(([old,c])=>({code:old,ja:c.from,date:c.date}));
 return {code,prefecture:code.slice(0,2),ja,full_ja:r.city+(r.ward||''),en,romaji,aliases:[...new Set([en,romaji,romaji.replaceAll('-',' '),ascii(fullRoma),ascii(fullRoma).replaceAll('-',' '),parent?`${base(r.city_roma)} ${en}`:r.county?`${r.county_roma} ${romaji}`:romaji])],metro_id:metroOf.get(parent)||metroOf.get(code)||null,parent_city:parent,...(history.length?{historical_names:history}:{})};
});
municipalities.push({code:'13100',prefecture:'13',ja:'東京都特別区部',full_ja:'東京都特別区部',en:'Tokyo 23 wards',romaji:'Tokyo',aliases:['Tokyo 23 wards','Tokyo special wards','Tokyo-ku','Tokyo'],metro_id:'greater-tokyo',parent_city:null,kind:'special-ward-aggregate'});
municipalities.sort((a,b)=>a.code.localeCompare(b.code));
for(const m of municipalities){m.kind=m.parent_city?'ward':m.kind||(/-shi$/.test(m.romaji)?'city':/-(cho|machi)$/.test(m.romaji)?'town':'village');m.population_2020=population.populations[m.code]??null}
correctMunicipalityNames(municipalities);
const byCode=new Map(municipalities.map(m=>[m.code,m]));
const cityList=cities.map(([code,en,ja])=>({code,en,ja:ja||byCode.get(code).ja,ward_codes:municipalities.filter(m=>m.parent_city===code).map(m=>m.code)}));
for(const c of cityList)if(!c.ward_codes.length)throw Error('No official wards '+c.code);
const metros=source.metros.map(m=>({id:m.id,en:m.en,ja:m.id==='fukuoka-kitakyushu'?'福岡・北九州大都市圏':m.ja,official_ja:m.ja,central_cities:m.central.map(code=>({code,en:cityList.find(c=>c.code===code).en,ja:cityList.find(c=>c.code===code).ja})),members:m.members.map(member=>{
 const code=changes[member.code]?.code||member.code,now=byCode.get(code);if(!now)throw Error('Unresolved census member '+member.code);
 return {code:member.code,ja:member.ja,en:now.en,boundary_codes:cityList.find(c=>c.code===code)?.ward_codes||[code],current_code:code,current_ja:now.full_ja,population_2015:member.population};
 }),population_2015:m.population,source_url:source.membershipSource,source_date:source.censusDate,retrieved:source.retrieved}));
const prefectures=oldNames.prefectures.map(({metro_area,...p})=>{
 const members=municipalities.filter(m=>m.prefecture===p.code&&!m.parent_city),ids=[...new Set(members.map(m=>m.metro_id).filter(Boolean))];
 return {...p,in_metro:ids.length?(members.every(m=>m.metro_id)?'full':'partial'):'none',metros:ids};
});
const write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x));
write('web/data/metros.json',{schema_version:1,census_date:source.censusDate,boundary_date:'2024-01-01',metros,reconciliation:reconciliations,ward_reorganization:{city:'22130',date:'2024-01-01',old_codes:['22131','22132','22133','22134','22135','22136','22137'],new_codes:['22138','22139','22140'],note:'Old Kita ward was split between Chuo and Hamana; this is not a simple whole-ward dissolve. Geometry comes from N03 2024.'}});
write('web/data/municipalities.json',{schema_version:1,source_url:source.municipalitySource,retrieved:source.retrieved,population_source:{url:population.source_url,census_date:population.census_date,table:population.table,note:'New 2024 Hamamatsu wards have null 2020 populations; no fabricated historical crosswalk.'},romanization:'Official Digital Agency Address Base Registry; Hepburn without macrons. Suffix-free display names and spacing aliases are derived mechanically.',self_romanized:[],prefectures,municipalities});
// Ward display names already ship in location-index.json; do not duplicate them.
write('web/geo/metro-names.json',{schema_version:1,prefectures,regions:oldNames.regions,metros:metros.map(({id,en,ja})=>({id,en,ja})),cities:cityList,sources:{wards:source.municipalitySource,geometry:'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html'}});
console.log('Municipalities/wards/parents',municipalities.length,'core wards',cityList.reduce((s,c)=>s+c.ward_codes.length,0),'reconciliation',reconciliations);
