import fs from 'node:fs';
import {createGeography} from '../assets/logic.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
export const metroNames=read('../geo/metro-names.json');
metroNames.wards=read('../data/location-index.json').wards.map(([code,en,ja,parent_city,ring,full_ja])=>({code,en,ja,parent_city,full_ja}));
for(const c of metroNames.cities)metroNames[c.en]=metroNames.wards.filter(w=>w.parent_city===c.code);
export const geography=createGeography(read('../data/municipalities.json'),metroNames,read('../geo/metro-areas.topo.json').objects.remainders.geometries.map(g=>g.properties));
