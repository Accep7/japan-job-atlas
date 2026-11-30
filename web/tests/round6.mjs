import test from 'node:test';
import assert from 'node:assert/strict';
import {FILTER_FIELDS,ORDINAL_SCALES,filterOptions,filterPostings,frequencies} from '../assets/logic.js';
import {visibleBox,panBorder,nearestBorder,panConstraint,insideRings,countryLayout} from '../assets/map-layout.js';
import fs from 'node:fs';
import {PAN_BORDER} from '../assets/config.js';
import vm from 'node:vm';

test('ordinal charts and filter options share their scale, case-insensitively; unknowns precede missing',()=>{
 for(const [key,scale] of Object.entries(ORDINAL_SCALES)){
  const values=['Not stated','zebra',...scale.slice().reverse().map(v=>v.toLowerCase()),'aardvark','Not stated'];
  const rows=values.map(v=>({[key]:v})),expected=[...scale.filter(v=>v!=='None required').map(v=>v.toLowerCase()),'aardvark','zebra',...(scale.includes('None required')?['none required']:[]),'Not stated'];
  assert.deepEqual(frequencies(rows,key).map(([v])=>v),expected,key);
  assert.deepEqual(filterOptions(rows,key),expected,key);
 }
 const salaries=['Not stated','negotiable','<4','10+','8-10','4-6','6-8'].map(salary_band=>({salary_band}));
 assert.deepEqual(filterOptions(salaries,'salary_band'),frequencies(salaries,'salary_band').map(([v])=>v));
 assert.deepEqual(filterOptions([{industry:'z'},{industry:'a'},{industry:null}],'industry'),['a','z','Not stated']);
 assert.deepEqual(frequencies([{industry:'z'},{industry:'a'},{industry:'z'},{industry:null},{industry:null},{industry:null}],'industry'),[['z',2],['a',1],['Not stated',3]]);
});

test('list-column options are atoms; filtering matches any selected atom once per posting',()=>{
 const geography=[{city:'Tokyo',prefecture:'Tokyo',municipality_code:'13100',location_code:'13100',aliases:[],wards:[]}];
 const rows=[['Sales','Finance/accounting','sales'],['HR'],[],null].map((data_domain_clean,i)=>({key:i,location_assumed_city:'Tokyo',data_domain_clean}));
 assert.deepEqual(filterOptions(rows,'data_domain_clean'),['Finance/accounting','HR','Sales','Not stated']);
 const select=values=>filterPostings(rows,{categories:{data_domain_clean:values}},geography).map(p=>p.key);
 assert.deepEqual(select(['SALES','finance/accounting']),[0]);
 assert.deepEqual(select(['Sales','HR']),[0,1]);
 assert.deepEqual(select(['not STATED']),[2,3]);
 assert.deepEqual(frequencies(rows,'data_domain_clean').find(([v])=>v.toLowerCase()==='sales'),['Sales',1]);
});

test('empty columns stay hidden even with stale selections; partially stated columns remain',()=>{
 for(const value of [undefined,null,'','  ','NOT STATED',[],[null,'Not stated']]){
  assert.deepEqual(filterOptions([{industry:value}],'industry',['Other']),[]);
 }
 assert.deepEqual(filterOptions([{industry:null},{industry:'Other'}],'industry'),['Other','Not stated']);
 assert.deepEqual(FILTER_FIELDS,['role_family','industry','data_domain_clean','years_bucket','jp_level','jlpt_required','en_level','toeic_required','salary_band','employment_type_jp','employment_source','company_origin','work_style','transfer_risk']);
});

test('visible box excludes the header, panels, footer and zoom controls',()=>{
 const obstacles=[{x:28,y:16,w:390,h:240},{x:1130,y:0,w:310,h:900},{x:18,y:18,w:430,h:864},{x:155,y:780,w:250,h:108},{x:1080,y:630,w:36,h:258}];
 const box=visibleBox([[0,0],[1440,900]],obstacles);
 assert.ok((box[1][0]-box[0][0])*(box[1][1]-box[0][1])>300000);
 for(const o of obstacles)assert.ok(box[1][0]<=o.x||box[0][0]>=o.x+o.w||box[1][1]<=o.y||box[0][1]>=o.y+o.h);
 assert.deepEqual(visibleBox([[0,0],[1440,900]],[]),[[0,0],[1440,900]]);
});

test('outer pan walls keep the unobscured centre in the offshore border with both panels open',()=>{
 const context=vm.createContext({});
 for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync(new URL('../vendor/'+file,import.meta.url),'utf8'),context);
 const {d3,topojson}=context,topo=JSON.parse(fs.readFileSync(new URL('../geo/prefectures.topo.json',import.meta.url)));
 const country=topojson.merge(topo,topo.objects.areas.geometries);
 country.coordinates=country.coordinates.filter(poly=>poly[0].some(p=>p[1]>=30&&p[1]<=45.7&&p[0]>=128&&p[0]<=146));
 const viewport=countryLayout(1440,900).viewport,projection=d3.geoMercator().fitExtent(viewport,country),bounds=d3.geoPath(projection).bounds(country);
 const border=panBorder(PAN_BORDER,projection);
 const box=visibleBox([[0,0],[1440,900]],[{x:28,y:16,w:390,h:240},{x:1130,y:0,w:310,h:900},{x:18,y:18,w:430,h:864},{x:155,y:780,w:250,h:108},{x:1080,y:630,w:36,h:258}]);
 const constrain=panConstraint(border,viewport,{x:0,y:0},()=>box);
 for(const k of [32,80])for(let lat=31;lat<=45.5;lat+=.25)for(const direction of [-1,1]){
  const point=projection([138,lat]),camera=constrain(d3.zoomIdentity.translate(720-point[0]*k+direction*1e7,500-point[1]*k).scale(k),null,bounds);
  const centre=camera.invert([(box[0][0]+box[1][0])/2,(box[0][1]+box[1][1])/2]);
  assert.ok(insideRings(centre,[border])||Math.hypot(...nearestBorder(centre,border).map((v,i)=>v-centre[i]))<1e-6,`${k}/${lat}/${direction}`);
 }
});


test('round 6b scales run high to low, with uploaded values before the language exception',()=>{
 const expected={salary_band:['10+','8-10','6-8','4-6','<4'],years_bucket:['5+','3-4','1-2','<1'],toeic_required:['865+','735-860','475-730','0-470'],jp_level:['Native','Fluent','Business','Conversational','Basic','None required'],en_level:['Native','Fluent','Business','Conversational','Basic','None required'],jlpt_required:['N1','N2','N3','N4','N5'],work_style:['Remote','Hybrid','On-site'],seniority_clean:['Manager+','Senior','Mid','Junior'],transfer_risk:['No','Possible','High-risk']};
 assert.deepEqual(ORDINAL_SCALES,expected);
 const rows=['Not stated','99+','<4','negotiable','10+','8-10'].map(salary_band=>({salary_band}));
 assert.deepEqual(filterOptions(rows,'salary_band'),['10+','8-10','<4','99+','negotiable','Not stated']);
});

test('non-scale filter options collate displayed labels in the current locale; charts retain counts',()=>{
 const labels={Alpha:'東京',Zulu:'大阪',Beta:'京都','Not stated':'記載なし'},rows=[{industry:'Alpha'},{industry:'Alpha'},{industry:'Zulu'},{industry:'Beta'},{industry:null}];
 const expected=['Alpha','Zulu','Beta'].sort((a,b)=>labels[a].localeCompare(labels[b],'ja')).concat('Not stated');
 assert.deepEqual(filterOptions(rows,'industry',[],v=>labels[v],'ja'),expected);
 assert.deepEqual(frequencies(rows,'industry')[0],['Alpha',2]);
 assert.deepEqual(filterOptions(rows,'industry',[],v=>({Alpha:'z',Zulu:'a',Beta:'b'}[v]||v),'en'),['Zulu','Beta','Alpha','Not stated']);
});
