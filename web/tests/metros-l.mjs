import test from 'node:test';
import assert from 'node:assert/strict';
import {animateCamera} from '../assets/map-layout.js';

test('Part L: camera centres follow a straight map-space route with monotonic geometric scale and exact arrival',()=>{
 const centre=[720,450],transform=(point,k)=>({k,x:centre[0]-point[0]*k,y:centre[1]-point[1]*k});
 for(const [from,to] of [[transform([900,500],40),transform([905,505],4)],[transform([900,500],40),transform([910,520],10)],[transform([100,100],2),transform([600,400],80)],[transform([600,400],10),transform([100,100],10)]]){
  let time=0,next,ended=0;const frames=[];
  animateCamera(from,to,v=>frames.push(v),{centre,duration:800,now:()=>time,schedule:f=>(next=f,1),onEnd:()=>ended++});
  for(time=0;time<=800;time+=16)next();
  assert.equal(ended,1);assert.deepEqual(frames.at(-1),to);
  const world=v=>centre.map((p,i)=>(p-[v.x,v.y][i])/v.k),a=world(from),b=world(to);
  let previous=from.k;
  for(const v of frames){
   const c=world(v);
   for(const i of [0,1])assert.ok(c[i]>=Math.min(a[i],b[i])-1e-8&&c[i]<=Math.max(a[i],b[i])+1e-8);
   assert.ok(to.k>=from.k?v.k>=previous-1e-8:v.k<=previous+1e-8);previous=v.k;
  }
 }
});

test('Part L: camera travel duration stays within 350–900 ms',()=>{
 for(const to of [{k:1,x:0,y:0},{k:80,x:-100000,y:-100000}]){
  let time=0,next,ended=false;
  animateCamera({k:1,x:0,y:0},to,()=>{},{now:()=>time,schedule:f=>(next=f,1),onEnd:()=>ended=true});
  for(time=1;time<=901;time++){next();if(ended)break}
  assert.ok(ended);assert.ok(time>=350&&time<=900,time);
 }
});

test('Part L: cancelling a flight suppresses stale frames and its arrival callback',()=>{
 let next,cancelled;const frames=[];
 const stop=animateCamera({k:40,x:1,y:2},{k:4,x:3,y:4},v=>frames.push(v),{now:()=>0,schedule:f=>(next=f,17),cancel:id=>cancelled=id,onEnd:()=>assert.fail('cancelled flight arrived')});
 stop();next();assert.equal(cancelled,17);assert.equal(frames.length,0);
});
