// Run the identical browserless cases in separate Node workers. Each app case
// owns its DOM/VM; only registration is sharded, never assertions or fixtures.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
const root=process.cwd(),sourceURL=pathToFileURL(path.join(root,'web/tests/app.mjs'));
const dir=path.join(root,'scripts/web-cache/metros-work/test-shards');fs.mkdirSync(dir,{recursive:true});
const source=fs.readFileSync(sourceURL,'utf8')
 .replace(/from '(\.[^']+)'/g,(_,p)=>`from '${new URL(p,sourceURL).href}'`)
 .replace("const root=fileURLToPath(new URL('../../',import.meta.url));",`const root=${JSON.stringify(root+path.sep)};`);
const files=[];
for(let shard=0;shard<4;shard++){
 const file=path.join(dir,`app-${shard}.mjs`);
 fs.writeFileSync(file,source.replace("import test from 'node:test';",`import nativeTest from 'node:test';\nlet ordinal=0;const test=(...args)=>{if(ordinal++%4===${shard})return nativeTest(...args)};`));files.push(file);
}
files.push(...fs.readdirSync(path.join(root,'web/tests')).filter(f=>f.endsWith('.mjs')&&f!=='app.mjs').map(f=>path.join(root,'web/tests',f)));
const output=path.join(dir,'results.tap');fs.writeFileSync(output,'');
const start=Date.now(),child=spawn(process.execPath,['--test','--test-reporter=tap',...files],{stdio:['ignore','pipe','pipe']});
let tail='';
for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{fs.appendFileSync(output,chunk);tail=(tail+chunk).slice(-30000)});
const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve)});
const count=label=>Number(tail.match(new RegExp(`^# ${label} (\\d+)$`,'m'))?.[1]||0);
const result={tests:count('tests'),pass:count('pass'),fail:count('fail'),cancelled:count('cancelled'),skipped:count('skipped'),exit_code:code,elapsed_seconds:+((Date.now()-start)/1000).toFixed(1)};
fs.writeFileSync('scripts/web-cache/part-k-test-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
if(code)console.error('Failure details: '+output);process.exitCode=code||0;
