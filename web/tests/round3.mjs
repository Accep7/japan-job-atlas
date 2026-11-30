import {geography as registryGeography} from './geography-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {filterPostings,unknown,validateUpload,sourceStats,sourceName} from '../assets/logic.js';
import {WARD_SPLIT_ZOOM} from '../assets/config.js';
import {placeLabels,lightenFill,PALETTES,luminance} from '../assets/map-layout.js';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const schema=json('../data/schema.json'),names=json('../geo/names.json'),ctx={};schema.geography=registryGeography;vm.createContext(ctx);vm.runInContext(read('../vendor/papaparse-5.5.3.min.js'),ctx);
test('capitalised source aliases and skill counts are preserved, with no lowercase enum labels',()=>{
 for(const extension of ['csv','jsonl'])assert.equal(read(`../../data/clean/postings.${extension}`),read(`../../data/clean/postings_clean.${extension}`));
 const rows=read('../../data/clean/postings.jsonl').trim().split(/\r?\n/).map(JSON.parse),skills=ctx.Papa.parse(read('../../data/clean/posting_skills.csv'),{header:true,skipEmptyLines:true}).data;
 assert.equal(rows.length,312);assert.equal(skills.length,7154);
 for(const [key,def] of Object.entries(schema.columns))if(key!=='site')for(const label of def.allowed||[])assert.ok(!/^[a-z]/.test(label),`${key}: ${label}`);
 for(const s of skills)for(const key of ['kind','skill_category'])assert.ok(!/^[a-z]/.test(s[key]));
 assert.ok(read('../../data/clean/logs/round3-capitalise.md').includes('only case changes'));
});
test('enum comparisons ignore case for direct duty, worst assumptions, placeholders and categories',()=>{
 const row={key:'x',prefecture:'Tokyo',location_assumed_city:'Tokyo',location_actual_city:'UNDISCLOSED',focus_direct_duty:'yEs',employment_type_basis:'ASSUMED WORST',role_family:'Consultant'};
 assert.equal(filterPostings([row],{direct:true,categories:{role_family:['cONsuLTaNt']}},schema.geography).length,1);
 assert.equal(filterPostings([row],{worst:false},schema.geography).length,0);
 assert.equal(filterPostings([row],{location:'stated'},schema.geography).length,0);
 for(const value of ['Not stated','UNDISCLOSED','Unknown','Remote','n/A',null])assert.ok(unknown(value));
});
test('upload enum values and multi-value items normalise to capitalised canonical labels',()=>{
 const result=validateUpload('key,prefecture,company_origin,role_family,data_domain_clean,other_languages,focus_direct_duty\nx,tOKyO,foreign-affiliated,consultant,"customer/CRM;IT/operations","chinese,korean",YES','posting_key,kind,skill,skill_category\nx,mUST,sql,data & programming',schema,names,ctx.Papa);
 assert.deepEqual(result.errors,[]);const p=result.postings[0];
 assert.equal(p.company_origin,'Foreign-affiliated');assert.equal(p.role_family,'Consultant');assert.equal(p.focus_direct_duty,'Yes');
 assert.deepEqual(p.data_domain_clean,['Customer/CRM','IT/operations']);assert.deepEqual(p.other_languages,['Chinese','Korean']);
 assert.deepEqual(result.skills[0],{posting_key:'x',kind:'Must',skill:'SQL',skill_category:'Data & programming'});
});
test('legacy upload duty headers are aliases, and explicit canonical values win',()=>{
 for(const [header,values,expected] of [['pbi_duty,pbi_direct_duty','listed duty,yEs',['Listed duty','Yes']],['pbi_duty,pbi_direct_duty,focus_duty,focus_direct_duty','core,yes,requirement only,no',['Requirement only','No']]]){
  const r=validateUpload(`key,prefecture,${header}\nx,Tokyo,${values}`,'posting_key,kind,skill',schema,names,ctx.Papa);
  assert.deepEqual(r.errors,[]);assert.equal(r.postings[0].focus_duty,expected[0]);assert.equal(r.postings[0].focus_direct_duty,expected[1]);assert.ok(!Object.hasOwn(r.postings[0],'pbi_duty'));
 }
 assert.ok(!Object.hasOwn(schema.columns,'pbi_duty'));assert.ok(Object.hasOwn(schema.columns,'focus_duty'));
});
test('five-site source fixture gives the full ranking, top three, names and table shares',()=>{
 const rows=ctx.Papa.parse(read('fixtures/five-sites.csv'),{header:true,skipEmptyLines:true}).data,stats=sourceStats(rows);
 assert.deepEqual(stats.map(s=>s.name),['CareerCross','LinkedIn','Daijob Specialists','Custom Source','doda']);
 assert.deepEqual(stats.map(s=>s.count),[5,4,3,2,1]);assert.ok(Math.abs(stats[0].share-100/3)<1e-10);
 for(const [code,name] of Object.entries({daijob:'Daijob',indeed:'Indeed',bizreach:'BizReach',green:'Green',wantedly:'Wantedly','en-japan':'en Japan',rikunabi:'Rikunabi',mynavi:'Mynavi','recruit-agent':'Recruit Agent'}))assert.equal(sourceName(code.toUpperCase()),name);
 assert.equal(sourceStats([{site:'DAIJOB'},{site:'daijob'}])[0].count,2);
});
test('ward split is exactly 2500%; empty labels lose collisions to every posting label',()=>{
 assert.equal(WARD_SPLIT_ZOOM,25);
 const candidates=[{name:'A empty',count:0,point:[100,100],width:60},{name:'Z populated',count:1,point:[100,100],width:60}];
 assert.deepEqual(placeLabels(candidates,[[0,0],[200,200]]).map(c=>c.name),['Z populated']);
});
test('runtime assets contain no bundled subject literal; subject is configured in metadata',()=>{
 const literal=['Power','BI'].join(' ');
 for(const file of ['../index.html',...fs.readdirSync(new URL('../assets/',import.meta.url)).map(f=>'../assets/'+f)])assert.ok(!read(file).includes(literal),file);
 const meta=json('../data/meta.json');assert.deepEqual(meta.subject,{type:'keyword',label:{en:literal,ja:literal}});assert.ok(!Object.hasOwn(meta,'sources'));assert.ok(meta.title.en.includes('{subject}'));
});
test('hover and focus lighten all shape types with symmetric fill animation and reduced-motion support',()=>{
 for(const palette of Object.values(PALETTES))for(const colour of palette.ramp)assert.ok(luminance(lightenFill(colour))>luminance(colour));
 const css=read('../assets/style.css');
 for(const selector of ['area','ward-area','merged-city']){assert.ok(css.includes(`.${selector}.active:hover`));assert.ok(css.includes(`.${selector}.active:focus-visible`));}
 assert.match(css,/transition:fill 180ms ease/);assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 for(const rule of css.matchAll(/([^{}]+)\{([^{}]+)\}/g))if(/\.area\.active:hover|\.ward-area\.active:hover|\.merged-city\.active:hover/.test(rule[1]))assert.ok(!/stroke/.test(rule[2]));
});
test('finer ward outputs stay under 250 KB and share quantization with the matching prefectures',()=>{
 const pref=json('../geo/prefectures.topo.json');
 for(const city of ['tokyo','osaka']){const text=read(`../geo/${city}-wards.topo.json`),t=JSON.parse(text);assert.ok(Buffer.byteLength(text)<250000);assert.deepEqual(t.transform,pref.transform);assert.ok(t.arcs.reduce((n,a)=>n+a.length,0)>1500,'retain detailed vertices, without requiring hundreds of spurious hole arcs');}
});

test('the repository clean CSV pair imports without exposing private source columns',()=>{
 const postings=fs.readFileSync(new URL('../../data/clean/postings.csv',import.meta.url),'utf8');
 const skills=fs.readFileSync(new URL('../../data/clean/posting_skills.csv',import.meta.url),'utf8');
 const result=validateUpload(postings,skills,schema,names,ctx.Papa);
 assert.deepEqual(result.errors,[]);assert.equal(result.postings.length,312);assert.equal(result.skills.length,7154);
 const privateColumn=k=>k.startsWith('raw'+'_')||['transfer_evidence','jlpt_source','toeic_source'].includes(k);
 const count=[postings,skills].reduce((n,text)=>n+ctx.Papa.parse(text,{header:true}).meta.fields.filter(privateColumn).length,0);
 assert.equal(result.ignoredRawColumns,count);
 for(const row of [...result.postings,...result.skills])assert.equal(Object.keys(row).some(privateColumn),false);
 const unsupported=validateUpload('key,prefecture,surprise\nx,Tokyo,value','posting_key,kind,skill',schema,names,ctx.Papa);
 assert.ok(unsupported.errors.some(e=>e.message==='Unsupported column: surprise'));
});
