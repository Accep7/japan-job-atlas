import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {placeTitle,createGeography} from '../assets/logic.js';
import {geography,metroNames as names} from './geography-fixture.js';
const cases=[
 [{view:'ward',name:'Chuo',city:'Osaka',code:'27128'},'Chuo Ward','Osaka Prefecture','中央区','大阪府'],
 [{view:'ward',name:'Bunkyo',city:'Tokyo',code:'13105'},'Bunkyo City','Tokyo','文京区','東京都'],
 [{view:'city',name:'Tokyo',code:'13100'},'Tokyo City (23 wards)','Tokyo','東京23区','東京都'],
 [{view:'municipality',name:'Funabashi',code:'12204'},'Funabashi City','Chiba Prefecture','船橋市','千葉県'],
 [{view:'municipality',name:'Hayama',code:'14301'},'Hayama Town','Kanagawa Prefecture','葉山町','神奈川県'],
 [{view:'municipality',name:'Tobishima',code:'23427'},'Tobishima Village','Aichi Prefecture','飛島村','愛知県'],
 [{view:'city',name:'Osaka',code:'27100'},'Osaka City','Osaka Prefecture','大阪市','大阪府'],
 [{view:'prefecture',name:'Osaka'},'Osaka Prefecture','Kinki','大阪府','近畿'],
 [{view:'prefecture',name:'Osaka',remainder:true},'Rest of Osaka Prefecture','Kinki','大阪府（その他）','近畿'],
 [{view:'prefecture',name:'Hokkaido'},'Hokkaido','Hokkaido region','北海道','北海道地方'],
 [{view:'region',name:'Kanto'},'Kanto Region','','関東地方',''],
 [{view:'metro_area',name:'Greater Tokyo'},'Greater Tokyo',null,'首都圏',null],
 [{view:'metro_area',name:'Greater Tokyo',remainder:true},'Rest of Greater Tokyo',null,'首都圏（その他）',null]
];
for(const [selection,en1,en2,ja1,ja2] of cases)for(const lang of ['en','ja'])test(`Part J: ${lang} insights title ${selection.view}/${selection.name}${selection.remainder?'/rest':''}`,()=>{
 const title=placeTitle(selection,lang,names,geography);
 assert.equal(title.line1,lang==='en'?en1:ja1);
 if(en2!==null)assert.equal(title.line2,lang==='en'?en2:ja2);
 else assert.equal(title.line2,lang==='en'?'Metro area · Tokyo, Kanagawa, Saitama, Chiba, Ibaraki, Tochigi, Gunma, Yamanashi, Shizuoka':'大都市圏 · 東京都、神奈川県、埼玉県、千葉県、茨城県、栃木県、群馬県、山梨県、静岡県');
});
test('Part J: compact and full registry give identical place titles, with municipality kinds matching Japanese suffixes',()=>{
 const lookup=JSON.parse(fs.readFileSync(new URL('../data/municipalities.json',import.meta.url)));
 const full=createGeography(lookup,names,names.remainders||[]);
 for(const [s] of cases)for(const lang of ['en','ja'])assert.deepEqual(placeTitle(s,lang,names,full),placeTitle(s,lang,names,geography));
 for(const m of lookup.municipalities)if(m.code!=='13100')assert.equal(m.kind,{'市':'city','町':'town','村':'village','区':'ward'}[m.full_ja.slice(-1)],m.code);
 for(const name of ['Kyoto','Osaka'])assert.equal(placeTitle({view:'prefecture',name},'en',names,geography).line1,name+' Prefecture');
});
