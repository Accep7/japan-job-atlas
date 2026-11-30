import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {doc,clean} from './showcase-http.mjs';
import {extractExtra} from './showcase-extra-extract.mjs';
import {cachedTransfer} from './showcase-transfer-risk.mjs';
const base='data/showcase';
const expected='title,location,id,url,site,company,salary,experience,jp_level,en_level,employment_type,work_style,skills_must,skills_welcome,role_family,industry,company_origin,employment_source,employment_source_basis,location_assumed,transfer_risk'.split(',');
const bytes=fs.readFileSync(`${base}/jobs-sales-private.csv`);
const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
assert(!text.startsWith('\uFEFF'),'UTF-8 without BOM was selected');
const records=[];let row=[],cell='',quoted=false;
for(let i=0;i<text.length;i++){
 const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
 else if(c==='"'){assert.equal(cell,'');quoted=true;}
 else if(c===','){row.push(cell);cell='';}
 else if(c==='\r'&&text[i+1]==='\n'){row.push(cell);records.push(row);row=[];cell='';i++;}
 else if(c==='\n'){row.push(cell);records.push(row);row=[];cell='';}
 else cell+=c;
}
assert(!quoted);assert.equal(cell,'');assert.equal(row.length,0);
const additionManifest=JSON.parse(fs.readFileSync(`${base}/additional-sources.json`));
const total=additionManifest.original_rows+additionManifest.added.length;
assert.deepEqual(records.shift(),expected);assert.equal(records.length,total);
for(const r of records)assert.equal(r.length,21);
const rows=records.map(r=>Object.fromEntries(expected.map((k,i)=>[k,r[i]])));
assert.equal(new Set(rows.map(r=>r.url)).size,total);
assert.equal(new Set(rows.map(r=>r.company.replace(/\s/g,'')+'|'+r.title.replace(/\s/g,''))).size,total);
assert(rows.every(r=>r.title.trim()&&!/パート|アルバイト/.test(r.employment_type)));
const progress=fs.readFileSync(`${base}/progress.jsonl`,'utf8').trim().split('\n').map(JSON.parse);
assert.deepEqual(rows,progress);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const snapshot=`${base}/raw/additions-2026-11-28`;
const originalCsv=fs.readFileSync(`${snapshot}/original-jobs-sales.csv`);
const originalProgress=fs.readFileSync(`${snapshot}/original-progress.jsonl`);
assert.equal(originalCsv.length,additionManifest.original_csv_bytes);
assert.equal(hash(originalCsv),additionManifest.original_csv_sha256,'Original CSV snapshot changed');
assert.equal(originalProgress.length,additionManifest.original_progress_bytes);
assert.equal(hash(originalProgress),additionManifest.original_progress_sha256,'Original progress snapshot changed');
const originalRows=originalProgress.toString('utf8').trim().split('\n').map(JSON.parse);
assert.equal(originalRows.length,additionManifest.original_rows);
const reviewedAdditions=JSON.parse(fs.readFileSync(`${snapshot}/review.json`)).map(x=>x.row);
const omitRepair=r=>Object.fromEntries(expected.filter(k=>k!=='transfer_risk').map(k=>[k,r[k]]));
assert.deepEqual(rows.map(omitRepair),[...originalRows,...reviewedAdditions].map(omitRepair),'Unrelated fields or row order changed');
for(const r of rows)assert.equal(r.transfer_risk,cachedTransfer(r,additionManifest),`Cached transfer mismatch: ${r.site} ${r.id}`);
assert(rows.slice(0,400).every(r=>r.site==='ハローワーク'));
const families=new Set(rows.map(r=>r.role_family));assert(families.size>=5&&families.size<=12);
let rank=0;const ranks=new Map();let listings=0;
for(const name of fs.readdirSync(`${base}/raw/hellowork`).filter(n=>/^list-\d+\.html$/.test(n)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]))){
 const d=doc(fs.readFileSync(`${base}/raw/hellowork/${name}`,'utf8'));listings++;
 assert.equal(d.querySelector('input[name=fwListNaviSort]')?.getAttribute('value'),'1');
 assert(d.querySelector('input[name=ippanCKBox][value="1"][checked]'));
 assert(!d.querySelector('input[name=ippanCKBox][value="2"][checked]'));
 assert(d.querySelector('input[name=easyShokusyuBox][value="0100"][checked]'));
 for(const a of d.querySelectorAll('a[href*=dispDetailBtn]')){const id=new URL(a.getAttribute('href'),'https://www.hellowork.mhlw.go.jp/kensaku/').searchParams.get('kJNo');if(!ranks.has(id))ranks.set(id,rank++);}
}
let previous=-1;
const legalEmployers=new Set();
for(const r of rows.filter(r=>r.site==='ハローワーク')){
 const id=new URL(r.url).searchParams.get('kJNo');
 assert(ranks.has(id));assert(ranks.get(id)>previous);previous=ranks.get(id);
 const d=doc(fs.readFileSync(`${base}/raw/hellowork/job-${id}.html`,'utf8'));
 assert.equal(d.querySelector('#ID_kjKbn')?.textContent.trim(),'フルタイム');
 assert.equal(d.querySelector('#ID_kjNo')?.textContent.trim(),r.id);
 const legalRow=[...d.querySelectorAll('tr')].find(tr=>clean(tr.querySelector('th')?.textContent)==='法人番号');
 const legalId=clean(legalRow?.querySelector('td')?.textContent);
 if(/^\d{13}$/.test(legalId)){const key=legalId+'|'+r.title.replace(/\s/g,'');assert(!legalEmployers.has(key),'Same legal employer and title: '+r.id);legalEmployers.add(key);}
}
// Review the additional boards against their cached source list and detail pages.
const extraRows=rows.slice(400);assert.equal(extraRows.length,additionManifest.added.length);
const previousRanks=new Map(),sourceCounts={};
const familyDefinitions=JSON.parse(fs.readFileSync(`${base}/role-families.json`)).definitions;
for(const [i,entry] of additionManifest.added.entries()){
 const {cache_site:site,id}=entry,r=extraRows[i];assert.equal(r.id,id);
 const {row:source,evidence}=extractExtra(site,id);
 for(const key of ['title','company','employment_type','url','site'])assert.equal(r[key],source[key],`${site} ${id} ${key}`);
 assert(r.location);assert(familyDefinitions[r.role_family]);
 assert(/正社員|契約社員|full\s*-?\s*time/i.test(r.employment_type));
 if(r.employment_type==='契約社員')assert(/実働8時間/.test(evidence['勤務時間']));
 assert(/Japan|全国|47都道府県|東京都|大阪府/.test(r.location));
 const listing=doc(fs.readFileSync(`${base}/raw/${site}/${site==='type'?'sales':site==='en'?'list':'sales'}.html`,'utf8'));
 const ids=[];
 for(const a of listing.querySelectorAll('a[href]')){
  const href=a.getAttribute('href');
  const found=site==='type'?href.match(/\/(\d+)_detail\//)?.[1]||href.match(/[?&]jobId=(\d+)/)?.[1]:site==='en'?href.match(/\/desc_(\d+)\//)?.[1]:href.match(/\/jobs\/detail\/(\d+)/)?.[1];
  if(found&&!ids.includes(found))ids.push(found);
 }
 const position=ids.indexOf(id);assert(position>=0,`${site} ${id} absent from listing`);
 assert(position>(previousRanks.get(site)??-1));previousRanks.set(site,position);
 const log=fs.readFileSync(`${base}/raw/${site}/requests.jsonl`,'utf8').trim().split('\n').map(JSON.parse);
 assert(log.some(q=>q.file===`job-${id}`&&q.status===200));
 for(let j=1;j<log.length;j++)assert(Date.parse(log[j].at)-Date.parse(log[j-1].at)>=2500,`${site} request pacing`);
 assert(!log.some(q=>[403,429].includes(q.status)));
 assert(fs.existsSync(`${base}/raw/${site}/robots.html`));assert(fs.existsSync(`${base}/raw/${site}/terms.html`));
 sourceCounts[r.site]=(sourceCounts[r.site]||0)+1;
}
assert(Object.keys(sourceCounts).length>=3);
const requests=fs.readFileSync(`${base}/raw/hellowork/requests.jsonl`,'utf8').trim().split('\n').map(JSON.parse);
assert(!requests.some(r=>[403,429].includes(r.status)));
let minGap=Infinity;
for(let i=1;i<requests.length;i++)minGap=Math.min(minGap,Date.parse(requests[i].at)-Date.parse(requests[i-1].at));
assert(minGap>=2500,`minimum response-to-response gap ${minGap}`);
const scanFields=expected.filter(k=>!['id','url','salary','location','location_assumed','company'].includes(k));
const privacyFlags=[];
for(const r of rows)for(const k of scanFields)if(/(?:[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|電話番号|担当者[：:]|[0０][0-9０-９]{1,3}[-－][0-9０-９]{2,4}[-－][0-9０-９]{4})/.test(r[k]))privacyFlags.push({id:r.id,column:k,value:r[k]});
assert.equal(privacyFlags.length,0,'Personal/contact data detected');
const transferCounts=Object.fromEntries(['No','Possible','High-risk',''].map(v=>[v||'(blank)',rows.filter(r=>r.transfer_risk===v).length]));
const result={passed:true,rows:total,columns:21,utf8:true,bom:false,csv_roundtrip:true,original_snapshots_unchanged:true,original_400_unchanged_except:['transfer_risk'],all_other_fields_unchanged:true,cached_transfer_verified:true,transfer_risk:transferCounts,additional_sources:sourceCounts,unique_urls:true,unique_company_title:true,unique_visible_legal_employer_title:true,all_full_time:true,default_order_preserved:true,role_families:families.size,cached_list_pages:listings,hellowork_requests:requests.length,minimum_response_gap_ms:minGap,privacy_flags:privacyFlags};
fs.writeFileSync(`${base}/checks.json`,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
const counts=JSON.parse(fs.readFileSync(`${base}/validation.json`));
const prefs=Object.keys(counts.per_prefecture);
console.log('UNMATCHED LOCATIONS',rows.filter(r=>!prefs.some(p=>r.location.includes(p))).map(r=>({id:r.id,location:r.location})));
