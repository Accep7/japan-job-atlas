import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PALETTES,darkRamp,luminance,labelInk,ghostInk,lightenFill,countryLayout,prefectureBaseline,ghostGlyphLayout,insideRings} from '../assets/map-layout.js';

const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../vendor/d3-7.9.0.min.js',import.meta.url),'utf8'),context);
const {d3}=context;
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
const deltaE=(a,b)=>{a=d3.lab(a);b=d3.lab(b);return Math.hypot(a.l-b.l,a.a-b.a,a.b-b.b)};

test('Part C: detached city polygons cannot pull a remainder baseline outside its mainland/window',()=>{
 const outer=[[0,0],[600,0],[600,300],[0,300],[0,0]];
 const detached=[[50,350],[550,350],[550,1000],[50,1000],[50,350]];
 const rings=[outer,detached],baseline=prefectureBaseline(rings,{direction:[1,0]});
 assert.equal(baseline.length,81);
 assert.ok(baseline.every(p=>insideRings(p,rings)));
 const layout=ghostGlyphLayout(baseline,rings,'PREFECTURE',30);
 assert.equal(layout.glyphs.length,10);
 assert.ok(layout.glyphs.every(g=>insideRings(g.point,rings,layout.fontSize*.28)));
});

test('ghost arcs flatten around holes before shortening or reducing font size',()=>{
 const rings=[[[0,0],[600,0],[600,300],[0,300],[0,0]],[[270,40],[330,40],[330,110],[270,110],[270,40]]];
 const points=Array.from({length:161},(_,i)=>{const t=i/160;return [50+500*t,150-400*t*(1-t)]});
 const layout=ghostGlyphLayout(points,rings,'ATLAS',20);
 assert.equal(layout.glyphs.length,5);assert.equal(layout.fontSize,20);
 const path=layout.path.slice(1).split('L').map(p=>p.split(',').map(Number));
 assert.deepEqual(path[0],points[0]);assert.deepEqual(path.at(-1),points.at(-1),'keep the full span');
 assert.ok(path.every(p=>insideRings(p,rings)),'flatter arc clears the hole');
 assert.ok(path[80][1]>points[80][1],'curvature was reduced');
 for(const g of layout.glyphs)assert.ok(insideRings(g.point,rings,20*.28));
});

test('a reversed ghost path reads left-to-right with upright EN and JA glyphs',()=>{
 const rings=[[[0,0],[600,0],[600,300],[0,300],[0,0]]];
 const points=Array.from({length:161},(_,i)=>{const t=i/160;return [550-500*t,150-160*t*(1-t)]});
 for(const [text,ja] of [['OSAKA',false],['大阪',true]]){
  const {glyphs,fontSize}=ghostGlyphLayout(points,rings,text,50,ja);
  assert.equal(glyphs.length,Array.from(text).length);assert.equal(fontSize,50);
  assert.ok(glyphs[0].point[0]<glyphs.at(-1).point[0]);
  glyphs.forEach((g,i)=>{assert.ok(Math.abs(g.angle)<=15);if(i)assert.ok(Math.abs(g.angle-glyphs[i-1].angle)<=8+1e-7)});
 }
});

test('a minimum prefecture-axis span survives the final font-size fallback',()=>{
 const rings=[[[0,0],[600,0],[600,300],[0,300],[0,0]]],points=Array.from({length:81},(_,i)=>[50+500*i/80,150]);
 const layout=ghostGlyphLayout(points,rings,'大阪',100,true,null,{minSpanRatio:.7});
 assert.equal(layout.glyphs.length,2);
 assert.equal(layout.fontSize,100*.85*.85,'larger font sizes cannot fit the required span and advances');
 assert.ok(layout.glyphs[1].point[0]-layout.glyphs[0].point[0]>=420);
 for(const glyph of layout.glyphs)assert.ok(insideRings(glyph.point,rings,layout.fontSize*.28));
});

test('Round 5: log dark ramp increases chroma monotonically; endpoints clear zero land by Delta E > 10',()=>{
 const p=PALETTES.dark,ramp=d3.scaleSequentialLog(darkRamp).domain([2,246]);
 const colour=n=>ramp(n+1),chroma=c=>{const lab=d3.lab(c);return Math.hypot(lab.a,lab.b)};
 assert.ok(chroma(colour(245))>chroma(colour(1)));
 assert.ok(deltaE(colour(1),p.zero)>10);assert.ok(deltaE(colour(245),p.zero)>10);
 assert.ok(deltaE(colour(1),p.background)>10);
 let previous=0;
 for(let n=1;n<=245;n++){
  const fill=colour(n),c=chroma(fill);
  assert.ok(c>=previous,`${n}: ${c} follows ${previous}`);previous=c;
  assert.ok(contrast(fill,labelInk(fill).fill)>=4.5);
 }
 assert.ok(deltaE(colour(245),lightenFill(colour(245)))>5,'hover still lightens the vivid top end');
});

test('Round 5: ghost ink adapts to light/dark land and water in either theme',()=>{
 assert.equal(ghostInk('#f4f4f4'),'#000000');assert.equal(ghostInk('#181818'),'#ffffff');
 for(const p of Object.values(PALETTES))for(const fill of [p.background,p.zero,...p.ramp]){
  assert.equal(ghostInk(fill),labelInk(fill).fill);assert.ok(contrast(fill,ghostInk(fill))>=4.5);
 }
 for(const p of Object.values(PALETTES)){
  const ramp=d3.scaleSequentialLog(p===PALETTES.dark?darkRamp:d3.piecewise(d3.interpolateRgb,p.ramp)).domain([2,246]);
  for(let n=1;n<=245;n++)assert.ok(contrast(ramp(n+1),labelInk(ramp(n+1)).fill)>=4.5);
 }
});

test('Round 5: fit padding reserves both overlays; mobile layout is unchanged',()=>{
 const plain=countryLayout(1440,900),panels=countryLayout(1440,900,{leftPanel:448,rightPanel:310});
 assert.equal(panels.viewport[0][0],plain.viewport[0][0]+448);
 assert.equal(panels.viewport[1][0],plain.viewport[1][0]-310);
 assert.deepEqual(panels.inset,plain.inset);
 assert.deepEqual(countryLayout(375,812,{mobile:true}).viewport,[[16,215],[307,696]]);
});
