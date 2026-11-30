// Byte-exact, paced public-source downloads. Raw sources are local build inputs.
import fs from 'node:fs';
import path from 'node:path';
const dir='scripts/web-cache/metros-raw';
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync('scripts/web-cache/.gitignore','/metros-raw/\n/metros-work/\n');
const [url,name]=process.argv.slice(2);
if(!url||!name)throw Error('usage: node scripts/fetch-metro-sources.mjs URL filename');
const out=path.join(dir,name);
if(fs.existsSync(out)){console.log('CACHED',out);process.exit(0)}
const r=await fetch(url,{headers:{'User-Agent':'JapanJobAtlas public geography research','Accept-Language':'ja,en;q=0.8'},signal:AbortSignal.timeout(180000)});
if(!r.ok)throw Error(`${r.status} ${url}`);
const bytes=Buffer.from(await r.arrayBuffer());fs.writeFileSync(out,bytes);
fs.writeFileSync(out+'.source.json',JSON.stringify({url:r.url,retrieved:new Date().toISOString(),bytes:bytes.length,contentType:r.headers.get('content-type')},null,2));
console.log(r.status,bytes.length,out);
await new Promise(r=>setTimeout(r,3000));
