// Compact subsets without changing any shared arc coordinates or quantization.
export function subsetTopology(topology,objects){
 const t=structuredClone(topology),used=new Set();
 const walk=(a,fn)=>a.map(v=>Array.isArray(v)?walk(v,fn):fn(v));
 t.objects=Object.fromEntries(objects.map(([output,input])=>[output,t.objects[input]]));
 for(const o of Object.values(t.objects))for(const g of o.geometries)walk(g.arcs,v=>{used.add(v<0?~v:v);return v});
 const ids=[...used].sort((a,b)=>a-b),remap=new Map(ids.map((id,i)=>[id,i]));
 for(const o of Object.values(t.objects))for(const g of o.geometries)g.arcs=walk(g.arcs,v=>v<0?~remap.get(~v):remap.get(v));
 t.arcs=ids.map(i=>t.arcs[i]);return t;
}

// Shared arcs prevent cracks, but aggressive simplification can make different
// arcs cross near a three-prefecture junction. Check quantized integer segments
// with a spatial index; endpoint contacts and identical shared arcs are allowed.
export function prefectureCrossings(t,geometries){
 const owners=new Map();
 for(let g=0;g<geometries.length;g++)for(const v of geometries[g].arcs.flat(Infinity)){
  const i=v<0?~v:v;if(!owners.has(i))owners.set(i,new Set());owners.get(i).add(g);
 }
 const bins=new Map(),segments=[],hits=new Set(),cell=1000;
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(const [arc,own] of owners){
  let x=0,y=0,previous;
  for(const p of t.arcs[arc]){
   x+=p[0];y+=p[1];const point=[x,y];
   if(previous&&(x!==previous[0]||y!==previous[1])){
    const s={a:previous,b:point,arc},checked=new Set(),id=segments.length;
    for(let bx=Math.floor(Math.min(x,previous[0])/cell);bx<=Math.floor(Math.max(x,previous[0])/cell);bx++)for(let by=Math.floor(Math.min(y,previous[1])/cell);by<=Math.floor(Math.max(y,previous[1])/cell);by++){
     const key=bx+','+by;if(!bins.has(key))bins.set(key,[]);
     for(const j of bins.get(key))if(!checked.has(j)){
      checked.add(j);const z=segments[j];if(arc===z.arc&&own.size===1)continue;
      if(cross(s.a,s.b,z.a)*cross(s.a,s.b,z.b)<0&&cross(z.a,z.b,s.a)*cross(z.a,z.b,s.b)<0&&new Set([...own,...owners.get(z.arc)]).size>1){hits.add(arc);hits.add(z.arc)}
     }
     bins.get(key).push(id);
    }
    segments.push(s);
   }
   previous=point;
  }
 }
 return [...hits];
}
