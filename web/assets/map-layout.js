// Screen-space map rules, shared with the regression tests.
import {ADAPTIVE_PAN_LIMIT,SPLIT_FLOOR_ZOOM} from './config.js';
export const PALETTES={
 light:{background:'#f3f2f1',context:'#ebeae6',zero:'#e1dfdd',border:'#faf9f8',ramp:['#c7e0f4','#0078d4','#004578']},
 dark:{background:'#1b1a19',context:'#252a2d',zero:'#3b3a39',border:'#252423',ramp:['#536879','#3e80b7','#2899f5']}
};
// Preserve fractional RGB channels: rounding each count to 8-bit RGB causes small
// backwards chroma steps even along this steadily more vivid blue ramp.
export function darkRamp(t){
 const stops=PALETTES.dark.ramp.map(c=>c.match(/[\da-f]{2}/gi).map(v=>parseInt(v,16)));
 const position=Math.max(0,Math.min(1,t))*(stops.length-1),i=Math.min(stops.length-2,Math.floor(position)),f=position-i;
 return `rgb(${stops[i].map((v,k)=>Number(((v+(stops[i+1][k]-v)*f)/255*100).toFixed(5))+'%').join(', ')})`;
}
const rgbChannels=colour=>colour.startsWith('#')?colour.match(/[\da-f]{2}/gi).map(v=>parseInt(v,16)):colour.match(/[\d.]+/g).slice(0,3).map(n=>Number(n)*(colour.includes('%')?2.55:1));
export const lightenFill=colour=>'#'+rgbChannels(colour).map(n=>Math.round(n+(255-n)*.14).toString(16).padStart(2,'0')).join('');
export function luminance(colour){const rgb=rgbChannels(colour).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
export const labelInk=hex=>luminance(hex)>.179?{fill:'#000000',halo:'#ffffff'}:{fill:'#ffffff',halo:'#201f1e'};
export const ghostInk=(fill,city=false)=>city?(labelInk(fill).fill==='#000000'?'#172c36':'#e9f4ff'):labelInk(fill).fill;

// Pole of inaccessibility on one polygon, including holes. The branch-and-bound
// cells converge in projected units, so the result stays inside concave coasts.
export function labelAnchor(rings){
 const ring=rings[0];if(!ring?.length)return [NaN,NaN];
 const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
 const distance=([x,y])=>{
  let d=Infinity,inside=false;
  for(const points of rings)for(let i=0,j=points.length-1;i<points.length;j=i++){
   const a=points[j],q=points[i],dx=q[0]-a[0],dy=q[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
   d=Math.min(d,(x-a[0]-u*dx)**2+(y-a[1]-u*dy)**2);
   if((a[1]>y)!==(q[1]>y)&&x<(q[0]-a[0])*(y-a[1])/(q[1]-a[1])+a[0])inside=!inside;
  }
  return (insideRings([x,y],rings)?1:-1)*Math.sqrt(d);
 };
 const cell=(x,y,h)=>{const d=distance([x,y]);return {x,y,h,d,max:d+h*Math.SQRT2}};
 const size=Math.min(r-l,b-t);if(!size)return ring[0];
 const queue=[];for(let x=l;x<r;x+=size)for(let y=t;y<b;y+=size)queue.push(cell(x+size/2,y+size/2,size/2));
 let best=cell((l+r)/2,(t+b)/2,0);
 const precision=Math.max(r-l,b-t)/250;
 while(queue.length){
  queue.sort((a,b)=>a.max-b.max);const c=queue.pop();if(c.d>best.d)best=c;
  if(c.max-best.d<=precision)continue;
  const h=c.h/2;for(const dx of [-h,h])for(const dy of [-h,h])queue.push(cell(c.x+dx,c.y+dy,h));
 }
 return [best.x,best.y];
}

// Planar containment includes holes; a positive margin keeps glyph centres off edges.
export function insideRings(point,rings,margin=0){
 const [x,y]=point;
 const contains=ring=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }return inside};
 if(!contains(rings[0])||rings.slice(1).some(contains))return false;
 if(margin)for(const ring of rings)for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
  if((x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2<margin*margin)return false;
 }
 return true;
}

// PCA is weighted by edge length, so dense coastline vertices cannot skew the axis.
// Fit slice centres rather than following every bay and narrow neck. A quadratic
// has monotone tangents, so it cannot introduce the old spline's S-wiggles/hooks.
function ringAxis(ring){
 const edges=ring.slice(1).map((b,i)=>({a:ring[i],b,w:Math.hypot(b[0]-ring[i][0],b[1]-ring[i][1])}));
 const weight=edges.reduce((s,e)=>s+e.w,0),mean=[0,1].map(k=>edges.reduce((s,{a,b,w})=>s+w*(a[k]+b[k])/2,0)/weight);
 let xx=0,xy=0,yy=0;
 for(const {a,b,w} of edges){
  const x=a[0]-mean[0],y=a[1]-mean[1],dx=b[0]-a[0],dy=b[1]-a[1];
  xx+=w*(x*x+x*dx+dx*dx/3);yy+=w*(y*y+y*dy+dy*dy/3);xy+=w*(x*y+(x*dy+y*dx)/2+dx*dy/3);
 }
 return {mean,angle:.5*Math.atan2(2*xy,xx-yy)};
}
// Sweep the outer land minus the union of holes/obstacles. A city's detached
// polygons can lie outside the mainland/window; plain even-odd pairing of all
// crossings would incorrectly treat those exterior intervals as usable land.
function interiorCuts(rings,axis,value){
 const events=[];
 rings.forEach((ring,index)=>{for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i];
  if((a[axis]>value)!==(b[axis]>value))events.push({index,n:a[1-axis]+(b[1-axis]-a[1-axis])*(value-a[axis])/(b[axis]-a[axis])});
 }});
 events.sort((a,b)=>a.n-b.n);
 const active=new Set(),cuts=[];
 events.forEach(({index,n},i)=>{
  if(active.has(index))active.delete(index);else active.add(index);
  if(active.has(0)&&active.size===1&&events[i+1]?.n>n)cuts.push(n,events[i+1].n);
 });
 return cuts;
}
export function prefectureBaseline(rings,{direction}={}){
 const {mean,angle:principal}=ringAxis(rings[0]);
 const angle=direction?Math.atan2(direction[1],direction[0]):principal,u=[Math.cos(angle),Math.sin(angle)],v=[-u[1],u[0]];
 const local=rings.map(r=>r.map(p=>[(p[0]-mean[0])*u[0]+(p[1]-mean[1])*u[1],(p[0]-mean[0])*v[0]+(p[1]-mean[1])*v[1]]));
 const lo=Math.min(...local[0].map(p=>p[0])),hi=Math.max(...local[0].map(p=>p[0])),mid=[];
 for(let bin=0;bin<=40;bin++){
  const x=lo+(hi-lo)*(.03+.94*bin/40),cuts=interiorCuts(local,0,x);let best=null;
  for(let i=0;i+1<cuts.length;i+=2)if(!best||cuts[i+1]-cuts[i]>best[1]-best[0])best=[cuts[i],cuts[i+1]];
  if(best)mid.push({x,y:(best[0]+best[1])/2,weight:best[1]-best[0]});
 }
 if(mid.length<3||hi-lo<1e-9)return [];
 // Normalised x keeps the weighted normal equations well conditioned.
 const centre=(lo+hi)/2,half=(hi-lo)*.47,matrix=Array.from({length:3},()=>[0,0,0,0]);
 for(const p of mid){const t=(p.x-centre)/half,basis=[1,t,t*t];for(let i=0;i<3;i++){
  for(let j=0;j<3;j++)matrix[i][j]+=p.weight*basis[i]*basis[j];
  matrix[i][3]+=p.weight*basis[i]*p.y;
 }}
 for(let i=0;i<3;i++){
  const pivot=matrix[i][i];if(Math.abs(pivot)<1e-12)return [];
  for(let j=i;j<4;j++)matrix[i][j]/=pivot;
  for(let k=0;k<3;k++)if(k!==i){const factor=matrix[k][i];for(let j=i;j<4;j++)matrix[k][j]-=factor*matrix[i][j]}
 }
 const [a,b,c]=matrix.map(row=>row[3]);
 const chordAngle=Math.max(-75,Math.min(75,(angle+Math.atan(b/half))*180/Math.PI))*Math.PI/180;
 const slope=Math.tan(chordAngle-angle),limit=4*Math.PI/180;
 // Eight degrees total also keeps a two-glyph JA word's adjacent rotations gentle.
 const bend=Math.min(Math.tan(chordAngle-angle+limit)-slope,slope-Math.tan(chordAngle-angle-limit))*half/2;
 const curvature=Math.sign(c)*Math.min(Math.abs(c),Math.max(0,bend)),arcs=[];
 const width=Math.max(...local[0].map(p=>p[1]))-Math.min(...local[0].map(p=>p[1]));
 // Every trial shares these x slices. Cache crossings and only the edges close
 // enough in x to affect clearance, rather than rescanning the whole coastline.
 const margin=(hi-lo)*.012,slices=Array.from({length:81},(_,i)=>{
  const x=centre+half*(-1+2*i/80),cuts=interiorCuts(local,0,x),near=[];
  for(const ring of local)for(let j=1;j<ring.length;j++){
   const a=ring[j-1],b=ring[j],dx=b[0]-a[0],dy=b[1]-a[1];
   if(x>=Math.min(a[0],b[0])-margin&&x<=Math.max(a[0],b[0])+margin)near.push({a,dx,dy});
  }
  return {x,contains:y=>{
   if(!cuts.some((v,j)=>j%2===0&&y>v&&y<cuts[j+1]))return false;
   return !near.some(({a,dx,dy})=>{
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
    return (x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2<margin*margin;
   });
  }};
 });
 // A capped bend must also be translated: preserving the unconstrained fit's
 // endpoints can put its middle in a bay. Search interior transverse offsets.
 for(const tilt of [0,.1,.15,.2,.225,.25,.3,-.15,-.3])for(const flatten of [1,.75,.5,.25,0])for(const shift of [0,-.05,.05,-.075,-.1,.1,-.125,-.15,.15,-.175,-.2,.2,-.25,-.3,.3]){
  const valid=[],points=slices.map(({x,contains},i)=>{
   const t=-1+2*i/80,y=a+shift*width+(slope+tilt)*half*t+flatten*curvature*t*t;
   valid.push(contains(y));
   return [mean[0]+x*u[0]+y*v[0],mean[1]+x*u[1]+y*v[1]];
  });
  const runs=[[]];for(const [i,p] of points.entries()){if(valid[i])runs.at(-1).push(p);else if(runs.at(-1).length)runs.push([])}
  if(runs[0].length===points.length)return points;
  arcs.push(...runs);
 }
 // Only shorten after trying every flatter full-span arc. A subspan of a
 // quadratic keeps its monotone tangents, unlike a fragment of the old spline.
 return arcs.filter(p=>p.length>1&&Math.abs(Math.atan2(p.at(-1)[1]-p[0][1],p.at(-1)[0]-p[0][0])*180/Math.PI)<=75+1e-7).sort((a,b)=>b.length-a.length)[0]||[];
}

// Render this same sampled path with textPath; offsets and containment therefore
// use the exact baseline painted by SVG, without requiring browser path APIs.
function wrapGlyphLayout(rings,obstacles,text,fontSize,ja,widths,options){
 if(!obstacles.length||options.side!=='east')return null;
 const xs=rings[0].map(p=>p[0]),ys=rings[0].map(p=>p[1]);
 const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
 const free=[...rings,...obstacles],candidates=[];
 // Parameterise y linearly, south to north. A concave quadratic x(y) bulges
 // east with one curvature sign; limiting its derivative keeps all text upright.
 // Cache horizontal free-space intervals: the search never rescans coastlines.
 for(const south of [.92,.85,.78,.7,.62])for(const north of [.08,.16,.24,.32,.4]){
  const slices=Array.from({length:81},(_,i)=>{
   const t=i/80,y=top+height*(south+(north-south)*t),cuts=interiorCuts(free,1,y);
   return {t,y,cuts};
  });
  for(let start=.08;start<=.8;start+=.04)for(let end=.6;end<=.96;end+=.04)for(const bend of [.24,.18,.12,.06,0]){
   const dx=(end-start)*width;if(dx<=0)continue;
   const path=slices.map(({t,y})=>[left+start*width+dx*t+4*bend*dx*t*(1-t),y]);
   if(!path.every((p,i)=>slices[i].cuts.some((x,j)=>j%2===0&&p[0]>x&&p[0]<slices[i].cuts[j+1])))continue;
   // Require the route east of the obstacle, rather than a free coastal fragment.
   const cityY=obstacles.flat().map(p=>p[1]),midY=(Math.min(...cityY)+Math.max(...cityY))/2;
   const middle=path.reduce((a,b)=>Math.abs(a[1]-midY)<Math.abs(b[1]-midY)?a:b);
   if(middle[0]<Math.max(...obstacles.flat().map(p=>p[0])))continue;
   const lengths=[0];for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
   candidates.push({path,lengths,length:lengths.at(-1),score:(south-north)+bend*.5});
  }
 }
 candidates.sort((a,b)=>b.score-a.score);
 const chars=Array.from(text);
 for(let size=fontSize;size>=2;size*=.85){
  const advances=chars.map((ch,i)=>(widths?.[i]||(/[^\x00-\xff]/.test(ch)?1:.7))*size);
  // Contract tracking before reducing type. A two-character word uses a shorter
  // middle subarc so its tangent jump obeys the same bound as Latin lettering.
  for(let spread=ja ? .32 : .9;spread>=.12;spread-=.04)for(const candidate of candidates){
   const {path,lengths,length}=candidate;
   const step=Math.max(size*(ja?1.12:1.05),length*spread/Math.max(1,chars.length-1)),start=(length-step*(chars.length-1))/2;
   if(step<Math.max(...advances)*1.12)continue;
   const glyphs=chars.map((char,j)=>{
    const offset=start+j*step;let i=1;while(i<lengths.length-1&&lengths[i]<offset)i++;
    const a=path[i-1],b=path[i],t=(offset-lengths[i-1])/(lengths[i]-lengths[i-1]);
    return {char,offset,point:a.map((v,k)=>v+(b[k]-v)*t),angle:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI};
   });
   const angles=glyphs.map(g=>g.angle);
   const chord=Math.atan2(glyphs.at(-1).point[1]-glyphs[0].point[1],glyphs.at(-1).point[0]-glyphs[0].point[0])*180/Math.PI;
   if(angles.some(a=>Math.abs(a-chord)>15+1e-7))continue;
   if(Math.max(...angles)-Math.min(...angles)>options.maxTurn)continue;
   if(!glyphs.every((g,i)=>g.offset>advances[i]/2&&g.offset+advances[i]/2<length&&Math.abs(g.angle)<=90&&(!i||Math.abs(g.angle-glyphs[i-1].angle)<=options.maxGlyphTurn)&&insideRings(g.point,free,size*options.margin)))continue;
   // Sample containment alone can miss a narrow inlet between path vertices.
   candidate.clear??=!path.slice(1).some((b,i)=>free.some(ring=>ring.slice(1).some((d,j)=>{
    const a=path[i],c=ring[j],cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
    return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
   })));
   if(!candidate.clear)continue;
   return {glyphs,fontSize:size,path:path.map((p,i)=>`${i?'L':'M'}${p.join(',')}`).join('')};
  }
 }
 return null;
}
export function ghostGlyphLayout(points,rings,text,fontSize=70,ja=false,widths=null,{minSpanRatio=0,wrapAround,wrapRings,obstacles=[],preset}={}){
 if(wrapAround){const wrap=wrapGlyphLayout(wrapRings||rings,obstacles,text,fontSize,ja,widths,wrapAround);if(wrap)return wrap}
 if(points.length<2)return {glyphs:[],fontSize,path:''};
 // SVG textPath follows path order, even for individually positioned glyphs.
 if(points[0][0]>points.at(-1)[0])points=[...points].reverse();
 const chars=Array.from(text),degrees=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,candidates=[];
 const axis=minSpanRatio?ringAxis(rings[0]).angle:0,u=[Math.cos(axis),Math.sin(axis)];
 const positions=rings[0].map(p=>p[0]*u[0]+p[1]*u[1]),minSpan=minSpanRatio*(Math.max(...positions)-Math.min(...positions));
 for(const span of [1,.9,.8,.7,.6,.5,.4])for(const flatten of [1,.75,.5,.25,0]){
  const trim=Math.floor((1-span)*(points.length-1)/2),source=points.slice(trim,points.length-trim),first=source[0],last=source.at(-1);
  const path=source.map((p,i)=>p.map((n,k)=>{const chord=first[k]+(last[k]-first[k])*i/(source.length-1);return chord+(n-chord)*flatten}));
  const lengths=[0];for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
  const at=offset=>{let i=1;while(i<lengths.length-1&&lengths[i]<offset)i++;const t=(offset-lengths[i-1])/(lengths[i]-lengths[i-1]||1);return {point:path[i].map((n,k)=>path[i-1][k]+(n-path[i-1][k])*t),angle:degrees(path[i-1],path[i])}};
  candidates.push({path,length:lengths.at(-1),at});
 }
 for(let size=fontSize;size>=2;size*=.85){
  const advances=chars.map((ch,i)=>(widths?.[i]||(/[^\x00-\xff]/.test(ch)?1:.7))*size);
  for(let spread=.96;spread>=.12;spread-=preset&&!preset.spread?1:.04){
   // Exhaust flatter arcs and shorter spans before contracting spacing;
   // font size remains the final fallback.
   for(const candidate of candidates){
    const {length,at,path}=candidate;
    const tracking=preset?.letterSpacing??(ja?.7:.35);
    const natural=Math.max(...advances)+size*tracking;
    const step=preset&&!preset.spread?natural:Math.max(natural,length*spread/Math.max(1,chars.length-1));
    const start=(length-step*(chars.length-1))/2;
    const glyphs=chars.map((char,i)=>({char,offset:start+i*step,...at(start+i*step)}));
    const chord=degrees(glyphs[0].point,glyphs.at(-1).point);
    if(Math.abs((glyphs.at(-1).point[0]-glyphs[0].point[0])*u[0]+(glyphs.at(-1).point[1]-glyphs[0].point[1])*u[1])<minSpan)continue;
    if(!glyphs.every((g,i)=>Math.abs(g.angle)<=90&&Math.abs(g.angle-chord)<=15+1e-7&&(!i||Math.abs(g.angle-glyphs[i-1].angle)<=8+1e-7)))continue;
    if(glyphs.every((g,i)=>g.offset>advances[i]/2&&g.offset+advances[i]/2<length&&insideRings(g.point,rings,size*.28))&&step>=Math.max(...advances)*(preset&&!preset.spread?1.02:1.12)){
     candidate.inside??=path.every(p=>insideRings(p,rings));
     if(candidate.inside)return {glyphs,fontSize:size,path:path.map((p,i)=>`${i?'L':'M'}${p.join(',')}`).join('')};
    }
   }
  }
 }
 return {glyphs:[],fontSize:0,path:''};
}
export function unionBounds(bounds){const valid=bounds.filter(b=>b?.flat().every(Number.isFinite));return valid.length?[[Math.min(...valid.map(b=>b[0][0])),Math.min(...valid.map(b=>b[0][1]))],[Math.max(...valid.map(b=>b[1][0])),Math.max(...valid.map(b=>b[1][1]))]]:null}
// Largest unobscured rectangle. Read measured overlays on input, never on a
// panel toggle: opening a sheet must not change the camera by itself.
export function visibleBox(viewport,obstacles=[]){
 const [[l,t],[r,b]]=viewport;
 const boxes=obstacles.filter(o=>o.w>0&&o.h>0&&o.x<r&&o.y<b&&o.x+o.w>l&&o.y+o.h>t).map(o=>({x:Math.max(l,o.x),y:Math.max(t,o.y),r:Math.min(r,o.x+o.w),b:Math.min(b,o.y+o.h)}));
 const xs=[...new Set([l,r,...boxes.flatMap(o=>[o.x,o.r])])].sort((a,b)=>a-b);
 let best=viewport,area=0;
 for(let i=0;i<xs.length-1;i++)for(let j=i+1;j<xs.length;j++){
  const blocked=boxes.filter(o=>o.x<xs[j]&&o.r>xs[i]).sort((a,b)=>a.y-b.y);let y=t;
  for(const o of [...blocked,{y:b,b}]){const size=(xs[j]-xs[i])*(o.y-y);if(size>area){area=size;best=[[xs[i],y],[xs[j],o.y]]}y=Math.max(y,o.b)}
 }
 return best;
}
// Closed centripetal Catmull-Rom, sampled once with the retained projection.
// Short screen-space chords keep nearest-point motion smooth even at 8000%.
export function panBorder(points,project){
 // Own the point arrays as well as the ring. Cached geometry must not keep a
 // projection's foreign realm (including its document in the DOM harness) alive.
 const p=Array.from(points,point=>Array.from(project(point))),polygon=[],n=p.length;
 const blend=(a,b,ta,tb,t)=>a.map((v,i)=>((tb-t)*v+(t-ta)*b[i])/(tb-ta));
 for(let i=0;i<n;i++){
  const q=[p[(i+n-1)%n],p[i],p[(i+1)%n],p[(i+2)%n]],times=[0];
  for(let j=1;j<4;j++)times.push(times[j-1]+Math.sqrt(Math.hypot(q[j][0]-q[j-1][0],q[j][1]-q[j-1][1])));
  const [t0,t1,t2,t3]=times,steps=Math.max(4,Math.ceil(Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1])/.15));
  for(let j=0;j<steps;j++){
   const t=t1+(t2-t1)*j/steps,a=blend(q[0],q[1],t0,t1,t),b=blend(q[1],q[2],t1,t2,t),c=blend(q[2],q[3],t2,t3,t);
   polygon.push(blend(blend(a,b,t0,t2,t),blend(b,c,t1,t3,t),t1,t2,t));
  }
 }
 polygon.push(polygon[0]);return polygon;
}
export function nearestBorder(point,polygon){
 let best=null,distance=Infinity;
 for(let i=1;i<polygon.length;i++){
  const a=polygon[i-1],b=polygon[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  const q=[a[0]+t*dx,a[1]+t*dy],d=(point[0]-q[0])**2+(point[1]-q[1])**2;
  if(d<distance){distance=d;best=q}
 }
 return best;
}
// Equal arc-length sampling makes smoothing independent of coastline vertex density.
export function sampleBorder(ring,count=512){
 const lengths=[0];for(let i=1;i<ring.length;i++)lengths.push(lengths.at(-1)+Math.hypot(ring[i][0]-ring[i-1][0],ring[i][1]-ring[i-1][1]));
 const out=[];let j=1;
 for(let i=0;i<count;i++){
  const s=i*lengths.at(-1)/count;while(j<lengths.length-1&&lengths[j]<s)j++;
  const t=(s-lengths[j-1])/(lengths[j]-lengths[j-1]||1);out.push(ring[j].map((v,k)=>ring[j-1][k]+t*(v-ring[j-1][k])));
 }
 return [...out,out[0]];
}
export function minimumBorderRadius(ring){
 let radius=Infinity;
 for(let i=0,n=ring.length-1;i<n;i++){
  const a=ring[(i+n-1)%n],b=ring[i],c=ring[(i+1)%n],ab=Math.hypot(a[0]-b[0],a[1]-b[1]),bc=Math.hypot(b[0]-c[0],b[1]-c[1]),ac=Math.hypot(a[0]-c[0],a[1]-c[1]);
  const cross=Math.abs((a[0]-b[0])*(c[1]-b[1])-(a[1]-b[1])*(c[0]-b[0]));
  if(cross>1e-12)radius=Math.min(radius,ab*bc*ac/(2*cross));
 }
 return radius;
}
function smoothBorder(ring,sigma){
 const n=ring.length-1,length=ring.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-ring[i][0],p[1]-ring[i][1]),0),step=length/n;
 const half=Math.min(Math.floor(n/2),Math.ceil(3*sigma/step)),weights=Array.from({length:half*2+1},(_,i)=>Math.exp(-.5*((i-half)*step/sigma)**2)),sum=weights.reduce((a,b)=>a+b,0);
 const out=ring.slice(0,-1).map((_,i)=>{const p=[0,0];for(let j=-half;j<=half;j++){const q=ring[(i+j+n)%n],w=weights[j+half]/sum;p[0]+=q[0]*w;p[1]+=q[1]*w}return p});
 return [...out,out[0]];
}
// Linear-time squared Euclidean distance transform (separable lower parabolas).
function rasterDistance(mask,width,height,value){
 const size=mask.length,tmp=new Float32Array(size),out=new Float32Array(size),n=Math.max(width,height),f=new Float64Array(n),d=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1);
 const pass=count=>{
  let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
  for(let q=1;q<count;q++){
   let s;do{s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);if(s<=z[k])k--;else break}while(k>=0);
   k++;v[k]=q;z[k]=s;z[k+1]=Infinity;
  }
  k=0;for(let q=0;q<count;q++){while(z[k+1]<q)k++;d[q]=(q-v[k])**2+f[v[k]]}
 };
 for(let y=0;y<height;y++){for(let x=0;x<width;x++)f[x]=mask[y*width+x]===value?0:1e12;pass(width);for(let x=0;x<width;x++)tmp[y*width+x]=d[x]}
 for(let x=0;x<width;x++){for(let y=0;y<height;y++)f[y]=tmp[y*width+x];pass(height);for(let y=0;y<height;y++)out[y*width+x]=d[y]}
 return out;
}
const adaptiveBorderCache=new Map();
// All raster work happens here, once for each projection / visible-box size.
// Pointer events only select a cached polygon and project onto its segments.
export function adaptivePanBorder(sketch,rings,{width,height,unitsPerKm,contours,project,adaptive=ADAPTIVE_PAN_LIMIT}={}){
 if(!adaptive)return {at:()=>sketch};
 const key=[...sketch[0],...sketch[Math.floor(sketch.length/2)],width,height,unitsPerKm].map(v=>v.toFixed(4)).join('/');
 if(adaptiveBorderCache.has(key))return adaptiveBorderCache.get(key);
 // Coverage queries outside this raster are zero-clamped by the integral;
 // padding only needs to accommodate the 35 km closing, not the whole screen.
 const step=unitsPerKm*2,margin=60*unitsPerKm;
 const left=Math.min(...sketch.map(p=>p[0]))-margin,top=Math.min(...sketch.map(p=>p[1]))-margin;
 const cols=Math.ceil((Math.max(...sketch.map(p=>p[0]))+margin-left)/step)+2,rows=Math.ceil((Math.max(...sketch.map(p=>p[1]))+margin-top)/step)+2;
 let land=new Uint8Array(cols*rows);
 for(const polygon of rings){
  const lo=Math.max(0,Math.ceil((Math.min(...polygon[0].map(p=>p[1]))-top)/step-.5)),hi=Math.min(rows-1,Math.floor((Math.max(...polygon[0].map(p=>p[1]))-top)/step-.5));
  for(let row=lo;row<=hi;row++){
   const y=top+(row+.5)*step,cuts=[];
   for(const ring of polygon)for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i];if((a[1]>y)!==(b[1]>y))cuts.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]));
   }
   cuts.sort((a,b)=>a-b);
   for(let i=0;i+1<cuts.length;i+=2){const start=Math.max(0,Math.ceil((cuts[i]-left)/step-.5)),end=Math.min(cols,Math.ceil((cuts[i+1]-left)/step-.5));land.fill(1,row*cols+start,row*cols+end)}
  }
 }
 const integral=new Float64Array((cols+1)*(rows+1));
 for(let y=0;y<rows;y++){let s=0;for(let x=0;x<cols;x++){s+=land[y*cols+x];integral[(y+1)*(cols+1)+x+1]=integral[y*(cols+1)+x+1]+s}}
 const sumAt=(x,y)=>{
  x=Math.max(0,Math.min(cols,x));y=Math.max(0,Math.min(rows,y));const i=Math.min(cols-1,Math.floor(x)),j=Math.min(rows-1,Math.floor(y)),u=x-i,v=y-j,a=j*(cols+1)+i;
  return integral[a]*(1-u)*(1-v)+integral[a+1]*u*(1-v)+integral[a+cols+1]*(1-u)*v+integral[a+cols+2]*u*v;
 };
 const boxShare=(px,py,k)=>{
  const x=(px-left)/step,y=(py-top)/step,w=width/k/step,h=height/k/step;
  return (sumAt(x+w/2,y+h/2)-sumAt(x-w/2,y+h/2)-sumAt(x+w/2,y-h/2)+sumAt(x-w/2,y-h/2))/(w*h);
 };
 const share=(p,k)=>boxShare(p[0],p[1],k);
 // 35 ground km closes Tsugaru, Kanmon, Seto and Kii before any erosion.
 const radius=35*unitsPerKm/step;
 let dilated=Uint8Array.from(rasterDistance(land,cols,rows,1),d=>d<=radius*radius?1:0);
 let closed=Uint8Array.from(rasterDistance(dilated,cols,rows,0),d=>d>radius*radius?1:0);
 let outside=rasterDistance(closed,cols,rows,1),inside=rasterDistance(closed,cols,rows,0),signed=inside.map((d,i)=>(Math.sqrt(d)-Math.sqrt(outside[i]))*step);
 dilated=null;closed=null;outside=null;inside=null;
 // Inland routes through the four main islands. These are only connectivity
 // bridges: the coverage field determines the coast everywhere else. The
 // Tsugaru / Kanmon / Seto crossings are the deliberately relaxed sea areas.
 const routes=[[[130.7,31.6],[130.7,32.8],[131.1,33.4],[130.95,34],[131.8,34.3],[133,34.8],[134.5,35],[135.6,35.2],[136.4,35.5],[137.5,36],[138.5,36.7],[139.5,37.4],[140.3,38.5],[140.6,39.8],[140.9,40.7],[140.5,41.1],[140.45,41.5],[140.6,41.9],[140.2,42.5],[141.4,43.2],[142.1,44],[142.1,45]],[[132.6,33.5],[133.3,33.8],[134,34],[134.3,34.8]]].map(r=>r.map(p=>Array.from(project(p))));
 let routeMask=new Uint8Array(land.length);
 for(const route of routes)for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step*2);
  for(let j=0;j<=n;j++){const x=Math.round((a[0]+(b[0]-a[0])*j/n-left)/step),y=Math.round((a[1]+(b[1]-a[1])*j/n-top)/step);routeMask[y*cols+x]=1}
 }
 let routeDistance=rasterDistance(routeMask,cols,rows,1);
 const totalArea=integral.at(-1)*step*step;
 const levels=[{k:1,polygon:sketch,maximumShare:totalArea/(width*height)},{k:2,polygon:sketch,maximumShare:Math.min(1,4*totalArea/(width*height))}];
 const area=ring=>Math.abs(ring.slice(1).reduce((s,p,i)=>s+p[0]*ring[i][1]-p[1]*ring[i][0],0));
 for(const k of [4,8,16,32,64,80]){
  const w=width/k,h=height/k,field=new Float32Array(land.length),r=.18*Math.min(w,h);
  let maximumShare=0;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   const i=y*cols+x;
   const fraction=boxShare(left+(x+.5)*step,top+(y+.5)*step,k);maximumShare=Math.max(maximumShare,fraction);
   field[i]=Math.max(fraction-.65,Math.min((r-Math.sqrt(routeDistance[i])*step)/Math.min(w,h),signed[i]/step));
  }
  const curve=offset=>{
   const polygons=contours().size([cols,rows]).thresholds([offset])(field)[0].coordinates;
   if(!polygons.length)return null;
   let ring=polygons.map(p=>p[0].map(q=>[left+q[0]*step,top+q[1]*step])).sort((a,b)=>area(b)-area(a))[0];
   ring=sampleBorder(ring,1536);ring=smoothBorder(ring,.18*w);
   return ring;
  };
  let offset=0,polygon=curve(offset);
  // Large boxes cannot reach 65% on a long, narrow archipelago. Preserve a
  // connected country in that case, instead of discarding narrow islands.
  while(!polygon){offset-=.05;polygon=curve(offset)}
  polygon=polygon.map(p=>insideRings(p,[sketch])?p:nearestBorder(p,sketch));
  levels.push({k,polygon,maximumShare});
 }
 // Rotate equal-arc samples to the same northern origin and orientation once.
 // Interpolation then costs O(vertices), with no nearest-neighbour search.
 const canonical=ring=>{
  let p=ring.slice(0,-1);if(p.reduce((s,b,i)=>{const a=p[(i+p.length-1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)<0)p.reverse();
  let start=0;for(let i=1;i<p.length;i++)if(p[i][1]<p[start][1])start=i;
  p=[...p.slice(start),...p.slice(0,start)];return sampleBorder([...p,p[0]],1536);
 };
 for(const level of levels){level.samples=canonical(level.polygon);if(level.k>2)level.polygon=level.samples}
 let lastK,lastPolygon;
 const family={levels,share,routes,at(k){
  if(k<=2)return sketch;
  if(k===lastK)return lastPolygon;
  const upper=Math.min(levels.length-1,levels.findIndex(level=>level.k>=k)<0?levels.length-1:levels.findIndex(level=>level.k>=k)),a=levels[upper-1],b=levels[upper];
  if(k===b.k){lastK=k;return lastPolygon=b.polygon}
  const t=Math.log(k/a.k)/Math.log(b.k/a.k),blend=t*t*(3-2*t);
  const ring=a.samples.map((p,j)=>p.map((v,i)=>v+(b.samples[j][i]-v)*blend));
  lastK=k;return lastPolygon=ring;
 }};
 // Do not retain construction buffers through the shared closure context.
 land=null;signed=null;routeMask=null;routeDistance=null;rings=null;project=null;contours=null;
 adaptiveBorderCache.set(key,family);if(adaptiveBorderCache.size>4)adaptiveBorderCache.delete(adaptiveBorderCache.keys().next().value);return family;
}
export function panConstraint(polygon,viewport,neutral={x:0,y:0},visible=()=>viewport,{continuous=false,countryFit=true}={}){
 const centre=viewport[0].map((v,i)=>(v+viewport[1][i])/2);
 let previous;
 const constrain=(transform,extent,bounds)=>{
  const k=transform.k,box=visible(),c=box[0].map((v,i)=>(v+box[1][i])/2);
  let xy=[transform.x,transform.y],wall=typeof polygon==='function'?polygon(k,box):polygon;
  // Japan fills its frame at 100%. Release this country-fit guard by 200%,
  // leaving the offshore border as the only wall at detailed zoom levels.
  if(countryFit&&k===1)xy=[neutral.x,neutral.y];
  else if(countryFit&&k<2){
   const limits=[0,1].map(i=>{
    const base=[neutral.x,neutral.y][i],pad=(viewport[1][i]-viewport[0][i])*.18;
    const lo=centre[i]-pad-k*bounds[1][i]-(centre[i]-pad-bounds[1][i]-base)/k;
    const hi=centre[i]+pad-k*bounds[0][i]-(centre[i]+pad-bounds[0][i]-base)/k;
    return [(c[i]-base-(hi-base)/(2-k))/k,(c[i]-base-(lo-base)/(2-k))/k];
   });
   // Intersect the border with the country-fit rectangle before projecting;
   // sequential clamps onto two different walls would not be idempotent.
   wall=wall.slice(0,-1);
   for(const axis of [0,1])for(const side of [0,1]){
    const cut=limits[axis][side],output=[],inside=p=>side?p[axis]<=cut:p[axis]>=cut;
    for(let i=0;i<wall.length;i++){
     const a=wall[(i+wall.length-1)%wall.length],b=wall[i];
     if(inside(a)!==inside(b)){const t=(cut-a[axis])/(b[axis]-a[axis]);output.push(a.map((v,j)=>v+t*(b[j]-v)))}
     if(inside(b))output.push(b);
    }
    wall=output;
   }
   if(wall.length>=3)wall.push(wall[0]);else wall=typeof polygon==='function'?polygon(k,box):polygon;
  }
  const point=c.map((v,i)=>(v-xy[i])/k);
  if(!insideRings(point,[wall])){
   let nearest=nearestBorder(point,wall);
   if(continuous&&previous&&previous.wall===wall&&previous.k===k){
    const step=Math.hypot(transform.x-previous.raw.x,transform.y-previous.raw.y)/k;
    if(step*k<=32){
     // A non-convex set has an exterior medial axis: global nearest points
     // switch branches there. Follow the current boundary arc during a drag.
     // Limiting arc travel also bounds motion independently of pointer rate.
     let best=Infinity;
     for(const direction of [-1,1]){
      let i=previous.segment,remaining=step,from=previous.point;
      for(let count=0;count<wall.length&&remaining>=0;count++){
       const end=direction>0?wall[i+1]:wall[i],length=Math.hypot(end[0]-from[0],end[1]-from[1]),ratio=Math.min(1,remaining/(length||1)),to=from.map((v,j)=>v+(end[j]-v)*ratio);
       const dx=to[0]-from[0],dy=to[1]-from[1],t=Math.max(0,Math.min(1,((point[0]-from[0])*dx+(point[1]-from[1])*dy)/(dx*dx+dy*dy||1))),q=[from[0]+t*dx,from[1]+t*dy],d=(point[0]-q[0])**2+(point[1]-q[1])**2;
       if(d<best){best=d;nearest=q}
       remaining-=length;if(ratio<1)break;from=end;i=(i+direction+wall.length-1)%(wall.length-1);
      }
     }
    }
   }
   xy=c.map((v,i)=>v-k*nearest[i]);
   if(continuous){
    let segment=0,best=Infinity;
    for(let i=1;i<wall.length;i++){
     const a=wall[i-1],b=wall[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((nearest[0]-a[0])*dx+(nearest[1]-a[1])*dy)/(dx*dx+dy*dy||1))),d=(nearest[0]-a[0]-t*dx)**2+(nearest[1]-a[1]-t*dy)**2;
     if(d<best){best=d;segment=i-1}
    }
    previous={raw:transform,wall,k,point:nearest,segment};
   }
  }else previous=null;
  return transform.translate((xy[0]-transform.x)/k,(xy[1]-transform.y)/k);
 };
 constrain.reset=()=>{previous=null};return constrain;
}
// Radial resistance starts at 35%, diminishes continuously and asymptotes to
// 12% of the viewport. Apply once to the raw gesture, never to an already-soft value.
export function rubberBand(transform,hard,viewport){
 const dx=transform.x-hard.x,dy=transform.y-hard.y,d=Math.hypot(dx,dy),cap=.12*Math.min(...viewport[1].map((v,i)=>v-viewport[0][i]));
 const factor=d? .35/(1+.35*d/Math.max(1,cap)):0;
 return hard.translate(dx*factor/hard.k,dy*factor/hard.k);
}
// Explicit timeout clock: works without requestAnimationFrame, including the
// browserless harness. Cancellation prevents stale frames after new input/layout.
export function springBack(from,to,apply,{duration=250,now=Date.now,schedule=setTimeout,cancel=clearTimeout}={}){
 const start=now();let timer,stopped=false;
 const tick=()=>{
  if(stopped)return;
  const t=Math.min(1,(now()-start)/duration),ease=1-(1-t)**3;
  apply(t===1?to:from.translate((to.x-from.x)*ease/from.k,(to.y-from.y)*ease/from.k));
  if(t<1)timer=schedule(tick,16);
 };
 timer=schedule(tick,16);return ()=>{stopped=true;cancel(timer)};
}
export function dataBounds(items,counts){return unionBounds(items.filter(i=>!i.inset&&(counts[i.name]||0)>0).map(i=>i.bounds))}
export function fitData(bounds,viewport,{padding=28,minZoom=1,maxZoom=4}={}){
 if(!bounds)return {k:1,x:0,y:0};
 const [[l,t],[r,b]]=viewport,w=Math.max(1,r-l),h=Math.max(1,b-t),[[x0,y0],[x1,y1]]=bounds;
 const k=Math.max(minZoom,Math.min(maxZoom,(w-2*padding)/Math.max(x1-x0,1),(h-2*padding)/Math.max(y1-y0,1)));
 return {k,x:(l+r)/2-k*(x0+x1)/2,y:(t+b)/2-k*(y0+y1)/2};
}
// Timer-driven zoom/pan, also supported by the browserless harness.
export function animateCamera(from,to,apply,{centre=[0,0],duration,now=Date.now,schedule=setTimeout,cancel=clearTimeout,onEnd=()=>{}}={}){
 const start=now(),c0=centre.map((v,i)=>(v-[from.x,from.y][i])/from.k),c1=centre.map((v,i)=>(v-[to.x,to.y][i])/to.k);
 // Linear map-space centres and geometric scale guarantee no detour or zoom
 // overshoot. Travel duration is bounded for both short and country fits.
 duration??=Math.max(350,Math.min(900,350+180*Math.abs(Math.log(to.k/from.k))+Math.hypot(...c1.map((v,i)=>v-c0[i]))*Math.min(from.k,to.k)*.25));
 let timer,stopped=false;
 const tick=()=>{
  if(stopped)return;
  const t=Math.min(1,(now()-start)/duration),u=t*t*(3-2*t),k=Math.exp(Math.log(from.k)*(1-u)+Math.log(to.k)*u);
  apply(t===1?to:{k,x:centre[0]-k*(c0[0]+(c1[0]-c0[0])*u),y:centre[1]-k*(c0[1]+(c1[1]-c0[1])*u)});
  if(t<1)timer=schedule(tick,16);else onEnd();
 };
 timer=schedule(tick,16);return ()=>{stopped=true;cancel(timer)};
}

export function areaTarget(item,point,bounds){return {name:item.name,city:item.city||null,point,bounds,radius:Math.min(bounds[1][0]-bounds[0][0],bounds[1][1]-bounds[0][1])<44?22:0}}
export function placeLabels(candidates,viewport,obstacles=[]){
 const [[l,t],[r,b]]=viewport,placed=[];
 const overlaps=(a,o)=>a.x<o.x+o.w&&a.x+a.w>o.x&&a.y<o.y+o.h&&a.y+a.h>o.y;
 function* positions(c){
  // Text bounds are relative to the text anchor, never the button's touch target.
  const text=c.textBounds||{x:-c.width/2,y:-8,w:c.width,h:16},padding=3;
  // An occluded anchor cannot migrate into another geographic area.
  if(obstacles.some(o=>c.point[0]>=o.x&&c.point[0]<=o.x+o.w&&c.point[1]>=o.y&&c.point[1]<=o.y+o.h))return;
  const offsets=[[0,0]];
  if(c.reposition)for(const row of [-1,0,1])for(const col of [-1,0,1])if(row||col)offsets.push([col*(text.w/5+4),row*(text.h/2+3)]);
  if(c.reposition)for(const step of [1,2,3]){
   const dx=step*(text.w/2+8),dy=step*(text.h+6);
   offsets.push([0,-dy],[0,dy],[-dx,0],[dx,0],[-dx,-dy],[dx,-dy],[-dx,dy],[dx,dy]);
  }
  // Fill nearby gaps between the directional probes in very dense ward clusters.
  if(c.reposition){
   const gaps=[];
   for(let row=-6;row<=6;row++)for(let col=-3;col<=3;col++)gaps.push([col*(text.w+6),row*(text.h+6)]);
   offsets.push(...gaps.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b)));
  }
  if(c.alternativePoints)offsets.push(...c.alternativePoints.map(p=>[p[0]-c.point[0],p[1]-c.point[1]]).sort((a,b)=>Math.hypot(...a)-Math.hypot(...b)));
  for(const [dx,dy] of offsets){
   const point=[c.point[0]+dx,c.point[1]+dy],[x,y]=point;
   const box={x:x+text.x-padding,y:y+text.y-padding,w:text.w+padding*2,h:text.h+padding*2};
   if(!point.every(Number.isFinite)||box.x<l||box.x+box.w>r||box.y<t||box.y+box.h>b)continue;
   if(obstacles.some(o=>overlaps(box,o)))continue;
   if(c.keepInside&&(dx||dy)&&!c.containsPoint?.(point))continue;
   // A moved city label must sit wholly on the city's land, never half over water.
   if(c.boxInside&&(dx||dy)&&c.containsPoint&&![[box.x+2,box.y+2],[box.x+box.w-2,box.y+2],[box.x+2,box.y+box.h-2],[box.x+box.w-2,box.y+box.h-2]].every(p=>c.containsPoint(p)))continue;
   const hitWidth=Math.max(44,text.w+12),hitBox={x:x-hitWidth/2,y:y-22,w:hitWidth,h:44};
   const outside=(dx||dy)&&(!c.containsPoint||!c.containsPoint(point));
   const end=[Math.max(box.x,Math.min(c.point[0],box.x+box.w)),Math.max(box.y,Math.min(c.point[1],box.y+box.h))];
   yield {point,box,hitBox,leader:outside?[c.point,end]:null};
  }
 }
 // Lazily cache positions. Most labels need only their pole; dense clusters
 // can relocate neighbours within their own land to retain a name.
 function* choices(entry){
  yield* entry.options;
  while(!entry.complete){const next=entry.iterator.next();if(next.done){entry.complete=true;break}entry.options.push(next.value);yield next.value}
 }
 for(const c of [...candidates].sort((a,b)=>(b.priority||0)-(a.priority||0)||Number(b.count>0)-Number(a.count>0)||(Number(b.count)||0)-(Number(a.count)||0)||(b.constraint||0)-(a.constraint||0)||a.name.localeCompare(b.name,'en'))){
  const entry={c,options:[],iterator:positions(c),complete:false,choice:null};
  for(const option of choices(entry))if(!placed.some(p=>overlaps(option.box,p.choice.box))){entry.choice=option;break}
  if(!entry.choice&&c.count>0){
   let attempts=0;
   const snapshot=()=>placed.map(p=>p.choice),restore=saved=>placed.forEach((p,i)=>p.choice=saved[i]);
   const move=(p,depth,locked)=>{
    if((p.c.priority||0)>(c.priority||0))return false;
    for(const alternative of choices(p)){
     if(++attempts>5000)return false;
     if(locked.some(q=>overlaps(alternative.box,q.choice.box)))continue;
     const conflicts=placed.filter(q=>q!==p&&!locked.includes(q)&&overlaps(alternative.box,q.choice.box));
     if(conflicts.length>2||(!depth&&conflicts.length))continue;
     const saved=snapshot();p.choice=alternative;
     if(conflicts.every(q=>!overlaps(p.choice.box,q.choice.box)||move(q,depth-1,[...locked,p])))return true;
     restore(saved);
    }
    return false;
   };
   for(const option of choices(entry)){
    const conflicts=placed.filter(p=>overlaps(option.box,p.choice.box));
    if(conflicts.length>3||conflicts.some(p=>(p.c.priority||0)>(c.priority||0)))continue;
    const saved=snapshot();entry.choice=option;
    if(conflicts.every(p=>!overlaps(option.box,p.choice.box)||move(p,2,[entry])))break;
    restore(saved);entry.choice=null;if(attempts>5000)break;
   }
  }
  if(entry.choice)placed.push(entry);
 }
 return placed.map(p=>({...p.c,...p.choice}));
}
export const cityStageZoom=span=>Math.max(SPLIT_FLOOR_ZOOM,65/span);
export function semanticOpacity(k,span){const size=k*span;return k<SPLIT_FLOOR_ZOOM?{borders:0,labels:0}:{borders:Math.max(0,Math.min(1,(size-65)/35)),labels:Math.max(0,Math.min(1,(size-115)/40))}}

// Area names have their own screen-space window, independent of ward splitting.
// Fade around country/area framing and retire them before only a few letters fit.
export function areaNameOpacity(bounds,viewport,k){
 const {handover,retirement}=areaNameVisibility(bounds,viewport,k);
 return handover*retirement;
}
// The label retires permanently at handover; the far-end ghost fade must not
// bring its count back. Country fit always belongs to the small label.
export function areaNameVisibility(bounds,viewport,k){
 const extent=Math.max(...[0,1].map(i=>(bounds[1][i]-bounds[0][i])*k/Math.max(1,viewport[1][i]-viewport[0][i])));
 const smooth=(lo,hi,value)=>{const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));return t*t*(3-2*t)};
 return {extent,handover:smooth(.5,.7,extent)*smooth(1.15,1.5,k),retirement:1-smooth(2.5,3.5,extent)};
}

// Reserve a bottom shelf for Okinawa/legend and a right rail for zoom controls.
// Measured boxes also account for expanded legend explanations.
export function countryLayout(width,height,{mobile=false,top=215,overlays=[],leftPanel=0,rightPanel=0}={}){
 const inset={x:12,y:height-104,w:mobile?94:130,h:92};
 const right=width-(mobile?68:60)-rightPanel;
 const shelfTop=Math.min(inset.y,...overlays.filter(b=>b.w>0&&b.h>0).map(b=>b.y));
 return {inset,viewport:[[16+leftPanel,top],[Math.max(17+leftPanel,right),Math.max(top+1,shelfTop-12)]]};
}
