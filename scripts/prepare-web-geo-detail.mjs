// Rebuild finer municipal caches from the original N03 2021 GeoJSON in MLIT ZIPs.
// SmartNews publishes only s0001/s0010; neither is finer than the old ward inputs.
import fs from 'node:fs';
import vm from 'node:vm';
const ctx={};vm.createContext(ctx);
for(const p of ['web/vendor/topojson-client-3.1.0.min.js','scripts/web-cache/topojson-server.min.cjs','scripts/web-cache/topojson-simplify.min.cjs'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
const topo=ctx.topojson;
for(const [city,code] of [['tokyo','13'],['osaka','27']]){
 const source=JSON.parse(fs.readFileSync(`scripts/web-cache/n03-${city}/N03-20210101_${code}_GML/N03-21_${code}_210101.geojson`));
 const topology=topo.topology({municipalities:source});
 const weighted=topo.presimplify(topology);
 const detail=topo.simplify(weighted,topo.quantile(weighted,.10)); // retain 10% of original interior vertices
 const groups=Map.groupBy(detail.objects.municipalities.geometries,g=>g.properties.N03_007||'unassigned');
 const features=[...groups].map(([id,gs])=>({type:'Feature',id,properties:gs[0].properties,geometry:topo.merge(detail,gs)}));
 const isWard=f=>city==='tokyo'?/^131\d\d$/.test(f.id):f.properties.N03_003==='大阪市';
 const wardPoints=new Set(),record=a=>{if(typeof a[0]==='number')wardPoints.add(a.join(','));else a.forEach(record)};
 features.filter(isWard).forEach(f=>record(f.geometry.coordinates));
 const outline=topo.merge(detail,detail.objects.municipalities.geometries);
 // Thousands of tiny offshore context islets add no usable map detail. Keep all
 // ward land and larger context islands; omit context polygons below ~0.1 km².
 const area=ring=>Math.abs(ring.reduce((sum,p,i)=>{const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-q[0]*p[1]},0))/2;
 outline.coordinates=outline.coordinates.filter(poly=>area(poly[0])>=1e-5||poly[0].some(p=>wardPoints.has(p.join(','))));
 let output=topo.topology({areas:{type:'FeatureCollection',features},prefecture:{type:'Feature',properties:{},geometry:outline}},1e6);
 // Offshore Tokyo and the surrounding municipalities need only context detail.
 // Preserve every vertex of the finer city wards while simplifying context arcs.
 const protectedArcs=new Set(),walk=a=>a.forEach(v=>Array.isArray(v)?walk(v):protectedArcs.add(v<0?~v:v));
 for(const g of output.objects.areas.geometries)if(city==='tokyo'?/^131\d\d$/.test(g.id):g.properties.N03_003==='大阪市')walk(g.arcs);
 const weights=topo.presimplify(output);for(const i of protectedArcs)for(const p of weights.arcs[i])p[2]=Infinity;
 output=topo.quantize(topo.simplify(weights,topo.quantile(weights,.01)),1e6);
 fs.writeFileSync(`scripts/web-cache/N03-21_${code}_210101-detail.json`,JSON.stringify(output));
 console.log(city,features.length,JSON.stringify(output).length);
}
