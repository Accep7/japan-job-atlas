import {PALETTES,darkRamp,labelInk,labelAnchor,insideRings,lightenFill,dataBounds,fitData,areaTarget,placeLabels,semanticOpacity,cityStageZoom,areaNameVisibility,countryLayout,ghostInk,prefectureBaseline,ghostGlyphLayout,panConstraint,panBorder,adaptivePanBorder,rubberBand,springBack,visibleBox,animateCamera} from './map-layout.js';
import {APP_NAME,DEFAULT_SUBJECT,WARD_SPLIT_ZOOM,SPLIT_FLOOR_ZOOM,SPLIT_RINGS,GHOST_LAYOUT,areaPreset,cityPreset,PAN_BORDER,ADAPTIVE_PAN_LIMIT} from './config.js';
import {translator,translateCategory} from './i18n.js';
import {locate,filterPostings,groupCounts,visibleAreaCounts,areaRows,frequencies,skillStats,thresholdSkills,median,validateUpload,sourceStats,fold,createGeography,cityNotStated,FILTER_FIELDS,filterOptions,quickAreaNames,displayCityName,cityHasPrefectureName,fillSplitThresholds,displaySliverOwners,placeTitle,postingMeta,locationByCode,municipalityName,wardNotStatedCounts,unknown} from './logic.js';

const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const el=(tag,attrs={},children=[])=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v!=null)n.setAttribute(k,v)}for(const c of children)n.append(typeof c==='string'?document.createTextNode(c):c);return n};
const safeLink=url=>{try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}};
const storage={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const storedLang=storage.get('atlas-language');
let lang=['en','ja'].includes(storedLang)?storedLang:(navigator.language.startsWith('ja')?'ja':'en');
let theme=storage.get('atlas-theme')||'system';
if(!['system','light','dark'].includes(theme))theme='system';
let t=translator(lang),cat=v=>{if(lang==='ja'&&names){const n=[...names.prefectures,...names.regions,...names.metros].find(n=>n.en===v);if(n)return n.ja}return translateCategory(v,lang)},names,schema,meta,postings=[],skills=[],filtered=[],geography,topologies,manifest;
const cityLoads=new Map();
let panBorderSketch=[],ringLoad,visibleMunicipalities=new Set(),visibleCities=new Set(),splitMetros=new Set(),separateIslands=new Set();
let subprefectureLoad,lakeLoad,subprefecturesVisible=false,fitSelection=()=>{},stopCamera=()=>{},cameraApplying=false,cameraFlying=false;
let geometryRenderTimer,geometryRenderPending=false,lastMapMotion=0,mapGestureActive=false;
function flushGeometryRender(){
 clearTimeout(geometryRenderTimer);geometryRenderPending=false;
 if(!mapFrame)return;
 mapFrame.labelAnchors=new Map();mapFrame.ghostAreas={};mapFrame.ghostLayouts=new Map();mapFrame.ghostBaselines={};renderMap();
}
function geometryReady(immediate){
 geometryRenderPending=true;if(immediate&&!cameraFlying){flushGeometryRender();return}
 clearTimeout(geometryRenderTimer);
 const later=delay=>{geometryRenderTimer=setTimeout(finish,delay);geometryRenderTimer.unref?.()};
 const finish=()=>{const remaining=400-(Date.now()-lastMapMotion);if(cameraFlying||mapGestureActive||remaining>0){later(Math.max(50,remaining));return}flushGeometryRender()};
 later(400);
}
const decodedLayers=new WeakMap();
function layerFeatures(topo,object){let layers=decodedLayers.get(topo);if(!layers){layers=new Map();decodedLayers.set(topo,layers)}if(!layers.has(object))layers.set(object,topojson.feature(topo,topo.objects[object]).features);return layers.get(object)}
let view='prefecture',drill=null,selection=null,zoomState=d3.zoomIdentity,zoom,drawLabels,zoomToData,autoCollapsed=false,localFiles=null,threshold={mode:'top',value:10};
const defaultFilters=()=>({direct:false,worst:true,location:'assumed',categories:{}});
let filters=defaultFilters();
const isMobile=()=>matchMedia('(max-width:760px)').matches;
const storedHeader=storage.get('atlas-header-expanded');
let headerExpanded=['true','false'].includes(storedHeader)?storedHeader==='true':!matchMedia('(max-width:600px)').matches;
function syncHeader(){
 const button=$('#header-toggle'),label=t(headerExpanded?'collapseHeader':'expandHeader');
 const card=$('.map-card');card.classList.toggle('header-collapsed',!headerExpanded);if(card.classList.contains('no-anim'))setTimeout(()=>card.classList.remove('no-anim'),60);
 button.setAttribute('aria-expanded',String(headerExpanded));button.setAttribute('aria-label',label);button.title=label;
 for(const id of ['header-eyebrow','header-content']){const content=$('#'+id);content.inert=!headerExpanded;content.setAttribute('aria-hidden',String(!headerExpanded))}
 $('#header-view').hidden=headerExpanded;$('#header-view').textContent=t(view);
 $('#dataset-title').title=$('#dataset-title').textContent;
}
function toggleHeader(){
 headerExpanded=!headerExpanded;
 if(!headerExpanded){closeSources();if($('#header-content').contains(document.activeElement))$('#header-toggle').focus({preventScroll:true})}
 storage.set('atlas-header-expanded',String(headerExpanded));syncHeader();queuePanBorder();
}
let returnFocus=null,ignoredRawColumns=0;
// Keep the geographic projection and camera scale through layout changes.
// Refitting a projection on resize changes both the centre and the real zoom.
let mapFrame=null,stopMapSpring=()=>{},preparePanBorder=()=>{},borderTimer;
function queuePanBorder(){if(!cameraFlying)drawLabels?.();clearTimeout(borderTimer);const refresh=()=>{if(cameraFlying){borderTimer=setTimeout(refresh,100);return}preparePanBorder();drawLabels?.()};borderTimer=setTimeout(refresh,220)}
function syncFilePickers(){for(const id of ['postings','skills']){const input=$('#'+id+'-file');$('#'+id+'-filename').textContent=input.files?.[0]?.name||t('noFileChosen')}}

const loadJSON=async url=>{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error(`${url}: HTTP ${r.status}`);return r.json()};
const ringMetadata=new WeakMap();
const ringMunicipalities=()=>{if(!topologies?.rings)return [];if(!ringMetadata.has(topologies.rings))ringMetadata.set(topologies.rings,layerFeatures(topologies.rings,'rings').map(f=>({...f.properties,bounds:d3.geoBounds(f)})));return ringMetadata.get(topologies.rings)};
const areaName=(name,city=null,code=null,whole=false)=>{if(code){const sub=geography.find(g=>g.subprefecture?.code===code)?.subprefecture;if(sub)return insightTitle(name,null,'subprefecture',code,whole).line1;const m=locationByCode(code,geography);if(m)return m.ward_code?(lang==='ja'?m.wards.find(w=>w.code===code).ja:m.ward):municipalityName(m,lang)}const pool=city?names[city]:[...names.prefectures,...names.regions,...names.metros,...(names.remainders||[])];const n=pool?.find(n=>n.en===name),label=n?(lang==='ja'?n.ja:n.en):name;return !city&&isShownAsRemainder({name,code,whole},view)?(lang==='ja'?label+'（その他）':'Rest of '+label):label};
// Visible names stay plain; hover, aria and details use insightTitle.
const mapName=(name,city=null,code=null)=>areaName(name,city,code,true);
// The 16-core resource catalogue has unique names; names here select assets,
// never municipality identity. Every geographic selection below carries a code.
const coreCode=city=>names.cities.find(c=>c.code===city||c.en===city)?.code;
const cityName=city=>displayCityName(city,lang,names);
function selectionCode(name,city,selectionView,code){
 if(code)return code;
 if(city)return names.wards.find(w=>w.parent_city===coreCode(city)&&w.en===name)?.code;
 if(selectionView==='city')return coreCode(name);
 if(selectionView==='prefecture')return names.prefectures.find(p=>p.en===name)?.code;
 return null;
}
function insightTitle(name,city=null,selectionView=view,code=null,whole=false){
 code=selectionCode(name,city,selectionView,code);
 const rest=names.remainders?.find(p=>p.en===name);
 return placeTitle({name,city,view:city?'ward':selectionView,code,remainder:!whole&&isShownAsRemainder({name,code},city?'ward':selectionView),prefecture:rest?.prefecture},lang,names,geography);
}
// Consume the same partition state that draws fills/outlines, never resource
// availability or a second set of zoom thresholds. Camera pans alone do not
// change ownership: a child remains separate when it is outside the viewport.
function isShownAsRemainder(area,areaView=view,state={municipalities:visibleMunicipalities,cities:visibleCities,subprefectures:subprefecturesVisible}){
 if(area.whole||!['prefecture','metro_area','subprefecture'].includes(areaView))return false;
 const metro=areaView==='metro_area'&&names.metros.find(m=>m.en===area.name);
 const rest=names.remainders?.find(r=>r.en===area.name);
 const pref=names.prefectures.find(p=>p.code===area.code||p.en===area.name);
 if(!metro&&!pref&&areaView!=='subprefecture')return false;
 if(areaView==='metro_area'&&!metro&&(rest?.metro_ids?.length||pref?.in_metro==='partial'))return true;
 if(areaView!=='subprefecture'&&pref?.code==='01'&&state.subprefectures&&view!=='region'&&!drill)return true;
 return geography.some(g=>{
  const code=g.municipality_code;if(!code||separateIslands.has(code))return false;
  const member=areaView==='subprefecture'?g.subprefecture?.code===area.code:metro?g.metro_area===metro.en:g.prefecture_code===pref.code;
  if(!member)return false;
  // The metro fill already removes Sapporo from Ishikari before city stages.
  return state.municipalities.has(code)||state.cities.has(code)||state.cities.wards?.has(code)||areaView==='subprefecture'&&view==='metro_area'&&g.metro_area==='Sapporo';
 });
}
const lakeFeatures=()=>topologies?.lakes?layerFeatures(topologies.lakes,'lakes'):[];
const isLake=point=>lakeFeatures().some(f=>d3.geoContains(f,point));
const subject=()=>meta?.subject||DEFAULT_SUBJECT;
const subjectLabel=()=>subject().label?.[lang]||subject().label?.en||DEFAULT_SUBJECT.label[lang];
function uploadSubject(){const type=$('#subject-type [aria-pressed=true]')?.dataset.type||'keyword',label=$('#subject-label').value.trim()||(type==='occupation'?t('occupationExample'):subjectLabel());return {type,label:{en:label,ja:label}}}
function syncSubjectForm(){
 const type=$('#subject-type [aria-pressed=true]')?.dataset.type||'keyword';
 $('#subject-label').placeholder=t('subjectExample',{example:type==='keyword'?(subject().type==='keyword'?subjectLabel():DEFAULT_SUBJECT.label[lang]):t('occupationExample')});
 $('#subject-type').setAttribute('aria-label',t('subjectQuestion'));
}
function closeSources(restore=false){const pop=$('#source-popover'),button=$('#sources-more');if(!pop)return;pop.hidden=true;button?.setAttribute('aria-expanded','false');if(restore)button?.focus()}
function renderSources(){
 const root=$('#dataset-source'),stats=sourceStats(postings);root.replaceChildren();
 root.append(el('span',{text:localFiles?t('uploadSource'):t('updated',{date:meta.date})}));
 for(const s of stats.slice(0,3))root.append(el('span',{text:` · ${s.name}`}));
 if(stats.length<=3)return;
 const button=el('button',{id:'sources-more',type:'button',text:t('sourcesMore',{n:stats.length-3}),'aria-expanded':'false','aria-haspopup':'dialog','aria-controls':'source-popover'});
 const pop=el('span',{id:'source-popover',role:'dialog','aria-labelledby':'source-heading',tabindex:'-1'},[el('strong',{id:'source-heading',text:t('sourcesHelp')})]);pop.hidden=true;
 const list=el('span',{class:'source-list',role:'list'});for(const s of stats)list.append(el('span',{role:'listitem'},[el('span',{text:s.name}),el('span',{text:`${s.count} · ${s.share.toFixed(1)}%`})]));
 pop.append(list,el('button',{type:'button',text:t('close'),onclick:()=>closeSources(true)}));
 button.onclick=()=>{const open=pop.hidden;pop.hidden=!open;button.setAttribute('aria-expanded',String(open));if(open)pop.focus()};root.append(button,pop);
}
function applyTheme(){if(theme==='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=theme;const label=t('theme'+theme[0].toUpperCase()+theme.slice(1));$('#theme').title=label;$('#theme').setAttribute('aria-label',label);}

function staticText(){
 t=translator(lang,{subject:subjectLabel(),n:postings.length,skills:meta.canonical_skills});
 document.documentElement.lang=lang;document.title=`${APP_NAME} · ${subjectLabel()}`;$('#app-name').textContent=APP_NAME;
 all('[data-t]').forEach(n=>n.textContent=t(n.dataset.t));$('#language').textContent=lang==='en'?'日本語':'EN';$('#language').lang=lang==='en'?'ja':'en';$('#language').setAttribute('aria-label',lang==='en'?'日本語に切り替え':'Switch to English');
 for(const[id,key]of [['zoom-in','zoomIn'],['zoom-out','zoomOut'],['zoom-reset','zoomReset'],['zoom-data','zoomData'],['menu-toggle','menu'],['filters-open','filterOpen'],['filter-rail','filterOpen'],['filters-close','filterClose'],['details-close','detailClose'],['sheet-handle','resizeDetails'],['map','mapAria'],['views','viewAria']])$('#'+id).setAttribute('aria-label',t(key));
 all('.map-zoom button').forEach(n=>n.title=n.getAttribute('aria-label'));
 $('#legend-info').setAttribute('aria-label',lang==='ja'?'凡例の説明':'Legend explanation');$('#legend-info').title=$('#legend-info').getAttribute('aria-label');
 all('.dialog-close').forEach(n=>n.setAttribute('aria-label',t('close')));$('.skip').textContent=t('skip');applyTheme();
 $('.header-actions').setAttribute('aria-label',lang==='ja'?'アプリの操作':'Application controls');$('.map-stage').setAttribute('aria-label',t('mapAria'));$('#quick-areas').setAttribute('aria-label',lang==='ja'?'求人数の多い地域':'Top areas');$('.map-zoom').setAttribute('aria-label',lang==='ja'?'地図の拡大・縮小':'Map zoom');
 $('#dataset-title').textContent=localFiles?t('uploadTitle'):(meta.title?.[lang]||meta.title?.en||t('postings')).replaceAll('{subject}',subjectLabel());
 syncHeader();
 renderSources();syncSubjectForm();syncFilePickers();
 $('#upload-raw-note').textContent=ignoredRawColumns?t('rawIgnored',{n:ignoredRawColumns}):'';
 $('#views').replaceChildren(...['prefecture','region','metro_area'].map(v=>el('button',{text:t(v),'aria-pressed':String(view===v),onclick:()=>{view=v;drill=null;selection=null;closeDetails();staticText();update();}})));
 buildFilters();buildAbout();buildSchema();
}

function buildFilters(){
 const root=$('#filter-controls');root.replaceChildren();
 const section=()=>{const n=el('div',{class:'filter-section'});root.append(n);return n};
 const loc=section();loc.append(el('label',{for:'location-mode',text:t('location')}));
 const location=el('select',{id:'location-mode','aria-describedby':'location-help',onchange:e=>{filters.location=e.target.value;update()}});
 for(const v of ['assumed','stated']){const o=el('option',{value:v,text:t(v)});o.selected=filters.location===v;location.append(o)}loc.append(location,el('p',{id:'location-help',class:'muted',text:t('locationHelp')}));
 const check=(parent,id,label,checked,action,help)=>{const input=el('input',{id,type:'checkbox',onchange:e=>action(e.target.checked)});input.checked=checked;const text=el('span',{text:label});if(help)text.append(el('small',{text:help}));parent.append(el('label',{class:'check-label',for:id},[input,text]));};
 if(subject().type==='keyword')check(section(),'direct-duty',t('direct'),filters.direct,v=>{filters.direct=v;update()});
 check(section(),'include-worst',t('worst'),filters.worst,v=>{filters.worst=v;update()},t('worstHelp'));
 for(const key of FILTER_FIELDS){
  const selected=filters.categories[key]||[],opts=filterOptions(postings,key,selected,cat,lang);
  if(!opts.length){delete filters.categories[key];continue}
  const s=section(),details=el('details'),summary=el('summary',{text:t(key)+(selected.length?` (${selected.length})`:'')}),fs=el('fieldset',{class:'check-options'},[el('legend',{class:'sr-only',text:t(key)})]);
  for(const v of opts)check(fs,`f-${key}-${opts.indexOf(v)}`,cat(v),selected.some(s=>fold(s)===fold(v)),checked=>{const set=new Set((filters.categories[key]||[]).filter(s=>fold(s)!==fold(v)));if(checked)set.add(v);filters.categories[key]=[...set];summary.textContent=t(key)+(set.size?` (${set.size})`:'');update()});
  details.append(summary,fs);s.append(details);
 }
 const mobile=el('div',{class:'mobile-tools'});mobile.append(el('button',{text:t('mobileAbout'),onclick:()=>openDialog('about-dialog')}),el('button',{text:t('mobileUpload'),onclick:()=>openDialog('upload-dialog')}));root.append(mobile);
}

function update(){
 if(subject().type==='occupation')filters.direct=false;
 filtered=filterPostings(postings,filters,geography);
 $('#count').textContent=t('count',{n:filtered.length,total:postings.length});
 // Show location exclusions among rows that pass all other current filters.
 const candidates=filterPostings(postings,{...filters,location:'assumed'},geography);
 const excluded=candidates.filter(p=>!locate(p,'stated',geography)).length;
 $('#excluded').textContent=filters.location==='stated'?t('excluded',{n:excluded}):'';
 const active=Object.values(filters.categories).reduce((n,a)=>n+a.length,0)+Number(filters.direct)+Number(!filters.worst)+Number(filters.location==='stated');
 $('#active-filters').textContent=active;$('#active-filters').hidden=!active;$('#empty-state').hidden=filtered.length>0;
 renderMap();if(selection)renderDetails();
}

// Remove distant offshore islands from the main viewport; Okinawa is rendered separately.
function mainLand(f){
 const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
 const coords=polys.filter(poly=>poly[0].some(p=>p[1]>=30&&p[1]<=45.7&&p[0]>=128&&p[0]<=146));
 return {...f,geometry:{type:'MultiPolygon',coordinates:coords}};
}
function mapFeatures(){
 if(drill)return layerFeatures(topologies[drill],'areas');
 const topo=topologies.prefectures,gs=topo.objects.areas.geometries;
 if(view==='metro_area')return ['metros','remainders'].flatMap(k=>layerFeatures(topo,k));
 if(view==='prefecture')return layerFeatures(topo,'areas');
 const groups=d3.group(gs,g=>g.properties[view]);
 return [...groups].map(([name,geoms])=>({type:'Feature',properties:{en:name},geometry:topojson.merge(topo,geoms)}));
}
// Restore the common master's arc identities across the two compact subsets.
const partitionCache=new WeakMap();
function partitionTopology(base,rings){
 const key=rings||base;if(partitionCache.has(key)&&partitionCache.get(key).subSource===topologies.subprefectures)return partitionCache.get(key);
 const arcs=base.arcs.slice(),index=new Map(arcs.map((a,i)=>[JSON.stringify(a),i]));
 const ids=rings?.arcs.map(a=>{const k=JSON.stringify(a);if(!index.has(k)){index.set(k,arcs.length);arcs.push(a)}return index.get(k)});
 const remap=a=>Array.isArray(a)?a.map(remap):a<0?~ids[~a]:ids[a];
 const leaves=[...base.objects.cities.geometries,...(base.objects.islands?.geometries||[]),...(rings?.objects.rings.geometries.map(g=>({...g,arcs:remap(g.arcs)}))||[])];
 const objects={...base.objects,leaves:{type:'GeometryCollection',geometries:leaves},displaySlivers:{type:'GeometryCollection',geometries:rings?.objects.slivers?.geometries.map(g=>({...g,arcs:remap(g.arcs)}))||[]}};
 if(topologies.subprefectures){const source=topologies.subprefectures,ids=source.arcs.map(a=>{const k=JSON.stringify(a);if(!index.has(k)){index.set(k,arcs.length);arcs.push(a)}return index.get(k)}),remapSub=a=>Array.isArray(a)?a.map(remapSub):a<0?~ids[~a]:ids[a];for(const key of ['areas','metroRest'])objects['sub-'+key]={type:'GeometryCollection',geometries:source.objects[key].geometries.map(g=>({...g,arcs:remapSub(g.arcs)}))}}
 const topo={...base,arcs,subSource:topologies.subprefectures,objects};partitionCache.set(key,topo);return topo;
}
const arcIds=g=>new Set(g.arcs.flat(Infinity).map(a=>a<0?~a:a));
const borderTopologyCache=new Map();
function borderTopology(){
 const loaded=names.cities.filter(c=>topologies[c.en]),key=[!!topologies.rings,!!topologies.subprefectures,...loaded.map(c=>c.en)].join('/');
 if(borderTopologyCache.has(key))return borderTopologyCache.get(key);
 const base=partitionTopology(topologies.prefectures,topologies.rings),arcs=base.arcs.slice(),index=new Map(arcs.map((a,i)=>[JSON.stringify(a),i]));
 const wards=[];
 for(const c of loaded){
  const source=topologies[c.en],ids=source.arcs.map(a=>{const k=JSON.stringify(a);if(!index.has(k)){index.set(k,arcs.length);arcs.push(a)}return index.get(k)});
  const remap=a=>Array.isArray(a)?a.map(remap):a<0?~ids[~a]:ids[a];
  wards.push(...source.objects.areas.geometries.map(g=>({...g,arcs:remap(g.arcs)})));
 }
 const result={...base,arcs,objects:{...base.objects,wards:{type:'GeometryCollection',geometries:wards}}};borderTopologyCache.set(key,result);return result;
}
function arcMesh(topo,ids,excluded=new Set()){
 const mesh=refs=>topojson.mesh(topo,{type:'MultiLineString',arcs:[...refs].map(a=>[a])});
 const result=mesh(ids);if(!excluded.size)return result;
 // A few source arcs have coincident subsegments with distinct identities.
 // Remove those exact coordinate pairs too; never overlay dots on a solid edge.
 const edge=(a,b)=>{const x=JSON.stringify(a),y=JSON.stringify(b);return x<y?x+'|'+y:y+'|'+x};
 const forbidden=new Set(mesh(excluded).coordinates.flatMap(r=>r.slice(1).map((p,i)=>edge(r[i],p)))),coordinates=[];
 for(const line of result.coordinates){let part=[];for(let i=1;i<line.length;i++){
  if(forbidden.has(edge(line[i-1],line[i]))){if(part.length>1)coordinates.push(part);part=[];}
  else{if(!part.length)part.push(line[i-1]);part.push(line[i]);}
 }if(part.length>1)coordinates.push(part);}
 return {type:'MultiLineString',coordinates};
}
function subtractAreas(topo,parent,cuts,proj){
 // Cancel shared arcs, reversing cut boundaries so remaining land stays on
 // the left in projected coordinates. A mesh alone can leave open fragments
 // at point contacts; follow the land-side turn there to close each ring.
 const boundary=new Map();
 const add=(g,cut=false)=>{for(const a of g.arcs.flat(Infinity)){const id=a<0?~a:a;if(boundary.has(id))boundary.delete(id);else boundary.set(id,cut?~a:a)}};
 add(parent);cuts.forEach(g=>add(g,true));
 const outgoing=new Map(),edges=[...boundary.values()].map(a=>{
  const r=topojson.feature(topo,{type:'LineString',arcs:[a]}).geometry.coordinates,p=r.map(proj),key=JSON.stringify(r[0]);
  const edge={a,start:key,end:JSON.stringify(r.at(-1)),enter:Math.atan2(p[1][1]-p[0][1],p[1][0]-p[0][0]),exit:Math.atan2(p.at(-1)[1]-p.at(-2)[1],p.at(-1)[0]-p.at(-2)[0])};
  if(!outgoing.has(key))outgoing.set(key,[]);outgoing.get(key).push(edge);return edge;
 });
 const lines=[];
 for(const first of edges){
  if(first.used)continue;
  const arcs=[];let edge=first;
  do{
   edge.used=true;arcs.push(edge.a);if(edge.end===first.start)break;
   const turn=e=>(edge.exit+Math.PI-e.enter+Math.PI*2)%(Math.PI*2);
   edge=outgoing.get(edge.end)?.filter(e=>!e.used).sort((a,b)=>turn(a)-turn(b))[0];
  }while(edge);
  if(edge)lines.push(topojson.feature(topo,{type:'LineString',arcs}).geometry.coordinates);
 }
 const loops=lines.map(r=>({r,p:r.map(proj)})).filter(l=>Math.abs(d3.polygonArea(l.p))>1e-10).sort((a,b)=>Math.abs(d3.polygonArea(b.p))-Math.abs(d3.polygonArea(a.p)));
 const polygons=[];
 for(const loop of loops){
  const owner=loops.slice(0,loops.indexOf(loop)).reverse().find(l=>insideRings(loop.p[0],[l.p]));
  loop.depth=owner?owner.depth+1:0;
  if((d3.polygonArea(loop.p)>0)!==(loop.depth%2===1))loop.r.reverse();
  if(loop.depth%2){loop.polygon=owner.polygon;loop.polygon.push(loop.r)}else{loop.polygon=[loop.r];polygons.push(loop.polygon)}
 }
 return {type:'MultiPolygon',coordinates:polygons};
}
function renderMap(){
 stopCamera();
 if(geometryRenderPending){clearTimeout(geometryRenderTimer);geometryRenderPending=false;if(mapFrame){mapFrame.labelAnchors=new Map();mapFrame.ghostAreas={};mapFrame.ghostLayouts=new Map();mapFrame.ghostBaselines={}}}
 mapGestureActive=false;
 stopMapSpring();
 syncSheets();
 const svg=d3.select('#map'),node=svg.node(),W=node.clientWidth,H=node.clientHeight;
 if(!W||!H)return;
 svg.attr('viewBox',`0 0 ${W} ${H}`).attr('tabindex',0);svg.selectAll('*').remove();
 const mobile=isMobile(),top=mobile?(H<500?(drill?115:110):(drill?270:215)):215;
 const stageRect=node.getBoundingClientRect?.(),footerRect=$('.map-footer').getBoundingClientRect?.();
 const overlays=stageRect&&footerRect?[{x:footerRect.left-stageRect.left,y:footerRect.top-stageRect.top,w:footerRect.width,h:footerRect.height}]:[];
 // Panels overlay the full-size SVG. Only fit commands reserve their footprint.
 const panelWidth=(selector,fallback)=>$(selector).getBoundingClientRect?.().width||fallback;
 const rightPanel=mobile?0:document.body.classList.contains('filters-collapsed')?44:panelWidth('#filters',310);
 const leftPanel=mobile||$('#details').hidden?0:panelWidth('#details',430)+18;
 const layout=countryLayout(W,H,{mobile,top,overlays,leftPanel,rightPanel}),viewport=layout.viewport,bottom=H-viewport[1][1];
 const fs=mapFeatures();
 const wardTotals=new Map();
 for(const p of filtered){const l=locate(p,filters.location,geography);if(!l?.ward_code)continue;if(!wardTotals.has(l.municipality_code))wardTotals.set(l.municipality_code,new Map());const counts=wardTotals.get(l.municipality_code);counts.set(l.ward_code,(counts.get(l.ward_code)||0)+1)}
 const wardCounts=city=>Object.fromEntries(names[city].map(n=>[n.code,wardTotals.get(coreCode(city))?.get(n.code)||0]));
 const counts=drill?wardCounts(drill):groupCounts(filtered,view,filters.location,geography);
 const max=Math.max(1,...Object.values(counts)),dark=theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches),palette=PALETTES[dark?'dark':'light'];
 const ramp=d3.scaleSequentialLog(dark?darkRamp:d3.piecewise(d3.interpolateRgb,palette.ramp)).domain([2,Math.max(2.001,max+1)]);
 const colour=n=>n?ramp(n+1):palette.zero;
 $('#legend-range').textContent=`1 — ${max}`;$('.legend-ramp').style.background=`linear-gradient(90deg,${palette.ramp.join(',')})`;
 $('#drill-toolbar').hidden=!drill;
 if(drill){$('#drill-title').textContent=t('wardTitle',{city:cityName(drill)});const n=areaRows(filtered,{view:'elsewhere',city:drill,code:coreCode(drill)},filters.location,geography,names).length;$('#elsewhere').textContent=`${t('elsewhere')} · ${n}`;$('#elsewhere').disabled=!n;$('#elsewhere').title=t('elsewhereHelp');}
 const defs=svg.append('defs');defs.append('clipPath').attr('id','main-clip').append('rect').attr('x',0).attr('y',0).attr('width',W).attr('height',Math.max(1,H-bottom));
 const content=svg.append('g').attr('clip-path','url(#main-clip)').append('g').attr('class','map-world');
 const hits=content.append('g'),shapes=content.append('g'),contextLines=content.append('g').attr('class','metro-prefecture-context').attr('pointer-events','none').attr('aria-hidden','true'),wards=content.append('g').attr('class','semantic-wards');
 const cityBoundaries=content.append('g').attr('class','city-boundaries').attr('pointer-events','none').attr('aria-hidden','true');
 const parentLabels=svg.append('g').attr('class','parent-labels').attr('pointer-events','none');
 const inset=svg.append('g').attr('class','map-inset'),labels=svg.append('g').attr('class','labels');
 let proj,mainFs=fs,insetItems=[];
 if(!drill){
  const allPref=layerFeatures(topologies.prefectures,'areas');
  mainFs=fs.map(mainLand).filter(f=>f.geometry.coordinates.length);
  const oki=allPref.find(f=>f.properties.en==='Okinawa'),name=view==='region'?oki.properties.region:'Okinawa';
  const {x:ix,y:iy,w:iw,h:ih}=layout.inset;
  const island={...oki,properties:{...oki.properties,en:name},geometry:{type:'MultiPolygon',coordinates:(oki.geometry.type==='Polygon'?[oki.geometry.coordinates]:oki.geometry.coordinates).filter(poly=>poly[0].some(p=>p[0]>122&&p[0]<130&&p[1]>24&&p[1]<29))}};
  const ip=d3.geoPath(d3.geoMercator().fitExtent([[ix+9,iy+38],[ix+iw-9,iy+ih-9]],island));
  inset.append('rect').attr('class','inset-box').attr('x',ix).attr('y',iy).attr('width',iw).attr('height',ih).attr('rx',6);
  const insetCount=groupCounts(filtered,'prefecture',filters.location,geography).Okinawa||0;
  const caption=inset.append('text').attr('class','inset-caption').attr('data-area','Okinawa').attr('x',ix+iw/2).attr('y',iy+13).attr('text-anchor','middle').attr('opacity',insetCount?1:.5);
  caption.append('tspan').attr('x',ix+iw/2).text(areaName('Okinawa'));
  if(insetCount)caption.append('tspan').attr('class','label-count').attr('x',ix+iw/2).attr('dy',14).text(insetCount);
  insetItems=[{f:island,name,path:ip,point:ip.centroid(island),bounds:ip.bounds(island),inset:true}];
 }
 let layoutChanged=false,frameCreated=false;
 if(!mapFrame){
  frameCreated=true;
  const country=layerFeatures(topologies.prefectures,'areas').map(mainLand).filter(f=>f.geometry.coordinates.length);
  const projection=d3.geoMercator().fitExtent(viewport,{type:'FeatureCollection',features:country});
  mapFrame={projection,width:W,height:H,initialWidth:W,initialHeight:H,
   bounds:d3.geoPath(projection).bounds({type:'FeatureCollection',features:country}),
   rings:country.flatMap(f=>f.geometry.coordinates.filter(poly=>poly[0].some(p=>p[1]>=30.18)&&!(f.properties.en==='Tokyo'&&poly[0].every(p=>p[1]<34.13))).map(poly=>poly.map(ring=>ring.map(projection))))};
  mapFrame.border=panBorder(PAN_BORDER,projection);
 }else if(W!==mapFrame.width||H!==mapFrame.height){
  layoutChanged=true;
  zoomState=d3.zoomIdentity.translate(zoomState.x+(W-mapFrame.width)/2,zoomState.y+(H-mapFrame.height)/2).scale(zoomState.k);
  mapFrame.width=W;mapFrame.height=H;
 }
 proj=mapFrame.projection;
 const debugBorder=new URL(document.URL||'http://localhost/').searchParams.get('debug')==='border';
 const borderPath=polygon=>'M'+polygon.map(p=>p.join(',')).join('L')+'Z';
 if(debugBorder){
  content.append('path').attr('class','pan-border-sketch').attr('d',borderPath(panBorder(panBorderSketch,proj))).attr('fill','none').attr('stroke','#ff3030').attr('stroke-opacity',.3).attr('stroke-dasharray','6 5').attr('stroke-width',1).attr('vector-effect','non-scaling-stroke').attr('pointer-events','none').attr('aria-hidden','true');
  content.append('path').attr('class','pan-border-debug').attr('fill','none').attr('stroke','#ff3030').attr('stroke-width',1).attr('vector-effect','non-scaling-stroke').attr('pointer-events','none').attr('aria-hidden','true');
 }
 svg.attr('data-view',view).attr('data-drill',String(!!drill));
 const path=d3.geoPath(proj);
 const lakes=lakeFeatures(),lakeRings=lakes.flatMap(f=>(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).map(p=>p[0].map(proj))),lakePath=topologies.lakes?path(topojson.merge(topologies.lakes,topologies.lakes.objects.lakes.geometries)):'';
 const landRings=rings=>{const box=r=>[[Math.min(...r.map(p=>p[0])),Math.min(...r.map(p=>p[1]))],[Math.max(...r.map(p=>p[0])),Math.max(...r.map(p=>p[1]))]],b=box(rings[0]);return [...rings,...lakeRings.filter(r=>{const a=box(r);return a[0][0]<=b[1][0]&&a[1][0]>=b[0][0]&&a[0][1]<=b[1][1]&&a[1][1]>=b[0][1]})]};
 const makeLakeMask=id=>{const mask=defs.append('mask').attr('id',id).attr('maskUnits','userSpaceOnUse').attr('x',-1000000).attr('y',-1000000).attr('width',2000000).attr('height',2000000);mask.append('rect').attr('x',-1000000).attr('y',-1000000).attr('width',2000000).attr('height',2000000).attr('fill','white');return mask.append('path').attr('d',lakePath).attr('fill','black')};
 makeLakeMask('lake-land-mask');const screenLakeMask=makeLakeMask('lake-screen-mask');
 content.attr('mask','url(#lake-land-mask)');parentLabels.attr('mask','url(#lake-screen-mask)');
 const lakePaint=content.node().parentNode.appendChild(document.createElementNS('http://www.w3.org/2000/svg','g'));
 const lakeLayer=d3.select(lakePaint).attr('class','lake-layer');
 lakeLayer.append('path').attr('class','lake-water').attr('d',lakePath).attr('fill',palette.background).attr('stroke',palette.border).attr('stroke-width',1.2).attr('vector-effect','non-scaling-stroke').on('click',e=>{e.stopPropagation();closeDetails()}).on('pointermove',()=>$('#map-tooltip').hidden=true);
 const selectedOutline=content.append('path').attr('class','selection-outline').attr('fill','none').attr('pointer-events','none').attr('vector-effect','non-scaling-stroke');
 const borderLayer=content.append('g').attr('class','shared-borders').attr('pointer-events','none').attr('aria-hidden','true');
 // Shared prefecture arcs are land borders; single-owner arcs are shores.
 const prefOwners=new Map();
 for(const g of topologies.prefectures.objects.areas.geometries)for(const a of arcIds(g))prefOwners.set(a,(prefOwners.get(a)||0)+1);
 const prefectureIds=new Set([...prefOwners].filter(([,n])=>n>1).map(([a])=>a));
 const exteriorIds=new Set([...prefOwners].filter(([,n])=>n===1).map(([a])=>a));
 const cityBorderIds=g=>new Set([...arcIds(g)].filter(a=>!exteriorIds.has(a)));
 const prefectureBorder=view==='prefecture'&&!drill?borderLayer.append('path').attr('class','prefecture-border').attr('fill','none').attr('vector-effect','non-scaling-stroke'):null;
 const municipalBorder=borderLayer.append('path').attr('class','municipal-border').attr('fill','none').attr('vector-effect','non-scaling-stroke');
 if(drill){
  const city=topologies.prefectures.objects.cities.geometries.find(g=>g.properties.en===drill);
  borderLayer.append('path').datum(arcMesh(topologies.prefectures,cityBorderIds(city),exteriorIds)).attr('class','city-boundary').attr('d',path).attr('fill','none').attr('vector-effect','non-scaling-stroke');
 }
 // The largest mainland polygon anchors labels: offshore islands cannot displace Tokyo's target.
 const primary=f=>{const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;const largest=polys.map(coordinates=>({type:'Polygon',coordinates})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0];return largest||f};
 mapFrame.labelAnchors??=new Map();
 const labelShape=f=>{const key=JSON.stringify([view,drill,f.properties.code||f.properties.id||f.id||f.properties.en,f.properties.splitState||'']);let shape=mapFrame.labelAnchors.get(key);if(!shape){const rings=landRings(primary(f).coordinates.map(r=>r.map(proj)));shape={rings,point:labelAnchor(rings),area:Math.abs(d3.polygonArea(rings[0]))};mapFrame.labelAnchors.set(key,shape)}return shape};
 const anchor=f=>labelShape(f).point;
 const items=[...mainFs.map(f=>({f,code:drill||view==='prefecture'?f.properties.code:null,name:f.properties.en,path,point:anchor(f),bounds:path.bounds(f),targetBounds:path.bounds(primary(f)),inset:false})),...insetItems];
 const overLake=event=>{if(!Number.isFinite(event.clientX))return false;const rect=node.getBoundingClientRect();return isLake(proj.invert(zoomState.invert([event.clientX-rect.left,event.clientY-rect.top])))};
 const activate=(event,item)=>{event.stopPropagation();if(overLake(event)){closeDetails();return}selectArea(item.name,item.city||drill,item.selectionView||view,item.code)};
 const highlight=(item,on)=>d3.selectAll('.area,.region-inset,.ward-area,.municipality-area,.merged-city,.city-stage').filter(function(d){return (item.code?d.properties.code===item.code:d.properties.en===item.name)&&(!item.city||this.parentNode.getAttribute('data-city')===item.city)}).classed('highlighted',on);
 const bind=(p,item,n)=>{
  const title=insightTitle(item.name,item.city||drill,item.labelCity?'city':item.selectionView||view,item.code);
  const name=title.oneLine||title.line1;
  const base=p.attr('fill'),hasFill=base&&base!=='none'&&base!=='transparent';
  p.classed('hoverable',!!hasFill);
  if(hasFill)p.style('--area-fill',base).style('--area-highlight',lightenFill(base));
  p.on('pointermove',event=>{if(event.pointerType==='touch')return;if(overLake(event)){$('#map-tooltip').hidden=true;return}const tip=$('#map-tooltip'),rect=node.getBoundingClientRect();tip.hidden=false;tip.textContent=`${name} · ${n}${item.name==='Kyushu-Okinawa'?regionNote():''}`;tip.style.left=`${Math.max(8,Math.min(W-180,event.clientX-rect.left+12))}px`;tip.style.top=`${event.clientY-rect.top-35}px`;}).on('pointerleave',()=>$('#map-tooltip').hidden=true);
  if(!n&&(item.city||drill||!item.code||item.code.length===2)&&!item.labelCity&&!item.parentTotal&&(view!=='metro_area'||drill||item.city)){p.attr('tabindex',null).attr('pointer-events',null).attr('role','img').attr('aria-label',`${name}: 0`).on('click',null).on('keydown',null);return}
  p.attr('pointer-events',null).attr('tabindex',0).attr('role','button').attr('aria-label',`${name}: ${n} ${t('postings')}`).on('click',event=>activate(event,item)).on('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();activate(event,item)}});
 };
 const hideArea=p=>p.attr('tabindex',-1).attr('aria-hidden','true').attr('aria-label',null).attr('pointer-events','none').classed('hoverable',false).on('pointermove',null).on('pointerleave',null).on('click',null).on('keydown',null);
 for(const item of items){
  const n=counts[drill?item.code:item.name]||0,target=areaTarget(item,item.point,item.targetBounds||item.bounds);
  if(n&&target.radius&&!item.inset){const p=hits.append('circle').attr('class','area-hit').attr('data-area',item.name).attr('cx',item.point[0]).attr('cy',item.point[1]).attr('r',22).attr('fill','transparent');p.on('click',e=>activate(e,item)).on('pointerenter',()=>highlight(item,true)).on('pointerleave',()=>highlight(item,false));}
  const selected=selection?.view===(drill?'ward':view)&&(item.code?selection.code===item.code:selection.name===item.name);
  const p=(item.inset?inset:shapes).append('path').datum(item.f).attr('d',item.path).attr('class',`${item.inset&&view==='region'?'region-inset':'area'}${n?' active':''}${selected?' selected':''}`).attr('fill',colour(n));bind(p,item,n);
 }
 // Parent paths retain their identity while shared-arc subdivisions come/go.
 const parentTotals={...counts};
 if(!drill&&view==='metro_area')for(const m of names.metros){
  const topo=topologies.prefectures,parts=topo.objects.metroParts.geometries.filter(g=>g.properties.metro_id===m.id);
  const mesh=topojson.meshArcs(topo,{type:'GeometryCollection',geometries:parts},(a,b)=>a!==b&&a.properties.prefecture!==b.properties.prefecture);
  contextLines.append('path').datum(arcIds(mesh)).attr('data-metro',m.en).attr('fill','none').attr('vector-effect','non-scaling-stroke');
 }
 const parentPaths=items.filter(i=>!i.inset).map(item=>{item.parentTotal=parentTotals[drill?item.code:item.name]||0;return {item,node:shapes.selectAll('path').filter(d=>d===item.f)}});
 const ringGroup=content.insert('g','.semantic-wards').attr('class','semantic-municipalities');
 const extras=content.insert('g','.semantic-municipalities').attr('class','geographic-subdivisions');
 const extraItems=[];
 if(!drill&&view!=='region'){
  for(const f of layerFeatures(topologies.prefectures,'islands')){
   const item={f,code:f.id,name:f.properties.en,selectionView:'municipality',path,point:anchor(f),bounds:path.bounds(f),island:true};
   item.node=extras.append('path').datum(f).attr('class','municipality-area '+(item.code.startsWith('13')?'tokyo-island':'northern-island')).attr('data-code',item.code).attr('d',path);extraItems.push(item);
  }
  if(topologies.subprefectures)for(const f of layerFeatures(topologies.subprefectures,view==='metro_area'?'metroRest':'areas')){
   const item={f,code:f.id,name:f.properties.en,selectionView:'subprefecture',path,point:anchor(f),bounds:path.bounds(f)};
   item.node=extras.append('path').datum(f).attr('class','municipality-area subprefecture-area').attr('data-subprefecture',item.code).attr('d',path);extraItems.push(item);
  }
 }
 const ringItems=[],ringThresholds=new Map(),ringsEnabled=!drill&&view!=='region'&&SPLIT_RINGS>0;
 const ringAt=(world,point)=>ringItems.find(m=>visibleMunicipalities.has(m.code)&&world.every((v,i)=>v>=m.bounds[0][i]-1&&v<=m.bounds[1][i]+1)&&d3.geoContains(m.f,point));
 const populateRings=()=>{
  if(ringItems.length||!topologies.rings||!ringsEnabled)return;
  for(const f of layerFeatures(topologies.rings,'rings').filter(f=>f.properties.fill||(f.properties.ring!=null&&f.properties.ring<=SPLIT_RINGS))){
   const item={f,code:f.properties.code,name:f.properties.en,selectionView:'municipality',path,point:anchor(f),bounds:path.bounds(f),count:0};
   item.labelAt=municipalitySplitThreshold(Math.max(...[0,1].map(i=>item.bounds[1][i]-item.bounds[0][i])));
   ringThresholds.set(item.code,municipalitySplitThreshold(Math.max(...[0,1].map(i=>item.bounds[1][i]-item.bounds[0][i])),[...f.properties.core_cities,...(f.properties.fill_split_core?[f.properties.fill_split_core]:[])]));
   item.node=ringGroup.append('path').datum(f).attr('class','municipality-area').attr('data-code',item.code).attr('d',path);
   ringItems.push(item);
  }
  fillSplitThresholds(ringItems.map(m=>m.f.properties),ringThresholds);
 };
 const parentClip=defs.append('clipPath').attr('id','split-parent-clip').attr('clipPathUnits','userSpaceOnUse').append('path').attr('clip-rule','evenodd');
 shapes.attr('clip-path','url(#split-parent-clip)');hits.attr('clip-path','url(#split-parent-clip)');
 const subClip=defs.append('clipPath').attr('id','subprefecture-land-clip').append('path').attr('clip-rule','evenodd');
 extras.selectAll('.subprefecture-area').attr('clip-path','url(#subprefecture-land-clip)');
 const semantic=[],ghosts=[];
 if(mapFrame.ghostView!==view){mapFrame.ghostAreas={};mapFrame.ghostLayouts=new Map();mapFrame.ghostBaselines={};mapFrame.ghostView=view}
 mapFrame.ghostAreas??={};mapFrame.ghostBaselines??={};mapFrame.ghostLayouts??=new Map();mapFrame.ghostWidths??=new Map();
 const addGhost=(id,geometry,related,city=null)=>{
  const options=GHOST_LAYOUT[id]||{};
  const area=mapFrame.ghostAreas[id]??=geometry();
  const clip=defs.append('clipPath').attr('id',`ghost-clip-${id}`).attr('clipPathUnits','userSpaceOnUse').append('path').attr('clip-rule','evenodd');
  // Intersect the subtraction with the parent land/window. Detached city
  // polygons outside that mainland must never become positive even-odd islands.
  const parentClip=area.parentRings?defs.append('clipPath').attr('id',`ghost-parent-${id}`).attr('clipPathUnits','userSpaceOnUse').append('path').attr('clip-rule','evenodd'):null;
  if(parentClip)clip.attr('clip-path',`url(#ghost-parent-${id})`);
  const watermark=parentLabels.append('g').attr('class','parent-watermark').attr('data-ghost-area',id).attr('data-city',city).attr('aria-hidden','true').attr('clip-path',`url(#ghost-clip-${id})`);
  const baselinePath=defs.append('path').attr('id',`ghost-path-${id}`);
  const name=city?(lang==='ja'?names.cities.find(c=>c.en===city).ja:city):mapName(id.replace(/-remainder$/,''));
  const preset=city?cityPreset:areaPreset,rawText=options[lang]||name,text=lang!=='ja'&&preset.case==='upper'?rawText.toUpperCase():rawText;
  watermark.attr('data-name',text).attr('data-preset',city?'city':'area').style('font-weight',preset.weight);
  ghosts.push({id,city,preset,options,...area,related,clip,parentClip,watermark,baselinePath,text});
 };
 if(!drill&&view!=='region')for(const entry of manifest.wards){
  const city=entry.en,union=layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.code===entry.city_code);
  const bounds=path.bounds(union),span=Math.max(bounds[1][0]-bounds[0][0],bounds[1][1]-bounds[0][1]);
  const splitAt=citySplitThreshold(city,span);
  const cs=wardCounts(city);
  // A separate decoration preserves the merged perimeter above all ward fills.
  const borderIds=cityBorderIds(topologies.prefectures.objects.cities.geometries.find(g=>g.id===entry.city_code));
  const borderMesh=arcMesh(topologies.prefectures,borderIds,exteriorIds);
  const boundary=cityBoundaries.append('path').datum(borderMesh).attr('class','city-boundary').attr('data-city-boundary',city).attr('d',path).attr('fill','none').attr('vector-effect','non-scaling-stroke').attr('pointer-events','none');
  const cityFill=wards.append('path').datum(union).attr('class','city-stage').attr('data-city-stage',city).attr('d',path);
  const outline=wards.append('g').attr('class','city-outline').attr('data-city-outline',city);
  outline.append('path').datum(union).attr('class','merged-city').attr('d',boundary.attr('d')).attr('fill','none').attr('vector-effect','non-scaling-stroke').attr('pointer-events','none').attr('aria-hidden','true');
  const prefecture=layerFeatures(topologies.prefectures,'areas').find(f=>f.properties.code===entry.city_code.slice(0,2));
  const group=wards.append('g').attr('data-city',city);
  const countTarget=wards.append('path').datum(union).attr('class','city-count-target').attr('data-city-count',city).attr('d',path).attr('fill','none').attr('stroke','transparent').attr('stroke-width',8).attr('vector-effect','non-scaling-stroke');
  const list=[];
  const populate=()=>{if(list.length||!topologies[city])return;for(const f of layerFeatures(topologies[city],entry.object)){
   const item={f,code:f.properties.code,name:f.properties.en,city,path,point:anchor(f),bounds:path.bounds(f),count:cs[f.properties.code]||0};list.push(item);
   const p=group.append('path').datum(f).attr('class',`ward-area${item.count?' active':''}`).attr('d',path).attr('fill',colour(item.count));bind(p,item,item.count);if(!item.count)p.on('click',e=>e.stopPropagation());
  }};
  const cityItem={f:union,code:entry.city_code,name:city,labelCity:true,selectionView:'city',point:anchor(union),bounds,count:filtered.filter(p=>locate(p,filters.location,geography)?.municipality_code===entry.city_code).length};
  const s={city,code:entry.city_code,cityItem,cityFill,countTarget,borderIds,prefecture,union,bounds,parentName:view==='prefecture'?prefecture.properties.en:geography.find(g=>g.municipality_code===entry.city_code)?.metro_area,group,outline,boundary,list,populate,span,splitAt};
  semantic.push(s);
  addGhost(city,()=>({rings:landRings(primary(union).coordinates.map(r=>r.map(proj))),clipRings:(union.geometry.type==='Polygon'?[union.geometry.coordinates]:union.geometry.coordinates).flatMap(poly=>poly.map(r=>r.map(proj))),bounds}),[s],city);
 }
 for(const [pref,related] of d3.group(semantic,s=>s.prefecture.properties.en).entries()){
 if(view==='metro_area'&&!items.some(item=>item.name===pref))continue;
 addGhost(`${pref}-remainder`,()=>{
  const parent=view==='metro_area'?items.find(item=>item.name===pref)?.f:related[0].prefecture;
  const parentRings=primary(mainLand(parent)).coordinates.map(r=>r.map(proj));
  const obstacles=view==='metro_area'?[]:related.flatMap(s=>(s.union.geometry.type==='Polygon'?[s.union.geometry.coordinates]:s.union.geometry.coordinates).flatMap(poly=>poly.map(r=>r.map(proj))));
  const rings=landRings([...parentRings,...obstacles]),outer=parentRings[0];
  return {rings,clipRings:rings,obstacles,parentRings,bounds:[[Math.min(...outer.map(p=>p[0])),Math.min(...outer.map(p=>p[1]))],[Math.max(...outer.map(p=>p[0])),Math.max(...outer.map(p=>p[1]))]]};
 },related);
 }
 const occlusions=()=>{
  const stage=node.getBoundingClientRect?.();
  const selectors=['.map-card','.map-footer','.map-zoom'];
  if(!$('#details').hidden)selectors.push('#details');
  if(isMobile()?document.body.classList.contains('mobile-filters'):!document.body.classList.contains('filters-collapsed'))selectors.push('#filters');
  const boxes=stage?selectors.map(s=>$(s)).filter(n=>!n.hidden&&n.getBoundingClientRect).map(n=>{const r=n.getBoundingClientRect();return {x:r.left-stage.left,y:r.top-stage.top,w:r.width,h:r.height}}):[];
  // The clipped map ends at a full-width shelf, including the empty space
  // beside the inset/legend. Reserve the entire band for every main-map label.
  const footer=stage&&$('.map-footer').getBoundingClientRect?.();
  const shelfTop=Math.min(H-bottom,footer?.height>0?footer.top-stage.top:H);
  boxes.push({x:0,y:shelfTop,w:W,h:H-shelfTop});
  if(!drill)boxes.push(layout.inset);
  return boxes;
 };
 const labelNodes=new Map();
 const quickNames=drill?Object.keys(parentTotals).sort((a,b)=>parentTotals[b]-parentTotals[a]).slice(0,3):quickAreaNames(view,geography,names);
 const quickTotals=drill?parentTotals:groupCounts(filtered,view,filters.location,geography);
 renderQuickAreas(quickNames,quickTotals);
 let partitionKey=null;
 drawLabels=()=>{
  if(cameraFlying)return;
  const candidates=[],handovers=new Map();
  const ringPreload=ringsEnabled?Math.min(municipalitySplitThreshold(manifest.rings.preload_span[SPLIT_RINGS]*proj.scale()),...semantic.map(s=>s.splitAt))/1.5:Infinity;
  if(zoomState.k>=ringPreload&&!topologies.rings)ensureRings();
  populateRings();
  visibleMunicipalities=new Set(ringItems.filter(m=>zoomState.k>=ringThresholds.get(m.code)).map(m=>m.code));
  visibleCities=new Set(semantic.filter(s=>semanticOpacity(zoomState.k,s.span).borders>0).map(s=>s.code));
  visibleCities.wards=new Set(semantic.filter(s=>zoomState.k>=s.splitAt&&topologies[s.city]).map(s=>s.code));
  if(view!=='region'&&!drill)for(const code of separateIslands)visibleMunicipalities.add(code);
  const hokkaido=layerFeatures(topologies.prefectures,'areas').find(f=>f.properties.code==='01'),hb=path.bounds(mainLand(hokkaido));
  const nameBox=visibleBox([[0,0],[W,H]],occlusions()),handover=areaNameVisibility(hb,nameBox,zoomState.k).handover;
  if(!drill&&view!=='region'&&zoomState.k>=1.15&&!topologies.subprefectures)ensureSubprefectures(false);
  subprefecturesVisible=!drill&&view!=='region'&&zoomState.k>=SPLIT_FLOOR_ZOOM&&handover>0&&extraItems.some(item=>!item.island);visibleCities.subprefectures=subprefecturesVisible;
  if(zoomState.k>=3&&!topologies.allLakes)ensureLakes(false);
  splitMetros=new Set(view==='metro_area'?names.metros.filter(m=>isShownAsRemainder({name:m.en},view)).map(m=>m.en):[]);
  contextLines.attr('display',zoomState.k<=2?'none':null).attr('opacity',Math.max(0,Math.min(1,(zoomState.k-2)/2)));
  const nextPartition=JSON.stringify([[...visibleMunicipalities],[...visibleCities],[...visibleCities.wards],subprefecturesVisible,!!topologies.rings]);
  if(nextPartition!==partitionKey){
   partitionKey=nextPartition;
   $('#map-tooltip').hidden=true;
   for(const button of all('#quick-areas button')){
    const name=button.dataset.area,label=drill?mapName(null,drill,name):mapName(name),count=quickTotals[name]||0;
    button.querySelector('.quick-name').textContent=label;button.title=`${label} ${count}`;
   }
   const bt=borderTopology(),slivers=ringsEnabled?bt.objects.displaySlivers.geometries:[];
   const sliverOwners=displaySliverOwners(slivers,visibleMunicipalities,visibleCities,names.cities),expanded=new Map(),expandedCities=new Map();
   const cityOf=new Map(names.cities.flatMap(c=>c.ward_codes.map(code=>[code,c.code])));
   const expand=(g,extras)=>({...g,...topojson.mergeArcs(bt,[g,...extras])});
   for(const target of new Set(sliverOwners.values())){
    const original=[...bt.objects.leaves.geometries,...bt.objects.wards.geometries].find(g=>g.id===target);
    expanded.set(target,expand(original,slivers.filter(g=>sliverOwners.get(g.id)===target)));
   }
   for(const s of semantic){
    const extras=slivers.filter(g=>{const target=sliverOwners.get(g.id);return target===s.code||cityOf.get(target)===s.code});
    expandedCities.set(s.code,extras.length?expand(bt.objects.cities.geometries.find(g=>g.id===s.code),extras):bt.objects.cities.geometries.find(g=>g.id===s.code));
   }
   const displayFeature=f=>expanded.has(f.properties.code)?{...f,geometry:topojson.feature(bt,expanded.get(f.properties.code)).geometry}:f;
   for(const item of ringItems){const active=expanded.has(item.code);if(active||item.hadDisplaySlivers)item.node.datum(displayFeature(item.f)).attr('d',path);item.hadDisplaySlivers=active}
   for(const s of semantic){
    const active=slivers.some(g=>{const target=sliverOwners.get(g.id);return target===s.code||cityOf.get(target)===s.code});
    s.displayBorderIds=active?cityBorderIds(expandedCities.get(s.code)):s.borderIds;
    if(active||s.hadDisplaySlivers){
     s.populate();const cityFeature={...s.union,geometry:topojson.feature(bt,expandedCities.get(s.code)).geometry};
     s.cityFill.datum(cityFeature).attr('d',path);s.countTarget.datum(cityFeature).attr('d',path);
     s.group.selectAll('path').each(function(d){const original=s.list.find(w=>w.code===d.properties.code);d3.select(this).datum(displayFeature(original.f)).attr('d',path)});
     const mesh=arcMesh(bt,s.displayBorderIds,exteriorIds);s.boundary.datum(mesh).attr('d',path);s.outline.select('path').datum(s.union).attr('d',path(mesh));
    }
    s.hadDisplaySlivers=active;
   }
   mapFrame.displaySliverOwners=sliverOwners;
   const visibleCityIds=new Set(semantic.filter(s=>visibleCities.has(s.code)).flatMap(s=>[...s.displayBorderIds]));
   if(prefectureBorder)prefectureBorder.datum(arcMesh(bt,new Set([...prefectureIds].filter(a=>!visibleCityIds.has(a))),new Set([...exteriorIds,...visibleCityIds]))).attr('d',path);
   contextLines.selectAll('path').each(function(){
    this.__borderIds??=this.__data__;
    d3.select(this).datum(arcMesh(bt,new Set([...this.__borderIds].filter(a=>!visibleCityIds.has(a))),new Set([...exteriorIds,...visibleCityIds]))).attr('d',path);
   });
   const excluded=new Set([...prefectureIds,...exteriorIds,...visibleCityIds]),selected=[];
   for(const c of names.cities)if(visibleCities.wards.has(c.code)||drill===c.en){
    const city=expandedCities.get(c.code)||bt.objects.cities.geometries.find(g=>g.id===c.code);for(const a of arcIds(city))excluded.add(a);
    selected.push(...bt.objects.wards.geometries.filter(g=>c.ward_codes.includes(g.id)).map(g=>expanded.get(g.id)||g));
   }
   selected.push(...bt.objects.leaves.geometries.filter(g=>visibleMunicipalities.has(g.id)).map(g=>expanded.get(g.id)||g));
   const ids=new Set(selected.flatMap(g=>[...arcIds(g)]).filter(a=>!excluded.has(a)));
   if(subprefecturesVisible){
    const source=partitionTopology(topologies.prefectures,topologies.rings).objects['sub-'+(view==='metro_area'?'metroRest':'areas')],owners=new Map();
    for(const g of source.geometries)for(const a of arcIds(g))owners.set(a,(owners.get(a)||0)+1);
    for(const [a,n] of owners)if(n>1&&!excluded.has(a))ids.add(a);
   }
   municipalBorder.datum(arcMesh(bt,ids,excluded)).attr('d',path).attr('data-arc-count',ids.size);
   // Solid context must paint above split fills, below the shared border mesh.
   contextLines.raise();borderLayer.raise();if(selection?.whole)selectedOutline.raise();
   if(!drill){
    for(const key of Object.keys(counts))delete counts[key];
    Object.assign(counts,visibleAreaCounts(filtered,view,filters.location,geography,visibleMunicipalities,visibleCities));
   }
   const cutouts=[...slivers.filter(g=>sliverOwners.has(g.id)).map(g=>topojson.feature(bt,g)),...(view!=='region'&&!drill?layerFeatures(topologies.prefectures,'islands'):[]),...ringItems.filter(m=>visibleMunicipalities.has(m.code)).map(m=>m.f),...semantic.filter(s=>visibleCities.has(s.code)).map(s=>s.union)];
   parentClip.attr('d','M-1000000,-1000000H1000000V1000000H-1000000Z'+cutouts.map(f=>path(f)).join(''));
   subClip.attr('d',parentClip.attr('d'));
   for(const {item,node:p} of parentPaths){
    // Merge the prebuilt remainder and still-unreadable leaves in the same
    // topology. No polygon clipping or resimplification enters the geometry.
    if(view==='metro_area'&&topologies.rings&&names.metros.some(m=>m.id===item.f.id)){
     const rt=topologies.rings,rest=rt.objects['rest'+SPLIT_RINGS]?.geometries.find(g=>g.id===item.f.id);
     if(rest){const gs=[rest,...rt.objects.rings.geometries.filter(g=>g.properties.metro_id===rest.id&&(g.properties.fill||(g.properties.ring!=null&&g.properties.ring<=SPLIT_RINGS))&&!visibleMunicipalities.has(g.id))];
      item.f=mainLand({...item.f,geometry:topojson.merge(rt,gs)});p.datum(item.f).attr('d',path(item.f));
     }
    }
    if(view==='metro_area'&&splitMetros.has(item.name)){
     mapFrame.remainders??=new Map();
     const members=[...ringItems.filter(m=>visibleMunicipalities.has(m.code)&&names.metros.find(n=>n.id===m.f.properties.metro_id)?.en===item.name),...semantic.filter(s=>visibleCities.has(s.code)&&s.parentName===item.name).map(s=>({f:s.union}))];
     const state=JSON.stringify([item.name,members.map(m=>m.f.id)]);
     let f=mapFrame.remainders.get(state);
     if(!f){const topo=partitionTopology(topologies.prefectures,topologies.rings),parent=topo.objects.metros.geometries.find(g=>g.id===item.f.id),cuts=members.map(m=>topo.objects.leaves.geometries.find(g=>g.id===m.f.id));
      f={...item.f,properties:{...item.f.properties,splitState:state},geometry:subtractAreas(topo,parent,cuts,proj)};mapFrame.remainders.set(state,f);
     }
     item.labelFeature=f;item.point=f.geometry.coordinates.length?anchor(f):[NaN,NaN];item.bounds=path.bounds(f);
    }else{delete item.labelFeature;item.point=anchor(item.f);item.bounds=path.bounds(item.f)}
    // Parent identity stays interactive when its postings are in visible
    // children; its remainder fill, label and detail count still use only n.
    const n=counts[drill?item.code:item.name]||0,hidden=subprefecturesVisible&&item.name==='Hokkaido';p.attr('display',hidden?'none':null).attr('fill',colour(n)).classed('active',!!n||!!item.parentTotal);
    if(hidden)hideArea(p);else{p.attr('aria-hidden',null);bind(p,item,n)}
   }
   if(selection&&!drill)renderDetails();
  }
  const blocked=occlusions(),nameViewport=visibleBox([[0,0],[W,H]],blocked);
  for(const item of extraItems){
   const active=item.island||subprefecturesVisible;
   item.count=counts[(item.island?'municipality:':'subprefecture:')+item.code]||0;
   item.node.attr('display',active?null:'none').attr('fill',colour(item.count)).classed('active',!!item.count).classed('selected',selection?.code===item.code);
   if(active){item.node.attr('aria-hidden',null);bind(item.node,item,item.count);if(!item.island||item.count)candidates.push({...item,point:zoomState.apply(item.point),priority:0,opacity:item.count?1:.5,fill:colour(item.count)})}else hideArea(item.node);
   if(active&&!item.island){
    const topo=partitionTopology(topologies.prefectures,topologies.rings),parent=topo.objects['sub-'+(view==='metro_area'?'metroRest':'areas')].geometries.find(g=>g.id===item.code);
    const cuts=topo.objects.leaves.geometries.filter(g=>(visibleMunicipalities.has(g.id)||names.cities.some(c=>c.code===g.id&&visibleCities.has(c.code)))&&geography.find(l=>l.municipality_code===g.id)?.subprefecture?.code===item.code&&(view!=='metro_area'||geography.find(l=>l.municipality_code===g.id)?.metro_area!=='Sapporo'));
    const state=JSON.stringify([item.code,view,cuts.map(g=>g.id)]);mapFrame.subRemainders??=new Map();
    if(!mapFrame.subRemainders.has(state))mapFrame.subRemainders.set(state,{...item.f,properties:{...item.f.properties,splitState:state},geometry:cuts.length?subtractAreas(topo,parent,cuts,proj):item.f.geometry});
    const f=mapFrame.subRemainders.get(state);item.point=anchor(f);item.bounds=path.bounds(f);item.labelFeature=f;
    const candidate=candidates.find(c=>c.code===item.code);if(candidate)Object.assign(candidate,{point:zoomState.apply(item.point),bounds:item.bounds,labelFeature:f});
   }
  }
  for(const item of ringItems){
   const split=visibleMunicipalities.has(item.code);item.count=counts['municipality:'+item.code]||0;
   item.node.attr('display',split?null:'none').attr('fill',colour(item.count)).classed('active',!!item.count).classed('selected',selection?.code===item.code);
   if(split){item.node.attr('aria-hidden',null);bind(item.node,item,item.count);if(zoomState.k>=item.labelAt)candidates.push({...item,priority:0,point:zoomState.apply(item.point),opacity:item.count?1:.5,fill:colour(item.count)})}
   else hideArea(item.node);
  }
  for(const s of semantic){
   s.populate();
   const opacity=semanticOpacity(zoomState.k,s.span),split=zoomState.k>=s.splitAt&&!!topologies[s.city];
   if(zoomState.k>=s.splitAt/1.5&&!topologies[s.city])ensureCity(s.city);
   const cityStage=visibleCities.has(s.code);
   s.cityFill.attr('display',cityStage&&!split?null:'none').attr('fill',colour(s.cityItem.count)).classed('active',!!s.cityItem.count).classed('selected',selection?.view==='city'&&selection.code===s.code);
   if(cityStage&&!split){s.cityFill.attr('aria-hidden',null);bind(s.cityFill,s.cityItem,s.cityItem.count)}else hideArea(s.cityFill);
   s.boundary.attr('display',split?null:'none');
   // display prevents even a transition frame from painting hidden ward seams.
   s.group.attr('display',split?null:'none');
   s.group.attr('opacity',split?1:0).attr('pointer-events',split?'auto':'none');
   s.group.selectAll('path').attr('pointer-events',split?'auto':'none');
   s.group.attr('aria-hidden',split?null:'true');
   s.group.selectAll('path').each(function(d){const p=d3.select(this),item=s.list.find(w=>w.code===d.properties.code);if(split){p.attr('aria-hidden',null);bind(p,item,item.count);p.attr('pointer-events','auto');if(!item.count)p.on('click',e=>e.stopPropagation())}else hideArea(p)});
   s.outline.attr('display',cityStage&&!split?null:'none').attr('opacity',split?0:opacity.borders).attr('pointer-events','none');
   if(split)for(const item of s.list)candidates.push({...item,point:zoomState.apply(item.point),opacity:item.count?1:.5,fill:colour(item.count)});
  }
  for(const s of ghosts){
   // Remainder overrides may describe the wrong partition (e.g. TAMA in
   // Metro view). Parent labels always use the current area's naming rule.
   const name=s.city?(s.options[lang]||(lang==='ja'?names.cities.find(c=>c.en===s.city).ja:s.city)):mapName(s.id.replace(/-remainder$/,''));
   s.text=lang!=='ja'&&s.preset.case==='upper'?name.toUpperCase():name;s.watermark.attr('data-name',s.text);
   const a=zoomState.apply(s.bounds[0]),b=zoomState.apply(s.bounds[1]);
   const window=areaNameVisibility(s.bounds,nameViewport,zoomState.k),windowOpacity=window.handover*window.retirement;
   handovers.set(s.id,window.handover);
   s.watermark.attr('data-handover',window.handover).attr('data-visibility',0);
   const visible=!(s.id==='Hokkaido-remainder'&&(subprefecturesVisible||visibleCities.wards.has('01100')))&&windowOpacity>0&&a[0]<W&&b[0]>0&&a[1]<H-bottom&&b[1]>0;
   s.watermark.attr('display',visible?null:'none').attr('opacity',visible?s.preset.opacity*windowOpacity:0);
   s.watermark.selectAll('*').remove();
   if(!visible)continue;
   // Fit in eighth-octave zoom buckets, independent of camera translation.
   // Scale cached paths and advances together to preserve containment/margins.
   const bucket=2**(Math.floor(Math.log2(zoomState.k)*8)/8),ratio=zoomState.k/bucket;
   const widthKey=JSON.stringify([lang,s.text]);
   let widths=mapFrame.ghostWidths.get(widthKey);
   if(!widths){
    const probe=s.watermark.append('text').attr('font-size',100);
    widths=Array.from(s.text).map(ch=>{probe.text(ch);return (probe.node().getComputedTextLength?.()||probe.node().getBBox?.().width||(/[^\x00-\xff]/.test(ch)?100:/\s/.test(ch)?40:70))/100});probe.remove();
    mapFrame.ghostWidths.set(widthKey,widths);
   }
   const key=JSON.stringify([s.id,bucket,widthKey,widths]);
   let cached=mapFrame.ghostLayouts.get(key);
   if(!cached){
    const baseline=mapFrame.ghostBaselines[s.id]??=prefectureBaseline(s.rings,s.options);
    const scale=p=>p.map(v=>v*bucket);
    const layout=ghostGlyphLayout(baseline.map(scale),s.rings.map(r=>r.map(scale)),s.text,Math.min(70,32+bucket*2)*s.preset.size,lang==='ja',widths,{...s.options,preset:s.preset,wrapRings:s.parentRings?.map(r=>r.map(scale)),obstacles:(s.obstacles||[]).map(r=>r.map(scale))});
    cached={layout,points:layout.path?layout.path.slice(1).split('L').map(p=>p.split(',').map(Number)):[]};
    mapFrame.ghostLayouts.set(key,cached);
   }
   const glyphLayout=cached.layout,translate=p=>[p[0]*ratio+zoomState.x,p[1]*ratio+zoomState.y];
   {
    // Extent alone is insufficient when a pan leaves just a few letters in
    // view. Sum fractional glyph visibility for a continuous readability fade.
    const radius=glyphLayout.fontSize*ratio*.5;
    const readable=glyphLayout.glyphs.filter(g=>g.char.trim()).reduce((sum,g)=>{
     const [x,y]=translate(g.point),w=Math.max(1,2*radius);
     const share=Math.max(0,Math.min(W,x+radius)-Math.max(0,x-radius))*Math.max(0,Math.min(H-bottom,y+radius)-Math.max(0,y-radius))/(w*w);
     return sum+(blocked.some(o=>x>=o.x&&x<=o.x+o.w&&y>=o.y&&y<=o.y+o.h)?0:share);
    },0);
    const letters=Array.from(s.text).filter(ch=>ch.trim()).length,lo=Math.min(4,letters-1),hi=Math.min(5,letters),t=Math.max(0,Math.min(1,(readable-lo)/(hi-lo)));
    const readableOpacity=t*t*(3-2*t),entry=window.handover*readableOpacity;
    // Readability also fades a cropped ghost on exit. Its far-end retirement
    // must never restore the small name/count above the child labels.
    const handover=window.extent>=1?window.handover:entry,visibility=entry*window.retirement;
    handovers.set(s.id,handover);
    const faded=s.preset.opacity*visibility,opacity=faded<1e-6?0:faded;
    s.watermark.attr('data-handover',handover).attr('data-visibility',visibility);
    s.watermark.attr('opacity',opacity).attr('display',opacity>0?null:'none');
   }
   s.clip.attr('d',s.clipRings.map(r=>'M'+r.map(p=>zoomState.apply(p).join(',')).join('L')+'Z').join(''));
   s.parentClip?.attr('d',s.parentRings.map(r=>'M'+r.map(p=>zoomState.apply(p).join(',')).join('L')+'Z').join(''));
   s.baselinePath.attr('d',cached.points.map((p,i)=>(i?'L':'M')+translate(p).join(',')).join(''));
   // Glyphs keep their world coordinates within a zoom bucket. Cache only the
   // owning count keys; filters/themes still resolve fresh counts and colours.
   cached.samples??=new Map();const sampleKey=view+partitionKey;
   if(!cached.samples.has(sampleKey))cached.samples.set(sampleKey,glyphLayout.glyphs.map(glyph=>{
    const world=glyph.point.map(v=>v/bucket),point=proj.invert(world);
    const ward=s.city&&visibleCities.wards.has(s.code||coreCode(s.city))&&s.related[0].list.find(w=>d3.geoContains(w.f,point));
    const municipality=!ward&&ringAt(world,point);
    const city=!ward&&!municipality&&semantic.find(c=>visibleCities.has(c.code)&&!visibleCities.wards.has(c.code)&&d3.geoContains(c.union,point));
    const sub=!ward&&!municipality&&!city&&subprefecturesVisible&&extraItems.find(item=>!item.island&&d3.geoContains(item.f,point));
    const parent=!ward&&!municipality&&!city&&!sub&&items.find(item=>!item.inset&&d3.geoContains(item.f,point));
    return ward?'ward:'+ward.f.properties.code:municipality?'municipality:'+municipality.code:city?'city:'+city.code:sub?'subprefecture:'+sub.code:parent?.name;
   }));
   const samples=cached.samples.get(sampleKey);
   for(const [i,glyph] of glyphLayout.glyphs.entries()){
    const fill=colour(counts[samples[i]]||0);
    const centre=translate(glyph.point),radius=glyphLayout.fontSize*ratio*.8;
    const inShelf=blocked.some(o=>o.x===0&&o.w===W&&centre[0]+radius>o.x&&centre[0]-radius<o.x+o.w&&centre[1]+radius>o.y&&centre[1]-radius<o.y+o.h);
    s.watermark.append('text').attr('display',inShelf?'none':null).attr('font-size',glyphLayout.fontSize*ratio).attr('text-anchor','middle').attr('dominant-baseline','central').attr('data-centre',centre.join(',')).attr('data-fill',fill).style('fill',ghostInk(fill,s.preset.tint))
     .append('textPath').attr('href','#ghost-path-'+s.id).attr('startOffset',glyph.offset*ratio).text(glyph.char);
   }
  }
  for(const s of semantic){
   const item=s.cityItem,opacity=semanticOpacity(zoomState.k,s.span).borders*(1-(handovers.get(s.city)||0));
   // City labels exist only before wards split; city-only postings then live in panels.
   const count=counts['city:'+s.code]||0;
   if(visibleCities.has(s.code)&&!visibleCities.wards.has(s.code)&&opacity>0)candidates.push({...item,count,priority:-1,point:zoomState.apply(item.point),opacity:opacity*(count?1:.5),fill:colour(count)});
   // The perimeter target keeps the inclusive total reachable after handover.
   const active=visibleCities.has(s.code);
   bind(s.countTarget,item,item.count);s.countTarget.attr('display',active?null:'none').attr('pointer-events',active?'stroke':'none').attr('tabindex',active?0:-1).attr('aria-hidden',active?null:'true');if(!active)hideArea(s.countTarget);
  }
  for(const item of items){const count=item.name==='Tokyo'&&view==='prefecture'&&!visibleCities.has('13100')?(parentTotals.Tokyo||0):(counts[drill?item.code:item.name]||0),opacity=(count?1:.5)*(1-(handovers.get(item.name+'-remainder')||0));if(item.inset||subprefecturesVisible&&item.name==='Hokkaido'||!item.point.every(Number.isFinite)||opacity===0||(!count&&!drill&&zoomState.k<2.4))continue;candidates.push({...item,priority:view==='region'?3:view==='metro_area'&&names.metros.some(m=>m.en===item.name)?2:1,point:zoomState.apply(item.point),count,opacity,fill:colour(count)})}
  const measure=labels.append('g').attr('visibility','hidden').attr('pointer-events','none');
  // Distant areas cannot reach this viewport even with callout offsets. Avoid
  // measuring and probing hundreds of offscreen two-line municipality labels.
  const sized=candidates.filter(c=>{const a=zoomState.apply(c.bounds[0]),b=zoomState.apply(c.bounds[1]),margin=1024;return a[0]<W+margin&&b[0]>-margin&&a[1]<H+margin&&b[1]>-margin}).map(c=>{
   const text=c.labelCity?cityName(c.name):mapName(c.name,c.city||drill,c.code),lines=c.labelCity&&lang==='en'&&cityHasPrefectureName(c.name,names)?[c.name,'City']:[text];
   if(c.count)lines.push(String(c.count));
   const lineMetrics=lines.map((line,i)=>{
    const offset=(i-(lines.length-1)/2)*16;
    const span=measure.append('text').attr('class','map-label').attr('text-anchor','middle').attr('dominant-baseline','middle').attr('x',0).attr('y',offset).text(line);
    if(c.count&&i===lines.length-1)span.style('font-weight',750);
    const b=span.node().getBBox?.();
    const w=Array.from(line).reduce((sum,ch)=>sum+(/\s/.test(ch)?3.5:ch.charCodeAt(0)>255?12:7),0);
    return b?.width>0?{x:b.x,y:b.y,w:b.width,h:b.height}:{x:-w/2,y:offset-8,w,h:16};
   });
   const x0=Math.min(...lineMetrics.map(b=>b.x)),y0=Math.min(...lineMetrics.map(b=>b.y));
   const textBounds={x:x0,y:y0,w:Math.max(...lineMetrics.map(b=>b.x+b.w))-x0,h:Math.max(...lineMetrics.map(b=>b.y+b.h))-y0};
   const shape=labelShape(c.labelFeature||c.f),rings=shape.rings;
   if(!shape.alternatives){shape.alternatives=[];for(let row=1;row<12;row++)for(let col=1;col<12;col++){
    const p=[c.bounds[0][0]+(c.bounds[1][0]-c.bounds[0][0])*col/12,c.bounds[0][1]+(c.bounds[1][1]-c.bounds[0][1])*row/12];
    if(insideRings(p,rings))shape.alternatives.push(p);
   }}
   const alternativePoints=shape.alternatives.map(p=>zoomState.apply(p));
   // Country-fit metro/region names may sit just outside their narrow land,
   // connected to their pole; smaller area and ward names stay on their land.
   return {...c,count:Number(c.count)||0,text,lines,textBounds,reposition:true,keepInside:!!c.labelFeature||(c.priority||0)<2,boxInside:!!c.labelCity,alternativePoints,constraint:c.priority>=2?textBounds.w/Math.max(1,(c.bounds[1][0]-c.bounds[0][0])*zoomState.k):(c.city||drill)&&c.count?textBounds.w*textBounds.h/Math.max(1,shape.area*zoomState.k**2):0,containsPoint:p=>{const world=zoomState.invert(p);return insideRings(world,rings)&&(c.code||c.city||c.labelCity||drill||!ringAt(world,proj.invert(world)))}};
  });
  measure.remove();
  const placed=placeLabels(sized,[[6,6],[W-6,H-6]],blocked);
  const key=c=>`${c.code||c.city||(c.labelCity?'city':null)||drill||'main'}:${c.name}`,visible=new Set(placed.map(key));
  for(const [id,g] of labelNodes)if(!visible.has(id)){
   labelNodes.delete(id);g.attr('opacity',0).attr('pointer-events','none').attr('role',null).attr('tabindex',null).attr('aria-hidden','true');g.selectAll('.map-label').attr('class','map-label-leaving');
   setTimeout(()=>g.remove(),matchMedia('(prefers-reduced-motion:reduce)').matches?0:200);
  }
  for(const c of placed){const [x,y]=c.point,ink=labelInk(c.fill),id=key(c);let g=labelNodes.get(id);
   if(!g){g=labels.append('g');labelNodes.set(id,g)}
   g.selectAll('*').remove();g.attr('class',`map-label-item${c.count?' label-button':''}`).attr('opacity',c.opacity).attr('pointer-events',null).attr('role',null).attr('tabindex',null);
   if(c.leader)g.append('line').attr('class','label-link').attr('x1',c.leader[0][0]).attr('y1',c.leader[0][1]).attr('x2',c.leader[1][0]).attr('y2',c.leader[1][1]).attr('pointer-events','none');
   if(c.count){g.append('rect').attr('x',c.hitBox.x).attr('y',c.hitBox.y).attr('width',c.hitBox.w).attr('height',c.hitBox.h).attr('fill','transparent');g.attr('role','button').attr('tabindex',0).attr('aria-label',`${(()=>{const title=insightTitle(c.name,c.city||drill,c.labelCity?'city':c.selectionView||view,c.code);return title.oneLine||title.line1})()}: ${c.count}`).on('click',e=>activate(e,c)).on('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate(e,c)}}).on('pointerenter',event=>highlight(c,!overLake(event))).on('pointermove',event=>highlight(c,!overLake(event))).on('pointerleave',()=>highlight(c,false)).on('focus',()=>highlight(c,true)).on('blur',()=>highlight(c,false))}else g.attr('pointer-events','none');
   const text=g.append('text').attr('class','map-label').attr('data-area',c.name).attr('data-label-kind',c.labelCity?'city':c.city||drill?'ward':'area').attr('data-city',c.city||null).attr('data-code',c.code||null).attr('data-anchor',zoomState.apply(anchor(c.labelFeature||c.f)).join(',')).attr('data-box',JSON.stringify({x:x+c.textBounds.x,y:y+c.textBounds.y,w:c.textBounds.w,h:c.textBounds.h})).attr('x',x).attr('y',y).attr('text-anchor','middle').attr('dominant-baseline','middle').style('fill',ink.fill).style('stroke',ink.halo);
   c.lines.forEach((line,i)=>text.append('tspan').attr('class',c.count&&i===c.lines.length-1?'label-count':'label-name').attr('x',x).attr('y',y+(i-(c.lines.length-1)/2)*16).text(line));
  }
  hits.selectAll('circle').attr('r',22/zoomState.k);
  selectedOutline.attr('d',selection?.whole&&selectionGeometry(selection)?path(selectionGeometry(selection)):null);
  if(selection?.whole)selectedOutline.raise();else borderLayer.raise();
  $('#zoom-percent').textContent=`${Math.round(zoomState.k*100)}%`;
 };
 // Full-stage bounds are independent of transient overlay panels. Preserve the
 // resize translation at 100%, and never refit the retained base projection.
 const panViewport=countryLayout(W,H,{mobile,top:mobile?(H<500?110:215):215,overlays}).viewport;
 const visible=()=>{
  const stage=node.getBoundingClientRect?.();if(!stage)return panViewport;
  const selectors=['.map-card','.map-footer','.map-zoom'];
  if(!$('#details').hidden)selectors.push('#details');
  if(isMobile()?document.body.classList.contains('mobile-filters'):!document.body.classList.contains('filters-collapsed'))selectors.push('#filters');
  const boxes=selectors.map(s=>$(s)).filter(n=>!n.hidden&&n.getBoundingClientRect).map(n=>{const r=n.getBoundingClientRect();return {x:r.left-stage.left,y:r.top-stage.top,w:r.width,h:r.height}});
  return visibleBox([[0,0],[W,H]],boxes);
 };
 const fitBox=()=>{const rect=node.getBoundingClientRect?.();return rect?.width>0&&rect?.height>0?visible():countryLayout(W,H,{mobile,top,overlays,leftPanel:mobile||$('#details').hidden?0:panelWidth('#details',430)+18,rightPanel:mobile?0:document.body.classList.contains('filters-collapsed')?44:panelWidth('#filters',310)}).viewport};
 let borderSize='',family;
 preparePanBorder=()=>{
  const box=visible();
  const width=box[1][0]-box[0][0],height=box[1][1]-box[0][1],size=`${width}/${height}`;
  if(size!==borderSize){
   family=adaptivePanBorder(mapFrame.border,mapFrame.rings,{width,height,unitsPerKm:proj.scale()/6371/Math.cos(37*Math.PI/180),contours:d3.contours,project:proj});borderSize=size;
  }
  if(debugBorder)content.select('.pan-border-debug').attr('d',borderPath(family.at(zoomState.k)));
 };
 clearTimeout(borderTimer);preparePanBorder();
 mapFrame.effectiveBorder=k=>family.at(k);
 const constrain=panConstraint(mapFrame.effectiveBorder,panViewport,{x:(W-mapFrame.initialWidth)/2,y:(H-mapFrame.initialHeight)/2},visible);
 // Explicit area fits may need less than 100% in the narrow space between a
 // mobile header and sheet. Keep the offshore wall, without the country-fit pin.
 const constrainSelection=panConstraint(mapFrame.effectiveBorder,panViewport,{x:0,y:0},visible,{countryFit:false});
 const dragConstrain=panConstraint(mapFrame.effectiveBorder,panViewport,{x:(W-mapFrame.initialWidth)/2,y:(H-mapFrame.initialHeight)/2},visible,{continuous:true});
 let restoring=false,gesture=false,springing=false,gestureTarget;
 const hard=transform=>constrain(transform,[[0,0],[W,H]],mapFrame.bounds);
 const settle=()=>{
  gesture=false;mapGestureActive=false;stopMapSpring();
  const target=gestureTarget||hard(zoomState);gestureTarget=null;
  if(Math.hypot(target.x-zoomState.x,target.y-zoomState.y)<1e-6)return;
  const apply=transform=>{springing=true;svg.call(zoom.transform,transform);springing=false};
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)apply(target);
  else stopMapSpring=springBack(zoomState,target,apply);
 };
 zoom=d3.zoom().extent([[0,0],[W,H]]).scaleExtent([1,80]).translateExtent(mapFrame.bounds)
 .constrain((transform,extent,bounds)=>gesture?transform:constrain(transform,extent,bounds))
 .on('start',event=>{
  if(springing||restoring)return;if(event.sourceEvent){stopCamera();mapGestureActive=true}
  stopMapSpring();gesture=!!event.sourceEvent;gestureTarget=null;dragConstrain.reset();
 }).on('zoom',event=>{
  lastMapMotion=Date.now();
  // Gesture candidates stay raw until this one application of resistance.
  // Programmatic zoom.transform bypasses d3's constraint, so enforce it here.
  if(gesture&&event.sourceEvent)gestureTarget=dragConstrain(event.transform,null,mapFrame.bounds);
  const bounded=restoring||springing||cameraApplying?event.transform:gesture&&event.sourceEvent?rubberBand(event.transform,gestureTarget,[[0,0],[W,H]]):hard(event.transform);
  node.__zoom=bounded;zoomState=bounded;
  content.attr('transform',zoomState);lakeLayer.attr('transform',zoomState);screenLakeMask.attr('transform',zoomState);if(debugBorder)content.select('.pan-border-debug').attr('d',borderPath(mapFrame.effectiveBorder(zoomState.k)));$('#map-tooltip').hidden=true;if(!cameraFlying)drawLabels();
 }).on('end',event=>{if(event.sourceEvent)mapGestureActive=false;if(!restoring&&!springing&&gesture&&event.sourceEvent)settle()});
 // scaleBy/translateBy also go through transform. Clear gesture mode here:
 // d3 can reuse an active mouse/touch gesture for a simultaneous button/key call.
 const transform=zoom.transform;
 zoom.transform=function(...args){
  if(!restoring&&!springing){if(!cameraApplying)stopCamera();mapGestureActive=false;gesture=false;gestureTarget=null;stopMapSpring()}
  return transform.apply(this,args);
 };
 svg.on('pointerup.spring pointercancel.spring',event=>{if(gesture&&event.pointerType!=='touch')settle()});
 svg.on('keydown.pan',event=>{
  if(event.target!==node||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
  event.preventDefault();const step=(event.shiftKey?120:48)/zoomState.k;
  svg.call(zoom.translateBy,event.key==='ArrowLeft'?step:event.key==='ArrowRight'?-step:0,event.key==='ArrowUp'?step:event.key==='ArrowDown'?-step:0);
 });
 if(layoutChanged||frameCreated)zoomState=hard(zoomState);
 svg.call(zoom).on('dblclick.zoom',null).on('click.close',()=>closeDetails());restoring=true;svg.call(zoom.transform,zoomState);restoring=false;
 zoomToData=(refit=true)=>{
  // Explicit fit commands may refresh the base frame after a window resize.
  if(refit){mapFrame=null;zoomState=d3.zoomIdentity;renderMap();zoomToData(false);return}
  const bounds=dataBounds(items.map(item=>({...item,name:drill?item.code:item.name})),counts)||(drill?dataBounds(items,Object.fromEntries(items.map(item=>[item.name,1]))):null);
  const fit=fitData(bounds,fitBox(),{maxZoom:drill?80:4});svg.call(zoom.transform,d3.zoomIdentity.translate(fit.x,fit.y).scale(fit.k));
 };
 fitSelection=area=>{
  const f=selectionFitGeometry(area);if(!f)return;
  const fit=fitData(path.bounds(f),fitBox(),{minZoom:.01,maxZoom:80});stopCamera();
  preparePanBorder();
  const target=constrainSelection(d3.zoomIdentity.translate(fit.x,fit.y).scale(fit.k),[[0,0],[W,H]],mapFrame.bounds);
  const apply=v=>{cameraApplying=true;try{svg.call(zoom.transform,d3.zoomIdentity.translate(v.x,v.y).scale(v.k))}finally{cameraApplying=false}};
  if(matchMedia('(prefers-reduced-motion:reduce)').matches){apply(target);return}
  cameraFlying=true;
  // Transform retained SVG only; subdivisions, loads and labels settle at arrival.
  const finish=()=>{cameraFlying=false;stopCamera=()=>{};if(geometryRenderPending)flushGeometryRender();else drawLabels()};
  const cancel=animateCamera(zoomState,target,apply,{centre:[W/2,H/2],onEnd:finish});
  stopCamera=()=>{cancel();cameraFlying=false;stopCamera=()=>{}};

 };
}
function regionNote(){const counts=groupCounts(filtered,'prefecture',filters.location,geography);const parts=names.prefectures.filter(p=>p.region==='Kyushu-Okinawa'&&counts[p.en]).map(p=>`${areaName(p.en)} ${counts[p.en]}`);return parts.length?` · ${t('regionBreakdown')}: ${parts.join(', ')}`:''}

function quickJump(event){
 const name=event.currentTarget.dataset.area;
 if(drill)selectArea(names.wards.find(w=>w.code===name).en,drill,view,name,false,false);
 else selectWholeArea({name,view,code:selectionCode(name,null,view,null)},false);
}
function renderQuickAreas(quickNames,quickTotals){
 // Retain native button nodes and focus through lazy geometry redraws. Neither
 // these nodes nor their handler may capture a retired renderMap/SVG frame.
 const root=$('#quick-areas'),previous=new Map(all('#quick-areas button').map(b=>[b.dataset.area,b]));
 const buttons=quickNames.map(name=>{
  const label=drill?areaName(null,drill,name):mapName(name),count=quickTotals[name]||0;
  const button=previous.get(name)||el('button',{type:'button','data-area':name},[el('span',{class:'quick-name'}),' ',el('span',{class:'quick-count'})]);
  button.title=`${label} ${count}`;button.querySelector('.quick-name').textContent=label;button.querySelector('.quick-count').textContent=count;button.onclick=quickJump;
  return button;
 });
 if(buttons.length!==root.children.length||buttons.some((b,i)=>b!==root.children[i]))root.replaceChildren(...buttons);
}
function selectArea(name,city=drill,selectionView=view,code=null,whole=false,focus=true){
 if(!isMobile()&&innerWidth<1280&&!document.body.classList.contains('filters-collapsed')){autoCollapsed=true;document.body.classList.add('filters-collapsed');}
 code=selectionCode(name,city,selectionView,code);
 returnFocus=document.activeElement;selection={view:city?'ward':selectionView,name,...(city?{city}:{}),...(code?{code}:{}),...(whole||selectionView==='city'?{whole:true}:{})};
 document.body.classList.remove('mobile-filters');$('#details').hidden=false;$('#details').dataset.snap='half';renderDetails();
 if(focus)$('#detail-title').focus({preventScroll:true});d3.selectAll('.area,.region-inset,.ward-area,.municipality-area,.merged-city,.city-stage').classed('selected',function(d){return (code?d.properties.code===code:d.properties.en===name)&&(city?this.classList.contains('ward-area')?this.parentNode.getAttribute('data-city')===city:!!drill:!this.classList.contains('ward-area'))});
 queuePanBorder();
}
function selectionGeometry(area){
 const base=topologies.prefectures;
 if(area.view==='prefecture')return layerFeatures(base,'areas').find(f=>f.properties.code===area.code);
 if(area.view==='city')return layerFeatures(base,'cities').find(f=>f.properties.code===area.code);
 if(area.view==='region'){const gs=base.objects.areas.geometries.filter(g=>g.properties.region===area.name);return {type:'Feature',geometry:topojson.merge(base,gs)}}
 if(area.view==='metro_area')return ['metros','remainders'].flatMap(k=>layerFeatures(base,k)).find(f=>f.properties.en===area.name);
 if(area.view==='subprefecture')return topologies.subprefectures&&layerFeatures(topologies.subprefectures,'areas').find(f=>f.id===area.code);
 return null;
}
function selectionFitGeometry(area){
 let f=selectionGeometry(area);if(!f)return null;
 if(['prefecture','region'].includes(area.view)){
  // Fit Tokyo's mainland and omit the Northern Territories. These are separate
  // source polygons; selection, panel totals and the outline still use all land.
  // Apply this to regions too, so Kanto does not centre over the offshore chain.
  const base=topologies.prefectures,arcId=a=>a<0?~a:a;
  const excluded=new Set(base.objects.islands.geometries.filter(g=>g.properties.prefecture==='01').flatMap(g=>g.arcs.flat(Infinity).map(arcId)));
  const gs=base.objects.areas.geometries.filter(g=>area.view==='region'?g.properties.region===area.name:g.properties.code===area.code).map(g=>({...g,arcs:g.arcs.filter(p=>g.properties.code==='13'?topojson.feature(base,{type:'Polygon',arcs:p}).geometry.coordinates[0].some(c=>c[1]>=35):!p.flat(Infinity).every(a=>excluded.has(arcId(a))))}));
  f=area.view==='region'?{type:'Feature',geometry:topojson.merge(base,gs)}:topojson.feature(base,gs[0]);
 }
 // Shared by quick jumps and title links. Okinawa falls back to its own geometry.
 const land=mainLand(f);return land.geometry.coordinates.length?land:f;
}
function selectWholeArea(area,focus=true){
 stopCamera();if(drill){drill=null;renderMap()}
 selectArea(area.name,null,area.view,area.code||null,true,focus);fitSelection(selection);
}
function renderPlaceTitle(title){
 const heading=$('#detail-title'),parentLine=$('#detail-parent-city'),subtitle=$('#detail-subtitle');heading.replaceChildren();parentLine.replaceChildren();subtitle.replaceChildren();
 const button=(text,area)=>el('button',{type:'button',class:'place-link',text,onclick:()=>selectWholeArea(area)});
 const parent=locationByCode(selection.code,geography);
 heading.textContent=title.line1;
 if(title.parentCity&&parent)parentLine.append(button(title.parentCity,{view:'city',name:parent.city,code:parent.municipality_code}));
 parentLine.hidden=!title.parentCity;
 if(['ward','city','municipality','subprefecture'].includes(selection.view)){
  const pref=names.prefectures.find(p=>p.code===(selection.view==='subprefecture'?'01':parent?.prefecture_code));
  if(pref)subtitle.append(button(title.line2,{view:'prefecture',name:pref.en,code:pref.code}));else subtitle.textContent=title.line2;
 }else if(selection.view==='metro_area'&&names.metros.some(m=>m.en===selection.name)){
  const prefix=lang==='ja'?'大都市圏 · ':'Metro area · ';subtitle.append(prefix);
  const prefTitles=title.line2.slice(prefix.length).split(lang==='ja'?'、':', ');
  prefTitles.forEach((label,i)=>{if(i)subtitle.append(lang==='ja'?'、':', ');const pref=names.prefectures.find(p=>(lang==='ja'?p.ja:p.en)===label);subtitle.append(pref?button(label,{view:'prefecture',name:pref.en,code:pref.code}):label)});
 }else if(title.line2){const pref=names.prefectures.find(p=>p.code===selection.code);if(pref)subtitle.append(button(title.line2,{view:'region',name:pref.region}));else subtitle.textContent=title.line2}
 subtitle.hidden=!title.line2;
}
function closeDetails(restore=false){
 stopCamera();
 $('#details').hidden=true;selection=null;
 if(autoCollapsed){autoCollapsed=false;document.body.classList.remove('filters-collapsed');}d3.selectAll('.area,.region-inset,.ward-area,.municipality-area,.merged-city,.city-stage').classed('selected',false);
 if(restore)(returnFocus?.isConnected?returnFocus:$('#map')).focus({preventScroll:true});
 queuePanBorder();
}
// Fixed screen span: smaller cities reach readable wards later. Calibrate from
// Tokyo's current projection so Tokyo/Osaka retain their familiar ~25 scale.
function citySplitThreshold(city,span){
 // Keep the pixel-based timing, with wards at least 1.6 times the city stage.
 const afterStage=1.6*cityStageZoom(span);
 // Saitama's adjoining belt (including Warabi) opens with the 23 wards.
 if(['Tokyo','Osaka','Saitama'].includes(city))return Math.max(WARD_SPLIT_ZOOM,afterStage);
 const path=d3.geoPath(mapFrame.projection),cities=layerFeatures(topologies.prefectures,'cities');
 const spans=cities.filter(f=>['Tokyo','Osaka'].includes(f.properties.en)).map(f=>{const b=path.bounds(f);return Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1])});
 return Math.max(afterStage,8,Math.min(72,WARD_SPLIT_ZOOM*Math.min(...spans)/span));
}
function municipalitySplitThreshold(span,coreCities=[]){
 const path=d3.geoPath(mapFrame.projection),spans=layerFeatures(topologies.prefectures,'cities').filter(f=>['Tokyo','Osaka'].includes(f.properties.en)).map(f=>{const b=path.bounds(f);return Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1])});
 // Same readable screen span as the ward split, without a maximum zoom cap:
 // tiny municipalities must not appear merely because the camera hit a limit.
 const own=Math.max(SPLIT_FLOOR_ZOOM,8,WARD_SPLIT_ZOOM*Math.min(...spans)/span);
 return Math.min(own,...coreCities.map(city=>{const f=layerFeatures(topologies.prefectures,'cities').find(f=>f.properties.en===city),b=path.bounds(f);return citySplitThreshold(city,Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1]))}));
}
async function ensureRings(){
 if(topologies.rings)return topologies.rings;
 if(!ringLoad)ringLoad=loadJSON('geo/'+manifest.rings.url).then(topo=>{topologies.rings=topo;if(!drill&&view!=='region')drawLabels?.();return topo}).catch(e=>{ringLoad=null;console.error(e);return null});
 return ringLoad;
}
async function ensureSubprefectures(immediate=true){
 if(topologies.subprefectures){if(immediate&&geometryRenderPending&&!cameraFlying)flushGeometryRender();return topologies.subprefectures}
 if(!subprefectureLoad)subprefectureLoad=loadJSON('geo/hokkaido-subprefectures.topo.json').then(topo=>{topologies.subprefectures=topo;geometryReady(immediate);return topo}).catch(e=>{subprefectureLoad=null;console.error(e)});
 return subprefectureLoad;
}
async function ensureLakes(immediate=true){
 if(topologies.allLakes){if(immediate&&geometryRenderPending&&!cameraFlying)flushGeometryRender();return topologies.lakes}
 if(!lakeLoad)lakeLoad=loadJSON('geo/lakes.topo.json').then(topo=>{topologies.lakes=topo;topologies.allLakes=true;geometryReady(immediate);return topo}).catch(e=>{lakeLoad=null;console.error(e)});
 return lakeLoad;
}
async function ensureCity(city){
 const ringsReady=SPLIT_RINGS>0?ensureRings():Promise.resolve();
 if(topologies[city]){await ringsReady;return topologies[city]}
 if(!cityLoads.has(city)){const entry=manifest.wards.find(c=>c.en===city);cityLoads.set(city,Promise.all([ringsReady,loadJSON('geo/'+entry.url)]).then(([,topo])=>{topologies[city]=topo;if(view!=='region')drawLabels?.();return topo}).catch(e=>{cityLoads.delete(city);console.error(e);return null}))}
 return cityLoads.get(city);
}
function startDrill(city){if(!topologies[city])return ensureCity(city).then(topo=>{if(topo)startDrill(city)});drill=city;closeDetails();renderMap();zoomToData(false);$('#back').focus()}

function barList(rows,key){
 const list=el('div'),stats=frequencies(rows,key),max=Math.max(1,...stats.map(s=>s[1]));
 for(const[value,n]of stats){const row=el('div',{class:'bar-row',style:`--bar:${n/max*100}%`},[el('span',{text:cat(value)}),el('b',{text:`${n} · ${rows.length?Math.round(n/rows.length*100):0}%`}),el('i',{'aria-hidden':'true'})]);list.append(row)}
 if(!stats.length)list.append(el('p',{class:'muted',text:t('none')}));return list;
}
function detailSection(title){const section=el('section',{class:'detail-section'},[el('h3',{text:title})]);$('#detail-content').append(section);return section}
function selectionPrefectures(area){
 if(area.view==='municipality')return [area.code.slice(0,2)];
 if(area.view==='city')return [area.code.slice(0,2)];
 if(area.city)return [area.code.slice(0,2)];
 if(area.view==='prefecture')return [area.code];
 if(area.view!=='metro_area')return [];
 const feature=['metros','remainders'].flatMap(k=>layerFeatures(topologies.prefectures,k)).find(f=>f.properties.en===area.name);
 if(feature?.properties.prefecture)return [feature.properties.prefecture];
 return [...new Set(topologies.prefectures.objects.metroParts.geometries.filter(g=>g.properties.metro_id===feature?.properties.id).map(g=>g.properties.prefecture))];
}
function renderDetails(){
 if(!selection)return;
 const selected=!selection.whole&&!drill&&['prefecture','metro_area','region','subprefecture'].includes(selection.view)?{...selection,mapView:view,visibleKey:selection.view==='subprefecture'?'subprefecture:'+selection.code:selection.name,municipalities:visibleMunicipalities,cities:visibleCities}:selection;
 const rows=areaRows(filtered,selected,filters.location,geography,names),root=$('#detail-content');root.replaceChildren();
 const title=selection.view==='elsewhere'?{line1:`${cityName(selection.city)} · ${t('elsewhere')}`,line2:''}:insightTitle(selection.name,selection.city||drill,selection.view,selection.code,selection.whole);
 renderPlaceTitle(title);
 const parent=locationByCode(selection.code,geography);
 if(parent?.wards?.length&&['ward','city'].includes(selection.view)){
  const n=wardNotStatedCounts(filtered,filters.location,geography)[parent.municipality_code]||0;
  const city=lang==='ja'?parent.full_ja:parent.municipality_code==='13100'?'Tokyo City (23 wards)':parent.city+' City';
  root.append(el('p',{class:'muted ward-not-stated',text:selection.view==='city'?(lang==='ja'?`区の記載なし：${n}件`:`Ward not stated: ${n} postings`):(lang==='ja'?`+ ${city}で区の記載がない求人${n}件`:`+ ${n} postings in ${city} with no ward stated`)}));
 }

 root.append(el('div',{class:'area-total'},[el('strong',{text:rows.length}),el('span',{text:t('share',{share:filtered.length?(rows.length/filtered.length*100).toFixed(1):'0.0'})})]));
 const pref=names.prefectures.find(p=>p.en===selection.name);
 if(!selection.whole&&pref&&isShownAsRemainder(selection,selection.view)){
  const area={view:'prefecture',name:pref.en,code:pref.code},total=areaRows(filtered,area,filters.location,geography,names).length;
  root.append(el('p',{class:'muted whole-prefecture-total'},[el('button',{type:'button',class:'place-link',text:lang==='ja'?'都道府県全体':'Whole prefecture',onclick:()=>selectWholeArea(area)}),lang==='ja'?`：${total}件`:`: ${total} postings`]));
 }
 if(!selection.whole&&selection.view==='metro_area'&&!selection.city&&names.metros.some(m=>m.en===selection.name)&&isShownAsRemainder(selection,selection.view)){
  const m=names.metros.find(m=>m.en===selection.name),members=geography.filter(g=>g.municipality_code&&g.metro_area===m.en&&!g.ward_code&&!visibleMunicipalities.has(g.municipality_code)&&!visibleCities.has(g.municipality_code)),n=new Set(members.map(g=>g.municipality_code)).size;
  const total=areaRows(filtered,selection,filters.location,geography,names).length;
  root.append(el('p',{class:'muted metro-remainder-note',text:lang==='ja'?`${m.ja}のうち、この倍率で個別表示されていない市区町村：${n}`:`${m.en} members not shown separately at this zoom: ${n} municipalities`}),el('p',{class:'muted whole-metro-total',text:lang==='ja'?`大都市圏全体：${total}件`:`Whole metro: ${total} postings`}));
 }
 if(selection.view==='elsewhere')root.append(el('p',{class:'muted',text:t('elsewhereHelp')}));
 if(selection.name==='Kyushu-Okinawa')root.append(el('p',{class:'muted',text:regionNote().replace(/^ · /,'')}));
 if(!selection.whole&&selection.view==='metro_area'&&!selection.city&&isShownAsRemainder(selection,selection.view)){const rest=names.remainders.find(r=>r.en===selection.name),ids=rest?.metro_ids||pref?.metros||[];if(pref&&ids.length){const metros=ids.map(id=>{const m=names.metros.find(m=>m.id===id);return lang==='ja'?m.ja:m.en});root.append(el('p',{class:'muted remainder-note',text:lang==='ja'?`${pref.ja}の一部は${metros.join('・')}に含まれます。このエリアは残りの地域を表示します。`:`Partly in the ${metros.join(' and ')} metro areas; this area shows the rest of ${pref.en}.`}))}}
 const areaPrefs=selectionPrefectures(selection);
 if(view==='metro_area'){const buckets=cityNotStated(filtered,filters.location,geography);for(const code of areaPrefs){const pref=names.prefectures.find(p=>p.code===code);if(buckets[pref.en])root.append(el('p',{class:'muted city-not-stated',text:t('cityNotStated',{n:buckets[pref.en],prefecture:areaName(pref.en,null,null,true)})}))}}
 const explore=el('div',{class:'explore-wards'});
 if(!drill&&['prefecture','metro_area'].includes(selection.view))for(const entry of manifest.wards){
  const location=geography.find(g=>g.municipality_code===entry.city_code);
  if(selection.view==='prefecture'?areaPrefs.includes(entry.city_code.slice(0,2)):location?.metro_area===selection.name)explore.append(el('button',{class:'primary',text:t('drillCity',{city:cityName(entry.en)}),onclick:()=>startDrill(entry.en)}));
 }
 if(explore.children.length)root.append(explore);
 const salary=detailSection(t('salary')),lo=median(rows,'salary_min_m'),hi=median(rows,'salary_max_m');salary.append(el('p',{class:'salary-median',title:t('medianHelp'),text:`${t('medians')}: ${lo==null?'—':+lo.toFixed(2)} / ${hi==null?'—':+hi.toFixed(2)} (${rows.filter(p=>p.salary_min_m!=null).length} / ${rows.filter(p=>p.salary_max_m!=null).length})`}),barList(rows,'salary_band'));
 const skillSection=detailSection(t('skills')),control=el('div',{class:'threshold'}),select=el('select',{'aria-label':t('skills'),title:t('thresholdHelp')});
 for(const mode of ['top','percent','pareto']){const opt=el('option',{value:mode,text:t(mode)});opt.selected=threshold.mode===mode;select.append(opt)}
 const number=el('input',{type:'number',min:1,max:threshold.mode==='top'?84:100,value:threshold.value,'aria-label':t(threshold.mode),title:t('thresholdHelp')});
 const lists=el('div');
 const drawSkills=()=>{lists.replaceChildren();for(const kind of ['must','welcome']){const stats=thresholdSkills(skillStats(rows,skills,kind),threshold.mode,threshold.value);lists.append(el('h3',{class:'skill-heading',text:t(kind)}));if(!stats.length)lists.append(el('p',{class:'muted',text:t('none')}));for(const s of stats)lists.append(el('div',{class:'bar-row',style:`--bar:${s.percent}%`},[el('span',{text:cat(s.skill)}),el('b',{text:`${s.count} · ${s.percent.toFixed(1)}%`}),el('i',{'aria-hidden':'true'})]));}};
 select.addEventListener('change',()=>{threshold.mode=select.value;threshold.value=threshold.mode==='top'?10:80;number.value=threshold.value;number.max=threshold.mode==='top'?84:100;number.setAttribute('aria-label',t(threshold.mode));drawSkills()});number.addEventListener('input',()=>{threshold.value=Math.max(1,Math.min(Number(number.max),Number(number.value)||1));drawSkills()});
 control.append(select,number,el('details',{class:'threshold-help'},[el('summary',{text:lang==='ja'?'集計方法':'How thresholds work'}),el('p',{text:t('thresholdHelp')})]));skillSection.append(control,lists);drawSkills();
 for(const key of ['years_bucket','jp_level','en_level','jlpt_required','toeic_required','company_origin','industry','data_domain_clean','role_family','employment_type_jp','employment_source','transfer_risk','work_style',...(subject().type==='keyword'?['focus_duty']:[])])detailSection(t(key)).append(barList(rows,key));
 const companies=detailSection(t('topCompanies'));for(const[name,n]of frequencies(rows,'company_clean').slice(0,10))companies.append(el('div',{class:'company-row'},[el('span',{text:cat(name)}),el('b',{text:n})]));
 const jobs=detailSection(`${t('originalLinks')} (${rows.length})`);for(const p of rows){const a=el('article',{class:'posting-card'}),url=safeLink(p.url);a.append(el(url?'a':'strong',{...(url?{href:url,target:'_blank',rel:'noopener noreferrer',title:t('openOriginal')}:{}),text:unknown(p.title)?(lang==='ja'?'???????':'Job title not stated'):p.title}),el('p',{text:postingMeta(p,lang,cat)}));jobs.append(a)}
}

function buildAbout(){
 const root=$('#about-content');root.replaceChildren();
 if(localFiles)root.append(el('p',{class:'privacy-note',text:t('localMethod')}));
 const stats=el('div',{class:'about-stats'});for(const[n,key]of [[meta.postings,'public'],[meta.canonical_skills,'canonical'],[meta.skill_rows,'mentioned']])stats.append(el('div',{},[el('strong',{text:n.toLocaleString()}),el('span',{text:t(key)})]));root.append(stats);
 for(const[title,body]of [['methodTitle','method'],['locationTitle','assumption'],['limitsTitle','dataLimitation'],['mapCreditTitle','mapCredit']])root.append(el('h3',{text:t(title)}),el('p',{text:t(body)}));
 root.append(el('p',{},[el('a',{href:'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html',target:'_blank',rel:'noopener noreferrer',text:lang==='ja'?'国土数値情報（行政区域）':'MLIT · Administrative Areas'}),document.createTextNode(' · '),el('a',{href:'geo/SOURCES.md',target:'_blank',rel:'noopener noreferrer',text:lang==='ja'?'出典・加工の詳細':'Sources & processing'}),document.createTextNode(' · '),el('a',{href:'vendor/LICENSES.md',target:'_blank',rel:'noopener noreferrer',text:lang==='ja'?'ライブラリのライセンス':'Library licenses'})]));
 root.append(el('p',{},[el('a',{href:'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html',target:'_blank',rel:'noopener noreferrer',text:lang==='ja'?'出典：国土数値情報（湖沼データ、2005年）（国土交通省）':'Source: MLIT National Land Numerical Information, Lakes (2005)'}),lang==='ja'?'。2026年11月29日取得。Japan Job Atlasが選別・簡略化して作成。':' Retrieved 2026-11-29; selected and simplified by Japan Job Atlas.']));
}
function buildSchema(){
 const root=$('#schema-table');root.replaceChildren();
 for(const [key,defs]of [['schemaPosting',schema.columns],['schemaSkills',schema.skills]]){
  root.append(el('h3',{text:t(key)}));const table=el('table'),head=el('tr');for(const k of ['schemaColumn','schemaType','schemaAllowed'])head.append(el('th',{scope:'col',text:t(k)}));table.append(el('thead',{},[head]));const body=el('tbody');
  for(const[k,d]of Object.entries(defs)){const type=lang==='ja'?({'string':'文字列','number':'数値','list (semicolon separated)':'リスト（セミコロン区切り）'}[d.type]||d.type):d.type;body.append(el('tr',{},[el('td',{},[el('code',{text:k})]),el('td',{text:`${type} · ${t(d.required?'required':'optional')}`}),el('td',{text:d.allowed?d.allowed.map(v=>{const ward=k.endsWith('_ward')?names.wards.find(n=>n.en===v):null;return lang==='ja'?`${v} (${ward?.ja||cat(v)})`:v}).join(' / '):t('freeText')})]))}table.append(body);root.append(table);
 }
}
function openDialog(id){document.body.classList.remove('menu-open');$('#menu-toggle').setAttribute('aria-expanded','false');if(isMobile())document.body.classList.remove('mobile-filters');closeDetails();syncSheets();$('#'+id).showModal()}
function syncSheets(){const open=isMobile()&&document.body.classList.contains('mobile-filters');$('.map-stage').inert=open;$('.app-header').inert=open;if(open){$('#filters').setAttribute('role','dialog');$('#filters').setAttribute('aria-modal','true')}else{$('#filters').removeAttribute('role');$('#filters').removeAttribute('aria-modal')}}
function showFilters(){autoCollapsed=false;closeDetails();document.body.classList.remove('filters-collapsed');if(isMobile())document.body.classList.add('mobile-filters');setTimeout(()=>$('#filters-close').focus(),0);syncSheets();queuePanBorder()}
function hideFilters(){autoCollapsed=false;document.body.classList.remove('mobile-filters');if(!isMobile())document.body.classList.add('filters-collapsed');syncSheets();queuePanBorder();(isMobile()?$('#filters-open'):$('#filter-rail')).focus()}
function uploadMessage(e){
 if(lang==='en')return `${e.file}, row ${e.row}: ${e.message}`;
 const prefixes={'Missing required column: ':'必須列がありません：','Unsupported column: ':'未対応の列：','Duplicate key: ':'keyの重複：','Unknown city: ':'未対応の市区町村：','Unknown actual city: ':'未対応の明記市区町村：','Unknown assumed city: ':'未対応の推定市区町村：','Orphan posting_key: ':'求人に存在しないposting_key：'};
 let msg=e.message;for(const[a,b]of Object.entries(prefixes))if(msg.startsWith(a))msg=msg.replace(a,b);
 const exact={'Requires prefecture or location_assumed_city column':'prefectureまたはlocation_assumed_city列が必要です','Requires prefecture or location_assumed_city':'都道府県または推定市区町村が必要です','At least one posting is required':'最低1件の求人が必要です','Duplicate column headers':'列名が重複しています','City and prefecture disagree':'市区町村と都道府県が一致しません','Salary minimum exceeds maximum':'給与下限が上限を超えています','URL must be an absolute http(s) link':'URLはhttp(s)の絶対URLにしてください'};msg=exact[msg]||msg;msg=msg.replace(/ must not be blank$/,'は必須です').replace(/ must be a non-negative number$/,'は0以上の数値にしてください').replace(/^Unknown (.+?): /,'未対応の$1：').replace(/^Ward requires (actual|assumed) city$/,'区の指定には市区町村が必要です');return `${e.file==='postings'?'求人':'スキル'}・${e.row}行目：${msg}`;
}
async function importFiles(files){
 const texts=await Promise.all(files.map(f=>f.text())),lookup=await loadJSON('data/municipalities.json'),uploadGeography=createGeography(lookup,names,names.remainders),result=validateUpload(texts[0],texts[1],{...schema,geography:uploadGeography},names,Papa);$('#upload-errors').replaceChildren();$('#upload-status').textContent='';
 if(result.errors.length){const list=el('ul');for(const e of result.errors)list.append(el('li',{text:uploadMessage(e)}));$('#upload-errors').append(el('p',{text:t('errors',{n:result.errors.length})}),list);return false}
 geography=uploadGeography;ignoredRawColumns=result.ignoredRawColumns;postings=result.postings;skills=result.skills;meta={...meta,subject:uploadSubject(),postings:postings.length,skill_rows:skills.length,canonical_skills:new Set(skills.map(s=>s.skill)).size};localFiles=files;filters=defaultFilters();drill=null;closeDetails();staticText();update();$('#upload-status').textContent=t('loadSuccess',{n:postings.length})+' '+t('locationReport',{guesses:result.bestGuessMatches,warnings:result.warnings.length});for(const warning of result.warnings)$('#upload-errors').append(el('p',{class:'muted',text:t('locationWarning',{row:warning.row,value:warning.value})}));return true;
}
async function original(){const data=await Promise.all(['data/postings.json','data/skills.json','data/meta.json'].map(loadJSON));[postings,skills,meta]=data;localFiles=null;ignoredRawColumns=0;filters=defaultFilters();drill=null;closeDetails();$('#upload-errors').replaceChildren();staticText();update()}

async function init(){
 // Explicit modality avoids Chromium retaining :focus-visible after a title click.
 document.documentElement.setAttribute('data-focus-input','pointer');
 document.addEventListener('pointerdown',()=>document.documentElement.setAttribute('data-focus-input','pointer'),true);
 document.addEventListener('keydown',e=>{if(e.key==='Tab')document.documentElement.setAttribute('data-focus-input','keyboard')},true);
 try{
  let index,main,lakes;
  [names,schema,meta,postings,skills,main,manifest,index,lakes]=await Promise.all(['geo/metro-names.json','data/schema.json','data/meta.json','data/postings.json','data/skills.json','geo/metro-areas.topo.json','geo/metro-manifest.json','data/location-index.json','geo/lakes-fit.topo.json'].map(loadJSON));
  main.objects.areas=main.objects.prefectures;topologies={prefectures:main,lakes};
  separateIslands=new Set(main.objects.islands.geometries.map(g=>g.id||g.properties.code));
  if(new URL(document.URL).searchParams.get('debug')==='border')panBorderSketch=await loadJSON('geo/pan-border-sketch.json');
  names.wards=index.wards.map(([code,en,ja,parent_city,ring,full_ja])=>({code,en,ja,parent_city,full_ja}));
  names.remainders=main.objects.remainders.geometries.map(g=>g.properties);
  for(const c of names.cities)names[c.en]=names.wards.filter(w=>w.parent_city===c.code);
  geography=createGeography(index,names,names.remainders);
  staticText();update();$('#loading').hidden=true;
  $('#header-toggle').onclick=toggleHeader;
  matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change',()=>{if(theme==='system')renderMap()});
  $('#language').onclick=()=>{lang=lang==='en'?'ja':'en';t=translator(lang);storage.set('atlas-language',lang);staticText();update()};
  $('#theme').onclick=()=>{theme=['system','light','dark'][(['system','light','dark'].indexOf(theme)+1)%3];storage.set('atlas-theme',theme);applyTheme();renderMap()};
  $('#filters-open').onclick=showFilters;$('#filter-rail').onclick=showFilters;$('#filters-close').onclick=hideFilters;$('#filters-apply').onclick=hideFilters;
  $('#reset-filters').onclick=()=>{filters=defaultFilters();buildFilters();update()};$('#details-close').onclick=()=>closeDetails(true);
  $('#back').onclick=()=>{drill=null;closeDetails();renderMap();$('#views button[aria-pressed=true]').focus()};$('#elsewhere').onclick=()=>{selection={view:'elsewhere',city:drill,code:coreCode(drill)};d3.selectAll('.area,.region-inset,.ward-area').classed('selected',false);$('#details').hidden=false;$('#details').dataset.snap='half';renderDetails();$('#detail-title').focus()};
  $('#zoom-data').onclick=()=>zoomToData();
  $('#legend-toggle').onclick=()=>{const button=$('#legend-toggle');button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));renderMap()};
  $('#legend-info').onclick=()=>{const note=$('#legend-explanation');note.hidden=!note.hidden;$('#legend-info').setAttribute('aria-expanded',String(!note.hidden));renderMap()};
  $('#menu-toggle').onclick=()=>{const open=document.body.classList.toggle('menu-open');$('#menu-toggle').setAttribute('aria-expanded',String(open))};
  $('#zoom-in').onclick=()=>d3.select('#map').call(zoom.scaleBy,1.5);$('#zoom-out').onclick=()=>d3.select('#map').call(zoom.scaleBy,1/1.5);$('#zoom-reset').onclick=()=>{drill=null;if(isMobile())closeDetails();mapFrame=null;zoomState=d3.zoomIdentity;renderMap()};
  $('#about-open').onclick=()=>openDialog('about-dialog');$('#upload-open').onclick=()=>openDialog('upload-dialog');
  all('.dialog-close').forEach(n=>n.onclick=()=>n.closest('dialog').close());all('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#source-popover')&&!$('#source-popover').hidden){e.preventDefault();closeSources(true);return}if(e.key==='Escape'){document.body.classList.remove('menu-open');$('#menu-toggle').setAttribute('aria-expanded','false')}if(e.key==='Escape'&&!all('dialog').some(d=>d.open)){if(!$('#details').hidden)closeDetails(true);else if(document.body.classList.contains('mobile-filters'))hideFilters()}if(e.key==='Tab'&&isMobile()&&document.body.classList.contains('mobile-filters')){const focusable=[...$('#filters').querySelectorAll('button,input,select,summary')].filter(n=>n.getClientRects().length),first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}});
  all('#subject-type button').forEach(button=>button.onclick=()=>{all('#subject-type button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));syncSubjectForm()});
  document.addEventListener('click',e=>{if(!$('#dataset-source').contains(e.target))closeSources()});
  all('.file-input').forEach(input=>input.addEventListener('change',syncFilePickers));
  $('#upload-form').onsubmit=async e=>{e.preventDefault();try{const files=[$('#postings-file').files[0],$('#skills-file').files[0]];if(await importFiles(files))setTimeout(()=>$('#upload-dialog').close(),1000)}catch{$('#upload-errors').textContent=t('fileError')}};
  $('#restore').onclick=async()=>{try{await original();$('#upload-form').reset();syncFilePickers();$('#upload-status').textContent=t('refreshSuccess')}catch(e){$('#upload-errors').textContent=String(e)}};
  $('#refresh').onclick=async()=>{try{if(localFiles)await importFiles(localFiles);else{await original();$('#upload-status').textContent=t('refreshSuccess')}}catch{$('#upload-errors').textContent=t('fileError')}};
  const handle=$('#sheet-handle');let startY=0,startHeight=0,moved=false;const snaps=['peek','half','full'];
  handle.addEventListener('click',()=>{if(moved)return;const current=$('#details').dataset.snap||'half';$('#details').dataset.snap=snaps[(snaps.indexOf(current)+1)%3]});
  handle.addEventListener('pointerdown',e=>{startY=e.clientY;startHeight=$('#details').offsetHeight;moved=false;handle.setPointerCapture(e.pointerId)});
  handle.addEventListener('pointermove',e=>{if(!handle.hasPointerCapture(e.pointerId))return;const delta=startY-e.clientY;if(Math.abs(delta)>6)moved=true;if(moved){$('#details').style.transition='none';$('#details').style.height=`${Math.max(110,Math.min(innerHeight*.9,startHeight+delta))}px`;}});
  handle.addEventListener('pointerup',()=>{const ratio=$('#details').offsetHeight/innerHeight;$('#details').style.height='';$('#details').style.transition='';$('#details').dataset.snap=ratio<.38?'peek':ratio>.72?'full':'half'});
  handle.addEventListener('pointercancel',()=>{$('#details').style.height='';$('#details').style.transition=''});
  // ResizeObserver runs before paint. Redraw immediately so the old SVG
  // viewBox cannot briefly scale into the new viewport during a debounce.
  const layoutObserver=new ResizeObserver(()=>{
   const n=$('#map');if(n.clientWidth!==mapFrame?.width||n.clientHeight!==mapFrame?.height)renderMap();
   else queuePanBorder();
  });
  for(const selector of ['.map-stage','.map-card','#filters','#details','.map-footer','.map-zoom'])layoutObserver.observe($(selector));
 }catch(e){$('#loading').textContent=(lang==='ja'?'読み込みに失敗しました。静的HTTPサーバーから開いてください。':'Could not load the atlas. Open it through a static HTTP server. ')+String(e);console.error(e)}
}
init();
