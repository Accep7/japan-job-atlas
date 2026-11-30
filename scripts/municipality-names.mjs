// Registry spelling corrections. Preserve every former upload spelling.
export function correctMunicipalityNames(municipalities){
 const corrections={
  '13381':{en:'Miyake',romaji:'Miyake-mura'},
  '13401':{en:'Hachijo',romaji:'Hachijo-machi'},
  '19346':{en:'Ichikawamisato',romaji:'Ichikawamisato-cho'},
  '01697':{en:'Ruyobetsu',romaji:'Ruyobetsu-mura'}
 };
 for(const m of municipalities){
  const fix=corrections[m.code];
  if(fix){m.aliases=[...new Set([...(m.aliases||[]),m.en,m.romaji])];Object.assign(m,fix);m.aliases=[...new Set([...m.aliases,m.en,m.romaji,m.romaji.replaceAll('-',' ')])]}
  if(m.code!=='13100'){
   m.kind={市:'city',町:'town',村:'village',区:'ward'}[m.full_ja.slice(-1)];
   if(!m.kind)throw Error('Unknown municipality suffix '+m.code);
  }
 }
}
