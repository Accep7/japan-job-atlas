import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PAN_BORDER,ADAPTIVE_PAN_LIMIT} from '../assets/config.js';
import {panBorder,sampleBorder,insideRings} from '../assets/map-layout.js';
import {metric,centre,N,old,distance,radius,audit} from '../tools/offset-pan-border.mjs';
const PAN_BORDER_SKETCH=JSON.parse(fs.readFileSync(new URL('../geo/pan-border-sketch.json',import.meta.url),'utf8'));
const ring=panBorder(PAN_BORDER,metric);
const report=JSON.parse(fs.readFileSync(new URL('../tools/round7d-offset.json',import.meta.url)));

test('Niijima centroid is on the new border within 5 km and the preserved reference is 39.06 km away',()=>{
 assert.equal(ADAPTIVE_PAN_LIMIT,false);
 assert.ok(PAN_BORDER.length>=40&&PAN_BORDER.length<=60);
 assert.ok(PAN_BORDER_SKETCH.length>60);
 assert.ok(Math.abs(centre[0]-139.26675)<.0001&&Math.abs(centre[1]-34.37685)<.0001);
 assert.ok(Math.abs(N-39.0607)<.01,`reference ${N}`);
 assert.ok(distance(centre,ring).km<=5);
});

test('southern and northern normal offsets match N and N/2 within 20 percent',()=>{
 for(const {name,coast,targetKm} of report.samples){
  const from=distance(coast,old).at,actual=distance(from,ring).km;
  assert.ok(insideRings(metric(from),[old])||distance(from,old).km<.001);
  assert.equal(insideRings(metric(from),[ring]),false,`${name}: inward offset`);
  assert.ok(Math.abs(actual-targetKm)<=targetKm*.2,`${name}: ${actual} vs ${targetKm}`);
 }
});

test('whole dense curve retains the 60 km ground curvature floor',()=>{
 assert.ok(radius(ring).km>=60,JSON.stringify(radius(ring)));
});

test('new border is a simple closed loop without crossing segments',()=>{
 assert.deepEqual(ring[0],ring.at(-1));
 // 0.15 km projected chords are far below the 60 km curvature floor. Index
 // their bounding cells, so this checks the actual dense production curve.
 const cells=new Map(),side=20,cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],seen=new Set();
  for(let x=Math.floor(Math.min(a[0],b[0])/side);x<=Math.floor(Math.max(a[0],b[0])/side);x++)for(let y=Math.floor(Math.min(a[1],b[1])/side);y<=Math.floor(Math.max(a[1],b[1])/side);y++){
   const key=x+','+y,indices=cells.get(key)||[];
   for(const j of indices){
    if(j===i-1||(j===1&&i===ring.length-1)||seen.has(j))continue;seen.add(j);
    const c=ring[j-1],d=ring[j];
    assert.ok(!(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0),`segments ${i}/${j}`);
   }
   indices.push(i);cells.set(key,indices);
  }
 }
});

test('containment audit only excludes distant offshore islands and remains reproducible',()=>{
 const outside=audit(ring);
 assert.equal(outside.filter(p=>p.near).length,0,'all required mainland and near-shore land stays inside');
 assert.equal(outside.length,report.outside.length);
 for(let i=0;i<outside.length;i++)assert.ok(Math.abs(outside[i].outsideKm-report.outside[i].outsideKm)<.02);
 // A coarse independent ray test also verifies the expected far-offshore cuts.
 const coarse=sampleBorder(ring,4000);
 for(const p of outside)assert.equal(insideRings(metric(p.at),[coarse]),false);
});
