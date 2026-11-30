// Public geography evidence only. Run after report-metro-fills.mjs.
import fs from 'node:fs';
import vm from 'node:vm';
import {METRO_FILLS,RING_EXCLUSIONS} from './metro-fills.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),ctx=vm.createContext({});
for(const p of ['d3-7.9.0.min.js','topojson-client-3.1.0.min.js'])vm.runInContext(fs.readFileSync('web/vendor/'+p,'utf8'),ctx);
const {d3,topojson}=ctx,lakes=read('web/geo/lakes.topo.json'),national=read('scripts/web-cache/municipalities-2024.topo.json');
const features=topojson.feature(lakes,lakes.objects.lakes).features,municipalities=topojson.feature(national,national.objects.areas).features;
const alignment=[];
for(const [name,pref] of [['琵琶湖','25'],['浜名湖','22']]){
 const lake=features.find(f=>f.properties.name===name),latitude=d3.geoCentroid(lake)[1],project=p=>[p[0]*111195*Math.cos(latitude*Math.PI/180),p[1]*111195];
 const rings=municipalities.filter(f=>f.id.startsWith(pref)).flatMap(f=>(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).flatMap(p=>p.map(r=>r.map(project))));
 const samples=lake.geometry.coordinates.flatMap(p=>p[0]).map(project),distances=samples.map(p=>{
  let best=Infinity;for(const r of rings)for(let i=1;i<r.length;i++){const a=r[i-1],b=r[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy))}return best;
 }).sort((a,b)=>a-b);
 alignment.push({name,samples:samples.length,median_m:+distances[Math.floor(distances.length*.5)].toFixed(1),p95_m:+distances[Math.floor(distances.length*.95)].toFixed(1),maximum_m:+distances.at(-1).toFixed(1)});
}
fs.writeFileSync('scripts/web-cache/lake-alignment.json',JSON.stringify(alignment,null,2));
const subs=read('scripts/web-cache/subprefecture-counts.json'),lakeReport=read('scripts/web-cache/lake-report.json'),lookup=read('web/data/municipalities.json').municipalities;
let note=`
## Part K: selectable cities, whole areas, islands, subprefectures and lakes

Reproduce offline: build-metro-rings.mjs, build-k-geography.mjs, build-web-locations.mjs, build-web-lakes.mjs, report-metro-fills.mjs, report-part-k.mjs (all with Node, from the repository root). The single W09 source ZIP and extracted originals remain ignored in scripts/web-cache. No posting inputs are used by these builds or reports.

All 16 city cores become exclusive areas at the first positive opacity of their existing outline (screen span >65px), independently of lazy ward loading. This preserves the existing projection-sensitive outline window. Parent remainders exclude every city posting at that stage. Wards take over at the existing core threshold. Ring/fill thresholds still reference that ward threshold. The existing city-preset ghost handover windows are unchanged. After wards split, the small city label is omitted; the city perimeter count target and designated-ward parent-city title link open inclusive city insights. Named-ward postings belong to wards; city-only postings belong to a panel-only "Ward not stated" bucket and appear as muted notes in each ward panel. Municipality and ward identity, ownership and links use official codes. Designated-city ward titles stack place / linked parent city / linked prefecture; Tokyo special wards omit the parent-city line. Inclusive whole-area panels carry an explicit selection flag and keep all sections and their outline through camera-driven split changes. Camera fitting uses the existing visible-box/fitData and pan constraint, with a cancellable timeout-based animated scale and pan; requestAnimationFrame is unnecessary. Lazy geometry redraws wait for gesture/camera motion to settle; the panel-fit fallback reserves panel widths when browser rectangles are unavailable.

Tokyo islands are nine eager shared-arc leaves, excluded from Tokyo mainland fill counts in both non-region views. Zero islands are grey, interactive, and unlabelled. The small unsplit Tokyo label and prefecture quick jump report the inclusive prefecture total; the fill and tooltip report mainland ownership. Region routing remains pure.

### Hokkaido membership from N03_002

| Subprefecture | JA | Municipality parents | Boundary leaves |
|---|---|---:|---:|
`;
for(const s of subs)note+=`| ${s.en} | ${s.ja} | ${s.municipalities} | ${s.leaves} |\n`;
note+=`
The 14 subprefectures contain ${subs.reduce((n,s)=>n+s.municipalities,0)} municipality parents; Sapporo contributes ten ward leaves rather than one parent. The six Northern Territories villages (01695–01700) are separate island areas, excluded from Nemuro geometry/counts and Hokkaido fill colour, grey and unlabelled at zero. Whole-prefecture Hokkaido totals still include them. Fourteen subprefecture polygons plus these six island polygons cancel the same shared arcs and tile Hokkaido exactly. The lazy topology is ${fs.statSync('web/geo/hokkaido-subprefectures.topo.json').size.toLocaleString('en-US')} bytes. It preloads from 1.15× and splits when the existing HOKKAIDO name handover first becomes positive. There are no subprefecture ghosts. Prefecture view subtracts visible Sapporo city, wards and belts from the appropriate subprefecture. Metro view starts with subprefectures minus all Sapporo metro members: Ishikari has no non-metro land, so only 13 non-empty remainders draw. Quick jumps are unchanged.

Prefecture-only Hokkaido evidence keeps the existing precision rule: it stays in the Hokkaido parent remainder bucket in Prefecture view, without inventing a subprefecture. In Metro view, partial-prefecture evidence with no municipality is unplaced and shown by the existing city-not-stated note; it is included in inclusive Hokkaido insights, never assigned to Sapporo or a subprefecture.

### Updated fill and exclusion lists

**48 fills:** ${METRO_FILLS.map(m=>m.code+' '+m.en).join('; ')}.

**Ring exclusions:** ${RING_EXCLUSIONS.map(c=>c+' '+lookup.find(m=>m.code===c).en).join('; ')}. Their metro memberships remain unchanged. Narita, Shisui and Tomisato inherit the earliest neighbouring split transitively through Sakura/Yachimata. Kujukuri remains merged. The Part I audit tables above have been regenerated for both views, including every Greater Tokyo core's ward threshold.

### Lakes and alignment

W09 2005, latest national archive on its versioned MLIT listing; source terms and attribution are recorded in web/geo/SOURCES.md. **${lakeReport.count} polygon records**: area **at least ${lakeReport.threshold_km2} km²**, plus every explicitly requested lake, including all Fuji Five Lakes. A small Node ZIP/shapefile/dBase reader retains Shift-JIS names. Shared lake topology is simplified at a Visvalingam area of 0.000001 square degrees and quantized on one million steps. Full lakes: **${lakeReport.bytes.toLocaleString('en-US')} bytes**, lazy from 3×. Fit-visible Biwa/Kasumigaura: **${fs.statSync('web/geo/lakes-fit.topo.json').size.toLocaleString('en-US')} bytes** eager. No W05 or rivers downloaded.

Water uses the current palette's sea background and coastline border style. A luminance mask removes lakes from every world fill, border and highlight. A matching screen mask protects ghost glyphs. The water overlay intercepts pointer input; label and expanded hit targets also reject lake points. Label poles, alternative positions and ghost baseline layout subtract lake obstacles. Existing N03 lake holes and overlapping W09 water remain a union of excluded holes for pole calculations.

At 10× and above the W09 shore is the authoritative display/mask edge, with no snapping to N03 water assignments. Independent 2005/JGD2000 W09 and 2024/JGD2011 N03 data do not coincide everywhere. The following measures each simplified W09 shoreline vertex against the nearest N03 municipality boundary segment, in local metre coordinates. It is a numeric alignment audit, not native browser visual inspection; N03 lines within water are administrative assignments, not necessarily shoreline, so these are not survey registration errors.

| Lake | Samples | Median nearest N03 segment (m) | 95th percentile (m) | Maximum (m) |
|---|---:|---:|---:|---:|
`;
for(const a of alignment)note+=`| ${a.name} | ${a.samples} | ${a.median_m} | ${a.p95_m} | ${a.maximum_m} |\n`;
note+='\nThe mask guarantees no administrative line or selection fill paints over the W09 water even where the two vintages disagree. Native SVG painting and touch were not inspected; DOM masks, water input, label land containment, exact geometry coverage and animated camera state are regression-tested. Final first-load bytes and test totals are in web/tests/verification.json and web/BUILD-LOG.md.\n';
const file='scripts/web-cache/METROS-REPORT.md';fs.writeFileSync(file,fs.readFileSync(file,'utf8').split('\n## Part K:')[0]+note);
console.log(JSON.stringify({alignment,lakes:lakeReport.count,subprefectures:subs.length,fills:METRO_FILLS.length,exclusions:RING_EXCLUSIONS}));
