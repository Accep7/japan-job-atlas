import {subsetTopology} from './geo-topology.mjs';
import fs from 'node:fs';
const en='Hokkaido Aomori Iwate Miyagi Akita Yamagata Fukushima Ibaraki Tochigi Gunma Saitama Chiba Tokyo Kanagawa Niigata Toyama Ishikawa Fukui Yamanashi Nagano Gifu Shizuoka Aichi Mie Shiga Kyoto Osaka Hyogo Nara Wakayama Tottori Shimane Okayama Hiroshima Yamaguchi Tokushima Kagawa Ehime Kochi Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima Okinawa'.split(' ');
const ja='北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
const regions=[['Hokkaido',1,1,'北海道'],['Tohoku',2,7,'東北'],['Kanto',8,14,'関東'],['Chubu',15,23,'中部'],['Kinki',24,30,'近畿'],['Chugoku',31,35,'中国'],['Shikoku',36,39,'四国'],['Kyushu-Okinawa',40,47,'九州・沖縄']];
const names={prefectures:en.map((n,i)=>({code:String(i+1).padStart(2,'0'),en:n,ja:ja[i],region:regions.find(r=>i+1>=r[1]&&i+1<=r[2])[0],metro_area:['Tokyo','Kanagawa','Saitama','Chiba'].includes(n)?'Greater Tokyo':['Osaka','Kyoto','Hyogo','Nara'].includes(n)?'Keihanshin':regions.find(r=>i+1>=r[1]&&i+1<=r[2])[0]})),regions:regions.map(r=>({code:r[0],en:r[0],ja:r[3]})),metros:[{code:'Greater Tokyo',en:'Greater Tokyo',ja:'首都圏'},{code:'Keihanshin',en:'Keihanshin',ja:'京阪神'},...regions.map(r=>({code:r[0],en:r[0],ja:r[3]}))]};
const wards={Tokyo:['Chiyoda:千代田','Chuo:中央','Minato:港','Shinjuku:新宿','Bunkyo:文京','Taito:台東','Sumida:墨田','Koto:江東','Shinagawa:品川','Meguro:目黒','Ota:大田','Setagaya:世田谷','Shibuya:渋谷','Nakano:中野','Suginami:杉並','Toshima:豊島','Kita:北','Arakawa:荒川','Itabashi:板橋','Nerima:練馬','Adachi:足立','Katsushika:葛飾','Edogawa:江戸川'],Osaka:['Kita:北','Miyakojima:都島','Fukushima:福島','Konohana:此花','Chuo:中央','Nishi:西','Minato:港','Taisho:大正','Tennoji:天王寺','Naniwa:浪速','Nishiyodogawa:西淀川','Yodogawa:淀川','Higashiyodogawa:東淀川','Higashinari:東成','Ikuno:生野','Asahi:旭','Joto:城東','Tsurumi:鶴見','Abeno:阿倍野','Suminoe:住之江','Sumiyoshi:住吉','Higashisumiyoshi:東住吉','Hirano:平野','Nishinari:西成']};
const write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x));
const shared=JSON.parse(fs.readFileSync('scripts/web-cache/n03-2021-national.topo.json'));
for(const g of shared.objects.prefectures.geometries){
 const n=names.prefectures.find(n=>n.ja===g.properties.N03_001);
 if(!n)throw Error(g.properties.N03_001);g.properties=n;g.id=n.code;
}
for(const city of Object.keys(wards)){
 const gs=shared.objects[city].geometries;
 names[city]=wards[city].map(s=>{const [en,ja]=s.split(':');const g=gs.find(g=>g.properties.N03_004===ja+'区');if(!g)throw Error(s);return {code:g.id,en,ja:ja+'区'}});
 for(const g of gs)g.properties=names[city].find(n=>n.code===g.id);
 write('web/geo/'+city.toLowerCase()+'-wards.topo.json',subsetTopology(shared,[['areas',city]]));
}
write('web/geo/prefectures.topo.json',subsetTopology(shared,[['areas','prefectures']]));
write('web/geo/names.json',names);
console.log('Generated one shared MLIT topology: 47 prefectures, 23 Tokyo wards, 24 Osaka wards.');
