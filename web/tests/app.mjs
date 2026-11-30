// Browserless DOM/runtime checks; layout and native touch behaviour still need a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {parseHTML} from '../../scripts/web-cache/linkedom-worker.mjs';
import * as logic from '../assets/logic.js';
import * as mapLayout from '../assets/map-layout.js';
import * as i18n from '../assets/i18n.js';
import * as config from '../assets/config.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
async function app(width=1280,height=900,localStorage={getItem(){return null},setItem(){}},url='http://localhost/',preload=true,measure=null,ringSetting=config.SPLIT_RINGS){
 const {window,document}=parseHTML(fs.readFileSync(root+'web/index.html','utf8'));
 Object.defineProperty(document,'URL',{value:url});
 let mapWidth=width,mapHeight=height;const observers=[];
 Object.defineProperties(document.querySelector('#map'),{clientWidth:{get:()=>mapWidth},clientHeight:{get:()=>mapHeight}});
 measure?.(document);
 // Supply only the platform APIs the app actually uses. No layout engine is emulated.
 window.Element.prototype.focus=function(){document.__focused=this};
 Object.defineProperty(document,'activeElement',{get(){return document.__focused}});
 for(const n of document.querySelectorAll('dialog')){n.showModal=function(){this.open=true};n.close=function(){this.open=false}}
 const fetches=[],errors=[],context=vm.createContext({document,window,Element:window.Element,SVGElement:window.SVGElement,navigator:{language:'en',maxTouchPoints:0},innerWidth:width,innerHeight:height,matchMedia:q=>({matches:q.includes('max-width')&&width<=Number(q.match(/max-width:\s*(\d+)/)[1])}),localStorage,ResizeObserver:class{constructor(cb){observers.push(cb)}observe(){}},setTimeout,clearTimeout,URL,console:{error:e=>errors.push(e)},fetch:async url=>(fetches.push(url),{ok:true,json:async()=>JSON.parse(fs.readFileSync(root+'web/'+url,'utf8'))}),...logic,...i18n,...mapLayout,...config});
 for(const file of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js','papaparse-5.5.3.min.js'])vm.runInContext(fs.readFileSync(root+'web/vendor/'+file,'utf8'),context);
 context.SPLIT_RINGS=ringSetting;
 const source=fs.readFileSync(root+'web/assets/app.js','utf8').replace(/^import .*;\r?\n/gm,'').replace(/init\(\);\s*$/,'globalThis.ready=init();');
 vm.runInContext(source,context);await context.ready;
 // Earlier-round interaction checks run after resources settle. Part B tests
 // below opt out to exercise the real first load and preload boundary.
 if(preload)await vm.runInContext('Promise.all(manifest.wards.map(c=>ensureCity(c.en)))',context);
 // A real fetch yields to the event loop. Let queued cleanup from the previous
 // DOM instance run too; the synchronous file-backed fetch stub otherwise
 // retains every old SVG through its pending label/panel timers.
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(errors,[],errors.map(String).join('\n'));return {document,context,fetches,run:code=>vm.runInContext(code,context),resize:async(w,h)=>{mapWidth=w;mapHeight=h;observers.forEach(cb=>cb())}};
}

const viewports=[[1280,860],[1440,900],[1024,768],[390,844]];

function quickJumpLayout(document,width,height){
 const mobile=width<=760,rect=(x,y,w,h)=>({left:x,top:y+56,width:w,height:h,right:x+w,bottom:y+56+h});
 document.querySelector('#map').getBoundingClientRect=()=>rect(0,0,width,height);
 document.querySelector('.map-card').getBoundingClientRect=()=>rect(mobile?12:28,mobile?10:16,mobile?351:390,mobile?190:260);
 document.querySelector('#details').getBoundingClientRect=()=>mobile?rect(0,height-844*.56,width,844*.56):rect(18,18,430,height-36);
 document.querySelector('#filters').getBoundingClientRect=()=>rect(width-310,0,310,height);
 document.querySelector('.map-footer').getBoundingClientRect=()=>rect(12,height-160,240,146);
 document.querySelector('.map-zoom').getBoundingClientRect=()=>rect(width-48,height-270,36,256);
 return mobile?[[0,200],[width,height-844*.56]]:[[448,0],[width-310,height]];
}

for(const [width,height] of [[1280,860],[390,788]])test(`Part P: quick jumps fit whole areas outside card/panel in all views, themes and languages at ${width}x${height}`,async()=>{
 const {document,context,run}=await app(width,height);
 await run('Promise.all([ensureRings(),ensureSubprefectures(),ensureLakes()])');
 const box=quickJumpLayout(document,width,height);
 const media=context.matchMedia;context.matchMedia=q=>q.includes('prefers-reduced-motion')?{matches:true}:media(q);
 let bounds,viewport,fit,flights=0;
 context.fitData=(b,v,o)=>{bounds=b;viewport=v;return fit=mapLayout.fitData(b,v,o)};
 context.animateCamera=()=>{flights++;assert.fail('reduced motion started a flight')};
 run("headerExpanded=true;syncHeader();postings=[...names.cities.map(c=>c.code),'13104','13421'].map((location_code,i)=>({key:'p-fixture-'+i,location_code}));filters=defaultFilters()");
 for(const theme of ['light','dark'])for(const language of ['en','ja'])for(const view of ['prefecture','region','metro_area']){
  run(`closeDetails();theme='${theme}';lang='${language}';t=translator(lang);view='${view}';applyTheme();update()`);
  for(const button of document.querySelectorAll('#quick-areas button')){
   run("closeDetails();d3.select('#map').call(zoom.transform,d3.zoomIdentity)");
   button.focus();button.click();
   const where=`${theme}/${language}/${view}/${button.dataset.area}`;
   assert.equal(button.getAttribute('type'),'button',where+' native keyboard activation');
   assert.equal(run('selection.whole'),true,where);
   assert.equal(run('selection.name'),button.dataset.area,where);
   assert.equal(run('selection.view'),view,where);
   assert.equal(document.querySelector('#details').hidden,false,where);
   assert.equal(document.activeElement,button,where+' focus');
   assert.equal(run('cameraFlying'),false,where);
   assert.equal(document.querySelector('#detail-title').textContent,run('insightTitle(selection.name,null,selection.view,selection.code,true).line1'),where+' whole title');
   assert.equal(Number(document.querySelector('.area-total strong').textContent),run('areaRows(filtered,{...selection,whole:true},filters.location,geography,names).length'),where+' inclusive rows');
   for(const i of [0,1])for(const j of [0,1])assert.ok(Math.abs(viewport[i][j]-box[i][j])<1e-8,where+' measured visible rectangle');
   const actual=run('zoomState');
   for(const key of ['k','x','y'])assert.ok(Math.abs(actual[key]-fit[key])<1e-7,where+' exact fit '+key+' '+JSON.stringify({actual,fit,bounds,viewport}));
   const centre=bounds[0].map((v,i)=>(v+bounds[1][i])/2),screen=[actual.x+actual.k*centre[0],actual.y+actual.k*centre[1]];
   screen.forEach((p,i)=>assert.ok(Math.abs(p-(box[0][i]+box[1][i])/2)<3,where+' visible centre'));
   for(const i of [0,1]){
    const offset=i===0?actual.x:actual.y;
    assert.ok(offset+actual.k*bounds[0][i]>=box[0][i]+28-1e-7,where+' clears overlays');
    assert.ok(offset+actual.k*bounds[1][i]<=box[1][i]-28+1e-7,where+' fits inside visible region');
   }
   // Whole source geometry is independent of the currently split display.
   if(!['Tokyo','Kanto','Hokkaido'].includes(button.dataset.area)){
    const expected=run("{const f=selectionGeometry(selection),land=mainLand(f);d3.geoPath(mapFrame.projection).bounds(land.geometry.coordinates.length?land:f)}");
    assert.deepEqual(JSON.parse(JSON.stringify(bounds)),JSON.parse(JSON.stringify(expected)),where+' unsplit source bounds');
   }
  }
 }
 assert.equal(flights,0);
 // A lazy geometry completion may rebuild the SVG after arrival. Keep the
 // same quick button node and its focus, then allow the same button to re-fit.
 const button=document.querySelector('#quick-areas button');button.focus();run('renderMap()');
 assert.equal(document.activeElement,button);assert.equal(button.isConnected,true);
 run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(60))");button.click();
 for(const key of ['k','x','y'])assert.equal(run('zoomState')[key],fit[key]);
 assert.equal(run('selection.whole'),true);assert.equal(document.activeElement,button);
 run('closeDetails()');
});

test('Part P: quick-jump flights from Shinjuku at 6000% have no detour, monotonic scale and exact arrival',async()=>{
 const {document,context,run}=await app();
 await run('Promise.all([ensureRings(),ensureSubprefectures(),ensureLakes()])');
 quickJumpLayout(document,1280,900);
 let time=0,next,from,target,fit,finished,frames;
 context.fitData=(...args)=>(fit=mapLayout.fitData(...args));
 context.animateCamera=(a,b,apply,options)=>{
  from=a;target=b;frames=[];finished=false;
  return mapLayout.animateCamera(a,b,v=>{apply(v);frames.push(run('({...zoomState})'))},{...options,now:()=>time,schedule:f=>(next=f,1),cancel:()=>next=null,onEnd:()=>{finished=true;options.onEnd()}});
 };
 for(const view of ['prefecture','region','metro_area']){
  run(`closeDetails();view='${view}';update();selectArea('Shinjuku','Tokyo','ward','13104');{const p=mapFrame.projection([139.7,35.69]);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-p[0]*60,450-p[1]*60).scale(60))}`);
  const area=view==='prefecture'?'Fukuoka':view==='region'?'Kyushu-Okinawa':run("names.metros.find(m=>m.id==='fukuoka-kitakyushu').en");
  const button=[...document.querySelectorAll('#quick-areas button')].find(b=>b.dataset.area===area);
  button.focus();time=0;button.click();assert.equal(run('cameraFlying'),true);
  for(const key of ['k','x','y'])assert.equal(target[key],fit[key],view+' constrained target equals fit');
  const centre=v=>[(640-v.x)/v.k,(450-v.y)/v.k],c0=centre(from),c1=centre(target);
  for(time=16;time<=1008&&!finished;time+=16){const tick=next;next=null;tick()}
  assert.ok(finished);assert.ok(frames.length>=21&&frames.length<=57);
  let previous=from.k;
  for(const v of frames){
   centre(v).forEach((p,i)=>assert.ok(p>=Math.min(c0[i],c1[i])-1e-8&&p<=Math.max(c0[i],c1[i])+1e-8,view+' no detour'));
   assert.ok(v.k<=previous+1e-8,view+' monotonic zoom out');previous=v.k;
  }
  for(const key of ['k','x','y'])assert.equal(frames.at(-1)[key],target[key]);
  assert.equal(run('selection.whole'),true);assert.equal(run('selection.name'),area);
  assert.equal(document.activeElement,button);
  button.click();assert.equal(run('selection.name'),area,'repeat keeps selection');
  run('stopCamera();closeDetails()');
 }
});

test('Part P: quick-jump and title-link fits share whole geometry with Tokyo far islands and Northern Territories excluded',async()=>{
 const {document,context,run}=await app(2560,1440);
 await run('Promise.all([ensureRings(),ensureSubprefectures(),ensureLakes()])');
 const media=context.matchMedia;context.matchMedia=q=>q.includes('prefers-reduced-motion')?{matches:true}:media(q);
 for(const [name,code] of [['Tokyo','13'],['Kanagawa','14'],['Osaka','27'],['Hokkaido','01']]){
  run("closeDetails();view='prefecture';update();d3.select('#map').call(zoom.transform,d3.zoomIdentity)");
  const button=document.querySelector(`#quick-areas [data-area="${name}"]`);button.focus();button.click();
  const actual=run('JSON.stringify(zoomState)');
  run(`selectWholeArea({view:'prefecture',name:'${name}',code:'${code}'})`);
  assert.equal(run('JSON.stringify(zoomState)'),actual,name+' title-link parity');
  if(['Tokyo','Kanagawa','Osaka'].includes(name)){
   assert.ok(run('zoomState.k')>10,name+' may cross the split floor');
   assert.equal(run('selection.whole'),true);assert.ok(run('visibleCities.size')>0);
  }
 }
 const boxes=run(`(()=>{
  const path=d3.geoPath(mapFrame.projection),tokyo=selectionFitGeometry({view:'prefecture',name:'Tokyo',code:'13'}),h=selectionFitGeometry({view:'prefecture',name:'Hokkaido',code:'01'});
  const excluded=layerFeatures(topologies.prefectures,'islands').filter(f=>f.properties.prefecture==='01');
  const source=topologies.prefectures.objects.areas.geometries.find(g=>g.properties.code==='01'),ids=new Set(topologies.prefectures.objects.islands.geometries.filter(g=>g.properties.prefecture==='01').flatMap(g=>g.arcs.flat(Infinity).map(a=>a<0?~a:a)));
  const expected=topojson.feature(topologies.prefectures,{...source,arcs:source.arcs.filter(p=>!p.flat(Infinity).some(a=>ids.has(a<0?~a:a)))});
  return {tokyo:d3.geoBounds(tokyo),h:path.bounds(h),expected:path.bounds(mainLand(expected)),og:d3.geoBounds(layerFeatures(topologies.prefectures,'islands').find(f=>f.properties.code==='13421')),n:excluded.length};
 })()`);
 assert.ok(boxes.tokyo[0][1]>35,'Tokyo fits the mainland, excluding Izu and Ogasawara');
 assert.ok(boxes.og[0][1]<28,'Ogasawara is outside the Tokyo fit');
 assert.equal(boxes.n,6);assert.deepEqual(boxes.h,boxes.expected,'all six Northern Territories villages excluded');
 run('closeDetails()');
});

for(const [width,height] of [[1280,860],[2560,1440],[375,812]])test(`Part N: visible-child naming sweep, both directions and EN/JA at ${width}x${height}`,async()=>{
 const {document,run}=await app(width,height);await run('Promise.all([ensureRings(),ensureSubprefectures()])');
 document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width,height});
 run("postings=[...names.prefectures.map(p=>p.code+'000'),...names.cities.flatMap(c=>[c.code,...c.ward_codes])].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();update()");
 const geography=run('geography'),names=run('names'),islands=new Set(run("topologies.prefectures.objects.islands.geometries.map(g=>g.id)"));
 assert.equal(islands.size,15);assert.deepEqual([...islands].sort(),[...logic.SEPARATE_ISLANDS].sort());
 const metroParts=run('topologies.prefectures.objects.metroParts.geometries.map(g=>g.properties)');
 const shown=p=>p.getAttribute('display')!=='none'&&p.getAttribute('aria-hidden')!=='true';
 const rest=s=>/^Rest of /.test(s)||s.includes('（その他）');
 const steps=[];for(let k=1;k<=40;k*=1.25)steps.push(k);steps.push(40);
 for(const language of ['en','ja'])for(const v of ['prefecture','region','metro_area']){
  run(`lang='${language}';view='${v}';selection=null;zoomState=d3.zoomIdentity;renderMap()`);
  for(const k of [...steps,...steps.slice(0,-1).reverse()]){
   // Keep an open selection through every threshold crossing in either direction.
   run(`selection={name:'Kanagawa',code:'14',view:'${v==='region'?'prefecture':v}'};renderDetails();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
   const municipalities=[...document.querySelectorAll('.municipality-area')].filter(p=>shown(p)&&!p.classList.contains('subprefecture-area')).map(p=>p.dataset.code).filter(code=>!islands.has(code));
   const cityCodes=new Set([...document.querySelectorAll('.city-stage')].filter(shown).map(p=>p.__data__.properties.code));
   for(const group of document.querySelectorAll('.semantic-wards [data-city]'))if(group.getAttribute('display')!=='none'&&group.getAttribute('opacity')!=='0')for(const p of group.querySelectorAll('.ward-area'))if(shown(p))cityCodes.add(names.cities.find(c=>c.ward_codes.includes(p.__data__.properties.code)).code);
   const subs=[...document.querySelectorAll('.subprefecture-area')].filter(shown).map(p=>p.dataset.subprefecture);
   const expected=(name,code,areaView)=>{
    if(areaView==='region')return false;
    const metro=areaView==='metro_area'&&names.metros.find(m=>m.en===name),pref=names.prefectures.find(p=>p.en===name);
    const children=geography.filter(g=>g.municipality_code&&!islands.has(g.municipality_code)&&(areaView==='subprefecture'?g.subprefecture?.code===code:metro?g.metro_area===metro.en:g.prefecture_code===pref?.code));
    if(areaView==='metro_area'&&pref&&metroParts.some(p=>p.prefecture===pref.code))return true;
    if(pref?.code==='01'&&subs.length)return true;
    return children.some(g=>municipalities.includes(g.municipality_code)||cityCodes.has(g.municipality_code)||areaView==='subprefecture'&&v==='metro_area'&&g.metro_area==='Sapporo');
   };
   const panelTitle=document.querySelector('#detail-title').textContent;
   assert.equal(rest(panelTitle),expected('Kanagawa','14',v==='region'?'prefecture':v),`${language}/${v}/${k}: open panel updates`);
   for(const p of document.querySelectorAll('.city-stage,.ward-area,.municipality-area')){
    const hidden=p.getAttribute('display')==='none'||p.closest('.semantic-wards [data-city]')?.getAttribute('display')==='none';
    if(hidden){assert.equal(p.getAttribute('aria-hidden'),'true');assert.notEqual(p.getAttribute('tabindex'),'0');assert.equal(p.getAttribute('pointer-events'),'none');assert.equal(p.classList.contains('hoverable'),false)}
   }
   for(const p of document.querySelectorAll('.area,.region-inset,.subprefecture-area')){
    if(!shown(p))continue;
    const f=p.__data__,sub=p.classList.contains('subprefecture-area'),areaView=sub?'subprefecture':v,name=f.properties.en,code=sub?f.id:f.properties.code;
    const want=expected(name,code,areaView),where=`${width}/${language}/${v}/${k}/${name}`;
    assert.equal(rest(p.getAttribute('aria-label')),want,where+' aria');
    const event=new document.defaultView.Event('pointermove');Object.assign(event,{clientX:10,clientY:10,pointerType:'mouse'});p.dispatchEvent(event);
    const title=run(`insightTitle(${JSON.stringify(name)},null,'${areaView}',${JSON.stringify(code||null)})`).line1;
    assert.equal(document.querySelector('#map-tooltip').textContent.split(' · ')[0],title,where+' tooltip');
    run(`selection={name:${JSON.stringify(name)},code:${JSON.stringify(code||null)},view:'${areaView}'};renderDetails()`);
    assert.equal(document.querySelector('#detail-title').textContent,title,where+' panel');
    assert.equal(!!document.querySelector('.whole-prefecture-total'),!!names.prefectures.find(n=>n.en===name)&&want&&areaView!=='region',where+' whole-prefecture line');
    const shouldNote=areaView==='metro_area'&&names.remainders.some(r=>r.en===name&&r.metro_ids.length>0);
    assert.equal(!!document.querySelector('.remainder-note'),shouldNote,where+' remainder note');
    const shortName=run(`mapName(${JSON.stringify(name)},null,${JSON.stringify(sub?code:null)})`);
    assert.equal(rest(shortName),false,where+' plain map name');
    for(const label of document.querySelectorAll('.map-label[data-label-kind=area]'))if(label.dataset.area===name&&(!sub||label.dataset.code===code))assert.equal([...label.querySelectorAll('.label-name')].map(n=>n.textContent).join(''),shortName,where+' rendered map label');
   }
   for(const button of document.querySelectorAll('#quick-areas button'))assert.equal(button.querySelector('.quick-name').textContent,run(`mapName(${JSON.stringify(button.dataset.area)})`));
   for(const ghost of document.querySelectorAll('.parent-watermark:not([data-city])'))assert.equal(rest(ghost.dataset.name.toLowerCase().replace(/^rest of /,'Rest of ')),false,'watermark stays plain');
  }
 }
 run("selection=null;view='prefecture';zoomState=d3.zoomIdentity;renderMap()");
 for(const k of [1,9,11,9,1]){
  run(`selection={name:'Hokkaido',code:'01',view:'prefecture'};d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
  assert.equal(rest(document.querySelector('#detail-title').textContent),k>=10&&run("subprefecturesVisible||visibleCities.has('01100')"));
 }
 run("lang='en';view='metro_area';zoomState=d3.zoomIdentity;renderMap()");
 assert.equal(run("insightTitle('Aomori').line1"),'Aomori Prefecture');assert.equal(run("insightTitle('Saitama').line1"),'Rest of Saitama Prefecture');assert.equal(run("insightTitle('Tokyo').line1"),'Rest of Tokyo');
 assert.deepEqual(geography.filter(g=>g.prefecture_code==='13'&&g.municipality_code&&g.metro_area==='Tokyo'&&!islands.has(g.municipality_code)).map(g=>g.municipality_code).sort(),['13307','13308']);
 run('selection=null;stopCamera()');
});

test('Part M: zero prefectures, remainders, subprefectures, municipalities and wards share hover tint in both themes and all views',async()=>{
 const {document,run}=await app(1280,860);await run('Promise.all([ensureRings(),ensureSubprefectures(),ensureLakes()])');
 document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width:1280,height:860});
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/\.hoverable:hover,\.hoverable:focus-visible,\.hoverable.highlighted\{fill:var\(--area-highlight\)\}/);
 for(const selector of ['.area','.ward-area','.municipality-area','.city-stage','.region-inset'])assert.ok(css.split('\n').some(line=>line.includes(selector)&&line.includes('transition:fill 180ms ease')));
 for(const theme of ['light','dark']){
  run(`theme='${theme}';postings=[{location_code:'12101'}];filters=defaultFilters();view='prefecture';zoomState=d3.zoomIdentity;update()`);
  const hover=p=>{
   assert.ok(p);assert.ok(p.classList.contains('hoverable'));assert.notEqual(p.getAttribute('pointer-events'),'none');
   assert.equal(p.style.getPropertyValue('--area-fill'),mapLayout.PALETTES[theme].zero);
   assert.equal(p.style.getPropertyValue('--area-highlight'),mapLayout.lightenFill(mapLayout.PALETTES[theme].zero));
   const e=new document.defaultView.Event('pointermove');Object.assign(e,{clientX:20,clientY:20,pointerType:'mouse'});p.dispatchEvent(e);
   assert.equal(document.querySelector('#map-tooltip').hidden,false);assert.match(document.querySelector('#map-tooltip').textContent,/ · 0/);
   p.dispatchEvent(new document.defaultView.Event('pointerleave'));assert.equal(document.querySelector('#map-tooltip').hidden,true);
  };
  const aichi=[...document.querySelectorAll('.area')].find(p=>p.__data__.properties.code==='23');hover(aichi);
  assert.equal(aichi.getAttribute('role'),'img');assert.equal(aichi.hasAttribute('tabindex'),false);assert.ok(!aichi.__on.some(e=>e.type==='click'||e.type==='keydown'));
  run('d3.select("#map").call(zoom.transform,d3.zoomIdentity.scale(30))');
  const chiba=[...document.querySelectorAll('.area')].find(p=>p.__data__.properties.code==='12');hover(chiba);assert.match(chiba.getAttribute('aria-label'),/^Rest of Chiba Prefecture: 0/);assert.equal(chiba.getAttribute('role'),'button');
  hover([...document.querySelectorAll('.municipality-area')].find(p=>p.getAttribute('display')!=='none'&&p.getAttribute('aria-label')?.match(/: 0\b/)));
  hover(document.querySelector('.subprefecture-area'));
  const ward=[...document.querySelectorAll('[data-city=Tokyo] .ward-area')].find(p=>p.getAttribute('role')==='img');hover(ward);assert.equal(ward.hasAttribute('tabindex'),false);ward.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));assert.equal(run('selection'),null);
  for(const v of ['metro_area','region']){
   run(`view='${v}';zoomState=d3.zoomIdentity.scale(30);renderMap()`);
   hover([...document.querySelectorAll('.area')].find(p=>p.getAttribute('aria-label')?.match(/: 0\b/)));
   if(v==='metro_area'){hover(document.querySelector('.subprefecture-area'));hover(document.querySelector('.tokyo-island'));hover(document.querySelector('.northern-island'))}
  }
  assert.equal(document.querySelector('.lake-water').classList.contains('hoverable'),false);
  assert.equal(document.querySelector('.lake-water').style.getPropertyValue('--area-highlight'),undefined);
 }
});

test('Part M: fit-relative floor, aligned city stages and outlines, and effective ward thresholds at three viewport sizes',async t=>{
 for(const [width,height] of [[1280,860],[2560,1440],[375,812]]){
  const {document,run}=await app(width,height);await run('Promise.all([ensureRings(),ensureSubprefectures()])');
  run("postings=names.cities.map(c=>({location_code:c.ward_codes[0]}));filters=defaultFilters();update()");
  const rows=run(`names.cities.map(c=>{const b=mapFrame.ghostAreas[c.en].bounds,span=Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]);return {city:c.en,code:c.code,span,stage:cityStageZoom(span),wards:citySplitThreshold(c.en,span)}})`);
  const reference=Math.min(...rows.filter(r=>['Tokyo','Osaka'].includes(r.city)).map(r=>r.span));
  for(const r of rows){
   const previous=['Tokyo','Osaka','Saitama'].includes(r.city)?config.WARD_SPLIT_ZOOM:Math.max(8,Math.min(72,config.WARD_SPLIT_ZOOM*reference/r.span));
   assert.equal(r.wards,Math.max(previous,1.6*r.stage),`${width}/${r.city}: later pixel timing is retained`);
   // A fine sweep of the shared visibility measure, including small-screen delays.
   let first;for(let step=1;step<=8000;step++){const k=step/100;if(mapLayout.semanticOpacity(k,r.span).borders>0){first=k;break}}
   assert.ok(Math.abs(first-r.stage)<=.010001,`${width}/${r.city}: outline starts at the city stage`);
  }
  if(width!==375)t.diagnostic('Part M zoom table '+JSON.stringify({width,height,rows:rows.map(r=>({city:r.city,stage:Math.round(r.stage*1000)/10,wards:Math.round(r.wards*1000)/10})),hokkaido:1000}));
  // Sweep every onset in 1 percentage-point steps in the actual DOM. All other
  // cores are checked on each step too; stage selection and outline must agree.
  const steps=[...new Set([9,9.99,10,10.01,11,...rows.flatMap(r=>{const k=Math.floor(r.stage*100)/100;return [k-.01,k,k+.01,k+.02]})])].sort((a,b)=>a-b);
  for(const v of ['prefecture','metro_area','region']){
   run(`view='${v}';zoomState=d3.zoomIdentity;renderMap()`);
   const firstStage=new Map(),firstOutline=new Map();
   for(const k of v==='region'?[9,11]:steps){
    run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
    if(v==='region'){assert.equal(document.querySelectorAll('.city-stage,.city-outline,.ward-area,.subprefecture-area').length,0);continue}
    for(const r of rows){
     const stage=document.querySelector(`[data-city-stage=${r.city}]`),outline=document.querySelector(`[data-city-outline=${r.city}]`);
     const selectable=stage.getAttribute('display')!=='none'&&stage.getAttribute('role')==='button'&&stage.getAttribute('tabindex')==='0';
     const outlined=Number(outline.getAttribute('opacity'))>0;
     assert.equal(selectable,outlined,`${width}/${v}/${r.city}/${k}: city selection and outline agree`);
     assert.equal(outline.getAttribute('display'),outlined?null:'none','a hidden city cannot retain a fading outline');
     if(selectable&&!firstStage.has(r.city))firstStage.set(r.city,k);if(outlined&&!firstOutline.has(r.city))firstOutline.set(r.city,k);
     if(k===9){assert.equal(selectable,false);assert.equal(document.querySelector(`.semantic-wards [data-city=${r.city}]`).getAttribute('display'),'none')}
    }
    if(k===9){assert.equal(run('subprefecturesVisible'),false);assert.equal(run('visibleMunicipalities.size'),logic.SEPARATE_ISLANDS.size);assert.equal(run('visibleCities.size'),0)}
    if(k===11&&width===2560){assert.ok(run('visibleCities.size')>0);assert.equal(run('subprefecturesVisible'),true)}
   }
   if(v!=='region')for(const r of rows){assert.ok(firstStage.has(r.city),`${width}/${v}/${r.city} reached its stage`);assert.equal(firstStage.get(r.city),firstOutline.get(r.city))}
  }
 }
});

test('Place codes: collision panels, stacked titles and map accessibility in EN/JA',async()=>{
 const {document,run}=await app(1280,860);
 run("postings=['02406','14100','14101','14130','14131','27140','27141'].map(location_code=>({location_code}));filters=defaultFilters();update()");
 for(const language of ['en','ja']){
  run(`lang='${language}';renderMap()`);
  for(const [city,code,ward,wardCode,ja] of [['Yokohama','14100','Tsurumi','14101','横浜市'],['Kawasaki','14130','Kawasaki','14131','川崎市'],['Sakai','27140','Sakai','27141','堺市']]){
   frameGhost(run,city,80);
   run(`selectArea('${city}',null,'city','${code}')`);
   assert.equal(document.querySelector('#detail-title').textContent,language==='en'?city+' City':ja);
   assert.equal(document.querySelector('.area-total strong').textContent,'2');
   assert.equal(document.querySelector('.ward-not-stated').textContent,language==='en'?'Ward not stated: 1 postings':'区の記載なし：1件');
   run(`closeDetails();selectArea('${ward}','${city}','ward','${wardCode}')`);
   const title=run(`placeTitle(selection,lang,names,geography)`);
   assert.equal(document.querySelector('#detail-title').textContent,title.line1);
   assert.equal(document.querySelector('#detail-parent-city button').textContent,title.parentCity);
   assert.equal(document.querySelector('#detail-parent-city').hidden,false);
   assert.equal(document.querySelector('#detail-subtitle').hidden,false);
   assert.equal(document.querySelector('.area-total strong').textContent,'1');
   assert.equal(document.querySelector('.ward-not-stated').textContent,language==='en'?`+ 1 postings in ${city} City with no ward stated`:`+ ${ja}で区の記載がない求人1件`);
   const path=[...document.querySelectorAll('.ward-area')].find(p=>p.__data__.properties.code===wardCode);
   assert.ok(path.getAttribute('aria-label').startsWith(title.oneLine+': 1'));
   const move=new document.defaultView.Event('pointermove');Object.assign(move,{clientX:600,clientY:400,pointerType:'mouse'});path.dispatchEvent(move);
   assert.ok(document.querySelector('#map-tooltip').textContent.startsWith(title.oneLine));
   document.querySelector('#detail-parent-city button').click();run('stopCamera()');assert.equal(run('selection.code'),code);
   run('closeDetails()');
  }
  for(const [name,city,code] of [['Bunkyo','Tokyo','13105'],['Yokohama',null,'02406']]){
   run(`selectArea('${name}',${city?`'${city}'`:'null'},'${city?'ward':'municipality'}','${code}')`);
   assert.equal(document.querySelector('#detail-parent-city').hidden,true);assert.equal(document.querySelector('#detail-subtitle').hidden,false);run('closeDetails()');
  }
 }
 run("lang='en';view='prefecture';selectArea('Osaka',null,'city','27100');renderMap()");
 const osakaPrefecture=[...document.querySelectorAll('.area')].find(p=>p.__data__.properties.code==='27');
 assert.equal(osakaPrefecture.classList.contains('selected'),false,'Osaka city selection never selects the same-name prefecture on redraw');
 run('closeDetails()');
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/#detail-parent-city\{font-size:16px;[^}]*font-weight:500/);
 const titleSizes=[...css.matchAll(/\.detail-panel h2\{font-size:(\d+)px/g)].map(m=>Number(m[1]));assert.ok(titleSizes.length&&titleSizes.every(n=>n>16));
});

test('Place codes: all 16 cores suppress floating city labels after ward split in both views',async()=>{
 const {document,run}=await app(1280,860);
 run("postings=names.cities.flatMap(c=>[c.code,...c.ward_codes]).map(location_code=>({location_code}));filters=defaultFilters();update()");
 for(const v of ['prefecture','metro_area']){
  run(`view='${v}';renderMap()`);
  for(const core of run('names.cities')){
   frameGhost(run,core.en,80);
   assert.ok(run(`visibleCities.wards.has('${core.code}')`),core.en);
   assert.equal(document.querySelector(`.map-label[data-label-kind=city][data-code="${core.code}"]`),null,core.en);
   const buckets=run('visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)');
   assert.equal(buckets['ward-not-stated:'+core.code],1);
   const mapTotal=Object.entries(buckets).filter(([key])=>!key.startsWith('ward-not-stated:')).reduce((n,[,v])=>n+v,0);
   const panelTotal=Object.entries(buckets).filter(([key])=>key.startsWith('ward-not-stated:')).reduce((n,[,v])=>n+v,0);
   assert.equal(mapTotal+panelTotal,run('filtered.length'));
  }
 }
});

test('Part K: outline-stage city fill is selectable and exclusive; Chiba fills and exclusions follow ward timing',async()=>{
 const {document,run}=await app();await run('Promise.all([ensureSubprefectures(),ensureLakes()])');
 run("postings=['27128','27100','27207','13401','13101','12211','12322','12233','12210','12213','12239'].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();update()");
 for(const v of ['prefecture','metro_area']){
  run(`view='${v}';renderMap()`);frameGhost(run,'Osaka',run("(()=>{const b=d3.geoPath(mapFrame.projection).bounds(layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en==='Osaka'));return Math.max(SPLIT_FLOOR_ZOOM,66/Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()"));
  assert.ok(run("visibleCities.has(coreCode('Osaka'))&&!visibleCities.wards.has(coreCode('Osaka'))"));
  const city=document.querySelector('[data-city-stage=Osaka]');assert.equal(city.getAttribute('display'),null);assert.match(city.getAttribute('aria-label'),/Osaka City: 2/);
  city.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));assert.equal(document.querySelector('.area-total strong').textContent,'2');assert.equal(run('selection.view'),'city');
  run('closeDetails()');frameGhost(run,'Chiba',run("(()=>{const b=d3.geoPath(mapFrame.projection).bounds(layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en==='Chiba'));return citySplitThreshold('Chiba',Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()"));
  for(const code of ['12211','12322','12233'])assert.ok(run(`visibleMunicipalities.has('${code}')`),code);
  for(const code of ['12210','12213','12239'])assert.ok(!run(`visibleMunicipalities.has('${code}')`),code);
  assert.equal(run('Object.values(visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)).reduce((a,b)=>a+b,0)'),11);
 }
 run("view='prefecture';zoomState=d3.zoomIdentity;renderMap()");
 const hachijo=document.querySelector('[data-code="13401"].tokyo-island');assert.match(hachijo.getAttribute('aria-label'),/Hachijo Town: 1/);
 assert.equal(run("visibleAreaCounts(filtered,view,filters.location,geography).Tokyo"),1);
 const tokyo=[...document.querySelectorAll('.area')].find(n=>n.__data__.properties.en==='Tokyo');assert.match(tokyo.getAttribute('aria-label'),/Tokyo: 1/);
 assert.equal(document.querySelector('.map-label[data-area=Tokyo] .label-count')?.textContent,'2');
});

test('Part K: ward to city to whole prefecture to region title buttons fit and keep inclusive panels in EN/JA',async()=>{
 const {document,run}=await app();await run('Promise.all([ensureSubprefectures(),ensureLakes()])');
 run("postings=['27128','27102','27207','27000'].map((location_code,i)=>({key:String(i),location_code,title:'Fixture',company_clean:'Undisclosed',salary_band:'Unknown'}));filters=defaultFilters();update()");
 for(const language of ['en','ja']){
  run(`lang='${language}';renderMap()`);frameGhost(run,'Osaka',80);run("selectArea('Chuo','Osaka')");
  assert.equal(document.querySelectorAll('#detail-parent-city button').length,1);assert.equal(document.querySelector('.posting-card p').textContent,language==='en'?'Employer not disclosed · Salary not stated':'企業名非公開 · 給与記載なし');
  document.querySelector('#detail-parent-city button').click();assert.equal(run('selection.view'),'city');assert.equal(document.querySelector('.area-total strong').textContent,'2');
  await new Promise(r=>setTimeout(r,400));assert.ok(run('zoomState.k')<80);assert.ok(run('selection.whole'));
  document.querySelector('#detail-subtitle button').click();assert.equal(run('selection.view'),'prefecture');assert.equal(document.querySelector('.area-total strong').textContent,'4');
  await new Promise(r=>setTimeout(r,950));assert.ok(document.querySelector('.selection-outline').getAttribute('d'));
  run('renderMap()');assert.equal(document.querySelector('.area-total strong').textContent,'4');assert.ok(!document.querySelector('#detail-title').textContent.includes('Rest'));
  document.querySelector('#detail-subtitle button').click();assert.equal(run('selection.view'),'region');assert.equal(document.querySelector('#detail-subtitle').hidden,true);
  run('stopCamera();closeDetails()');
  frameGhost(run,'Osaka',30);run("selectArea('Osaka',null,'prefecture')");
  const whole=document.querySelector('.whole-prefecture-total button');assert.ok(whole);assert.equal(whole.textContent,language==='en'?'Whole prefecture':'都道府県全体');whole.click();assert.equal(document.querySelector('.area-total strong').textContent,'4');run('stopCamera();closeDetails()');
 }
 run("postings=['13105','13101','13201','13401','13000'].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();update()");
 for(const language of ['en','ja']){
  run(`lang='${language}';renderMap();selectArea('Bunkyo','Tokyo')`);
  assert.equal(document.querySelector('#detail-parent-city').hidden,true);
  run("selectArea('Tokyo',null,'city','13100',true);stopCamera()");assert.equal(document.querySelector('.area-total strong').textContent,'2');
  document.querySelector('#detail-subtitle button').click();run('stopCamera()');assert.equal(document.querySelector('.area-total strong').textContent,'5');
  document.querySelector('#detail-subtitle button').click();run('stopCamera()');assert.equal(run('selection.view'),'region');run('closeDetails()');
 }
});

test('Part K: lake masks cover all borders and highlights, water rejects input, and Shiga anchors stay on land in both themes',async()=>{
 const {document,run}=await app();await run('Promise.all([ensureSubprefectures(),ensureLakes()])');
 for(const theme of ['light','dark']){
  run(`theme='${theme}';postings=[{key:'lake-fixture',location_code:'25000'}];filters=defaultFilters();update()`);
  assert.equal(document.querySelector('.lake-water').getAttribute('fill'),mapLayout.PALETTES[theme].background);
  for(const layer of ['.shared-borders','.city-boundaries','.metro-prefecture-context','.selection-outline'])assert.equal(document.querySelector(layer).closest('.map-world').getAttribute('mask'),'url(#lake-land-mask)');
  for(const point of [[136.1,35.25],[136.12,35.35],[136.05,35.2]])assert.ok(run(`isLake(${JSON.stringify(point)})`));
  assert.ok(document.querySelector('#lake-land-mask path').getAttribute('d').length>100);
  assert.equal(document.querySelector('#lake-land-mask path').getAttribute('fill'),'black');
  assert.equal(document.querySelector('#lake-land-mask path').getAttribute('d'),document.querySelector('.lake-water').getAttribute('d'));
  document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width:1280,height:900});
  const point=Array.from(run('zoomState.apply(mapFrame.projection([136.1,35.25]))'));
  const shiga=[...document.querySelectorAll('.area')].find(n=>n.__data__.properties.code==='25');
  const hover=new document.defaultView.Event('pointermove');Object.assign(hover,{clientX:point[0],clientY:point[1],pointerType:'mouse'});document.querySelector('#map-tooltip').hidden=false;shiga.dispatchEvent(hover);assert.equal(document.querySelector('#map-tooltip').hidden,true);
  run("selectArea('Shiga',null,'prefecture')");
  const click=new document.defaultView.Event('click',{bubbles:true});Object.assign(click,{clientX:point[0],clientY:point[1]});shiga.dispatchEvent(click);assert.equal(run('selection'),null);
  run("selectWholeArea({view:'prefecture',name:'Shiga'});stopCamera()");
  const lake=document.querySelector('.lake-water');lake.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));assert.equal(run('selection'),null);
  const anchor=run("(()=>{const s=[...mapFrame.labelAnchors].find(([key])=>JSON.parse(key)[2]==='25')[1];return mapFrame.projection.invert(s.point)})()");
  assert.ok(!run(`isLake(${JSON.stringify(Array.from(anchor))})`));
  assert.ok(run(`d3.geoContains(layerFeatures(topologies.prefectures,'areas').find(f=>f.properties.code==='25'),${JSON.stringify(Array.from(anchor))})`));
  for(const code of ['22130','22221'])assert.ok(run(`(()=>{const s=[...mapFrame.labelAnchors].find(([key])=>JSON.parse(key)[2]==='${code}')[1];return !isLake(mapFrame.projection.invert(s.point))})()`));
 }
});

test('Part K/M: Hokkaido subdivisions require both the split floor and area-name handover',async()=>{
 const {document,run}=await app(1280,900,undefined,undefined,true,null,0);await run('ensureSubprefectures()');
 for(const v of ['prefecture','metro_area']){
  run(`view='${v}';zoomState=d3.zoomIdentity;renderMap()`);assert.equal(run('subprefecturesVisible'),false);
  for(const k of [1.1,1.2,1.4,1.8,2.2,3,9,9.99,10,11]){
   run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
   const handover=Number(document.querySelector('[data-ghost-area=Hokkaido-remainder]').dataset.handover);
   const split=k>=config.SPLIT_FLOOR_ZOOM&&handover>0;
   assert.equal(run('subprefecturesVisible'),split);
   const areas=[...document.querySelectorAll('.subprefecture-area')].filter(n=>n.getAttribute('display')!=='none');assert.equal(areas.length,split?(v==='metro_area'?13:14):0);
   if(v==='metro_area'&&split)assert.ok(run(`(()=>{const metro=layerFeatures(topologies.prefectures,'metros').find(f=>f.id==='sapporo');return document.querySelector('.municipal-border').__data__.coordinates.every(r=>r.slice(1).every((b,i)=>!d3.geoContains(metro,[(r[i][0]+b[0])/2,(r[i][1]+b[1])/2])))})()`),'subprefecture divisions do not cross Sapporo metro');
  }
 }
});

test('Part J: panel, accessible name and hover share the full place title; map labels stay short',async()=>{
 const {document,run}=await app();
 run("postings=['27128','13105','12204','27382'].map(location_code=>({location_code}));filters=defaultFilters();update();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(30))");
 for(const [lang,ward,pref,city] of [['en','Chuo Ward, Osaka City','Osaka Prefecture','Funabashi City'],['ja','大阪市中央区','大阪府','船橋市']]){
  run(`lang='${lang}';renderMap();selectArea('Chuo','Osaka')`);
  assert.equal(document.querySelector('#detail-title').textContent,lang==='en'?'Chuo Ward':'中央区');assert.equal(document.querySelector('#detail-parent-city').textContent,lang==='en'?'Osaka City':'大阪市');
  assert.equal(document.querySelector('#detail-subtitle').textContent,pref);
  assert.equal(document.querySelector('#details').getAttribute('aria-labelledby'),'detail-title');
  const target=[...document.querySelectorAll('[data-city=Osaka] .ward-area')].find(n=>n.__data__.properties.en==='Chuo');
  const move=new document.defaultView.Event('pointermove');Object.assign(move,{clientX:600,clientY:400,pointerType:'mouse'});target.dispatchEvent(move);
  assert.ok(document.querySelector('#map-tooltip').textContent.startsWith(ward));
  run("closeDetails();selectArea('Funabashi',null,'municipality','12204')");assert.equal(document.querySelector('#detail-title').textContent,city);
  run("closeDetails();selectArea('Kanto',null,'region')");assert.equal(document.querySelector('#detail-subtitle').hidden,true);
  run('closeDetails()');
 }
 run("lang='en';renderMap()");
 for(const label of document.querySelectorAll('.map-label'))assert.ok(!/ Ward| Prefecture/.test(label.textContent));
});

test('Part J: solid prefectures, dashed city outlines and one dotted mesh exclude every prefecture segment in both themes/views',async t=>{
 const {document,run}=await app();
 for(const theme of ['light','dark'])for(const view of ['prefecture','metro_area']){
  run(`theme='${theme}';view='${view}';applyTheme();renderMap()`);frameGhost(run,'Osaka',30);
  const dotted=document.querySelectorAll('.municipal-border');assert.equal(dotted.length,1);
  assert.equal(dotted[0].hasAttribute('stroke-dasharray'),false);assert.equal(dotted[0].hasAttribute('stroke-linecap'),false);
  assert.equal(dotted[0].getAttribute('vector-effect'),'non-scaling-stroke');assert.ok(Number(dotted[0].getAttribute('data-arc-count'))>0);
  for(const p of document.querySelectorAll('.prefecture-border,.metro-prefecture-context path'))assert.equal(p.hasAttribute('stroke-dasharray'),false);
  for(const p of document.querySelectorAll('.city-boundary,.merged-city'))assert.equal(p.hasAttribute('stroke-dasharray'),false);
  const noDuplicate=run(`(()=>{
   const edges=lines=>new Set(lines.flatMap(r=>r.slice(1).map((p,i)=>[JSON.stringify(r[i]),JSON.stringify(p)].sort().join('|'))));
   const base=topologies.prefectures,pref=edges(topojson.mesh(base,base.objects.areas).coordinates),municipal=edges(document.querySelector('.municipal-border').__data__.coordinates);
   return {size:municipal.size,duplicates:[...municipal].filter(edge=>pref.has(edge)).slice(0,8)};
  })()`);assert.ok(noDuplicate.size>0);assert.equal(noDuplicate.duplicates.length,0,'municipal mesh must exclude prefecture segments: '+theme+'/'+view+' '+JSON.stringify(noDuplicate));
 }
 run("view='prefecture';renderMap()");frameGhost(run,'Osaka',25);
 for(const code of ['27210','27226','27382'])assert.ok(run(`visibleMunicipalities.has('${code}')`));
 assert.ok(run(`(()=>{
  const topo=partitionTopology(topologies.prefectures,topologies.rings),parent=topo.objects.areas.geometries.find(g=>g.id==='27'||g.properties.code==='27');
  const cuts=topo.objects.leaves.geometries.filter(g=>g.id.startsWith('27')&&(visibleMunicipalities.has(g.id)||names.cities.some(c=>c.code===g.id&&visibleCities.has(coreCode(c.en)))));
  const f=subtractAreas(topo,parent,cuts,mapFrame.projection),original=topojson.feature(topo,parent),pieces=[f,...cuts.map(g=>topojson.feature(topo,g))];
  const edges=fs=>{const out=new Map();for(const f of fs)for(const r of (f.geometry||f).coordinates.flat((f.geometry||f).type==='Polygon'?0:1))for(let i=1;i<r.length;i++){const a=JSON.stringify(r[i-1]),b=JSON.stringify(r[i]),k=[a,b].sort().join('|');out.set(k,(out.get(k)||0)+(a<b?1:-1))}return [...out].filter(([,n])=>n).sort().map(JSON.stringify).join()};
  return edges(pieces)===edges([original])&&Math.abs(pieces.reduce((sum,g)=>sum+d3.geoArea(g),0)-d3.geoArea(original))<1e-10;
 })()`),'exact Osaka prefecture tiling at the Osaka split');
 frameGhost(run,'Osaka',30);
 const start=performance.now();frameGhost(run,'Osaka',30.1);const zoomMs=performance.now()-start;
 const panStart=performance.now();run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(zoomState.x+12,zoomState.y+8).scale(30.1))");const panMs=performance.now()-panStart;
 t.diagnostic(`Part J Osaka 3000% harness: zoom ${zoomMs.toFixed(1)} ms; pan ${panMs.toFixed(1)} ms; 1 dotted mesh path (no native SVG paint timing).`);
});

for(const setting of [0,1,2])test(`Part I: requested fills split with bordering cores and counts tile both views, rings ${setting}`,async()=>{
 const {document,run}=await app(1280,900,undefined,undefined,true,null,setting);
 run("postings=geography.filter(g=>g.municipality_code).map((g,i)=>({key:String(i),location_code:g.municipality_code}));filters=defaultFilters();update()");
 const checks=[['Yokohama',['14301','14210','14215','14218']],['Tokyo',['12204','12224']],['Nagoya',['23208','23224']],['Osaka',['27321','27322','28207','28217','27210','27215','27230','27229','27226','27221','27381','27382','27383']],['Kyoto',['26207','26214']],['Shizuoka',['22429','22226','22216']],['Hamamatsu',['22429','22226','22216']]];
 const sum=()=>[...document.querySelectorAll('.area,.ward-area,.municipality-area')].filter(n=>n.getAttribute('display')!=='none'&&n.parentNode.getAttribute('display')!=='none').reduce((sum,n)=>sum+Number(n.getAttribute('aria-label')?.match(/: (\d+)/)?.[1]||0),0)+run("Object.entries(visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)).filter(([key])=>key.startsWith('city:')||key.startsWith('ward-not-stated:')).reduce((sum,[,n])=>sum+n,0)");
 for(const view of ['prefecture','metro_area']){
  run(`view='${view}';zoomState=d3.zoomIdentity;renderMap()`);
  for(const [city,codes] of checks){
   const k=run(`(()=>{const b=d3.geoPath(mapFrame.projection).bounds(layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en==='${city}'));return citySplitThreshold('${city}',Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()`);
   run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
   for(const code of codes)assert.equal(run(`visibleMunicipalities.has('${code}')`),setting>=1,view+'/'+city+'/'+code+'/'+k);
   assert.equal(sum(),run('filtered.length'),view+'/'+city+'/'+k);
  }
  for(const k of [1,8,18,25,40,80]){
   run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);assert.equal(sum(),run('filtered.length'),view+'/'+k);
   if(!setting)assert.equal(document.querySelectorAll('.semantic-municipalities .municipality-area').length,0);
  }
 }
});

test('Part I: City labels have measured three-line boxes, localized titles and ward buttons',async()=>{
 const {document,run}=await app();
 run("postings=['13100','27100','23100'].flatMap(location_code=>Array.from({length:74},(_,i)=>({key:location_code+i,location_code})));filters=defaultFilters();update()");
 const cityLabel=city=>{for(const k of [16,20,24,25,28,31,35,40]){frameGhost(run,city,k);const label=document.querySelector(`.map-label[data-area="${city}"][data-label-kind=city]`);if(label)return label}return null};
 let shown=0;
 for(const city of ['Tokyo','Osaka','Nagoya']){
  const label=cityLabel(city);
  // Some cities have already handed over to the ghost when their wards split.
  // Their pre-split outline must not create a counted label to satisfy layout.
  if(label){shown++;const lines=[...label.querySelectorAll('tspan')];assert.deepEqual(lines.map(n=>n.textContent),city==='Nagoya'?['Nagoya','74']:[city,'City','74']);assert.ok(JSON.parse(label.dataset.box).h>=(city==='Nagoya'?32:48))}
  const target=document.querySelector(`[data-city-count="${city}"]`),move=new document.defaultView.Event('pointermove');Object.assign(move,{clientX:600,clientY:400,pointerType:'mouse'});target.dispatchEvent(move);
  assert.ok(document.querySelector('#map-tooltip').textContent.startsWith(city==='Nagoya'?'Nagoya':city+' City'));
  run(`selectArea('${city}',null,'city')`);assert.equal(document.querySelector('#detail-title').textContent,city==='Tokyo'?'Tokyo City (23 wards)':city+' City');run('closeDetails()');
 }
 for(const [city,ja] of [['Tokyo','東京23区'],['Osaka','大阪市']]){
  run("lang='ja';renderMap()");
  const label=cityLabel(city);if(label){shown++;assert.deepEqual([...label.querySelectorAll('tspan')].map(n=>n.textContent),[ja,'74'])}
 }
 assert.ok(shown>=2,'counted city labels checked in EN and JA');
 run("lang='en';postings=[];update()");frameGhost(run,'Tokyo',31);
 assert.equal(document.querySelector('.map-label[data-area=Tokyo][data-label-kind=city]'),null);
 run("selectArea('Tokyo')");assert.ok([...document.querySelectorAll('#detail-content button.primary')].some(n=>n.textContent.includes('Tokyo City')));
});

test('Part I follow-up: all 16 cores have disjoint visible label counts from fit through 40x in both views',async()=>{
 const {document,run}=await app(1280,860,{getItem:k=>k==='atlas-theme'?'dark':null,setItem(){}});
 // Unique synthetic postings cover unknown wards, named wards, prefecture-only
 // locations, ordinary municipalities and fills, independently of local data.
 run("postings=[...names.cities.flatMap(c=>[c.code,...names[c.en].map(w=>w.code)]),...geography.filter(g=>!g.wards?.length).map(g=>g.location_code)].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();update()");
 const cities=Array.from(run('names.cities.map(c=>c.en)'));assert.equal(cities.length,16);
 const locations=Array.from(run('filtered.map(p=>({...locate(p,filters.location,geography),key:p.key}))'));
 let countedCities=0,countedWards=0;
 for(const view of ['prefecture','metro_area']){
  run(`view='${view}';zoomState=d3.zoomIdentity;renderMap()`);
  for(const city of cities){
   const splitAt=run(`(()=>{const b=d3.geoPath(mapFrame.projection).bounds(layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en===${JSON.stringify(city)}));return citySplitThreshold(${JSON.stringify(city)},Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()`);
   for(const k of [...new Set([1,8,15,17,20,24,25,32,40,splitAt-.001,splitAt,splitAt+.001])].filter(k=>k>=1&&k<=40).sort((a,b)=>a-b)){
    frameGhost(run,city,k);
    const splitWards=new Set(run('[...(visibleCities.wards||visibleCities)]')),subprefectures=run('subprefecturesVisible'),splitCities=new Set(run('[...visibleCities]')),splitMunicipalities=new Set(run('[...visibleMunicipalities]')),seen=new Set();
    for(const label of document.querySelectorAll('.map-label')){
     if(Number(label.parentNode.getAttribute('opacity'))<=0)continue;
     const count=Number(label.querySelector('.label-count')?.textContent||0),kind=label.dataset.labelKind,name=label.dataset.area;
     const owned=locations.filter(l=>{
      if(kind==='city')return l.municipality_code&&l.municipality_code===label.dataset.code&&!splitWards.has(l.municipality_code);
      if(kind==='ward')return l.ward_code===label.dataset.code;
      if(label.dataset.code?.startsWith('01-'))return l.subprefecture?.code===label.dataset.code&&!splitMunicipalities.has(l.municipality_code)&&!splitCities.has(l.municipality_code)&&(view!=='metro_area'||l.metro_area!=='Sapporo');
      if(label.dataset.code?.length===5)return l.municipality_code===label.dataset.code;
      if(name==='Tokyo'&&view==='prefecture'&&!splitCities.has('13100'))return l.prefecture_code==='13';
      return !(subprefectures&&l.subprefecture&&(view!=='metro_area'||l.metro_area!=='Sapporo'))&&l[view]===name&&!splitMunicipalities.has(l.municipality_code)&&!(l.municipality_code&&splitCities.has(l.municipality_code));
     });
     const context=`${view}/${city}/${k}/${kind}/${name}`;
     if(kind==='city'){assert.ok(splitCities.has(label.dataset.code),context+' city must first leave its parent');if(count)countedCities++}
     if(kind==='ward'&&count)countedWards++;
     assert.equal(count,owned.length,context+' count matches exclusive postings');
     if(count&&!(name==='Tokyo'&&view==='prefecture'&&!splitCities.has('13100')))for(const l of owned){assert.ok(!seen.has(l.key),context+' posting counted twice: '+l.key);seen.add(l.key)}
    }
   }
  }
 }
 assert.ok(countedCities>0&&countedWards>0,'sweep exercises counted city and ward labels');
});

test('Part K: Osaka owns all 31 city postings from the outline stage through the ward split',async()=>{
 const {document,run}=await app(1280,860);
 for(const location_code of ['27100','27102']){
  run(`postings=Array.from({length:31},(_,i)=>({key:String(i),location_code:'${location_code}'}));filters=defaultFilters();view='prefecture';update()`);
  for(const k of [1,8,15,17,20,24,24.999,25,28,32,40]){
   frameGhost(run,'Osaka',k);
   const labels=[...document.querySelectorAll('.map-label')].filter(n=>Number(n.parentNode.getAttribute('opacity'))>0);
   assert.ok(labels.reduce((sum,n)=>sum+Number(n.querySelector('.label-count')?.textContent||0),0)<=31,`${location_code}/${k}: no double count`);
   if(k<25){
    const selected=run("visibleCities.has(coreCode('Osaka'))");
    const parent=[...document.querySelectorAll('.area')].find(n=>n.__data__.properties.en==='Osaka');
    assert.match(parent.getAttribute('aria-label'),selected?/: 0 /:/: 31 /);
    const counts=run('visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)');
    assert.equal(counts[selected?'city:27100':'Osaka'],31);
   }
  }
 }
});

test('Part I: quick-jump orders and totals survive filters, zoom, zero rows and JA with plain names',async()=>{
 const {document,run}=await app(390,788);
 const orders={prefecture:['Tokyo','Kanagawa','Saitama','Chiba','Osaka','Hyogo','Kyoto','Aichi','Shizuoka','Fukuoka','Hokkaido'],region:['Kanto','Kinki','Chubu','Kyushu-Okinawa','Tohoku','Chugoku','Hokkaido','Shikoku'],metro_area:run('names.metros.map(m=>m.en)')};
 for(const view of Object.keys(orders))for(const lang of ['en','ja']){
  run(`view='${view}';lang='${lang}';postings=[{key:'one',location_code:'13101'}];filters=defaultFilters();update()`);
  const buttons=()=>[...document.querySelectorAll('#quick-areas button')];
  assert.deepEqual(buttons().map(n=>n.dataset.area),Array.from(orders[view]));
  assert.ok(buttons()[0].textContent.endsWith(' 1'));assert.ok(buttons().slice(1).every(n=>n.textContent.endsWith(' 0')));
  for(const button of buttons()){assert.ok(button.querySelector('.quick-name'));assert.ok(button.querySelector('.quick-count'));assert.equal(button.querySelector('.quick-count').textContent,button===buttons()[0]?'1':'0')}
  if(lang==='ja')assert.ok(buttons()[0].textContent.startsWith(run(`names.${view==='prefecture'?'prefectures':view==='region'?'regions':'metros'}.find(n=>n.en===${JSON.stringify(orders[view][0])}).ja`)));
  const totals=buttons().map(n=>n.querySelector('.quick-count').textContent);run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(40))");assert.deepEqual(buttons().map(n=>n.querySelector('.quick-count').textContent),totals);
  for(const button of buttons())assert.equal(button.querySelector('.quick-name').textContent,run(`mapName(${JSON.stringify(button.dataset.area)})`));
  run('postings=[];update()');assert.equal(buttons().length,orders[view].length);assert.ok(buttons().every(n=>n.textContent.endsWith(' 0')));
 }
});

test('Part I: non-member fill cutouts exactly tile the outside-metro prefecture remainder',async()=>{
 const {run}=await app();
 for(const codes of [[],['22429'],['22223'],['22429','22223']]){
  const result=run(`(()=>{
   const t=partitionTopology(topologies.prefectures,topologies.rings),parent=t.objects.remainders.geometries.find(g=>g.properties.prefecture==='22'),cuts=t.objects.leaves.geometries.filter(g=>${JSON.stringify(codes)}.includes(g.id));
   const f={type:'Feature',geometry:subtractAreas(t,parent,cuts,mapFrame.projection)},original=topojson.feature(t,parent),children=cuts.map(g=>topojson.feature(t,g));
   const edges=fs=>{const set=new Set();for(const f of fs)for(const r of (f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).flat())for(let i=1;i<r.length;i++){const e=[JSON.stringify(r[i-1]),JSON.stringify(r[i])].sort().join('|');if(set.has(e))set.delete(e);else set.add(e)}return set};
   const actual=edges([f,...children]),expected=edges([original]);
   return {exact:actual.size===expected.size&&[...actual].every(e=>expected.has(e)),area:Math.abs(d3.geoArea(f)+children.reduce((n,c)=>n+d3.geoArea(c),0)-d3.geoArea(original))<1e-10,closed:f.geometry.coordinates.flat().every(r=>JSON.stringify(r[0])===JSON.stringify(r.at(-1)))};
  })()`);
  assert.ok(result.exact&&result.area&&result.closed,JSON.stringify({codes,result}));
 }
});

test('Part H/J: shared-arc prefecture context appears inside metros above split fills and below division borders in both themes',async()=>{
 const {document,run}=await app();
 run("view='metro_area';update()");
 const group=()=>document.querySelector('.metro-prefecture-context');
 assert.equal(group().getAttribute('display'),'none');
 assert.equal(group().getAttribute('opacity'),'0');
 for(const theme of ['dark','light']){
  run(`theme='${theme}';renderMap();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(4))`);
  assert.equal(group().getAttribute('display'),null);assert.equal(group().getAttribute('opacity'),'1');
  assert.equal(group().getAttribute('pointer-events'),'none');assert.equal(group().getAttribute('aria-hidden'),'true');
  assert.equal(group().nextElementSibling.getAttribute('class'),'shared-borders');
  const paintOrder=[...group().parentNode.children];
  assert.ok(paintOrder.indexOf(group())>paintOrder.indexOf(document.querySelector('.semantic-municipalities')));
  assert.ok(paintOrder.indexOf(group())>paintOrder.indexOf(document.querySelector('.semantic-wards')));
  assert.equal(document.querySelectorAll('.metro-prefecture-context path').length,6);
  for(const line of document.querySelectorAll('.metro-prefecture-context path')){
   assert.equal(line.hasAttribute('stroke-width'),false);assert.equal(line.hasAttribute('stroke-opacity'),false);assert.equal(line.getAttribute('vector-effect'),'non-scaling-stroke');assert.equal(line.getAttribute('fill'),'none');
   assert.equal(line.hasAttribute('stroke'),false,'context colour comes from the theme token');
  }
  // Compare actual mesh segments to independently decoded prefecture-pair meshes.
  for(const pair of [['13','14'],['13','11'],['11','12']])assert.ok(run(`(()=>{
   const t=topologies.prefectures,gs=t.objects.metroParts.geometries.filter(g=>g.properties.metro_id==='greater-tokyo'),mesh=document.querySelector('.metro-prefecture-context [data-metro="Greater Tokyo"]').__data__;
   const edges=lines=>new Set(lines.flatMap(r=>r.slice(1).map((p,i)=>[JSON.stringify(r[i]),JSON.stringify(p)].sort().join('|'))));
   const actual=edges(mesh.coordinates),expected=topojson.mesh(t,{type:'GeometryCollection',geometries:gs},(a,b)=>a!==b&&[a.properties.prefecture,b.properties.prefecture].sort().join('/')===${JSON.stringify(pair.slice().sort().join('/'))});
   const cityEdges=edges([...document.querySelectorAll('[data-city-boundary]')].filter(n=>visibleCities.has(coreCode(n.getAttribute('data-city-boundary')))).flatMap(n=>n.__data__.coordinates));
   return expected.coordinates.length>0&&[...edges(expected.coordinates)].filter(edge=>!cityEdges.has(edge)).every(edge=>actual.has(edge));
  })()`),pair.join('/'));
  run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(3))");assert.equal(group().getAttribute('opacity'),'0.5');
  run("d3.select('#map').call(zoom.transform,d3.zoomIdentity)");assert.equal(group().getAttribute('display'),'none');
 }
 run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(25))");
 assert.equal(document.querySelector('[data-city-boundary="Tokyo"]').getAttribute('display'),null);
 assert.ok(run(`(()=>{
  const t=topologies.prefectures,ward=t.objects.cities.geometries.find(g=>g.id==='13100'),pref=t.objects.areas.geometries.find(g=>g.properties.code==='13');
  const ids=g=>new Set(g.arcs.flat(Infinity).map(a=>a<0?~a:a)),outer=ids(pref),arcs=[...ids(ward)].filter(a=>!outer.has(a));
  const context=document.querySelector('.metro-prefecture-context [data-metro="Greater Tokyo"]').__data__.coordinates.flat().map(JSON.stringify),points=new Set(context);
  // Interior ward/Tama arc midpoints are absent from the prefecture mesh.
  return arcs.length>0&&arcs.every(a=>{const r=topojson.feature(t,{type:'LineString',arcs:[a]}).geometry.coordinates;return !r.slice(1,-1).some(p=>points.has(JSON.stringify(p)))});
 })()`));
 for(const view of ['region','prefecture']){
  run(`view='${view}';renderMap();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(4))`);
  assert.equal(document.querySelectorAll('.metro-prefecture-context path').length,0);
 }
});

for(const setting of [0,1,2])test(`Part H: remainder poles follow unsplit land and split Tokyo omits its city label, ring setting ${setting}`,async()=>{
 const {document,run}=await app(1280,900,undefined,undefined,true,null,setting);
 run("postings=[...geography.filter(g=>g.municipality_code).map(g=>g.location_code),...Array(73).fill('13100')].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();view='metro_area';update()");
 for(const k of [23,25,31,34,80]){
  run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
  const checks=run(`names.metros.map(m=>{
   if(!splitMetros.has(m.en))return {name:m.en,split:false};
   const cuts=[...(topologies.rings?layerFeatures(topologies.rings,'rings').filter(f=>f.properties.metro_id===m.id&&visibleMunicipalities.has(f.id)):[]),...layerFeatures(topologies.prefectures,'cities').filter(f=>visibleCities.has(coreCode(f.properties.en))&&geography.find(g=>g.municipality_code===f.id)?.metro_area===m.en)];
   const f=[...mapFrame.remainders.values()].find(f=>f.id===m.id&&JSON.parse(f.properties.splitState)[1].length===cuts.length&&JSON.parse(f.properties.splitState)[1].every(id=>cuts.some(c=>c.id===id)));
   if(!f)return {name:m.en,split:true,missing:true};
   const parent=layerFeatures(topologies.prefectures,'metros').find(f=>f.id===m.id);
   // Compare decoded boundary segments, cancelling repeated zero-area spikes.
   const edges=lines=>{const result=new Set();for(const r of lines)for(let i=1;i<r.length;i++){const e=[JSON.stringify(r[i-1]),JSON.stringify(r[i])].sort().join('|');if(result.has(e))result.delete(e);else result.add(e)}return result};
   const expected=edges([parent,...cuts].flatMap(f=>(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).flat())),actual=edges(f.geometry.coordinates.flat()),exact=actual.size===expected.size&&[...actual].every(e=>expected.has(e));
   if(!f.geometry.coordinates.length)return {name:m.en,split:true,empty:true,exact};
   const shape=mapFrame.labelAnchors.get(JSON.stringify([view,drill,m.id,f.properties.splitState])),p=mapFrame.projection.invert(shape.point),largest=f.geometry.coordinates.slice().sort((a,b)=>d3.geoArea({type:'Polygon',coordinates:b})-d3.geoArea({type:'Polygon',coordinates:a}))[0];
   return {name:m.en,split:true,inside:d3.geoContains(f,p),largest:d3.geoContains({type:'Polygon',coordinates:largest},p),outsideCuts:cuts.every(c=>!d3.geoContains(c,p)),closed:f.geometry.coordinates.flat().every(r=>JSON.stringify(r[0])===JSON.stringify(r.at(-1))),exact,areaEqual:Math.abs(d3.geoArea(f)+cuts.reduce((sum,c)=>sum+d3.geoArea(c),0)-d3.geoArea(parent))<1e-10,point:shape.point};
  })`);
  for(const c of checks){if(!c.split)continue;assert.ok(c.exact,`${setting}/${k}/${JSON.stringify(c)}`);if(c.empty)continue;assert.ok(c.inside&&c.largest&&c.outsideCuts&&c.closed&&c.areaEqual,`${setting}/${k}/${JSON.stringify(c)}`)}
  const keihanshin=checks.find(c=>c.name==='Keihanshin');assert.ok(keihanshin.split&&!keihanshin.empty);
  const cacheSize=run('mapFrame.remainders.size'),anchorSize=run('mapFrame.labelAnchors.size');
  run(`globalThis.cachedRemainders=[...mapFrame.remainders.values()];d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(600-${keihanshin.point[0]}*${k},400-${keihanshin.point[1]}*${k}).scale(${k}))`);
  const label=document.querySelector('.map-label[data-area="Keihanshin"]');assert.ok(label,`${setting}/${k}: remainder label`);
  const position=[Number(label.getAttribute('x')),Number(label.getAttribute('y'))];
  assert.ok(run(`(()=>{const p=mapFrame.projection.invert(zoomState.invert(${JSON.stringify(position)})),f=[...mapFrame.remainders.values()].find(f=>f.id==='keihanshin'&&d3.geoContains(f,p));return !!f&&!layerFeatures(topologies.prefectures,'cities').some(c=>visibleCities.has(coreCode(c.properties.en))&&d3.geoContains(c,p))&&!(topologies.rings&&layerFeatures(topologies.rings,'rings').some(c=>visibleMunicipalities.has(c.id)&&d3.geoContains(c,p)))})()`));
  assert.equal(run('mapFrame.remainders.size'),cacheSize);assert.equal(run('mapFrame.labelAnchors.size'),anchorSize);
  assert.ok(run('cachedRemainders.every((f,i)=>f===[...mapFrame.remainders.values()][i])'),'pan retains split-state geometry');
 }
 for(const lang of ['en','ja']){
  run(`lang='${lang}';renderMap()`);frameGhost(run,'Tokyo',31);
  assert.ok(run("visibleCities.wards.has('13100')"));
  assert.equal(document.querySelector('.map-label[data-area="Tokyo"][data-label-kind="city"]'),null);
  assert.equal(run("visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)['ward-not-stated:13100']"),74);
 }
});

test('Part H: whole metros and split remainders share honest EN/JA names, exclusive counts and whole-metro totals',async()=>{
 const {document,run}=await app();
 run(`postings=[...Array(74).fill('13101'),...Array(36).fill('13203'),...Array(18).fill(geography.find(g=>g.metro_area==='Greater Tokyo'&&g.municipality_code&&g.ring===null&&!g.wards?.length).municipality_code),...names.metros.slice(1).map(m=>geography.find(g=>g.metro_area===m.en&&g.municipality_code).municipality_code)].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();view='metro_area';update()`);
 const parent=()=>[...document.querySelectorAll('.area')].find(n=>n.__data__.properties.en==='Greater Tokyo');
 document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width:1280,height:900});
 for(const lang of ['en','ja']){
  run(`lang='${lang}';zoomState=d3.zoomIdentity;renderMap()`);
  const metroName=run("lang==='ja'?names.metros[0].ja:names.metros[0].en"),restName=lang==='ja'?metroName+'（その他）':'Rest of '+metroName;
  const insightMetroName=lang==='ja'?'首都圏':metroName,insightRestName=lang==='ja'?'首都圏（その他）':restName;
  const label=document.querySelector('.map-label[data-area="Greater Tokyo"]');
  assert.ok(label);assert.deepEqual([...label.querySelectorAll('tspan')].map(n=>n.textContent),[metroName,'128']);
  run("selectArea('Greater Tokyo')");
  assert.equal(document.querySelector('#detail-title').textContent,insightMetroName);
  assert.equal(document.querySelector('.area-total strong').textContent,'128');
  assert.equal(document.querySelector('.whole-metro-total'),null);
  run("closeDetails();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(25))");
  assert.equal(run("areaName('Greater Tokyo')"),restName);
  assert.equal(run("visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)['Greater Tokyo']"),18);
  assert.ok(parent().getAttribute('aria-label').startsWith(insightRestName+': 18 '));
  const move=new document.defaultView.Event('pointermove');Object.assign(move,{clientX:600,clientY:400,pointerType:'mouse'});parent().dispatchEvent(move);
  assert.equal(document.querySelector('#map-tooltip').textContent,insightRestName+' · 18');
  parent().dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
  assert.equal(document.querySelector('#detail-title').textContent,insightRestName);
  assert.equal(document.querySelector('.area-total strong').textContent,'18');
  assert.equal(document.querySelector('.whole-metro-total').textContent,lang==='ja'?'大都市圏全体：128件':'Whole metro: 128 postings');
  const remaining=run("geography.filter(g=>g.municipality_code&&g.metro_area==='Greater Tokyo'&&!visibleMunicipalities.has(g.municipality_code)&&!visibleCities.has(g.municipality_code)).length");
  assert.equal(document.querySelector('.metro-remainder-note').textContent,lang==='ja'?`${metroName}のうち、この倍率で個別表示されていない市区町村：${remaining}`:`Greater Tokyo members not shown separately at this zoom: ${remaining} municipalities`);
  run('closeDetails()');
  // Frame the pole itself to exercise the visible two-line remainder label.
  run(`(()=>{const f=[...mapFrame.remainders.values()].find(f=>f.properties.en==='Greater Tokyo'),shape=mapFrame.labelAnchors.get(JSON.stringify([view,drill,f.id,f.properties.splitState])),p=shape.point;d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(600-p[0]*25,400-p[1]*25).scale(25))})()`);
  const restLabel=document.querySelector('.map-label[data-area="Greater Tokyo"]');
  assert.ok(restLabel);assert.deepEqual([...restLabel.querySelectorAll('tspan')].map(n=>n.textContent),[metroName,'18']);
  run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(80))");
  for(const m of run('names.metros'))assert.equal(run(`areaName(${JSON.stringify(m.en)})`),lang==='ja'?m.ja+'（その他）':'Rest of '+m.en);
  run("selectArea('Greater Tokyo');d3.select('#map').call(zoom.transform,d3.zoomIdentity)");
  assert.equal(document.querySelector('#detail-title').textContent,insightMetroName);
  assert.equal(document.querySelector('.area-total strong').textContent,'128');
  assert.equal(document.querySelector('.whole-metro-total'),null);run('closeDetails()');
 }
});

test('Part G: ring geometry preloads with wards and the Tokyo belt splits by the earliest bordering core',async()=>{
 const {document,run,fetches}=await measuredApp(1280,860,true,false);
 assert.ok(!fetches.some(p=>/metro-rings|wards-2024|pan-border-sketch/.test(p)));
 assert.equal(run("'municipalities' in manifest.rings"),false);
 run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(25/1.5))");
 assert.ok(fetches.some(p=>p.includes('metro-rings')));
 assert.ok(fetches.some(p=>p.includes('tokyo-wards-2024')));
 await run("Promise.all([ensureRings(),ensureCity('Tokyo')])");
 run("postings=ringMunicipalities().map(m=>({key:m.code,location_code:m.code}));filters=defaultFilters();update()");
 for(const view of ['prefecture','metro_area']){
  run(`view='${view}';renderMap();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(25))`);
  for(const code of ['11203','11224','11223','11229','13203','13204','13208','12203','12227']){
   const node=document.querySelector(`.municipality-area[data-code="${code}"]`);
   assert.ok(node,code);assert.equal(node.getAttribute('display'),null,view+'/'+code);
   assert.ok(run(`visibleMunicipalities.has('${code}')`));
   assert.ok(document.querySelector('#split-parent-clip path').getAttribute('d').includes(node.getAttribute('d')));
  }
  assert.equal(run('Object.values(visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)).reduce((a,n)=>a+n,0)'),run('filtered.length'));
 }
});

test('Part G: a retired city count remains available through its boundary tooltip and details in EN/JA',async()=>{
 const {document,run}=await app();
 run("postings=['13101','13102','13100'].map((location_code,i)=>({key:String(i),location_code}));filters=defaultFilters();update()");
 for(const lang of ['en','ja']){
  run(`lang='${lang}';renderMap()`);frameGhost(run,'Tokyo',25);
  const target=document.querySelector('[data-city-count="Tokyo"]');
  assert.equal(target.getAttribute('pointer-events'),'stroke');
  const move=new document.defaultView.Event('pointermove');Object.assign(move,{clientX:600,clientY:400,pointerType:'mouse'});target.dispatchEvent(move);
  assert.match(document.querySelector('#map-tooltip').textContent,/3/);
  target.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
  assert.equal(document.querySelector('.area-total strong').textContent,'3');
  assert.equal(document.querySelector('#detail-title').textContent,lang==='ja'?'東京23区':'Tokyo City (23 wards)');
  run('closeDetails()');
 }
});

for(const [width,height] of viewports)test(`Part G: complementary label/ghost handovers and two-line EN/JA labels at ${width}x${height}`,async()=>{
 const {document,run}=await measuredApp(width,height,false,true);
 run("postings=['01000','11000','13000','13101'].flatMap((location_code,i)=>Array.from({length:12-i},(_,j)=>({key:location_code+j,location_code})));filters=defaultFilters();update()");
 for(const lang of ['en','ja']){
  run(`lang='${lang}';view='prefecture';renderMap()`);
  for(const id of ['Hokkaido-remainder','Saitama-remainder','Tokyo-remainder','Tokyo']){
   let faded=false,small=false,large=false;
   for(const share of [.15,.3,.45,.5,.55,.6,.65,.7,.8,1,1.2,1.5,2,3.6]){
    const k=run(`(()=>{const b=mapFrame.ghostAreas['${id}'].bounds,box=visibleBox([[0,0],[mapFrame.width,mapFrame.height]],[{x:0,y:mapFrame.height-116,w:mapFrame.width,h:116},...(${width}>760?[{x:${width}-310,y:0,w:310,h:mapFrame.height}]:[])]);return Math.max(1,Math.min(80,${share}/Math.max(...[0,1].map(i=>(b[1][i]-b[0][i])/(box[1][i]-box[0][i])))))})()`);
    frameGhost(run,id,k);
    const ghost=document.querySelector(`[data-ghost-area="${id}"]`),handover=Number(ghost.dataset.handover),visibility=Number(ghost.dataset.visibility);
    const name=id.replace(/-remainder$/,''),label=document.querySelector(`.map-label[data-area="${name}"][data-label-kind="${id==='Tokyo'?'city':'area'}"]`);
    const normalizedLabel=label?Number(label.parentNode.getAttribute('opacity'))/(label.querySelector('.label-count')?1:.5):0;
    const opacity=Number(ghost.getAttribute('opacity'))/(id==='Tokyo'?config.cityPreset.opacity:config.areaPreset.opacity);
    assert.ok(Math.abs(opacity-visibility)<1e-5,id+' actual ghost opacity');
    if(handover>0&&handover<1){faded=true;if(label)assert.ok(Math.abs(normalizedLabel+handover-1)<1e-5,`${id}/${lang}/${k}: ${normalizedLabel}+${handover}`)}
    else assert.ok(!(normalizedLabel>.05&&opacity>.05),`${id}/${lang}/${k}: only one name outside the cross-fade`);
    if(handover===0&&label)small=true;
    if(handover===1&&opacity>.99){large=true;assert.ok(!label||normalizedLabel===0,id+' count retires');}
    for(const n of document.querySelectorAll('.map-label')){
     const lines=[...n.querySelectorAll('tspan')],box=JSON.parse(n.dataset.box);
     assert.ok(lines.length>=1&&lines.length<=3);
     if(lines.length>=2){assert.equal(Number(lines[1].getAttribute('y'))-Number(lines[0].getAttribute('y')),16);assert.equal(lines[0].getAttribute('x'),lines[1].getAttribute('x'));assert.ok(box.h>=lines.length*16-2)}
     else assert.ok(!n.querySelector('.label-count'));
    }
   }
   // A city still inside its parent cannot supply a counted small label;
   // its ghost may already be readable when the actual city split arrives.
   if(id!=='Tokyo')assert.ok(small,`${width}/${lang}/${id}: small label before handover`);
   assert.ok(large,`${width}/${lang}/${id}: readable ghost after handover`);
   assert.ok(faded,`${width}/${lang}/${id}: sampled a cross-fade`);
  }
  run('d3.select("#map").call(zoom.transform,d3.zoomIdentity)');
  const ghost=document.querySelector('[data-ghost-area="Hokkaido-remainder"]');
  assert.equal(Number(ghost.getAttribute('opacity')),0,'Hokkaido fit belongs to the label');
  assert.ok(document.querySelector('.map-label[data-area="Hokkaido"]'));
 }
});

for(const setting of [0,1,2])test(`Part F: ring setting ${setting}, readable municipalities, exclusive counts and details in both views`,async()=>{
 const {document,run,fetches}=await app(1280,900,undefined,undefined,false,null,setting);
 assert.ok(!fetches.some(p=>p.includes('metro-rings')),'ring polygons stay lazy at country fit');
 await run('ensureRings()');
 await run('Promise.all(manifest.wards.map(c=>ensureCity(c.en)))');
 run(`postings=[...ringMunicipalities().map(m=>({key:m.code,location_code:m.code})),...names.cities.flatMap(c=>names[c.en].map(w=>({key:w.code,location_code:w.code}))),{key:'rest',location_code:'01230'},{key:'outside',location_code:'06201'},{key:'machida2',location_code:'13209',location_assumed_city:'Osaka'}];filters=defaultFilters();update()`);
 const sumVisible=()=>[...document.querySelectorAll('.area,.ward-area,.municipality-area')].filter(n=>n.getAttribute('display')!=='none'&&n.parentNode.getAttribute('display')!=='none').reduce((sum,n)=>sum+Number(n.getAttribute('aria-label')?.match(/: (\d+)/)?.[1]||0),0)+run("Object.entries(visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)).filter(([key])=>key.startsWith('city:')).reduce((sum,[,n])=>sum+n,0)");
 const total=run('filtered.length');
 for(const view of ['prefecture','metro_area']){
  run(`view='${view}';zoomState=d3.zoomIdentity;renderMap()`);
  assert.equal(sumVisible(),total,view+'/fit');
  if(setting){
   const first=run('Math.min(...ringMunicipalities().filter(m=>m.ring<=SPLIT_RINGS).map(m=>{const a=mapFrame.projection(m.bounds[0]),b=mapFrame.projection(m.bounds[1]);return municipalitySplitThreshold(Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])))}))');
   if(!fetches.some(p=>p.includes('metro-rings'))){
    run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${first/1.5*.99}))`);
    assert.ok(!fetches.some(p=>p.includes('metro-rings')));
    run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${first/1.5}))`);
    assert.ok(fetches.some(p=>p.includes('metro-rings')),'preload exactly one button step early');await run('ensureRings()');
   }
   const thresholds=run(`ringMunicipalities().filter(m=>['13209','13201','13219','11208'].includes(m.code)).map(m=>{const a=mapFrame.projection(m.bounds[0]),b=mapFrame.projection(m.bounds[1]);return [m.code,municipalitySplitThreshold(Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])),m.core_cities)]})`);
   const thresholdsByCode=new Map(thresholds);
   assert.ok(thresholdsByCode.get('13201')<thresholdsByCode.get('13219'),'large Hachioji precedes small Komae');
   for(const code of ['13209',...(setting===2?['11208']:[])]){
    const k=thresholdsByCode.get(code);assert.ok(k<=80);
    run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k-.0001}))`);
    assert.equal(document.querySelector('.municipality-area[data-code="'+code+'"]').getAttribute('display'),'none');
    assert.equal(sumVisible(),total);
    run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
    assert.equal(document.querySelector('.municipality-area[data-code="'+code+'"]').getAttribute('display'),null);
    assert.equal(sumVisible(),total);
   }
  }
  for(const k of [8,18,40,80,1]){
   run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
   assert.equal(sumVisible(),total,view+'/'+k);
   assert.equal(run(`Object.values(visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities)).reduce((a,n)=>a+n,0)`),total);
  }
  run(`(()=>{const m=ringMunicipalities().find(m=>m.code==='13209'),p=mapFrame.projection(m.bounds[0].map((v,i)=>(v+m.bounds[1][i])/2));d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(610-p[0]*80,420-p[1]*80).scale(80))})()`);
  const machida=document.querySelector('.municipality-area[data-code="13209"]'),tokorozawa=document.querySelector('.municipality-area[data-code="11208"]');
  if(!setting){assert.equal(machida,null);continue}
  assert.equal(machida.getAttribute('display'),null);assert.match(machida.getAttribute('aria-label'),/: 2 /);
  assert.ok(document.querySelector('#split-parent-clip path').getAttribute('d').includes(machida.getAttribute('d')),'split land is removed from the surrounding fill');
  assert.equal(!!tokorozawa&&tokorozawa.getAttribute('display')===null,setting===2);
  assert.equal(sumVisible(),total);
  machida.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
  assert.equal(document.querySelector('#detail-title').textContent,'Machida City');assert.equal(document.querySelector('.area-total strong').textContent,'2');
  assert.equal(document.querySelectorAll('#detail-content button.primary').length,0,'no municipality ward drill');
  assert.ok(!document.querySelector('[data-ghost-area="Machida"]'));
  run('closeDetails();filters.categories={company_origin:["missing"]};update()');
  assert.match(document.querySelector('.municipality-area[data-code="13209"]').getAttribute('aria-label'),/: 0 /);
  assert.equal(sumVisible(),0);run('filters=defaultFilters();update()');
 }
 run("view='region';renderMap();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(80))");
 assert.equal(document.querySelectorAll('.municipality-area').length,0);
 assert.equal(sumVisible(),total);
});
// CSS-sized overlay measurements in stage coordinates; the global app bar uses
// 66px on desktop / 56px on mobile. Linkedom supplies no native layout metrics.
async function measuredApp(width,height,expanded=true,preload=false,ringSetting=config.SPLIT_RINGS){
 const mobile=width<=760,stageHeight=height-(mobile?56:66);
 const result=await app(width,stageHeight,{getItem:k=>k==='atlas-header-expanded'?String(expanded):k==='atlas-theme'?'dark':null,setItem(){}},undefined,preload,document=>{
  const rect=(x,y,w,h)=>({left:x,top:y,width:w,height:h});
  document.querySelector('#map').getBoundingClientRect=()=>rect(0,0,width,stageHeight);
  document.querySelector('.map-card').getBoundingClientRect=()=>{
   const folded=document.querySelector('.map-card').classList.contains('header-collapsed');
   const rows=width<=1100?1:Math.ceil(document.querySelectorAll('#quick-areas button').length/3);
   // Existing one-row card plus 44px button rows and 6px grid gaps.
   return rect(mobile?12:28,mobile?10:16,Math.min(mobile?351:390,width-24),folded?48:Math.min(mobile?stageHeight*.45:Infinity,(mobile?260:250)+Math.max(0,rows-1)*50));
  };
  document.querySelector('.map-footer').getBoundingClientRect=()=>rect(mobile?118:155,stageHeight-56,mobile?width-198:220,44);
  document.querySelector('.map-zoom').getBoundingClientRect=()=>rect(width-(mobile?48:366),stageHeight-172,36,160);
  document.querySelector('#filters').getBoundingClientRect=()=>rect(width-310,0,310,stageHeight);
 },ringSetting);
 return {...result,width,height:stageHeight};
}

test('Part F: municipality labels use code-specific names, empty styling and all UI obstacles',async()=>{
 for(const [width,height] of [[1280,860],[390,844]]){
  const {document,run,height:stageHeight}=await measuredApp(width,height,true,true,2);
  await run('ensureRings()');
  run("postings=[{location_code:'13209'}];filters=defaultFilters();update()");
  assert.equal(run("lang='ja';areaName('Ibaraki',null,'27211')"),'茨木市');
  for(const view of ['prefecture','metro_area'])for(const lang of ['en','ja']){
   run(`view='${view}';lang='${lang}';renderMap()`);
   for(const code of ['13209','01217']){
    run(`(()=>{const m=ringMunicipalities().find(m=>m.code==='${code}'),a=mapFrame.projection(m.bounds[0]),b=mapFrame.projection(m.bounds[1]),p=a.map((v,i)=>(v+b[i])/2),k=Math.min(80,municipalitySplitThreshold(Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])))+1);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(${width>760?600:width/2}-p[0]*k,${stageHeight*.53}-p[1]*k).scale(k))})()`);
    const ringNames=run(`ringMunicipalities().map(m=>({en:m.en,text:lang==='ja'?m.ja:m.en}))`);
    const labels=[...document.querySelectorAll('.map-label')].filter(n=>ringNames.some(m=>m.en===n.dataset.area));
    assert.ok(labels.length,view+'/'+lang+'/'+code);
    const obstacles=run(`(()=>{const selectors=['.map-card','.map-zoom',...(${width}>760?['#filters']:[])];return selectors.map(s=>{const r=$(s).getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}}).filter(o=>o.w>0&&o.h>0).concat([{x:0,y:countryLayout(${width},${stageHeight},{mobile:${width<=760}}).viewport[1][1],w:${width},h:${stageHeight}}])})()`);
    for(const label of labels){
     const text=label.textContent,box=JSON.parse(label.dataset.box);
     for(const o of obstacles)assert.ok(!(box.x<o.x+o.w&&box.x+box.w>o.x&&box.y<o.y+o.h&&box.y+box.h>o.y),`${width}/${view}/${lang}/${text}: ${JSON.stringify(o)}`);
     if(label.parentNode.getAttribute('opacity')==='0.5')assert.ok(!/\d/.test(text),'empty municipalities omit the number');
    }
    if(code==='01217')assert.ok(labels.some(n=>n.dataset.area==='Ebetsu'&&n.parentNode.getAttribute('opacity')==='0.5'));
   }
  }
 }
});

test('Part B: eight region areas at zoom 1 and 40, with no city, ward or ghost nodes',async()=>{
 const {document,run,fetches}=await app(1280,900,undefined,undefined,false);
 assert.ok(!fetches.some(p=>/wards-2024|municipalities/.test(p)));
 run("view='region';renderMap()");
 for(const k of [1,40]){run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);assert.equal(document.querySelectorAll('.area').length,8);assert.equal(document.querySelectorAll('.ward-area,.city-outline,.city-boundary,.parent-watermark').length,0)}
 assert.ok(!fetches.some(p=>/wards-2024|municipalities/.test(p)));
});

for(const [width,height] of viewports)for(const expanded of [true,false])test(`Part E: fit labels at ${width}×${height}, header ${expanded?'expanded':'collapsed'}, EN/JA`,async()=>{
 const {document,context,run}=await measuredApp(width,height,expanded);
 const fixture='key,location_code\n'+run(`(()=>{
  const codes=names.prefectures.flatMap(p=>Array(p.en==='Okinawa'?4:1).fill(p.code+'000'));
  const targets=[128,70,40,20,12,9];
  const initial=groupCounts(codes.map(location_code=>({location_code})),'metro_area','assumed',geography);
  names.metros.forEach((m,i)=>codes.push(...Array(targets[i]-(initial[m.en]||0)).fill(geography.find(g=>g.municipality_code&&g.metro_area===m.en).municipality_code)));
  return codes.map((code,i)=>i+','+code).join('\\n');
 })()`);
 context.areaFixture=[{text:async()=>fixture},{text:async()=> 'posting_key,kind,skill'}];assert.equal(await run('importFiles(areaFixture)'),true);
 for(const lang of ['en','ja'])for(const view of ['region','metro_area']){
  run('lang='+JSON.stringify(lang)+';view='+JSON.stringify(view)+';zoomState=d3.zoomIdentity;renderMap()');
  const expected=run(view==='region'?'names.regions.map(n=>n.en)':'names.metros.map(n=>n.en)');
  for(const name of expected)assert.ok([...document.querySelectorAll('.map-label')].some(n=>n.dataset.area===name&&Number(n.parentNode.getAttribute('opacity'))>0),lang+'/'+name);
  if(view==='metro_area')assert.deepEqual([...document.querySelectorAll('.inset-caption tspan')].map(n=>n.textContent),[lang==='ja'?'沖縄県':'Okinawa','4']);
  if(view==='region'){
   const label=document.querySelector('.map-label[data-area="Kyushu-Okinawa"]'),link=label.parentNode.querySelector('.label-link'),point=link?[Number(link.getAttribute('x1')),Number(link.getAttribute('y1'))]:[Number(label.getAttribute('x')),Number(label.getAttribute('y'))];
   assert.ok(run('(()=>{const p=mapFrame.projection.invert('+JSON.stringify(point)+');return p[1]>30&&p[1]<34&&d3.geoContains(mapFeatures().find(f=>f.properties.en==="Kyushu-Okinawa"),p)})()'));
   assert.equal(document.querySelectorAll('.map-label[data-area="Kyushu-Okinawa"]').length,1);
  }
 }
 run("lang='en';view='metro_area';selectArea('Yamanashi')");assert.match(document.querySelector('.remainder-note').textContent,/Greater Tokyo and Shizuoka–Hamamatsu/);
 run("lang='ja';renderDetails()");assert.match(document.querySelector('.remainder-note').textContent,/山梨県/);
});

for(const [width,height] of viewports)test(`Part E: area-name windows at ${width}×${height} are independent of ward splits`,async()=>{
 const {document,run}=await measuredApp(width,height,true,true);
 for(const expanded of [true,false])for(const view of ['prefecture','metro_area']){
  run(`headerExpanded=${expanded};syncHeader();view='${view}';renderMap()`);
  for(const id of ['Hokkaido-remainder','Tokyo-remainder','Kanagawa-remainder']){
   const frame=share=>run(`(()=>{
    const b=mapFrame.ghostAreas['${id}'].bounds;
    const footer=countryLayout(${width},${height-(width<=760?56:66)},{mobile:${width<=760}}).viewport[1][1];
    const card=$('.map-card').getBoundingClientRect(),filters=$('#filters').getBoundingClientRect();
    const rail=$('.map-zoom').getBoundingClientRect();
    const box=visibleBox([[0,0],[${width},${height-(width<=760?56:66)}]],[{x:card.left,y:card.top,w:card.width,h:card.height},{x:rail.left,y:rail.top,w:rail.width,h:rail.height},{x:0,y:footer,w:${width},h:${height}-footer},...(${width}>760?[{x:filters.left,y:0,w:filters.width,h:filters.height}]:[])]);
    const extent=Math.max(...[0,1].map(i=>(b[1][i]-b[0][i])/(box[1][i]-box[0][i]))),k=${share}/extent;
    const p=b[0].map((v,i)=>(v+b[1][i])/2),c=box[0].map((v,i)=>(v+box[1][i])/2);
    if('${id}'==='Hokkaido-remainder'&&${expanded}&&${width}>760)c[0]=(card.left+card.width+filters.left)/2;
    d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(c[0]-p[0]*k,c[1]-p[1]*k).scale(k));
    return {k,box};
   })()`);
   const {k,box}=frame(id==='Hokkaido-remainder'?.6:1);
   const node=document.querySelector(`[data-ghost-area="${id}"]`);
   assert.equal(node.getAttribute('display'),null,view+'/'+id+' visible before city split');
   assert.ok(Number(node.getAttribute('opacity'))>0);
   const card=document.querySelector('.map-card').getBoundingClientRect();
   const onScreen=[...node.querySelectorAll('text')].filter(g=>{
    const [x,y]=g.dataset.centre.split(',').map(Number);
    return g.getAttribute('display')!=='none'&&x>=0&&x<=(width>760?width-310:width)&&y>=0&&y<height-(width<=760?56:66)-116&&!(x>=card.left&&x<=card.left+card.width&&y>=card.top&&y<=card.top+card.height);
   });
   assert.ok(onScreen.length>=(id==='Hokkaido-remainder'?5:3),`${view}/${id}: ${onScreen.length} readable glyphs at k=${k}, box=${JSON.stringify(box)}, glyphs=${[...node.querySelectorAll('text')].map(g=>g.dataset.centre).join(';')}, camera=${run('JSON.stringify(zoomState)')}`);
   if(id==='Hokkaido-remainder'){
    assert.equal(node.dataset.name,run("mapName('Hokkaido').toUpperCase()"));
    const split=run(`(()=>{const b=mapFrame.ghostAreas.Sapporo.bounds;return citySplitThreshold('Sapporo',Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()`);
    frameGhost(run,'Sapporo',split);
    assert.equal(node.getAttribute('display'),'none','Hokkaido retires by Sapporo split, header '+expanded+'/'+view);
    assert.equal(document.querySelector('.semantic-wards [data-city="Sapporo"]').getAttribute('display'),null,'wards still use the city split threshold');
   }
   if(frame(4).k<=80)assert.equal(node.getAttribute('display'),'none',id+' fades out past readable extent');
  }
 }
});

test('Part D: ward and area labels avoid header, footer, zoom, inset and open panels',async()=>{
 const {document,run}=await app(1280,900);
 run(`postings=names.cities.flatMap(c=>names[c.en].map((w,i)=>({key:c.en+i,location_code:w.code})));filters=defaultFilters();update();
 document.querySelector('#map').getBoundingClientRect=()=>({left:0,top:0,width:1280,height:900});
 for(const [selector,x,y,w,h]of [['.map-card',28,16,390,240],['.map-footer',0,850,1280,50],['.map-zoom',1180,300,70,200],['#details',18,18,430,864],['#filters',970,0,310,900]])document.querySelector(selector).getBoundingClientRect=()=>({left:x,top:y,width:w,height:h});
 renderMap()`);
 const boxes=[{x:28,y:16,w:390,h:240},{x:0,y:850,w:1280,h:50},{x:1180,y:300,w:70,h:200},{x:12,y:796,w:130,h:92}];
 let inspected=0;
 for(const city of ['Yokohama','Hamamatsu'])for(const panels of [false,true]){
  run(`$('#details').hidden=${!panels};document.body.classList.toggle('filters-collapsed',${!panels})`);frameGhost(run,city,40);
  const obstacles=panels?[...boxes,{x:18,y:18,w:430,h:864},{x:970,y:0,w:310,h:900}]:boxes;
  for(const n of document.querySelectorAll('.map-label')){
   if(Number(n.parentNode.getAttribute('opacity'))===0)continue;
   const b=JSON.parse(n.dataset.box);inspected++;
   for(const o of obstacles)assert.ok(!(b.x<o.x+o.w&&b.x+b.w>o.x&&b.y<o.y+o.h&&b.y+b.h>o.y),city+'/'+n.textContent);
  }
 }
 assert.ok(inspected>5,'checks visible labels, not an empty layer');
});

test('Part E: all label types avoid the full footer band at 3200% over Osaka/Kyoto and Yokohama',async()=>{
 const {document,run,height}=await measuredApp(1280,860,true,true);
 run(`postings=[...names.prefectures.map((p,i)=>({key:'p'+i,location_code:p.code+'000'})),...names.cities.flatMap(c=>names[c.en].map((w,i)=>({key:c.en+i,location_code:w.code})))];update()`);
 const band={x:0,y:height-116,w:1280,h:116};
 let inspected=0,ghosts=0;
 for(const view of ['prefecture','metro_area','region'])for(const city of ['Osaka','Kyoto','Yokohama'])for(const shift of [-90,0,90]){
  run(`view='${view}';renderMap();(()=>{
   const f=layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en==='${city}'),p=d3.geoPath(mapFrame.projection).centroid(f);
   d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-p[0]*32,${height/2+shift}-p[1]*32).scale(32));
  })()`);
  for(const n of document.querySelectorAll('.map-label,.parent-watermark text')){
   if(n.getAttribute('display')==='none'||Number(n.parentNode.getAttribute('opacity'))===0||n.parentNode.getAttribute('display')==='none')continue;
   const isGhost=n.parentNode.classList.contains('parent-watermark');
   const w=isGhost?Number(n.getAttribute('font-size'))*1.6:Array.from(n.textContent).reduce((s,ch)=>s+(/\s/.test(ch)?3.5:ch.charCodeAt(0)>255?12:7),0);
   const [x,y]=isGhost?n.dataset.centre.split(',').map(Number):[Number(n.getAttribute('x')),Number(n.getAttribute('y'))];
   const b=isGhost?{x:x-w/2,y:y-w/2,w,h:w}:JSON.parse(n.dataset.box);
   if(b.x+b.w<0||b.x>1280||b.y+b.h<0||b.y>height)continue;
   inspected++;if(isGhost)ghosts++;
   assert.ok(!(b.x<band.x+band.w&&b.x+b.w>band.x&&b.y<band.y+band.h&&b.y+b.h>band.y),`${view}/${city}/${n.textContent} in full footer band`);
  }
 }
 assert.ok(inspected>30,'nonempty label coverage');assert.ok(ghosts>0,'parent glyphs checked too');
});
test('Part B: all 16 cities preload one zoom step early and swap outlines for wards',async()=>{
 const {document,run,fetches}=await app(1280,900,undefined,undefined,false);
 assert.equal(document.querySelectorAll('.ward-area').length,0);
 const entries=run('manifest.wards');
 for(const entry of entries){
  const k=run(`(()=>{const f=layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en==='${entry.en}'),b=d3.geoPath(mapFrame.projection).bounds(f);return citySplitThreshold('${entry.en}',Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()`);
  assert.ok(k>=1.6*config.SPLIT_FLOOR_ZOOM&&k<=72);
  run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k/1.5}))`);
  await run(`cityLoads.get('${entry.en}')`);
  assert.ok(fetches.includes('geo/'+entry.url));
  const group=()=>document.querySelector(`.semantic-wards [data-city=${entry.en}]`);
  assert.equal(group().getAttribute('display'),'none');
  run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
  assert.equal(group().getAttribute('display'),null);
  assert.equal(group().querySelectorAll('.ward-area').length,run(`names['${entry.en}'].length`));
  assert.equal(document.querySelector(`[data-city-outline=${entry.en}]`).getAttribute('opacity'),'0');
  assert.equal(document.querySelector(`[data-city-boundary=${entry.en}]`).getAttribute('display'),null);
  run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k-.001}))`);
  assert.equal(group().getAttribute('display'),'none');
  assert.ok(Number(document.querySelector(`[data-city-outline=${entry.en}]`).getAttribute('opacity'))>0);
 }
 assert.equal(document.querySelectorAll('.parent-watermark[data-city]').length,16);
 assert.equal(document.querySelectorAll('.parent-watermark:not([data-city])').length,11);
 assert.equal(new Set(fetches.filter(p=>/wards-2024/.test(p))).size,16);
});
test('Part B: Nagoya and Sapporo drill lazily, and partial-prefecture buckets appear in area details',async()=>{
 const {document,run}=await app(1280,900,undefined,undefined,false);
 for(const [city,n] of [['Nagoya',16],['Sapporo',10]]){
  run(`postings=[{key:'fixture',location_assumed_city:'${city}',location_assumed_ward:'Kita'}];update()`);
  await run(`startDrill('${city}')`);
  assert.equal(run('drill'),city);assert.equal(document.querySelectorAll('.area').length,n);
  run(`selectArea('Kita','${city}','ward')`);assert.equal(Number(document.querySelector('.area-total strong').textContent),1);
  run('drill=null;closeDetails();renderMap()');
 }
 run("postings=[];update();startDrill('Sapporo')");assert.ok(run('zoomState.k')>1,'empty city drills still frame its wards');
 run("drill=null;postings=[{key:'bucket',prefecture:'Kanagawa',location_assumed_city:'Kanagawa'}];view='metro_area';update();selectArea('Greater Tokyo')");
 assert.match(document.querySelector('.city-not-stated').textContent,/1 more postings in Kanagawa/);
 run("selectArea(names.remainders.find(r=>r.prefecture==='14').en)");
 assert.match(document.querySelector('.city-not-stated').textContent,/1 more postings in Kanagawa/);
 run("lang='ja';staticText();renderDetails()");assert.match(document.querySelector('.city-not-stated').textContent,/神奈川県/);
});

test('gesture release springs to the border without animation frames; programmatic input cancels it',async()=>{
 const {document,run}=await app(1440,900);
 for(const type of ['mousedown','touchstart','pointerdown']){
  run(`globalThis.dragSource={type:'${type}'};globalThis.dragRaw=d3.zoomIdentity.translate(-30000,-15000).scale(32);
   zoom.on('start').call($('#map'),{sourceEvent:dragSource});
   zoom.on('zoom').call($('#map'),{sourceEvent:dragSource,transform:dragRaw});`);
  const soft=run('zoomState'),target=run('zoom.constrain()(dragRaw,null,mapFrame.bounds)');
  // While the gesture is active, d3's candidate constraint deliberately stays
  // raw. The rendered camera and __zoom contain the single resisted value.
  assert.notEqual(soft.x,target.x);
  if(type==='pointerdown'){
   const release=new document.defaultView.Event('pointerup');release.pointerType='mouse';document.querySelector('#map').dispatchEvent(release);
  }else run(`zoom.on('end').call($('#map'),{sourceEvent:{type:'${type==='touchstart'?'touchend':'mouseup'}'}})`);
  await new Promise(resolve=>setTimeout(resolve,320));
  const error=run(`(()=>{const p=zoomState.invert([720,450]);return Math.hypot(...p.map((v,i)=>v-nearestBorder(p,mapFrame.effectiveBorder(zoomState.k))[i]))*zoomState.k})()`);
  assert.ok(error<1,type+' springs onto border');
  assert.deepEqual(run('zoomState'),run("$('#map').__zoom"));
 }
 run(`zoom.on('start').call($('#map'),{sourceEvent:{type:'mousedown'}});
  zoom.on('zoom').call($('#map'),{sourceEvent:{type:'mousemove'},transform:dragRaw});
  zoom.on('end').call($('#map'),{sourceEvent:{type:'mouseup'}});
  d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(-10000,-8000).scale(10));`);
 const before=run('JSON.stringify(zoomState)');await new Promise(resolve=>setTimeout(resolve,320));
 assert.equal(run('JSON.stringify(zoomState)'),before,'no stale spring frames after programmatic movement');
 for(const command of ["d3.select('#map').call(zoom.transform,dragRaw)","d3.select('#map').call(zoom.scaleBy,1.5)","d3.select('#map').call(zoom.translateBy,-10000,10000)"]){
  run(`zoom.on('start').call($('#map'),{sourceEvent:{type:'mousedown'}});
   zoom.on('zoom').call($('#map'),{sourceEvent:{type:'mousemove'},transform:dragRaw});${command};`);
  const error=run('(()=>{const hard=zoom.constrain()(zoomState,null,mapFrame.bounds);return Math.hypot(hard.x-zoomState.x,hard.y-zoomState.y)})()');
  assert.ok(error<1e-6,'programmatic moves during a drag never overshoot: '+command);
 }
 const debug=await app(1440,900,undefined,'http://localhost/?debug=border');
 const line=debug.document.querySelector('.pan-border-debug');assert.ok(line);
 assert.equal(line.getAttribute('stroke'),'#ff3030');assert.equal(line.getAttribute('vector-effect'),'non-scaling-stroke');
 const sketch=debug.document.querySelector('.pan-border-sketch');assert.ok(sketch);
 assert.equal(sketch.getAttribute('stroke-dasharray'),'6 5');
 assert.equal(sketch.getAttribute('d'),debug.run("'M'+panBorder(panBorderSketch,mapFrame.projection).map(p=>p.join(',')).join('L')+'Z'"));
 assert.notEqual(sketch.getAttribute('d'),line.getAttribute('d'));
 const low=line.getAttribute('d');
 debug.run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(-30000,-15000).scale(32))");
 assert.equal(line.getAttribute('d'),low);
 assert.equal(line.getAttribute('d'),debug.run("'M'+mapFrame.effectiveBorder(zoomState.k).map(p=>p.join(',')).join('L')+'Z'"));
 assert.equal(document.querySelector('.pan-border-debug'),null,'debug is off by default');
});

test('real wheel burst uses resistance and settles after its 150 ms idle timeout',async()=>{
 const {document,run}=await app(1440,900),node=document.querySelector('#map');
 node.getBoundingClientRect=()=>({left:0,top:0,width:1440,height:900});
 Object.defineProperties(node,{clientLeft:{value:0},clientTop:{value:0}});
 run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(-30000,-15000).scale(32));
  globalThis.realTimeout=setTimeout;globalThis.wheelIdle=null;globalThis.wheelDelay=0;
  globalThis.setTimeout=(fn,delay)=>delay===150?(wheelIdle=fn,wheelDelay=delay,-1):realTimeout(fn,delay);
  globalThis.wheelEvent=new window.Event('wheel',{bubbles:true,cancelable:true});
  Object.assign(wheelEvent,{deltaY:-60,deltaMode:0,clientX:1340,clientY:450,view:window});
  $('#map').dispatchEvent(wheelEvent);`);
 const immediate=run('JSON.stringify(zoomState)');
 const overshoot=run('(()=>{const hard=panConstraint(mapFrame.effectiveBorder,countryLayout(1440,900).viewport,{x:0,y:0},()=>[[0,0],[1440,900]])(zoomState,null,mapFrame.bounds);return Math.hypot(hard.x-zoomState.x,hard.y-zoomState.y)})()');
 assert.ok(overshoot>0&&overshoot<108,'actual wheel input has bounded resistance');
 await new Promise(resolve=>setTimeout(resolve,100));assert.equal(run('JSON.stringify(zoomState)'),immediate,'wheel waits for burst idle');
 assert.equal(run('wheelDelay'),150);
 // Advance d3's idle clock explicitly: expensive synchronous ghost layout in
 // this DOM harness must not consume the timing window being asserted.
 run('wheelIdle()');await new Promise(resolve=>setTimeout(resolve,320));
 const error=run(`(()=>{const hard=zoom.constrain()(zoomState,null,mapFrame.bounds);return Math.hypot(hard.x-zoomState.x,hard.y-zoomState.y)})()`);
 assert.ok(error<1,'wheel settles exactly after idle plus spring');
});
test('header toggles accessible EN/JA content without redrawing or moving the map',async()=>{
 const {document,run}=await app(),button=document.querySelector('#header-toggle'),content=document.querySelector('#header-content');
 const camera=()=>run('JSON.stringify({zoom:zoomState,projection:mapFrame.projection.scale(),frame:[mapFrame.width,mapFrame.height]})');
 run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(-150,-80).scale(4))");
 const before=camera(),world=document.querySelector('.map-world');
 assert.equal(button.tagName,'BUTTON');assert.equal(button.getAttribute('type'),'button');
 assert.equal(button.getAttribute('aria-expanded'),'true');assert.equal(button.getAttribute('aria-label'),'Collapse header');
 for(const id of button.getAttribute('aria-controls').split(' '))assert.ok(document.getElementById(id));
 button.focus();button.click();
 assert.equal(document.activeElement,button);assert.equal(button.getAttribute('aria-expanded'),'false');
 assert.equal(button.getAttribute('aria-label'),'Expand header');assert.equal(content.inert,true);assert.equal(content.getAttribute('aria-hidden'),'true');
 assert.equal(document.querySelector('.map-card').classList.contains('header-collapsed'),true);
 assert.equal(document.querySelector('#header-view').hidden,false);assert.equal(document.querySelector('#header-view').textContent,'Prefecture');
 assert.equal(camera(),before);assert.equal(document.querySelector('.map-world'),world);
 run("lang='ja';view='region';staticText()");
 assert.equal(button.getAttribute('aria-label'),'ヘッダーを展開');assert.equal(document.querySelector('#header-view').textContent,run("t('region')"));
 button.click();assert.equal(button.getAttribute('aria-label'),'ヘッダーを折りたたむ');
 assert.equal(content.inert,false);assert.equal(content.getAttribute('aria-hidden'),'false');assert.equal(document.querySelector('#header-view').hidden,true);
 assert.equal(camera(),before);assert.equal(document.querySelector('.map-world'),world);
});

test('header defaults to collapsed at 600px and below, expanded above 600px',async()=>{
 for(const [width,expanded] of [[375,false],[600,false],[601,true],[760,true],[1280,true]]){
  const {document}=await app(width,812);assert.equal(document.querySelector('#header-toggle').getAttribute('aria-expanded'),String(expanded),String(width));
 }
});

test('header stores either preference across reloads and overrides the viewport default',async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const desktop=await app(1280,900,storage);desktop.document.querySelector('#header-toggle').click();
 assert.equal(values.get('atlas-header-expanded'),'false');
 const reload=await app(1280,900,storage);assert.equal(reload.document.querySelector('#header-toggle').getAttribute('aria-expanded'),'false');
 reload.document.querySelector('#header-toggle').click();assert.equal(values.get('atlas-header-expanded'),'true');
 const mobile=await app(375,812,storage);assert.equal(mobile.document.querySelector('#header-toggle').getAttribute('aria-expanded'),'true');
 values.set('atlas-header-expanded','invalid');
 assert.equal((await app(375,812,storage)).document.querySelector('#header-toggle').getAttribute('aria-expanded'),'false');
});

test('header still initializes and toggles when localStorage is blocked',async()=>{
 const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 for(const width of [375,1280]){
  const {document}=await app(width,812,blocked),button=document.querySelector('#header-toggle'),before=button.getAttribute('aria-expanded');
  button.click();assert.notEqual(button.getAttribute('aria-expanded'),before);button.click();assert.equal(button.getAttribute('aria-expanded'),before);
 }
});

test('prefecture land stays topmost and interactive outside wards at zoom 10 and 30',async()=>{
 const {document,run}=await app();
 for(const theme of ['light','dark'])for(const k of [10,30]){
  run(`theme='${theme}';applyTheme();update();d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${k}))`);
  assert.equal(document.querySelectorAll('.prefecture-context').length,0);
  for(const [city,point] of [['Tokyo',[139.32,35.66]],['Osaka',[135.62,34.85]]]){
   // Inspect SVG paint order with geographic containment; this runtime has no elementFromPoint.
   const painted=run(`[...document.querySelectorAll('.map-world path')].filter(n=>{
    if(n.closest('[display="none"]'))return false;
    const parent=n.closest('[data-city]');if(parent&&Number(parent.getAttribute('opacity'))===0)return false;
    if(n.getAttribute('fill')==='none'||!n.__data__)return false;
    return d3.geoContains(n.__data__,${JSON.stringify(point)});
   }).map(n=>({className:n.getAttribute('class'),name:n.__data__.properties.en}))`);
   const municipality=run(`[...document.querySelectorAll('.municipality-area')].find(n=>n.getAttribute('display')!=='none'&&d3.geoContains(n.__data__,${JSON.stringify(point)}))?.__data__.properties.en`);
   assert.ok(painted.length,city);assert.equal(painted.at(-1).name,municipality||city);assert.match(painted.at(-1).className,municipality?/^municipality-area/:/^area/);
   const area=[...document.querySelectorAll('.area')].find(n=>n.__data__.properties.en===city);
   assert.equal(area.getAttribute('tabindex'),'0');assert.notEqual(area.getAttribute('aria-hidden'),'true');
   area.dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));assert.equal(run('selection.name'),city);run('closeDetails()');
   const outline=document.querySelector(`[data-city-outline=${city}] path`);
   assert.equal(outline.getAttribute('fill'),'none');assert.equal(outline.getAttribute('pointer-events'),'none');assert.equal(outline.__on,undefined);assert.equal(outline.hasAttribute('tabindex'),false);
  }
 }
});

// Frame an area using the retained projection, just as a real city drill does.
function frameGhost(run,id,k){
 run('(()=>{const b=mapFrame.ghostAreas['+JSON.stringify(id)+'].bounds,p=b[0].map((v,i)=>(v+b[1][i])/2);d3.select("#map").call(zoom.transform,d3.zoomIdentity.translate($("#map").clientWidth/2-p[0]*'+k+',Math.min(400,$("#map").clientHeight/2)-p[1]*'+k+').scale('+k+'))})()');
}
function frameAreaGhost(run,id){
 const k=run(`(()=>{const b=mapFrame.ghostAreas['${id}'].bounds;return .8/Math.max((b[1][0]-b[0][0])/$('#map').clientWidth,(b[1][1]-b[0][1])/($('#map').clientHeight-116))})()`);
 frameGhost(run,id,k);
}
function ghostGeometry(document,id){
 const node=document.querySelector('[data-ghost-area="'+id+'"]');
 const rings=document.querySelector('#ghost-clip-'+id+' path').getAttribute('d').split('Z').filter(Boolean).map(r=>r.slice(1).split('L').map(p=>p.split(',').map(Number)));
 return {node,rings,glyphs:[...node.querySelectorAll('text')]};
}
function checkGhost(document,run,id,text,allowFade=false){
 const {node,rings,glyphs}=ghostGeometry(document,id);
 assert.equal(node.getAttribute('display'),null,id+' visible');assert.equal(node.textContent,text,id+' text');
 assert.equal(glyphs.length,Array.from(text).length,id+' glyph count');
 const opacity=Number(node.getAttribute('opacity')),preset=id.endsWith('-remainder')?config.areaPreset:config.cityPreset;
 assert.ok(allowFade?opacity>0&&opacity<=preset.opacity:Math.abs(opacity-preset.opacity)<1e-9,id+' opacity at readable zoom');assert.equal(String(node.style.fontWeight),String(preset.weight));assert.equal(node.hasAttribute('transform'),false);
 assert.equal(node.parentNode.nextElementSibling.classList.contains('map-inset'),true,'below all map labels');
 const path=document.querySelector('#ghost-path-'+id).getAttribute('d').slice(1).split('L').map(p=>p.split(',').map(Number));
 const centres=glyphs.map(g=>g.getAttribute('data-centre').split(',').map(Number));
 const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,chord=angle(centres[0],centres.at(-1));
 assert.ok(centres[0][0]<centres.at(-1)[0],id+' left to right');
 const tangents=glyphs.map(g=>{
  let offset=Number(g.querySelector('textPath').getAttribute('startOffset')),i=1;
  while(i<path.length-1&&offset>Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1])){offset-=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);i++}
  return angle(path[i-1],path[i]);
 });
 tangents.forEach((t,i)=>{assert.ok(Math.abs(t)<=90,id+' upright');assert.ok(Math.abs(t-chord)<=15+1e-6,id+' gentle chord');if(i)assert.ok(Math.abs(t-tangents[i-1])<=8+1e-6,id+' adjacent rotations')});
 const turns=path.slice(1).map((p,i)=>angle(path[i],p)),changes=turns.slice(1).map((v,i)=>v-turns[i]);
 assert.ok(changes.every(v=>v>=-1e-6)||changes.every(v=>v<=1e-6),id+' one arc');
 for(const glyph of glyphs){
  const point=glyph.getAttribute('data-centre').split(',').map(Number),size=Number(glyph.getAttribute('font-size'));
  assert.ok(mapLayout.insideRings(point,rings,size*.279),id+' centre with margin');
  assert.equal(glyph.style.fill,mapLayout.ghostInk(glyph.getAttribute('data-fill'),!id.endsWith('-remainder')));
  assert.equal(glyph.querySelector('textPath').getAttribute('href'),'#ghost-path-'+id);
  assert.ok(run('(()=>{const p=mapFrame.projection.invert(zoomState.invert('+JSON.stringify(point)+')),id='+JSON.stringify(id)+';if(!id.endsWith("-remainder")){const city=layerFeatures(topologies.prefectures,"cities").find(f=>f.properties.en===id);return d3.geoContains(city,p)}const pref=id.replace(/-remainder$/,""),parent=layerFeatures(topologies.prefectures,view==="metro_area"?"remainders":"areas").find(f=>f.properties.en===pref);return d3.geoContains(parent,p)&&!layerFeatures(topologies.prefectures,"cities").some(f=>d3.geoContains(f,p))})()'),id+' actual geographic area');
 }
 return centres;
}

test('Part C: all split cities and prefecture remainders have contained gentle EN/JA ghosts in both views',async()=>{
 const {document,run}=await app();
 const entries=run('manifest.wards'),prefectures=run('names.prefectures'),cities=run('names.cities');
 for(const view of ['prefecture','metro_area'])for(const lang of ['en','ja']){
  run('view='+JSON.stringify(view)+';lang='+JSON.stringify(lang)+';renderMap()');
  for(const city of entries){
   const k=run('(()=>{const b=mapFrame.ghostAreas['+JSON.stringify(city.en)+'].bounds;return citySplitThreshold('+JSON.stringify(city.en)+',Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))})()');
   frameGhost(run,city.en,k-.01);
   assert.ok(document.querySelector('[data-ghost-area="'+city.en+'"]'),city.en+' has its handover pair');
   frameGhost(run,city.en,k+.01);
   frameAreaGhost(run,city.en);
   const expected=config.GHOST_LAYOUT[city.en]?.[lang]||(lang==='ja'?cities.find(c=>c.en===city.en).ja:city.en);
   checkGhost(document,run,city.en,expected);
  }
  for(const pref of prefectures.filter(p=>entries.some(c=>c.city_code.startsWith(p.code)))){
   const id=pref.en+'-remainder';
   if(view==='metro_area'&&pref.in_metro==='full'){assert.equal(document.querySelector(`[data-ghost-area="${id}"]`),null,'a wholly metro-contained prefecture has no outside-metro label');continue}
   frameAreaGhost(run,id);
   const expected=run(`(()=>{const text=mapName('${pref.en}');return lang==='ja'?text:text.toUpperCase()})()`);
   const centres=checkGhost(document,run,id,expected);
   if(pref.en==='Tokyo')assert.ok(centres[0][1]<centres.at(-1)[1],'Tokyo remainder NW to SE');
   if(pref.en==='Hokkaido'){const extent=centres.map(p=>run('mapFrame.projection.invert(zoomState.invert('+JSON.stringify(p)+'))')[0]);assert.ok(Math.max(...extent)-Math.min(...extent)>2,'Hokkaido spans the mainland beyond Sapporo')}
  }
 }
 run("view='region';renderMap()");
 for(const k of [1,25,80]){run('d3.select("#map").call(zoom.transform,d3.zoomIdentity.scale('+k+'))');assert.equal(document.querySelectorAll('.parent-watermark').length,0)}
});

test('Round 5: panel toggles leave d3 transform, SVG size and map nodes byte-identical',async()=>{
 const {document,run,resize}=await app(1440,900),svg=document.querySelector('#map');
 run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(-160,-230).scale(30))");
 const state=()=>run("JSON.stringify({zoom:zoomState,d3:document.querySelector('#map').__zoom,viewBox:document.querySelector('#map').getAttribute('viewBox'),size:[$('#map').clientWidth,$('#map').clientHeight],world:document.querySelector('.map-world').getAttribute('transform')})");
 const original=state(),world=document.querySelector('.map-world'),shape=document.querySelector('.area');
 for(const action of ['hideFilters()','showFilters()',"selectArea('Tokyo')",'closeDetails()']){
  run(action);await resize(1440,900); // No-op observer notifications cannot redraw either.
  assert.equal(state(),original,action);assert.equal(document.querySelector('.map-world'),world);assert.equal(document.querySelector('.area'),shape);
 }
 assert.equal(svg.clientWidth,1440);
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/@media\(min-width:761px\)\{\s*\.map-stage,body\.filters-collapsed \.map-stage\{inset:0\}/);
});

test('pan walls clamp direct transforms and gesture translations at zoom 1, 10 and 80',async()=>{
 const {document,run}=await app(1440,900);
 const inset=document.querySelector('.map-inset').outerHTML;
 for(const k of [1,10,80])for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
  run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(${dx*1e7},${dy*1e7}).scale(${k}))`);
  for(const direct of [true,false]){
   if(!direct)run(`d3.select('#map').call(zoom.translateBy,${dx*1e7},${dy*1e7})`);
   const result=JSON.parse(run(`JSON.stringify((()=>{
    const viewport=[[0,0],[1440,900]],c=[720,450],p=zoomState.invert(c),border=mapFrame.effectiveBorder(zoomState.k),n=nearestBorder(p,border);
    return {p,n,viewport,inside:insideRings(p,[border])||Math.hypot(...p.map((v,i)=>v-n[i]))<1e-6,zoom:zoomState,d3:$('#map').__zoom};
   })())`));
   assert.ok(result.inside,`${k}: visible centre stays in the border ${JSON.stringify(result)}`);
   assert.deepEqual(result.zoom,result.d3);
   if(k===1)assert.ok(Math.hypot(result.zoom.x,result.zoom.y)<108,'minimal country-fit panning');
   const before=run('JSON.stringify(zoomState)');
   run("d3.select('#map').call(zoom.transform,zoom.constrain()(zoomState,zoom.extent()(),zoom.translateExtent()))");
   const after=JSON.parse(run('JSON.stringify(zoomState)')),prior=JSON.parse(before);
   assert.ok(Math.hypot(after.x-prior.x,after.y-prior.y)<1e-5,'wall is idempotent without snapping');
  }
 }
 assert.equal(document.querySelector('.map-inset').outerHTML,inset,'screen-space Okinawa is unaffected');
});

test('pan limits preserve coast framing, keyboard/buttons and panel-independent extents',async()=>{
 const {document,run,resize}=await app(1440,900),svg=document.querySelector('#map');
 // Detailed walls are now inland. Broad coasts stay visible; narrow island
 // ends can require zooming out, rather than always reaching the exact centre.
 for(const point of [[143,44],[131,32.3],[139.76,35.68],[135.5,34.7]]){
  run(`globalThis.coast=mapFrame.projection(${JSON.stringify(point)});d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(720-coast[0]*80,450-coast[1]*80).scale(80))`);
  const screen=run('zoomState.apply(coast)');
  assert.ok(screen[0]>=0&&screen[0]<=1440&&screen[1]>=0&&screen[1]<=900,`coasts remain visible: ${point} -> ${screen}`);
 }
 run('globalThis.coast=mapFrame.projection([136,35]);d3.select("#map").call(zoom.transform,d3.zoomIdentity.translate(720-coast[0]*80,450-coast[1]*80).scale(80))');
 const before=run('JSON.stringify({zoom:zoomState,bounds:zoom.translateExtent()})');
 run('hideFilters();showFilters()');await resize(1440,900);
 assert.equal(run('JSON.stringify({zoom:zoomState,bounds:zoom.translateExtent()})'),before);
 const event=new document.defaultView.Event('keydown',{bubbles:true,cancelable:true});event.key='ArrowRight';
 const x=run('zoomState.x');svg.dispatchEvent(event);assert.equal(run('zoomState.x'),x-48);
 document.querySelector('#zoom-out').click();assert.ok(run('zoomState.k')<80);
 document.querySelector('#zoom-in').click();assert.equal(run('zoomState.k'),80);
 await resize(1500,940);
 assert.ok(Math.abs(run('zoomState.apply(coast)[0]')-750)<49,'resize preserves the panned camera');
});

test('smooth border walls glide along the Pacific side at zoom 32/80',async()=>{
 const {run}=await app(1440,900);
 const result=JSON.parse(run(`JSON.stringify((()=>{
  const viewport=countryLayout(1440,900).viewport,constrain=panConstraint(mapFrame.effectiveBorder,viewport,{x:0,y:0},()=>[[0,0],[1440,900]],{continuous:true}),results=[];
  for(const k of [32,80])for(const lat of [36.3,37,37.6])for(const offshore of [600,1500,4000]){
   const p=mapFrame.projection([141.2,lat]);let previous=null,max=0;
   for(let dy=-300;dy<=300;dy+=2){
    const next=constrain(d3.zoomIdentity.translate(720-p[0]*k-offshore,450-p[1]*k+dy).scale(k),null,mapFrame.bounds);
    if(previous)max=Math.max(max,Math.hypot(next.x-previous.x,next.y-previous.y));previous=next;
   }
   results.push({k,lat,offshore,max});
  }
  return results;
 })())`));
 for(const resultPath of result)assert.ok(resultPath.max<=6+1e-5,JSON.stringify(resultPath));
});

test('border contains the unobscured centre and overlay toggles wait for input',async()=>{
 const {document,run,resize}=await app(1440,900);
 const rect=(x,y,w,h)=>({left:x,top:y,width:w,height:h,right:x+w,bottom:y+h});
 document.querySelector('#map').getBoundingClientRect=()=>rect(0,0,1440,900);
 document.querySelector('.map-card').getBoundingClientRect=()=>rect(28,16,390,run('headerExpanded')?240:48);
 document.querySelector('#filters').getBoundingClientRect=()=>rect(1130,0,310,900);
 document.querySelector('#details').getBoundingClientRect=()=>rect(18,18,430,864);
 document.querySelector('.map-footer').getBoundingClientRect=()=>rect(155,780,250,108);
 document.querySelector('.map-zoom').getBoundingClientRect=()=>rect(1080,630,36,258);
 run('renderMap()');
 for(const k of [32,80])for(const action of ['hideFilters();closeDetails()', 'showFilters()', "selectArea('Fukushima')"]){
  const before=run('JSON.stringify(zoomState)');run(action);await resize(1440,900);await new Promise(resolve=>setTimeout(resolve,250));
  assert.equal(run('JSON.stringify(zoomState)'),before,'overlays cannot move the camera');
  for(const lat of [36.3,37,37.6]){
   run(`globalThis.coast=mapFrame.projection([141.2,${lat}]);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(720-coast[0]*${k}-1500,450-coast[1]*${k}).scale(${k}))`);
   const visible=run(`(()=>{
    const obstacles=['.map-card','.map-footer','.map-zoom',...(!$('#details').hidden?['#details']:[]),...(!document.body.classList.contains('filters-collapsed')?['#filters']:[])].map(s=>{const r=$(s).getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}});
    const box=visibleBox([[0,0],[1440,900]],obstacles);
    const centre=zoomState.invert(box[0].map((v,i)=>(v+box[1][i])/2)),border=mapFrame.effectiveBorder(zoomState.k),nearest=nearestBorder(centre,border);
    return insideRings(centre,[border])||Math.hypot(...centre.map((v,i)=>v-nearest[i]))<1e-6;
   })()`);
   assert.ok(visible,`${k}/${action}/${lat}: centre in the freeform border`);
  }
 }
 const before=run('JSON.stringify(zoomState)');document.querySelector('#header-toggle').click();await new Promise(resolve=>setTimeout(resolve,250));assert.equal(run('JSON.stringify(zoomState)'),before);
 run('update()');assert.equal(run('JSON.stringify(zoomState)'),before,'fill redraw does not apply the changed overlay');
});

test('Round 6: global filter order, list checkboxes, count changes, hiding and reset',async()=>{
 const {document,run}=await app();
 const keys=Array.from(logic.FILTER_FIELDS);
 assert.deepEqual([...document.querySelectorAll('#filter-controls fieldset legend')].map(n=>n.textContent),keys.map(k=>run(`t('${k}')`)));
 for(const key of keys){
  const options=run(`filterOptions(postings,'${key}',[],cat,lang)`);
  const chosen=options[0],input=document.querySelector(`#f-${key}-0`),total=run('postings.length');
  input.checked=true;input.dispatchEvent(new document.defaultView.Event('change',{bubbles:true}));
  const expected=run(`filterPostings(postings,{...defaultFilters(),categories:{${key}:[${JSON.stringify(chosen)}]}},geography).length`);
  assert.equal(run('filtered.length'),expected,key);assert.ok(expected>0&&expected<total,key);
  assert.match(input.closest('details').querySelector('summary').textContent,/\(1\)$/);
  document.querySelector('#reset-filters').click();assert.equal(run('filtered.length'),total);
 }
 run("postings=postings.map(p=>({...p,industry:null,data_domain_clean:[],years_bucket:'Not stated'}));filters.categories={industry:['Other'],data_domain_clean:['Sales'],years_bucket:['5+']};buildFilters();update()");
 for(const key of ['industry','data_domain_clean','years_bucket']){
  assert.equal(document.querySelector(`[id^=f-${key}-]`),null);assert.equal(run(`Object.hasOwn(filters.categories,'${key}')`),false);
 }
 assert.equal(run('filtered.length'),run('postings.length'));
 for(const lang of ['en','ja'])for(const key of keys)assert.notEqual(i18n.translator(lang)(key),key,`${lang}/${key}`);
});

test('Part C: ghosts retain geometry on pans/zoom buckets and sample actual ward/remainder fills',async()=>{
 const {document,run}=await app();
 for(const lang of ['en','ja'])for(const theme of ['light','dark'])for(const k of [30,80]){
  run('lang='+JSON.stringify(lang)+';theme='+JSON.stringify(theme)+';applyTheme();update()');
  for(const id of ['Tokyo','Tokyo-remainder','Osaka','Osaka-remainder']){
   if(id.endsWith('-remainder')||k===30)frameAreaGhost(run,id);else frameGhost(run,id,k);
   if(document.querySelector(`[data-ghost-area="${id}"]`).getAttribute('display')==='none')frameAreaGhost(run,id);
   const expected=id.endsWith('-remainder')?run(`(()=>{const text=mapName('${id.replace(/-remainder$/,'')}');return lang==='ja'?text:text.toUpperCase()})()`):config.GHOST_LAYOUT[id]?.[lang]||(lang==='ja'?(id==='Osaka'?'大阪市':'大阪府'):id.toUpperCase());
   checkGhost(document,run,id,expected,true);
  }
 }
 run("lang='en';view='prefecture';theme='light';postings=Array.from({length:10},(_,i)=>({key:String(i),prefecture:'Tokyo'}));update()");
 frameAreaGhost(run,'Tokyo-remainder');
 const before=[...document.querySelectorAll('[data-ghost-area="Tokyo-remainder"] text')].map(n=>n.style.fill);
 run('postings=[];update()');
 const after=[...document.querySelectorAll('[data-ghost-area="Tokyo-remainder"] text')].map(n=>n.style.fill);
 assert.ok(before.includes('#ffffff'));assert.ok(after.every(c=>c==='#000000'));
 // Give each ward a different count and compare against the real rendered fill.
 run("postings=names.Tokyo.flatMap((w,i)=>Array.from({length:i},(_,j)=>({key:i+'-'+j,prefecture:'Tokyo',location_assumed_city:'Tokyo',location_assumed_ward:w.en})));update()");frameGhost(run,'Tokyo',80);
 const fills=new Set();
 for(const glyph of document.querySelectorAll('[data-ghost-area="Tokyo"] text')){
  const p=glyph.getAttribute('data-centre');
  const fill=run('(()=>{const p=mapFrame.projection.invert(zoomState.invert(['+p+']));return [...document.querySelectorAll(".semantic-wards [data-city=Tokyo] path")].find(n=>d3.geoContains(n.__data__,p)).getAttribute("fill")})()');
  assert.equal(glyph.getAttribute('data-fill'),fill);fills.add(fill);
 }
 assert.ok(fills.size>1,'per-glyph ward sampling');
 run('globalThis.cachedGhosts=[...mapFrame.ghostLayouts];d3.select("#map").call(zoom.translateBy,1,1)');
 assert.ok(run('cachedGhosts.every(([key,value])=>mapFrame.ghostLayouts.get(key)===value)'),'pan reuses every cached layout object; newly visible areas may be added');
 const k=run('zoomState.k');frameGhost(run,'Tokyo',k*.9999);
 // Crossing an exact bucket edge may add one bucket; a second zoom within it cannot.
 const count=run('mapFrame.ghostLayouts.size');frameGhost(run,'Tokyo',k*.9998);assert.equal(run('mapFrame.ghostLayouts.size'),count);
 run('globalThis.priorCache=mapFrame.ghostLayouts.size;d3.select("#map").call(zoom.transform,d3.zoomIdentity.translate(1e7,1e7).scale(80))');
 assert.ok([...document.querySelectorAll('.parent-watermark')].filter(n=>!n.getAttribute('display')).length<27,'offscreen ghosts are culled');
});

test('Round 5: first load and explicit fits reserve open panels without changing SVG size',async()=>{
 const {document,run}=await app(1440,900);
 const bounds=()=>JSON.parse(run("JSON.stringify(d3.geoPath(mapFrame.projection).bounds({type:'FeatureCollection',features:topojson.feature(topologies.prefectures,topologies.prefectures.objects.areas).features.map(mainLand).filter(f=>f.geometry.coordinates.length)}))"));
 assert.ok(bounds()[1][0]<=1440-310-60+1e-6);
 run("selectArea('Tokyo')");document.querySelector('#zoom-reset').click();
 assert.equal(document.querySelector('#details').hidden,false);
 assert.ok(bounds()[0][0]>=448+16-1e-6);assert.ok(bounds()[1][0]<=1440-310-60+1e-6);
 document.querySelector('#zoom-data').click();
 const populated=JSON.parse(run("JSON.stringify(dataBounds(mapFeatures().filter(f=>f.properties.en!=='Okinawa').map(f=>({name:f.properties.en,bounds:d3.geoPath(mapFrame.projection).bounds(mainLand(f))})),groupCounts(filtered,view,filters.location,geography)))"));
 const screen=run(`(${JSON.stringify(populated)}).map(p=>zoomState.apply(p))`);
 assert.ok(screen[0][0]>=448+16);assert.ok(screen[1][0]<=1440-310-60);
 assert.equal(document.querySelector('#map').getAttribute('viewBox'),'0 0 1440 900');
});

test('Round 4: filters, detail panels, view switches and ResizeObserver preserve geographic centre and zoom',async()=>{
 const {document,run,resize}=await app(1024,768);
 run("globalThis.p=mapFrame.projection([139.76,35.68]);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(512-p[0]*40,384-p[1]*40).scale(40))");
 const camera=()=>JSON.parse(run('JSON.stringify({point:mapFrame.projection.invert(zoomState.invert([mapFrame.width/2,mapFrame.height/2])),zoom:zoomState.k,scale:mapFrame.projection.scale()})'));
 const original=camera(),check=()=>{const actual=camera();assert.equal(actual.zoom,original.zoom);assert.equal(actual.scale,original.scale);actual.point.forEach((n,i)=>assert.ok(Math.abs(n-original.point[i])<1e-9))};
 run('hideFilters()');await resize(1290,768);check();
 run('showFilters()');await resize(1024,768);check();
 run("selectArea('Tokyo')");await resize(1290,768);check();
 run('closeDetails()');await resize(1024,768);check();
 await resize(870,650);check();await resize(1024,768);check();
 document.querySelectorAll('#views button')[1].click();check();
 run("lang='ja';staticText();update()");check();
 await resize(620,650);check();
 document.querySelector('#zoom-data').click();assert.notEqual(camera().scale,original.scale,'explicit data fit refreshes the base projection after a smaller resize');
 document.querySelector('#zoom-reset').click();assert.equal(camera().zoom,1);
 document.querySelector('#zoom-data').click();assert.notDeepEqual(camera().point,original.point,'explicit fit is still allowed');
});

test('Round 4: selector/chips share one responsive column, localized tooltips and bounded content sizing',async()=>{
 for(const width of [1280,375]){
  const {document,run}=await app(width,812);
  for(const lang of ['en','ja'])for(const view of ['prefecture','region','metro_area']){
   run(`lang='${lang}';view='${view}';staticText();update()`);
   const column=document.querySelector('.map-card');assert.ok(column.contains(document.querySelector('#views')));assert.ok(column.contains(document.querySelector('#quick-areas')));
   assert.equal(document.querySelectorAll('#quick-areas button').length,view==='prefecture'?11:view==='region'?8:6);
   for(const b of document.querySelectorAll('#quick-areas button'))assert.equal(b.title,b.textContent);
  }
  run("view='region';postings=[{key:'x',prefecture:'Okinawa'}];update()");
  assert.equal(document.querySelectorAll('#quick-areas button').length,8);assert.equal(document.querySelector('#quick-areas button').title,document.querySelector('#quick-areas button').textContent);
  for(const lang of ['en','ja']){
   run(`lang='${lang}';staticText();postings=['Okinawa','Okinawa','Okinawa','Hokkaido','Hokkaido','Kochi'].map((prefecture,i)=>({key:String(i),prefecture}));update()`);
   const first=document.querySelector('#quick-areas button');assert.equal(first.title,run("areaName('Kanto')+' 0'"));assert.equal(first.title,first.textContent);
   assert.equal(document.querySelector('#quick-areas [data-area="Kyushu-Okinawa"]').textContent,run("areaName('Kyushu-Okinawa')+' 3'"));
  }
  run("postings=[{key:'a',prefecture:'Tokyo'},{key:'b',prefecture:'Osaka'}];update()");assert.equal(document.querySelectorAll('#quick-areas button').length,8);
  run('postings=[];update()');assert.equal(document.querySelectorAll('#quick-areas button').length,8);
 }
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/\.map-card #views\{width:100%\}/);assert.match(css,/\.map-card #quick-areas\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\);width:100%;max-width:none;gap:6px/);
 assert.match(css,/\.map-card #quick-areas button\{min-width:0;display:flex;align-items:center;justify-content:center;gap:4px;overflow:hidden;white-space:nowrap\}/);
 assert.match(css,/\.quick-count\{flex:none\}/);
 assert.match(css,/@media\(max-width:1100px\)\{\.map-card #quick-areas\{max-height:44px;overflow-y:auto\}\}/);
 assert.match(css,/\.map-card\{max-height:45%;display:flex;flex-direction:column\}/);
 assert.match(css,/max-width:calc\(100% - 24px\);padding:12px/);
});

test('upload ignores private columns and shows only a bilingual count',async()=>{
 const {document,context,run}=await app();const raw='raw'+'_';
 context.files=[{text:async()=> 'key,prefecture,'+raw+'company\nx,Tokyo,PRIVATE_SENTINEL'},{text:async()=> 'posting_key,kind,skill,'+raw+'text\nx,Must,SQL,PRIVATE_SENTINEL'}];
 assert.equal(await run('importFiles(files)'),true);
 assert.equal(document.querySelector('#upload-raw-note').textContent,'2 private/raw columns ignored');
 assert.equal(run('JSON.stringify([postings,skills]).includes("PRIVATE_SENTINEL")'),false);
 run("selectArea('Tokyo')");assert.equal(document.body.textContent.includes('PRIVATE_SENTINEL'),false);
 run("lang='ja';staticText()");assert.equal(document.querySelector('#upload-raw-note').textContent,run("t('rawIgnored',{n:2})"));
 await run('original()');assert.equal(document.querySelector('#upload-raw-note').textContent,'');
});

test('Part D: upload report counts guesses and accepts ambiguous wards with bilingual warnings',async()=>{
 const {document,context,run}=await app(1280,900,undefined,undefined,false);
 context.files=[{text:async()=> 'key,location\na,Yamagata\nb,Fuchu\nc,Chuo-ku'},{text:async()=> 'posting_key,kind,skill'}];
 for(const lang of ['en','ja']){
  run('lang='+JSON.stringify(lang)+';staticText()');assert.equal(await run('importFiles(files)'),true);
  assert.ok(document.querySelector('#upload-status').textContent.includes(run("t('locationReport',{guesses:2,warnings:1})")));
  assert.ok(document.querySelector('#upload-errors').textContent.includes('Chuo-ku'));
  assert.equal(run('postings.length'),3);assert.equal(run('filtered.length'),2);
  assert.equal(run('postings[0].location_code'),'06201');assert.equal(run('postings[1].location_code'),'13206');
 }
});

test('file pickers localize labels and preserve chosen filenames',async()=>{
 for(const width of [1280,375]){
  const {document,run}=await app(width,860);
  for(const lang of ['en','ja'])for(const theme of ['light','dark']){
   run(`lang='${lang}';theme='${theme}';staticText();applyTheme()`);
   for(const id of ['postings','skills']){
    const input=document.querySelector('#'+id+'-file'),label=document.querySelector('#'+id+'-choose');
    assert.equal(label.textContent,run("t('chooseFile')"));assert.equal(label.getAttribute('for'),input.id);
    assert.ok(input.classList.contains('sr-only'));assert.notEqual(input.getAttribute('tabindex'),'-1');
    assert.equal(document.querySelector('#'+id+'-filename').textContent,run("t('noFileChosen')"));
    Object.defineProperty(input,'files',{value:[{name:'選択.csv'}],configurable:true});
    input.dispatchEvent(new document.defaultView.Event('change'));assert.equal(document.querySelector('#'+id+'-filename').textContent,'選択.csv');
    run('staticText()');assert.equal(document.querySelector('#'+id+'-filename').textContent,'選択.csv');
    Object.defineProperty(input,'files',{value:[],configurable:true});run('syncFilePickers()');
   }
  }
 }
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/\.file-input:focus-visible\+\.file-button\{outline:3px/);
 assert.match(css,/\.file-name\{[^}]*overflow-wrap:anywhere/);
});

test('desktop runtime loads public data and produces 47 paths, 11 active areas and non-overlapping labels',async()=>{
 const {document,run}=await app();assert.equal(document.querySelector('#count').textContent,'312 of 312 postings');assert.equal(document.querySelectorAll('.area').length,47);assert.equal(document.querySelectorAll('.area.active').length,11);assert.equal(document.querySelectorAll('.area[tabindex="0"]').length,11);
 for(const p of document.querySelectorAll('.area'))assert.ok(!p.getAttribute('d').includes('NaN'));
 const boxes=[...document.querySelectorAll('.map-label')].map(n=>JSON.parse(n.dataset.box));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(!(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y),'label boxes overlap')}
 assert.ok(run("mapFeatures().every(f=>d3.geoArea(f)<1)"),'polygon winding must describe small Japanese land areas');
 assert.ok(document.querySelector('#dataset-title').textContent.includes('Power BI'));
 run("selectArea('Tokyo')");assert.equal(document.querySelector('#details').hidden,false);assert.equal(document.querySelector('#detail-title').textContent,'Tokyo');assert.equal(document.querySelector('.area-total strong').textContent,'245');assert.equal(document.querySelectorAll('.posting-card').length,245);
 run("startDrill('Tokyo')");assert.equal(document.querySelectorAll('.area').length,23);assert.equal(document.querySelector('#drill-toolbar').hidden,false);assert.ok(document.querySelector('#elsewhere').textContent.match(/\d/));
 run("drill=null;view='region';update()");assert.equal(document.querySelectorAll('.area.active').length,4);assert.equal(document.querySelectorAll('.area').length,8); // Okinawa inset shares Kyushu's area identity
 run("view='metro_area';update()");assert.equal(document.querySelectorAll('.area.active').length,5);
 run("filters.direct=true;update()");assert.ok(Number(document.querySelector('#count').textContent.split(' ')[0])<312);
 run("filters=defaultFilters();filters.location='stated';update()");assert.equal(document.querySelector('#count').textContent,'288 of 312 postings');assert.ok(document.querySelector('#excluded').textContent.startsWith('24 '));
});
test('360px runtime: one sheet at a time, inert map, Japanese switch and theme',async()=>{
 const {document,run}=await app(360,740);
 run("showFilters()");assert.equal(document.body.classList.contains('mobile-filters'),true);assert.equal(document.querySelector('.map-stage').inert,true);assert.equal(document.querySelector('#filters').getAttribute('aria-modal'),'true');
 run("hideFilters();selectArea('Osaka')");assert.equal(document.body.classList.contains('mobile-filters'),false);assert.equal(document.querySelector('#details').hidden,false);
 run("showFilters()");assert.equal(document.querySelector('#details').hidden,true);
 run("hideFilters();lang='ja';t=translator(lang);staticText();update()");assert.equal(document.documentElement.lang,'ja');assert.equal(document.querySelector('#count').textContent,'312件中 312件');assert.equal(document.querySelector('#views button').textContent,'都道府県');
 run("theme='dark';applyTheme()");assert.equal(document.documentElement.dataset.theme,'dark');
});
test('upload runs in memory, escapes text, loads nulls, rejects broken data, and restores original data',async()=>{
 const {document,context,run}=await app();
 context.files=[{text:async()=> 'key,prefecture,title\nx,Tokyo,<img src=x onerror=alert(1)>'},{text:async()=> 'posting_key,kind,skill\nx,must,SQL'}];
 assert.equal(await run('importFiles(files)'),true);assert.equal(document.querySelector('#count').textContent,'1 of 1 postings');run("selectArea('Tokyo')");assert.equal(document.querySelector('.posting-card strong').textContent,'<img src=x onerror=alert(1)>');assert.equal(document.querySelectorAll('.posting-card img').length,0);
 context.files=[{text:async()=> 'key,prefecture\nx,Atlantis'},{text:async()=> 'posting_key,kind,skill\nx,must,SQL'}];assert.equal(await run('importFiles(files)'),false);assert.ok(document.querySelector('#upload-errors').textContent.includes('row 2'));assert.equal(document.querySelector('#count').textContent,'1 of 1 postings');
 await run('original()');assert.equal(document.querySelector('#count').textContent,'312 of 312 postings');
});
test('new prefectures recolour dynamically; zero regions stay unfocusable; missing fields do not become zero salaries',async()=>{
 const {document,context,run}=await app();context.files=[{text:async()=> 'key,prefecture\nx,Hokkaido\ny,Tokyo\nz,Tokyo'},{text:async()=> 'posting_key,kind,skill'}];
 assert.equal(await run('importFiles(files)'),true);assert.equal(document.querySelectorAll('.area.active').length,2);
 const active=[...document.querySelectorAll('.area.active')];assert.notEqual(active[0].getAttribute('fill'),active[1].getAttribute('fill'));assert.ok([...document.querySelectorAll('.area:not(.active)')].every(n=>!n.hasAttribute('tabindex')));
 run("selectArea('Hokkaido')");assert.ok(document.querySelector('.salary-median').textContent.includes('— / —'));
});

test('small-area labels, hit circles and quick chips open their own prefecture',async()=>{
 const {document,run}=await app();
 assert.equal(document.querySelector('#zoom-percent').textContent,'100%');
 assert.equal(document.querySelectorAll('#quick-areas button').length,11);
 for(const kind of ['label','hit','chip']){
  run("closeDetails()");
  if(kind==='label')run("document.querySelector('.map-label[data-area=Tokyo]').parentNode.dispatchEvent(new window.Event('click',{bubbles:true}))");
  if(kind==='hit')run("document.querySelector('.area-hit[data-area=Tokyo]').dispatchEvent(new window.Event('click',{bubbles:true}))");
  if(kind==='chip')run("document.querySelector('#quick-areas button').click()");
  assert.equal(document.querySelector('#detail-title').textContent,'Tokyo');
 }
 assert.equal(document.querySelectorAll('.label-link').length,0);
});

test('narrow desktop auto-collapses filters only when needed and restores on close',async()=>{
 const {document,run}=await app(1024,768);
 run("selectArea('Tokyo')");assert.equal(document.body.classList.contains('filters-collapsed'),true);
 run("closeDetails()");assert.equal(document.body.classList.contains('filters-collapsed'),false);
 run("hideFilters();selectArea('Osaka');closeDetails()");assert.equal(document.body.classList.contains('filters-collapsed'),true);
});

test('main-map semantic wards have independent counts, delayed horizontal labels and correct details',async()=>{
 const {document,run}=await app();
 assert.equal(document.querySelectorAll('.ward-area').length,164);
 assert.equal(document.querySelector('.semantic-wards [data-city=Tokyo]').getAttribute('opacity'),'0');
 run("globalThis.prefProjection=mapFrame.projection;globalThis.tokyoCenter=prefProjection([139.76,35.68]);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-tokyoCenter[0]*25,450-tokyoCenter[1]*25).scale(25))");
 assert.equal(document.querySelector('.semantic-wards [data-city=Tokyo]').getAttribute('opacity'),'1');
 assert.ok([...document.querySelectorAll('.map-label')].some(n=>n.textContent.includes('Minato')));
 assert.ok([...document.querySelectorAll('.map-label')].every(n=>!n.hasAttribute('transform')));
 const ward=document.querySelector('.semantic-wards [data-city=Tokyo] .ward-area[tabindex="0"]');assert.ok(ward);
 run("document.querySelector('.semantic-wards [data-city=Tokyo] .ward-area[tabindex=\"0\"]').dispatchEvent(new window.Event('click',{bubbles:true}))");
 assert.equal(run('selection.view'),'ward');assert.equal(run('selection.city'),'Tokyo');
 assert.equal(Number(document.querySelector('.area-total strong').textContent),run("areaRows(filtered,selection,filters.location,geography,names).length"));
 run("closeDetails();d3.select('#map').call(zoom.transform,d3.zoomIdentity)");assert.equal(document.querySelector('.semantic-wards [data-city=Tokyo]').getAttribute('opacity'),'0');assert.equal(document.querySelector('#zoom-percent').textContent,'100%');
});

test('central Tokyo at 4000% renders Minato, Chiyoda and Chuo in dark theme at 1024x768',async()=>{
 const {document,run}=await app(1024,768);
 // Shipped Tokyo Chuo has 31; add 19 fixture rows to reproduce the reported 50.
 run("postings.push(...Array.from({length:19},(_,i)=>({key:'chuo-fixture-'+i,prefecture:'Tokyo',location_assumed_city:'Tokyo',location_assumed_ward:'Chuo'})));theme='dark';applyTheme();update();globalThis.projection=mapFrame.projection;globalThis.center=projection([139.76,35.68]);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(512-center[0]*40,384-center[1]*40).scale(40))");
 for(const [name,count] of [['Minato',69],['Chiyoda',68],['Chuo',50],['Shinjuku',14],['Shibuya',13]]){
  const text=document.querySelector(`.map-label[data-area="${name}"]`);assert.ok(text,`${name} has a label element`);assert.ok(text.textContent.endsWith(String(count)),text.textContent);
  assert.equal(text.parentNode.querySelector('rect').getAttribute('height'),'44');
 }
});

test('8000% permits every Tokyo and Osaka ward label with a posting when panned into view',async()=>{
 for(const [width,height,language] of [[1024,768,'en'],[704,702,'ja']]){
 const {document,run}=await app(width,height);
 // Populate all 47 wards, including those absent from the shipped postings.
 run(`lang='${language}';t=translator(lang);postings=['Tokyo','Osaka'].flatMap(city=>names[city].map(n=>({key:city+n.en,prefecture:city,location_assumed_city:city,location_assumed_ward:n.en})));update();globalThis.projection=mapFrame.projection`);
 assert.equal(run('zoom.scaleExtent()[1]'),80);
 for(const city of ['Tokyo','Osaka'])for(const name of run(`names.${city}.map(n=>n.en)`)){
  run(`globalThis.feature=topojson.feature(topologies.${city},topologies.${city}.objects.areas).features.find(f=>f.properties.en===${JSON.stringify(name)});globalThis.polys=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;globalThis.primary=polys.map(coordinates=>({type:'Polygon',coordinates})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0];globalThis.center=d3.geoPath(projection).centroid(primary);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(${width/2}-center[0]*80,${height/2}-center[1]*80).scale(80))`);
  assert.ok(document.querySelector(`.map-label[data-area="${name}"]`),`${city} ${name} visible at maximum zoom (${width}, ${language}); labels: ${[...document.querySelectorAll('.map-label')].map(n=>n.textContent).join(', ')}`);
 }
 assert.equal(document.querySelector('#zoom-percent').textContent,'8000%');
 }
});

test('rendering measures SVG text separately from the label button',async()=>{
 const {document,run}=await app();
 run("globalThis.measurements=0;window.Element.prototype.getBBox=function(){if(this.tagName!=='TEXT'&&this.tagName!=='text')throw Error('Only text may be measured');measurements++;return {x:-27,y:-8,width:54,height:16}};renderMap()");
 assert.ok(run('measurements')>0);
 for(const rect of document.querySelectorAll('.label-button rect')){
  assert.equal(rect.getAttribute('width'),'66');assert.equal(rect.getAttribute('height'),'44');
 }
 assert.equal(document.querySelectorAll('.labels [visibility=hidden]').length,0);
});

test('mobile header menu exposes About/upload, inset is outside the main clip at every zoom',async()=>{
 const {document,run}=await app(375,746);
 run("document.querySelector('#menu-toggle').click()");assert.equal(document.body.classList.contains('menu-open'),true);assert.equal(document.querySelector('#menu-toggle').getAttribute('aria-expanded'),'true');
 run("document.querySelector('#about-open').click()");assert.equal(document.querySelector('#about-dialog').open,true);assert.equal(document.body.classList.contains('menu-open'),false);
 run("document.querySelector('#about-dialog').close();document.querySelector('#upload-open').click()");assert.equal(document.querySelector('#upload-dialog').open,true);
 const insetY=Number(document.querySelector('.inset-box').getAttribute('y')),clipHeight=Number(document.querySelector('#main-clip rect').getAttribute('height'));assert.ok(insetY>clipHeight);
 assert.equal(document.querySelector('.map-inset').hasAttribute('transform'),false);
 run("document.querySelector('#upload-dialog').close();zoomToData()");assert.ok(run('zoomState.k')>=1&&run('zoomState.k')<=4);
 assert.equal(Number(document.querySelector('.inset-box').getAttribute('y')),insetY);
 run("document.querySelector('#zoom-reset').click()");assert.equal(document.querySelector('#zoom-percent').textContent,'100%');
 run("view='region';update();selectArea('Kyushu-Okinawa')");assert.ok(document.querySelector('#detail-content').textContent.includes('Okinawa 1'));
});

test('legend toggles, localized icon tooltips and country land clear overlay shelf',async()=>{
 for(const [width,height] of [[375,756],[704,702],[960,702],[1280,834],[1600,900]]){
  const {document,run}=await app(width,height);
  for(const view of ['prefecture','region','metro_area']){
   run("view='"+view+"';update()");
   assert.equal(document.querySelector('#zoom-percent').textContent,'100%');
   const bounds=run("d3.geoPath(d3.geoMercator().fitExtent(countryLayout("+width+","+height+",{mobile:isMobile()}).viewport,{type:'FeatureCollection',features:mapFeatures().map(mainLand).filter(f=>f.geometry.coordinates.length)})).bounds({type:'FeatureCollection',features:mapFeatures().map(mainLand).filter(f=>f.geometry.coordinates.length)})");
   const insetY=Number(document.querySelector('.inset-box').getAttribute('y'));
   assert.ok(bounds[1][1]<=insetY-11,'all country land, including Kyushu, clears Okinawa');
   assert.ok(bounds[1][0]<=width-(width<=760?68:60)+.01,'land clears zoom rail');
   assert.ok(insetY+Number(document.querySelector('.inset-box').getAttribute('height'))<=height-12);
  }
  run("document.querySelector('#legend-toggle').click()");
  assert.equal(document.querySelector('#legend-toggle').getAttribute('aria-expanded'),'true');
  run("document.querySelector('#legend-info').click()");
  assert.equal(document.querySelector('#legend-explanation').hidden,false);
  run("document.querySelector('#legend-info').click()");
  assert.equal(document.querySelector('#legend-explanation').hidden,true);
  for(const button of document.querySelectorAll('.map-zoom button')){
   assert.ok(button.title);assert.equal(button.title,button.getAttribute('aria-label'));
  }
  run("lang='ja';t=translator(lang);staticText();update()");
  assert.equal(document.querySelector('#zoom-data').title,run("t('zoomData')"));
  assert.ok(document.querySelector('#zoom-data svg'),'translation retains icon');
 }
});

test('occupation upload hides direct duty and duty details, keeps subject across languages and refresh',async()=>{
 for(const width of [1280,375]){
  const {document,context,run}=await app(width,800);
  assert.ok(document.querySelector('#direct-duty'));assert.ok(document.querySelector('#subject-label').placeholder.includes('Power BI'));
  run("document.querySelector('#subject-type [data-type=occupation]').click();document.querySelector('#subject-label').value='Software engineer'");
  assert.ok(document.querySelector('#subject-label').placeholder.includes('Software engineer'));
  context.files=[{text:async()=> 'key,prefecture,focus_direct_duty\nx,Tokyo,No'},{text:async()=> 'posting_key,kind,skill'}];
  assert.equal(await run('importFiles(files)'),true);assert.equal(document.querySelector('#direct-duty'),null);
  for(const language of ['en','ja'])for(const theme of ['light','dark']){
   run(`lang='${language}';theme='${theme}';staticText();update();selectArea('Tokyo')`);
   assert.equal(document.querySelector('#direct-duty'),null);
   assert.ok(![...document.querySelectorAll('.detail-section h3')].some(h=>h.textContent===run("t('focus_duty')")));
   assert.ok(document.title.includes('Software engineer'));assert.ok(document.querySelector('#dataset-title').textContent.includes('Software engineer'));
   assert.ok(!document.querySelector('#about-content').textContent.includes('Power BI'));
  }
  await run('importFiles(localFiles)');assert.equal(run('subject().type'),'occupation');
  await run('original()');assert.ok(document.querySelector('#direct-duty'));assert.equal(run('subject().type'),'keyword');
 }
});

test('top three loaded sites and five-site popover stay independent of filters and close accessibly',async()=>{
 const {document,context,run}=await app(375,800);
 assert.equal(document.querySelector('#sources-more'),null);
 context.files=[{text:async()=>fs.readFileSync(root+'web/tests/fixtures/five-sites.csv','utf8')},{text:async()=> 'posting_key,kind,skill'}];
 assert.equal(await run('importFiles(files)'),true);
 const line=document.querySelector('#dataset-source');
 assert.deepEqual([...line.children].slice(1,4).map(n=>n.textContent.trim()),['· CareerCross','· LinkedIn','· Daijob Specialists']);
 const button=document.querySelector('#sources-more');assert.equal(button.textContent,'+2 more');assert.equal(button.getAttribute('aria-controls'),'source-popover');
 button.click();assert.equal(document.querySelector('#source-popover').hidden,false);assert.equal(document.activeElement.id,'source-popover');
 const items=[...document.querySelectorAll('.source-list [role=listitem]')];assert.equal(items.length,5);assert.ok(items[0].textContent.includes('5 · 33.3%'));
 run("filters.direct=true;update()");assert.equal(document.querySelector('#count').textContent,'1 of 15 postings');assert.equal(items[0].textContent,'CareerCross5 · 33.3%');
 run("globalThis.escape=new window.Event('keydown',{bubbles:true});escape.key='Escape';document.dispatchEvent(escape)");
 assert.equal(document.querySelector('#source-popover').hidden,true);assert.equal(document.activeElement.id,'sources-more');assert.equal(button.getAttribute('aria-expanded'),'false');
 button.click();document.querySelector('#app-name').click();assert.equal(document.querySelector('#source-popover').hidden,true);
 run("lang='ja';staticText()");assert.equal(document.querySelector('#sources-more').textContent,'ほか2件');document.querySelector('#sources-more').click();assert.ok(document.querySelector('#source-heading').textContent.includes('読み込んだ表'));
});

test('split city perimeters stay above ward fills, below labels and retain their approved 2.2px dashed style in both themes',async()=>{
 const {document,run}=await app();
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/\.prefecture-border,\.metro-prefecture-context path\{stroke:var\(--prefecture-border\);stroke-width:1.4;stroke-opacity:\.85;/);
 assert.match(css,/\.city-boundary,\.merged-city\{stroke:var\(--city-border\);stroke-width:2.2;stroke-opacity:\.9;stroke-dasharray:8 6;/);
 assert.match(css,/\.municipal-border\{[^}]*stroke-dasharray:1 3;stroke-linecap:round;/);
 for(const theme of ['light','dark'])for(const view of ['prefecture','region','metro_area']){
  run(`theme='${theme}';applyTheme();view='${view}';update()`);
  assert.equal(document.documentElement.dataset.theme,theme);
  const layer=document.querySelector('.city-boundaries'),world=layer.parentNode;
  assert.equal(world.lastElementChild,document.querySelector('.shared-borders'));
  assert.equal(layer.previousElementSibling,document.querySelector('.semantic-wards'));
  assert.ok([...world.children].indexOf(layer)>[...world.children].indexOf(document.querySelector('.semantic-wards')));
  const svgLayers=[...document.querySelector('#map').children];
  assert.ok(svgLayers.indexOf(world.parentNode)<svgLayers.indexOf(document.querySelector('.labels')));
  assert.equal(layer.getAttribute('pointer-events'),'none');assert.equal(layer.getAttribute('aria-hidden'),'true');
  for(const zoom of [config.WARD_SPLIT_ZOOM-.001,config.WARD_SPLIT_ZOOM,40,80,config.WARD_SPLIT_ZOOM-.001]){
   run(`d3.select('#map').call(zoom.transform,d3.zoomIdentity.scale(${zoom}))`);
   assert.equal(document.querySelectorAll('.city-boundary').length,view==='region'?0:16);
   if(view==='region')continue;
   for(const city of ['Tokyo','Osaka']){
    const boundary=document.querySelector(`[data-city-boundary=${city}]`);
    assert.equal(boundary.getAttribute('display'),zoom<config.WARD_SPLIT_ZOOM?'none':null);
    assert.equal(boundary.getAttribute('d'),document.querySelector(`[data-city-outline=${city}] path`).getAttribute('d'));
    assert.ok(boundary.getAttribute('d').length>0);
    assert.equal(boundary.hasAttribute('stroke-width'),false);
    assert.equal(boundary.hasAttribute('stroke-dasharray'),false);
    assert.equal(boundary.getAttribute('vector-effect'),'non-scaling-stroke');
    assert.equal(boundary.getAttribute('fill'),'none');assert.equal(boundary.getAttribute('pointer-events'),'none');
    assert.equal(boundary.hasAttribute('tabindex'),false);assert.equal(boundary.__on,undefined);
   }
  }
 }
});

test('city outlines yield to wards at 2500%; zero wards keep dim, non-clickable names',async()=>{
 const {document,run}=await app();
 run("globalThis.projection=mapFrame.projection;globalThis.center=projection([139.76,35.68]);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-center[0]*24.999,450-center[1]*24.999).scale(24.999))");
 assert.equal(document.querySelector('.semantic-wards [data-city=Tokyo]').getAttribute('opacity'),'0');assert.equal(document.querySelector('[data-city-outline=Tokyo]').getAttribute('opacity'),'1');
 assert.equal(document.querySelectorAll('[data-city=Tokyo] .ward-area[tabindex="0"]').length,0);assert.equal(document.querySelector('.map-label[data-area=Minato]'),null);
 run("d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-center[0]*25,450-center[1]*25).scale(25))");
 assert.equal(document.querySelector('.semantic-wards [data-city=Tokyo]').getAttribute('opacity'),'1');assert.equal(document.querySelector('[data-city-outline=Tokyo]').getAttribute('opacity'),'0');
 run("closeDetails();view='prefecture';update()");
 run("postings=[{key:'one',prefecture:'Tokyo',location_assumed_city:'Tokyo',location_assumed_ward:'Minato'}];update();globalThis.feature=topojson.feature(topologies.Tokyo,topologies.Tokyo.objects.areas).features.find(f=>f.properties.en==='Adachi');globalThis.center=d3.geoPath(projection).centroid(feature);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-center[0]*80,450-center[1]*80).scale(80))");
 const empty=document.querySelector('.map-label[data-area=Adachi]');assert.ok(empty);assert.equal(empty.textContent,'Adachi');assert.equal(empty.parentNode.getAttribute('opacity'),'0.5');assert.equal(empty.parentNode.getAttribute('pointer-events'),'none');
 const shape=[...document.querySelectorAll('.ward-area')].find(n=>n.__data__.properties.en==='Adachi');assert.equal(shape.hasAttribute('tabindex'),false);assert.equal(shape.getAttribute('pointer-events'),'auto');assert.equal(shape.getAttribute('role'),'img');
 assert.equal(document.querySelector('.prefecture-context'),null);assert.equal(run('selection'),null);
 run("startDrill('Tokyo')");assert.equal(document.querySelectorAll('.area').length,23);assert.equal(document.querySelector('#drill-toolbar').hidden,false);
});


test('map, Okinawa and legend focus indicators follow Tab and pointer input after a title click',async()=>{
 const {document,run}=await app();
 const input=()=>document.documentElement.getAttribute('data-focus-input');
 const key=()=>run("{const e=new window.Event('keydown',{bubbles:true});e.key='Tab';document.dispatchEvent(e)}");
 const pointer=target=>target.dispatchEvent(new document.defaultView.Event('pointerdown',{bubbles:true}));
 const map=document.querySelector('#map'),inset=document.querySelector('.map-inset [tabindex="0"]'),legend=document.querySelector('#legend-toggle');
 assert.ok(inset);assert.equal(map.getAttribute('tabindex'),'0');
 for(const target of [map,inset,legend]){
  key();target.focus();assert.equal(input(),'keyboard');assert.equal(document.activeElement,target);
  pointer(document.querySelector('#app-name'));pointer(target);target.focus();assert.equal(input(),'pointer');
  // Include a drag and a touch press: neither should restore the keyboard indicator.
  target.dispatchEvent(new document.defaultView.Event('pointermove',{bubbles:true}));assert.equal(input(),'pointer');
  key();target.focus();assert.equal(input(),'keyboard');
  run("{const e=new window.Event('pointerdown',{bubbles:true});e.pointerType='touch';document.querySelector('#map').dispatchEvent(e)}");assert.equal(input(),'pointer');
 }
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.ok(css.includes(':is(#map,#map [tabindex],.legend button):focus{outline:none}'));
 assert.ok(css.includes('[data-focus-input="keyboard"] :is(#map,#map [tabindex],.legend button):focus{outline:2px solid var(--blue);outline-offset:-2px}'));
});

test('non-scale filter rendering uses translated labels on language changes',async()=>{
 const {document,run}=await app();
 for(const language of ['en','ja']){
  run("lang='"+language+"';staticText();buildFilters()");
  for(const key of ['role_family','industry','data_domain_clean','employment_type_jp','employment_source','company_origin']){
   const values=run("filterOptions(postings,'"+key+"',[],cat,lang)");
   const expected=[...values].filter(v=>v.toLowerCase()!=='not stated').sort((a,b)=>run('cat('+JSON.stringify(a)+')').toLowerCase().localeCompare(run('cat('+JSON.stringify(b)+')').toLowerCase(),language));
   if(values.some(v=>v.toLowerCase()==='not stated'))expected.push(values.find(v=>v.toLowerCase()==='not stated'));
   assert.deepEqual([...values],expected,key+' '+language);
   const inputs=[...document.querySelectorAll('input')].filter(n=>n.id.startsWith('f-'+key+'-'));
   assert.equal(inputs.length,expected.length);
   assert.deepEqual(inputs.map(n=>n.parentNode.querySelector('span').textContent),expected.map(v=>run('cat('+JSON.stringify(v)+')')));
  }
 }
});


test('Part L: complete land-only city outlines own shared prefecture arcs, with coast-free meshes and restored hidden borders',async()=>{
 const {document,run}=await app();
 await run('Promise.all([ensureRings(),ensureSubprefectures(),ensureLakes()])');
 for(const view of ['prefecture','metro_area']){
  run("view='"+view+"';renderMap()");
  for(const city of ['Tokyo','Yokohama','Kawasaki','Sakai','Kyoto']){
   frameGhost(run,city,40);
   const result=run(`(()=>{
    const t=borderTopology(),source=t.objects.cities.geometries.find(g=>g.properties.en==='${city}'),wardCodes=names.cities.find(c=>c.code===source.id).ward_codes;
    const absorbed=t.objects.displaySlivers.geometries.filter(g=>{const owner=mapFrame.displaySliverOwners.get(g.id);return owner===source.id||wardCodes.includes(owner)});
    const city=absorbed.length?topojson.mergeArcs(t,[source,...absorbed]):source;
    const edges=lines=>new Set(lines.flatMap(r=>r.slice(1).map((p,i)=>[JSON.stringify(r[i]),JSON.stringify(p)].sort().join('|'))));
    const coast=edges(topojson.mesh(t,t.objects.areas,(a,b)=>a===b).coordinates);
    const pref=edges(topojson.mesh(t,t.objects.areas,(a,b)=>a!==b).coordinates);
    const expected=edges(topojson.feature(t,city).geometry.coordinates.flat());
    const land=[...expected].filter(e=>!coast.has(e));
    const actual=edges(document.querySelector('[data-city-boundary="${city}"]').__data__.coordinates);
    const lines=edges([...document.querySelectorAll('.prefecture-border,.metro-prefecture-context path')].flatMap(n=>n.__data__.coordinates));
    const dots=edges(document.querySelector('.municipal-border').__data__.coordinates);
    const allCity=edges([...document.querySelectorAll('[data-city-boundary]')].filter(n=>visibleCities.has(coreCode(n.getAttribute('data-city-boundary')))).flatMap(n=>n.__data__.coordinates));
    const all=[...actual,...lines,...dots];
    // Every Tokyo Bay shoreline edge midpoint must be absent from all meshes.
    const bay=topojson.mesh(t,t.objects.areas,(a,b)=>a===b).coordinates.flatMap(r=>r.slice(1).map((p,i)=>({p:[(r[i][0]+p[0])/2,(r[i][1]+p[1])/2],edge:[JSON.stringify(r[i]),JSON.stringify(p)].sort().join('|')}))).filter(({p})=>p[0]>139.6&&p[0]<140.1&&p[1]>35.3&&p[1]<35.75);
    return {land:land.length,missing:land.filter(e=>!actual.has(e)).length,extra:[...actual].filter(e=>!expected.has(e)).length,shared:land.filter(e=>pref.has(e)).length,overlap:land.filter(e=>lines.has(e)||dots.has(e)).length,shore:all.filter(e=>coast.has(e)).length,dottedPriority:[...dots].filter(e=>pref.has(e)||allCity.has(e)).length,bay:bay.length,bayPaint:bay.filter(({edge})=>all.includes(edge)).length};
   })()`);
   assert.ok(result.land>0,city);assert.equal(result.missing,0,city);assert.equal(result.extra,0,city);
   if(city!=='Sakai')assert.ok(result.shared>0,city+' touches another prefecture');
   for(const key of ['overlap','shore','dottedPriority','bayPaint'])assert.equal(result[key],0,city+'/'+view+'/'+key);
   assert.ok(result.bay>100,'sample Tokyo Bay piers and coast');
  }
  run("d3.select('#map').call(zoom.transform,d3.zoomIdentity)");
  if(view==='prefecture')assert.ok(run(`(()=>{
   const t=topologies.prefectures,edges=lines=>new Set(lines.flatMap(r=>r.slice(1).map((p,i)=>[JSON.stringify(r[i]),JSON.stringify(p)].sort().join('|'))));
   const expected=edges(topojson.mesh(t,t.objects.areas,(a,b)=>a!==b).coordinates),actual=edges(document.querySelector('.prefecture-border').__data__.coordinates);
   return expected.size===actual.size&&[...expected].every(e=>actual.has(e));
  })()`),'hidden cities restore every land prefecture arc');
 }
 run("view='prefecture';startDrill('Tokyo')");
 assert.ok(document.querySelector('.city-boundary').__data__.coordinates.length);
 assert.equal(document.querySelectorAll('.prefecture-border').length,0,'drill city owns its complete outline');
 run("selectWholeArea({view:'city',name:'Tokyo',code:'13100'});stopCamera();drawLabels()");
 assert.equal(document.querySelector('.map-world').lastElementChild,document.querySelector('.selection-outline'),'selection stays above bright dashes');
});

test('Part L: title flights keep map centres bounded and scale monotonic, skip intermediate work, and preserve navigation styles',async()=>{
 const {document,run,context}=await app();
 await run('Promise.all([ensureRings(),ensureSubprefectures(),ensureLakes()])');
 run('if(geometryRenderPending)flushGeometryRender()');
 let time=0,next,frames=[],target,from,rawFit,finished=false;
 context.fitData=(...args)=>(rawFit=mapLayout.fitData(...args));
 context.animateCamera=(a,b,apply,options)=>{
  from=a;target=b;run('flightDraws=0');
  return mapLayout.animateCamera(a,b,v=>{apply(v);frames.push({k:run('zoomState.k'),x:run('zoomState.x'),y:run('zoomState.y'),draws:run('flightDraws')})},{...options,now:()=>time,schedule:f=>(next=f,1),cancel:()=>{next=null},onEnd:()=>{finished=true;options.onEnd()}});
 };
 for(const area of [{view:'city',name:'Osaka',code:'27100'},{view:'prefecture',name:'Osaka',code:'27'}]){
  run("closeDetails();view='prefecture';renderMap()");
  frameGhost(run,'Osaka',40);
  run("{selectArea('Chuo','Osaka','ward','27128');const ward=layerFeatures(topologies.Osaka,'areas').find(f=>f.properties.code==='27128'),p=d3.geoPath(mapFrame.projection).centroid(ward);d3.select('#map').call(zoom.transform,d3.zoomIdentity.translate(640-40*p[0],450-40*p[1]).scale(40))}");
  run("globalThis.flightDraws=0;globalThis.flightLabels=drawLabels;drawLabels=()=>{flightDraws++;flightLabels()}");
  frames=[];finished=false;time=0;
  if(area.view==='city')document.querySelector('#detail-parent-city button').click();else document.querySelector('#detail-subtitle button').click();
  assert.equal(run('cameraFlying'),true);
  const centre=v=>[(640-v.x)/v.k,(450-v.y)/v.k],c0=centre(from),c1=centre(target);
  // The final constrained target must also equal the geographic fit in Osaka.
  for(const key of ['k','x','y'])assert.equal(target[key],rawFit[key]);
  // Inspect the frames of the actual zoom.transform pipeline, including constraints.
  for(time=16;time<=1008&&!finished;time+=16){const tick=next;next=null;tick()}
  assert.ok(finished);assert.ok(frames.length>=21&&frames.length<=57);
  let previous=from.k;
  for(const v of frames){
   const c=centre(v);for(const i of [0,1])assert.ok(c[i]>=Math.min(c0[i],c1[i])-1e-8&&c[i]<=Math.max(c0[i],c1[i])+1e-8);
   assert.ok(target.k>=from.k?v.k>=previous-1e-8:v.k<=previous+1e-8);previous=v.k;assert.equal(v.draws,0,'no intermediate label, split or lazy-load work');
  }
  for(const key of ['k','x','y'])assert.equal(frames.at(-1)[key],target[key]);
  assert.equal(run('cameraFlying'),false);assert.equal(run('flightDraws'),1);
  assert.ok(document.querySelector('.selection-outline').getAttribute('d'));
  run('drawLabels=flightLabels;closeDetails()');
 }
 // Reduced motion applies the target immediately without starting a timer.
 const media=context.matchMedia;context.matchMedia=q=>q.includes('prefers-reduced-motion')?{matches:true}:media(q);
 run("selectWholeArea({view:'prefecture',name:'Osaka',code:'27'})");assert.equal(run('cameraFlying'),false);context.matchMedia=media;
 for(const view of ['prefecture','metro_area'])for(const language of ['en','ja']){
  run("view='"+view+"';lang='"+language+"';renderMap();selectArea('"+(view==='prefecture'?'Kanagawa':'Greater Tokyo')+"',null,'"+view+"')");
  const buttons=[...document.querySelectorAll('.explore-wards button')];assert.ok(buttons.length>=2);
  if(language==='en'){assert.ok(buttons.some(b=>b.textContent.includes("Yokohama’s wards")));if(view==='metro_area')assert.ok(buttons.some(b=>b.textContent.includes("Tokyo City’s wards")))}
 }
 const css=fs.readFileSync(root+'web/assets/style.css','utf8');
 assert.match(css,/\.explore-wards\{display:flex;flex-direction:column;gap:8px;margin-top:12px/);
 assert.match(css,/#detail-parent-city \.place-link,#detail-subtitle \.place-link\{text-decoration-style:dotted;text-underline-offset:3px/);
 assert.match(css,/#detail-subtitle \.place-link\{color:var\(--muted\)/);
 assert.match(css,/#detail-subtitle \.place-link:hover,#detail-subtitle \.place-link:focus-visible\{color:var\(--blue\)/);
 for(const colour of ['#76838f','#4f5e6d','#d4dee8','#34495e','#c3ced9','#56677a'])assert.ok(css.includes(colour));
 run('closeDetails()');
});
