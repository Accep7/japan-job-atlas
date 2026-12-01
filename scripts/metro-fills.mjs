// Part I: hand-picked pockets. Ring membership is deliberately unchanged.
// Expected names make code/name mistakes fail the offline build.
export const OSAKA_GAP_FILLS=[
 ['27210','Hirakata'],['27215','Neyagawa'],['27230','Katano'],['27229','Shijonawate'],
 ['27226','Fujiidera'],['27221','Kashiwara'],['27381','Taishi'],['27382','Kanan'],['27383','Chihayaakasaka']
];
export const METRO_FILLS = [
 ['14301','Hayama'],['14210','Miura'],['14215','Ebina'],['14218','Ayase'],
 ['12204','Funabashi'],['12224','Kamagaya'],
 ['12211','Narita'],['12322','Shisui'],['12233','Tomisato'],
 ['23203','Ichinomiya'],['23220','Inazawa'],['23208','Tsushima'],['23232','Aisai'],['23235','Yatomi'],['23224','Chita'],
 ['27321','Toyono'],['27322','Nose'],['27220','Mino'],['27211','Ibaraki'],['27204','Ikeda'], // Official registry display: Mino (requested Minoh).
 ...OSAKA_GAP_FILLS.map(([code,en])=>[code,en,'Osaka']),
 ['26207','Joyo'],['26211','Kyotanabe'],['26344','Ujitawara'],['26343','Ide'],['26214','Kizugawa'],['26366','Seika'],
 ['26365','Wazuka'],['26364','Kasagi'],['26367','Minamiyamashiro'],
 ['28207','Itami'],['28217','Kawanishi'],['28301','Inagawa'],
 ['22429','Kawanehon'],['22424','Yoshida'],['22226','Makinohara'],['22224','Kikugawa'],['22223','Omaezaki'],['22213','Kakegawa'],['22216','Fukuroi'],
 // Pockets (2026-12-01): Amagasaki splits with Kobe; the towns between Ichinomiya and Kasugai split with Nagoya.
 ['28202','Amagasaki','Kobe'],
 ['23215','Inuyama','Nagoya'],['23217','Konan','Nagoya'],['23219','Komaki','Nagoya'],['23228','Iwakura','Nagoya'],['23361','Oguchi','Nagoya'],['23362','Fuso','Nagoya'],
 // Saitama pocket east of Saitama City (2026-12-01): splits with Tokyo.
 ['11243','Yoshikawa','Tokyo'],['11465','Matsubushi','Tokyo']
].map(([code,en,split_core])=>({code,en,fill:true,...(split_core?{split_core}:{})}));
// 23562 Toei (Aichi): stays in the rest of its area at every zoom (2026-12-01).
export const RING_EXCLUSIONS=['12210','12213','12239','23562'];
