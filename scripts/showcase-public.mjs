// Offline synthetic showcase. Run from repository root with Node >= 18:
// node scripts/showcase-public.mjs             generate, validate, print report
// node scripts/showcase-public.mjs --validate  validate existing CSV and README
// No imports from collection scripts: this program cannot initiate requests.
import fs from 'node:fs';
import assert from 'node:assert/strict';

export const SEED = 20261127;
const BASE = 'data/showcase';
const HEADER = 'title,location,id,url,site,company,salary,experience,jp_level,en_level,employment_type,work_style,skills_must,skills_welcome,role_family,industry,company_origin,employment_source,employment_source_basis,location_assumed,transfer_risk'.split(',');
function parseCSV(text) {
  const records = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"') { assert.equal(cell, '', 'Malformed CSV quote'); quoted = true; }
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); records.push(row); row = []; cell = '';
    } else cell += c;
  }
  assert(!quoted, 'Unclosed CSV quote');
  if (cell || row.length) { row.push(cell); records.push(row); }
  assert.deepEqual(records.shift(), HEADER, 'Header/order must be exact');
  return records.map(r => {
    assert.equal(r.length, 21, 'Expected 21 cells');
    return Object.fromEntries(HEADER.map((k, i) => [k, r[i]]));
  });
}
const encode = rows => [HEADER, ...rows.map(r => HEADER.map(k => r[k]))]
  .map(r => r.map(s => /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s).join(','))
  .join('\r\n') + '\r\n';
const read = path => new TextDecoder('utf-8', {fatal: true}).decode(fs.readFileSync(path));
const privateRows = parseCSV(read(`${BASE}/jobs-sales-private.csv`));
const skeleton = privateRows.filter(r => r.site === 'ハローワーク');
assert.equal(skeleton.length, 400, 'Need exactly 400 Hello Work skeleton rows');
assert.equal(privateRows.length, 410);

// Only municipality names from this authored gazetteer can enter generated text.
// Two alternatives per prefecture; designated cities always include a ward.
const PLACES = [
  ['北海道','札幌市中央区','旭川市'], ['青森県','青森市','弘前市'],
  ['岩手県','盛岡市','花巻市'], ['宮城県','仙台市青葉区','名取市'],
  ['秋田県','秋田市','横手市'], ['山形県','山形市','天童市'],
  ['福島県','福島市','郡山市'], ['茨城県','水戸市','つくば市'],
  ['栃木県','宇都宮市','小山市'], ['群馬県','前橋市','高崎市'],
  ['埼玉県','さいたま市大宮区','川越市'], ['千葉県','千葉市中央区','船橋市'],
  ['東京都','千代田区','港区'], ['神奈川県','横浜市西区','川崎市中原区'],
  ['新潟県','新潟市中央区','長岡市'], ['富山県','富山市','高岡市'],
  ['石川県','金沢市','小松市'], ['福井県','福井市','坂井市'],
  ['山梨県','甲府市','甲斐市'], ['長野県','長野市','松本市'],
  ['岐阜県','岐阜市','大垣市'], ['静岡県','静岡市葵区','浜松市中央区'],
  ['愛知県','名古屋市中区','豊田市'], ['三重県','津市','四日市市'],
  ['滋賀県','大津市','草津市'], ['京都府','京都市中京区','宇治市'],
  ['大阪府','大阪市北区','堺市堺区'], ['兵庫県','神戸市中央区','姫路市'],
  ['奈良県','奈良市','橿原市'], ['和歌山県','和歌山市','岩出市'],
  ['鳥取県','鳥取市','米子市'], ['島根県','松江市','出雲市'],
  ['岡山県','岡山市北区','倉敷市'], ['広島県','広島市中区','福山市'],
  ['山口県','山口市','下関市'], ['徳島県','徳島市','鳴門市'],
  ['香川県','高松市','丸亀市'], ['愛媛県','松山市','今治市'],
  ['高知県','高知市','南国市'], ['福岡県','福岡市博多区','北九州市小倉北区'],
  ['佐賀県','佐賀市','鳥栖市'], ['長崎県','長崎市','佐世保市'],
  ['熊本県','熊本市中央区','八代市'], ['大分県','大分市','別府市'],
  ['宮崎県','宮崎市','都城市'], ['鹿児島県','鹿児島市','霧島市'],
  ['沖縄県','那覇市','浦添市'],
];
const TOKYO_WARDS = '千代田区 中央区 港区 新宿区 渋谷区 品川区 文京区 台東区 墨田区 江東区 目黒区 大田区 世田谷区 中野区 杉並区 豊島区 北区 荒川区 板橋区 練馬区 足立区 葛飾区 江戸川区'.split(' ');
const OSAKA_WARDS = '北区 中央区 西区 淀川区 福島区 天王寺区 浪速区 東淀川区 都島区 城東区'.split(' ');
PLACES.find(p=>p[0]==='東京都').splice(1,99,...TOKYO_WARDS,'八王子市','立川市','町田市');
PLACES.find(p=>p[0]==='大阪府').splice(1,99,...OSAKA_WARDS.map(w=>'大阪市'+w),'堺市堺区','東大阪市','吹田市','豊中市');
const PREF_TARGETS = {'東京都':20,'大阪府':8,'愛知県':6,'神奈川県':5,'福岡県':4,'埼玉県':3,'千葉県':3,'北海道':3,'兵庫県':3,'京都府':3};
const ROLE_TARGETS = {'建設・設備営業':14,'ルート・卸営業':13,'不動産・住宅営業':12,'法人・その他営業':11,'IT・通信営業':10,'人材・広告営業':8,'個人・反響営業':7,'医療・福祉営業':8,'金融・保険営業':6,'自動車営業':5,'海外・輸出営業':6};
const MAJOR_BRANDS = ['Toyota','トヨタ','豊田','Hitachi','日立','Recruit','リクルート','Panasonic','パナソニック','Sony','ソニー','Daiwa','大和','ダイワ','Mitsubishi','三菱','Mitsui','三井','Sumitomo','住友','Nissan','日産','Honda','ホンダ','本田','SoftBank','ソフトバンク','Rakuten','楽天','KDDI','NTT','Nomura','野村'];
const DENY_EMPLOYERS = [...privateRows.map(r=>r.company),...MAJOR_BRANDS].map(norm).filter(Boolean);
const forbiddenCompany = name => DENY_EMPLOYERS.some(b=>norm(name).includes(b));
const PRODUCTS = {
 '建設・設備営業':['建設・不動産|建築工事','製造・メーカー|建材','製造・メーカー|空調設備','建設・不動産|店舗内装','製造・メーカー|給排水設備','エネルギー|太陽光発電'],
 'ルート・卸営業':['卸売・商社|業務用食品','製造・メーカー|包装資材','卸売・商社|工業用材料','製造・メーカー|食品原料','卸売・商社|厨房用品','卸売・商社|工具'],
 '不動産・住宅営業':['建設・不動産|新築住宅','建設・不動産|中古マンション','建設・不動産|売買仲介','建設・不動産|賃貸住宅','建設・不動産|リフォーム','建設・不動産|土地活用'],
 '法人・その他営業':['製造・メーカー|産業機械','物流|物流サービス','教育|法人研修','その他|業務支援サービス','その他|業務代行サービス','物流|倉庫サービス'],
 'IT・通信営業':['IT・通信|SaaS','IT・通信|クラウドサービス','IT・通信|セキュリティ製品','IT・通信|業務システム','IT・通信|通信回線','IT・通信|データ分析ツール'],
 '人材・広告営業':['人材・広告|人材紹介','人材・広告|採用支援','人材・広告|求人広告','人材・広告|Web広告','人材・広告|人材派遣','人材・広告|販促支援'],
 '個人・反響営業':['生活関連サービス|暮らしのサポート','教育|学習サービス','小売|インテリア','生活関連サービス|住まいの相談','教育|語学スクール','小売|生活用品'],
 '医療・福祉営業':['医療・福祉|医薬品','医療・福祉|医療機器','医療・福祉|介護用品','医療・福祉|検査機器','医療・福祉|福祉用具','医療・福祉|病院向けシステム'],
 '金融・保険営業':['金融・保険|法人保険','金融・保険|資産運用','金融・保険|生命保険','金融・保険|損害保険','金融・保険|事業融資','金融・保険|金融サービス'],
 '自動車営業':['自動車・輸送機器|新車','自動車・輸送機器|中古車','自動車・輸送機器|商用車','自動車・輸送機器|自動車部品','自動車・輸送機器|カーリース','自動車・輸送機器|輸入車'],
 '海外・輸出営業':['製造・メーカー|産業機械の輸出','卸売・商社|食品の海外販売','製造・メーカー|電子部品の輸出','卸売・商社|生活雑貨の輸出','製造・メーカー|医療機器の海外販売','卸売・商社|化学品の輸出'],
};
const prefs = PLACES.map(p => p[0]);
const prefOf = text => prefs.filter(p => text.includes(p)).sort((a,b) => text.indexOf(a)-text.indexOf(b))[0];
// The one prefecture-free HW skeleton row covers Kyushu. Use Fukuoka as
// an aggregate regional anchor; do not reuse its employer/HQ information.
const skeletonPref = r => prefOf(r.location) || (/九州/.test(r.location) ? '福岡県' : undefined);
const counts = values => values.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});
const families = [...new Set(skeleton.map(r => r.role_family))];
const IT = 'IT・通信営業', HR = '人材・広告営業', OVERSEAS = '海外・輸出営業';
const MED = '医療・福祉営業', CORP = '法人・その他営業';
const LICENSE = '普通自動車運転免許（AT限定可）';
const roleConfig = {
  '自動車営業': ['カーライフ提案','自動車・輸送機器','Automotive Sales', ['自動車査定士', LICENSE]],
  '不動産・住宅営業': ['住まい相談・売買仲介','建設・不動産','Housing Sales', ['宅地建物取引士', LICENSE]],
  '建設・設備営業': ['建材・設備の提案','建設・不動産','Building Equipment Sales', ['建築施工管理技士', LICENSE]],
  [HR]: ['採用・広告プラン提案','人材・広告','Recruitment Solutions Sales', ['SFA','PowerPoint']],
  '金融・保険営業': ['家計・保障プラン提案','金融・保険','Financial Services Sales', ['FP','日商簿記2級']],
  '個人・反響営業': ['暮らしのサービス提案','生活関連サービス','Consumer Services Sales', ['Word','PowerPoint']],
  [MED]: ['医薬品・医療機器の提案','医療・福祉','Healthcare Products Sales', ['MR認定', LICENSE]],
  [IT]: ['クラウド・SaaS提案','IT・通信','Cloud Solutions Sales', ['Salesforce','SFA']],
  [CORP]: ['法人向け業務支援提案','製造・メーカー','Business Solutions Sales', ['Salesforce','SFA']],
  'ルート・卸営業': ['食品・資材のルート提案','卸売・商社','Wholesale Account Sales', [LICENSE,'Excel']],
  [OVERSEAS]: ['輸出・海外販路提案','卸売・商社','Overseas Sales (Export)', ['英語','TOEIC','貿易実務検定']],
};
assert(families.every(f => roleConfig[f]), 'Unexpected skeleton family');

// Mulberry32, explicit unsigned 32-bit state. No Math.random(), time or locale sorting.
function rng(seed) {
  let state = seed >>> 0;
  return () => {
    let t = state += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function generate() {
  const random = rng(SEED), pick = a => a[Math.floor(random() * a.length)];
  const shuffle = a => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  // Retain only aggregate prefecture × family counts and generic skill frequencies.
  // No private row is paired with a public row, salary, title, employer or address.
  const cells = new Map(), skillWeights = new Map();
  for (const r of skeleton) {
    const pref = skeletonPref(r); assert(pref, 'Unrecognised skeleton prefecture');
    const key = `${pref}|${r.role_family}`; cells.set(key, (cells.get(key) || 0) + 1);
    const weights = skillWeights.get(r.role_family) || new Map();
    const text = `${r.skills_must}|${r.skills_welcome}`.normalize('NFKC');
    for (const [skill, pattern] of [[LICENSE,/普通自動車/],['Excel',/Excel|EXCEL|エクセル/i],['Word',/Word|ワード/i],['PowerPoint',/PowerPoint|パワーポイント/i]]) {
      if (pattern.test(text)) weights.set(skill, (weights.get(skill) || 0) + 1);
    }
    skillWeights.set(r.role_family, weights);
  }
  let rows = [];
  for (const [key, n] of [...cells].sort((a,b) => a[0] < b[0] ? -1 : 1)) {
    const [pref, role_family] = key.split('|');
    for (let i = 0; i < n; i++) rows.push({...Object.fromEntries(HEADER.map(k => [k,''])), pref, role_family});
  }
  rows = shuffle(rows);
  // Reassign surplus skeleton cells to meet both requested margins.
  const rebalance = (key,targets) => {
    const totals=counts(rows.map(r=>r[key]));
    for (const [value,n] of Object.entries(targets)) while ((totals[value]||0)<n) {
      const donor=rows.find(r=>totals[r[key]]>targets[r[key]]); assert(donor,'No rebalance donor');
      totals[donor[key]]--; donor[key]=value; totals[value]=(totals[value]||0)+1;
    }
  };
  const prefCounts=Object.fromEntries(Object.entries(PREF_TARGETS).map(([p,v])=>[p,v*4]));
  prefs.filter(p=>!(p in prefCounts)).forEach((p,i)=>{prefCounts[p]=i<20?5:4;});
  rebalance('pref',prefCounts);
  rebalance('role_family',Object.fromEntries(Object.entries(ROLE_TARGETS).map(([k,v])=>[k,v*4])));
  const pc=counts(rows.map(r=>r.pref));
  // Fixed-size weighted selections preserve quotas while concentrating plausible combinations.
  const select = (eligible, n, score = () => 0) => {
    const ranked = eligible.map(r => ({r, s: score(r) + random()})).sort((a,b) => b.s - a.s);
    assert(ranked.length >= n, `Quota ${n} exceeds eligible pool ${ranked.length}`);
    return ranked.slice(0,n).map(x => x.r);
  };
  const assign = (eligible, key, quotas, score = () => 0) => {
    let pool = [...eligible];
    for (const [value,n] of quotas) {
      const chosen = select(pool,n, r => score(r,value));
      chosen.forEach(r => {r[key] = value;}); const used = new Set(chosen); pool = pool.filter(r => !used.has(r));
    }
    assert.equal(pool.length,0,`Incomplete quota: ${key}`);
  };
  const metro = r => ['東京都','大阪府','神奈川県'].includes(r.pref);
  const globalRole = r => [IT,MED,OVERSEAS].includes(r.role_family);
  const digital = r => [IT,HR].includes(r.role_family);
  const globalScore = r => (metro(r) ? 3 : 0) + (globalRole(r) ? 3 : 0) + (r.pref === '東京都' ? 1 : 0);
  const foreignSpecialists = select(rows.filter(globalRole),21,globalScore);
  const foreignRows = [...foreignSpecialists,...select(rows.filter(r=>metro(r)&&!foreignSpecialists.includes(r)),19,globalScore)];
  foreignRows.forEach(r=>{r.company_origin='Foreign-affiliated';});
  assign(rows.filter(r=>!foreignRows.includes(r)),'company_origin',[['',16],['Japanese',344]]);
  assign(rows,'employment_type',[['紹介予定派遣',16],['派遣社員',24],['契約社員',40],['正社員',320]], r => r.role_family === HR ? 1 : 0);
  const dispatch = rows.filter(r => /派遣/.test(r.employment_type));
  dispatch.forEach(r => {r.employment_source='Haken / agency';});
  const rest = rows.filter(r => !dispatch.includes(r));
  assign(rest,'employment_source',[['Haken / agency',40],['Direct (company)',320]], r => r.role_family === HR ? 4 : 0);
  assign(rows,'employment_source_basis',[['Assumed worst',32],['Inferred',88],['Stated',280]]);
  assign(rows,'work_style',[['Remote',28],['Hybrid',104],['On-site',208],['',60]], (r,v) => v === 'Remote' ? (digital(r) ? 10 : -10) : v === 'Hybrid' ? (digital(r) ? 4 : 0) + (metro(r) ? 2 : 0) : 0);
  assign(rows,'transfer_risk',[['High-risk',24],['Possible',120],['',24],['No',232]]);
  assign(rows,'jp_level',[['Native',140],['Business',88],['Fluent',20],['Conversational',16],['JLPT',16],['',120]]);
  const enScore = r => (r.role_family === OVERSEAS ? 20 : 0) + (r.company_origin === 'Foreign-affiliated' ? 7 : 0) + (r.role_family === IT ? 4 : 0) + (r.pref === '東京都' ? 2 : 0);
  assign(rows,'en_level',[['Fluent',12],['Business',36],['TOEIC',24],['Basic',28],['None required',40],['',260]], (r,v) => v === 'None required' ? -enScore(r) : enScore(r));
  const englishTitles = new Set(select(rows.filter(r=>['Fluent','Business','TOEIC'].includes(r.en_level)),40,enScore));
  assign(rows,'experience',[[7,20],[5,40],[3,60],[2,40],[1,40],[0,180],['',20]], (r,v)=>Number(v)>0 ? enScore(r)+(metro(r)?1:0) : -enScore(r));
  // All band shares use 400 rows, including 20 salaries left unclassified.
  assign(rows,'salaryBand',[[10,30],[8,46],[6,95],[4,152],[3,57],['',20]], (r,v)=>v===''?0:(Number(r.experience)||0)*2+(metro(r)?2:0)+(globalRole(r)||r.role_family==='金融・保険営業'?3:0)-(r.role_family==='個人・反響営業'||r.role_family==='ルート・卸営業'?3:0)-(/派遣/.test(r.employment_type)?6:0));
  assign(rows.filter(r=>r.salaryBand!==''),'salaryFormat',[['年収',220],['月給',120],['年俸',20],['English',20]]);
  const multi = new Set(select(rows,32));
  const vague = new Set(select(rows.filter(r => !multi.has(r) && pc[r.pref] > 3 && r.work_style === 'Remote'),12));
  const must = new Set(select(rows,340)), welcome = new Set(select(rows,180));
  const agentSource = new Set(select(rows.filter(r=>r.employment_source==='Haken / agency'),20));
  agentSource.forEach(r=>{r.site='Mock Agent';});
  assign(rows.filter(r=>!agentSource.has(r)),'site',[['DemoBoard Japan',180],['Kyujin Demo',100],['Sample Careers',60],['Test Jobs JP',40]]);
  // Hidden employers are a missing-value token, not a single employer. Named
  // company count = 180, with 2–3 jobs each. Origin is consistent within a company.
  const hidden = new Set(select(rows.filter(r => r.company_origin === 'Japanese'),24));
  const names = [];
  const a = ['ルミヴェ','ネリフォ','ソラヌ','ミオゼ','カノリ','ユラフェ','ノエシ','ラピヌ','フェルモ','トワミ','セリカヌ','ハルネヴ'];
  const b = ['リーフ','ブリッジ','テラス','アーク','リンク','パス','フィールド','クレスト','ベース','ポート','スフィア','ラボ','ノード','ウェーブ','スコープ'];
  for (const x of a) for (const y of b) names.push(names.length%3===0 ? x+y+'商事株式会社' : names.length%3===1 ? '株式会社'+x+y : x+y+'エンジニアリング株式会社');
  assert.equal(names.length,180);
  let nameIndex = 0;
  for (const [origin,companyCount] of [['Foreign-affiliated',20],['',8],['Japanese',152]]) {
    const pool = shuffle(rows.filter(r => r.company_origin === origin && !hidden.has(r)));
    const slots = Array.from({length:companyCount},() => {
      const index=nameIndex++;
      const name=origin==='Foreign-affiliated' ? ['Velunex','Nerivale','Orvessa','Talunor'][index%4]+' '+['Bridge','Systems','Trading','Labs','Partners'][Math.floor(index/4)]+' Japan K.K.' : names[index];
      assert(!forbiddenCompany(name),'Denied generated company: '+name); return name;
    });
    pool.forEach((r,i) => {r.company=slots[i % slots.length];});
  }
  hidden.forEach(r => {r.company='非公開';});
  const forbiddenTitles = new Set(privateRows.map(r => norm(r.title)));
  const seenTitles = new Map(), placeIndex = new Map();
  rows.forEach((r,i) => {
    r.id = `DEMO-${String(i+1).padStart(4,'0')}`;
    const places = PLACES.find(p => p[0] === r.pref);
    const placeNo=placeIndex.get(r.pref)||0; placeIndex.set(r.pref,placeNo+1);
    const businessPlaces=r.pref==='東京都' ? [...places.slice(1),...TOKYO_WARDS.slice(0,6),...TOKYO_WARDS.slice(0,6)] : r.pref==='大阪府' ? [...places.slice(1),...OSAKA_WARDS.slice(0,4).map(w=>'大阪市'+w)] : places.slice(1);
    r.location = r.pref + businessPlaces[placeNo % businessPlaces.length];
    if (multi.has(r)) r.location += ' 又は '+r.pref+places[places.length-1];
    if (vague.has(r)) {
      r.location_assumed = r.location;
      r.location = ['東京都','神奈川県','埼玉県','千葉県'].includes(r.pref) && random() < .5 ? '関東エリア' : '全国（自宅拠点）';
    }
    const [,,english,roleSkills] = roleConfig[r.role_family];
    const titleNo=seenTitles.get(r.role_family)||0; seenTitles.set(r.role_family,titleNo+1);
    const [sector,product]=PRODUCTS[r.role_family][titleNo%6].split('|'); r.industry=sector;
    const junior=r.experience===0, years=Number(r.experience)||0;
    r.experience=r.experience==='' ? '' : junior ? pick(['経験不問・入社後研修を用意','未経験歓迎・基礎から学べる仕事','No experience required; onboarding included']) : pick([years+'年以上の顧客折衝・営業の実務が必要です',years+'+ years of sales experience in a related field']);
    const sales=r.role_family===OVERSEAS ? '海外営業' : r.role_family==='ルート・卸営業' ? 'ルート営業' : r.role_family===MED && product==='医薬品' ? 'MR' : r.role_family===IT ? 'IT ソリューション営業' : '営業';
    const approaches=[sales+'（'+product+'）',product+'の'+sales,product+'を扱う提案営業',sales+'｜'+product+'の顧客サポート',product+'の提案・営業スタッフ',sales+'／'+product+'の導入相談',product+'のアカウント営業',product+'の営業メンバー募集',sales+'職：'+product+'のご案内',product+'の販売営業'];
    let title=approaches[Math.floor(titleNo/6)%approaches.length];
    if(englishTitles.has(r)) title=english+(sector==='エネルギー'?' (Solar Energy)':'')+' – '+['Enterprise Accounts','Partner Sales','Account Executive','Client Development','Regional Sales','Inside Sales'][titleNo%6];
    if(r.transfer_risk==='High-risk') title+=englishTitles.has(r)?' (Nationwide Rotation)':'［総合職・全国転勤あり］';
    else if(junior && i%7===0 && !englishTitles.has(r)) title='【未経験歓迎】'+title;
    else if(r.transfer_risk==='No' && i%9===0) title+=englishTitles.has(r)?' / No relocation':'／転勤なし';
    else if(['Remote','Hybrid'].includes(r.work_style) && i%5===0) title+=englishTitles.has(r)?' / Remote available':'／リモート可';
    if(forbiddenTitles.has(norm(title))) title=product+'の営業・導入サポート';
    assert(!forbiddenTitles.has(norm(title)),'Private title collision: '+title); r.title=title;
    if(r.salaryBand==='') r.salary='応相談';
    else {
      const band=Number(r.salaryBand);
      const low=band===3 ? pick([288,312,336,360,384]) : Math.ceil(band*100/12)*12+pick([0,12,24,36,48,60]);
      const high=low+pick([84,120,156,192]);
      r.salary=r.salaryFormat==='月給' ? '月給'+(low/12)+'万円〜'+(high/12)+'万円' : r.salaryFormat==='English' ? (i%2 ? (low/100)+'M–'+(high/100)+'M JPY per year' : '¥'+(low*10000)+'–¥'+(high*10000)+' / year') : r.salaryFormat+low+'万円〜'+high+'万円';
    }
    delete r.salaryBand; delete r.salaryFormat;
    r.jp_level = ({Fluent:pick(['流暢','Fluent']),Native:pick(['ネイティブ','Native']),Business:pick(['ビジネスレベル','Business level']),Conversational:pick(['日常会話','Conversational']),JLPT:pick(['JLPT N1','日本語能力試験 JLPT N2']), '':''})[r.jp_level];
    r.en_level = ({Fluent:pick(['流暢','Fluent']),Business:pick(['ビジネスレベル','Business level']),TOEIC:pick(['TOEIC 600点以上','TOEIC 730+','TOEIC 860以上']),Basic:pick(['基礎','Basic']),'None required':pick(['不問','None required']),'':''})[r.en_level];
    if (r.work_style === 'Remote') r.work_style=pick(['Remote','フルリモート']);
    if (r.work_style === 'Hybrid') r.work_style=pick(['Hybrid','一部在宅']);
    if (r.work_style === 'On-site') r.work_style=pick(['On-site','出社']);
    const weights = skillWeights.get(r.role_family);
    const common = ['Excel','Word','PowerPoint',LICENSE].filter(s => random() < .25 + .65*(weights.get(s)||0)/skeleton.filter(x=>x.role_family===r.role_family).length);
    const skills = shuffle([...new Set([...roleSkills,...common])]);
    if (must.has(r)) r.skills_must = skills.slice(0,1+Math.floor(random()*Math.min(4,skills.length))).join(' | ');
    if (welcome.has(r)) r.skills_welcome = shuffle([...new Set([...roleSkills,'Excel','PowerPoint'])]).filter(s => !r.skills_must.split(' | ').includes(s)).slice(0,2).join(' | ') || '日商簿記3級';
    delete r.pref;
  });
  // Repair the weighted allocation only after titles expose product context.
  // Swap whole salaries so both band quotas and format quotas remain identical.
  const high = r => (salaryRange(r.salary)?.[0] || 0) >= 8;
  const misplaced = rows.filter(r => high(r) && !highSalaryEligible(r));
  const replacements = select(rows.filter(r => !high(r) && r.salary !== '応相談' && highSalaryEligible(r)), misplaced.length,
    r => (Number(r.experience.match(/^\d+/)?.[0]) || 0)*2 - (/派遣/.test(r.employment_type) ? 6 : 0));
  misplaced.forEach((r,i) => { [r.salary,replacements[i].salary] = [replacements[i].salary,r.salary]; });
  return rows;
}

function norm(s) { return s.normalize('NFKC').replace(/\s/g,'').toLowerCase(); }
function highSalaryEligible(r) {
  const context = `${r.title} ${r.industry}`.normalize('NFKC');
  // Product caps take precedence over foreign affiliation or seniority.
  if (['ルート・卸営業','個人・反響営業'].includes(r.role_family) ||
      /介護用品|福祉用具|福祉機器|食品|食料|反響|ルート|教育|生活関連|care products|welfare equipment|food|consumer|education/i.test(context)) return false;
  // Generic English healthcare/export titles do not identify the product.
  // Keep ambiguous healthcare and wholesale export products below the high bands.
  if (isEnglishTitle(r.title) && (r.role_family === MED ||
      (r.role_family === OVERSEAS && r.industry === '卸売・商社'))) return false;
  return r.role_family === IT || r.role_family === OVERSEAS ||
    /\bMR\b|医薬品|医療機器|検査機器|SaaS|クラウド|M&A|資産運用|事業融資|法人金融|corporate finance|wealth|海外|輸出|シニア|マネージャー|部長|課長|責任者|\bsenior\b|\bmanager\b/i.test(context) ||
    (r.company_origin === 'Foreign-affiliated' && ['東京都','大阪府','神奈川県'].includes(prefOf(r.location_assumed || r.location)));
}
function salaryRange(s) {
  if(s==='応相談') return null;
  assert(/^(年収|月給|年俸)|JPY per year$|\/ year$/.test(s),'Salary period missing: '+s);
  const nums = s.replaceAll(',','').match(/\d+(?:\.\d+)?/g)?.map(Number);
  assert.equal(nums?.length,2,`Salary must have two bounds: ${s}`);
  const factor = s.startsWith('月給') ? .12 : s.includes('万円') ? .01 : s.includes('M') ? 1 : .000001;
  return nums.map(n => n * factor);
}
const JP = {'流暢':'Fluent','Fluent':'Fluent','ネイティブ':'Native','Native':'Native','ビジネスレベル':'Business','Business level':'Business','日常会話':'Conversational','Conversational':'Conversational','JLPT N1':'JLPT','日本語能力試験 JLPT N2':'JLPT','':''};
const EN = {'流暢':'Fluent','Fluent':'Fluent','ビジネスレベル':'Business','Business level':'Business','基礎':'Basic','Basic':'Basic','不問':'None required','None required':'None required','TOEIC 600点以上':'TOEIC','TOEIC 730+':'TOEIC','TOEIC 860以上':'TOEIC','':''};
const WORK = {'Remote':'Remote','フルリモート':'Remote','Hybrid':'Hybrid','一部在宅':'Hybrid','On-site':'On-site','出社':'On-site','':''};
const isEnglishTitle = title => !/[ぁ-んァ-ヶ一-龠]/.test(title);
const pct = n => `${(n/4).toFixed(2)}%`;
function validate(rows, csv) {
  assert.equal(rows.length,400);
  assert.equal(new Set(rows.map(r=>r.id)).size,400);
  // Private title/company comparisons use complete normalised field values:
  // generic private titles such as 営業 cannot be banned as substrings.
  const titleSet = new Set(privateRows.map(r=>norm(r.title))), companySet = new Set(privateRows.map(r=>norm(r.company)));
  const publicText = norm(rows.flatMap(r=>HEADER.map(k=>r[k])).join('\n'));
  for (const r of rows) { assert(!titleSet.has(norm(r.title)),`Private title ${r.id}`); assert(!companySet.has(norm(r.company)),`Private employer ${r.id}`); }
  for (const name of companySet) if (name) assert(!publicText.includes(name),'Private employer name leaked in public text');
  for (const r of privateRows) for (const key of ['id','url']) if (r[key]) assert(!publicText.includes(norm(r[key])),`Private ${key} leaked`);
  // Long source sentences must not survive in regenerated free-text fields.
  // Short canonical language/skill labels are intentionally reusable vocabulary.
  for (const r of privateRows) for (const key of ['experience','salary','jp_level','en_level','work_style']) {
    for (const sentence of r[key].split(/[。\n]/).map(norm).filter(s=>s.length>=12)) assert(!publicText.includes(sentence),`Private ${key} sentence leaked`);
  }
  // Check EVERY overlapping 8-codepoint window containing a street marker or
  // address number in ALL private locations (including the excluded ten boards).
  // This is stricter than checking only entire street tails or entire addresses.
  const addressWindows = new Set();
  for (const r of privateRows) for (const field of ['location','location_assumed']) {
    const chars = [...norm(r[field])];
    for (let i=0;i<=chars.length-8;i++) {
      const s=chars.slice(i,i+8).join('');
      if (/[0-9〇零一二三四五六七八九十]+(?:丁目|番|号|[-ー])|[0-9]|丁目|番地|大字|小字/.test(s)) addressWindows.add(s);
    }
  }
  for (const s of addressWindows) assert(!publicText.includes(s),`Private street-address substring leaked: ${s}`);
  // Also forbid every shared 8-character location window except authored
  // municipality-only strings (Tokyo/Osaka ward names can themselves exceed 8).
  const municipal = PLACES.flatMap(([p,...cities])=>cities.map(c=>norm(p+c)));
  for (const r of privateRows) {
    const chars=[...norm(r.location)];
    for(let i=0;i<=chars.length-8;i++) {
      const s=chars.slice(i,i+8).join('');
      if (!municipal.some(m=>m.includes(s))) assert(!publicText.includes(s),`Private non-municipal address substring leaked: ${s}`);
    }
  }
  assert(!csv.includes('架空'),'Fictional marker forbidden');
  assert(!/https?:\/\//i.test(csv));
  assert(!/ハローワーク|Daijob|エン転職|type\.jp/.test(csv),'Real board label leaked');
  rows.forEach((r,i) => {
    assert.equal(r.id,`DEMO-${String(i+1).padStart(4,'0')}`);
    assert.equal(r.url,''); assert(r.title && r.company);
    assert(['正社員','契約社員','派遣社員','紹介予定派遣'].includes(r.employment_type));
    assert(!/パート|アルバイト|part.time|業務委託/i.test(r.employment_type));
    assert(r.jp_level in JP && r.en_level in EN && r.work_style in WORK, 'Unexpected parser vocabulary');
    const range=salaryRange(r.salary); if(range) { const [lo,hi]=range; assert(lo > 0 && lo <= hi && hi <= 18,'Invalid salary '+r.id); assert(lo < 8 || highSalaryEligible(r),'Salary context cap: '+r.id+' '+r.title); }
    assert(!r.company.includes('架空'),'Fictional marker forbidden');
    if(r.company!=='非公開') assert(!forbiddenCompany(r.company),'Private employer / major brand denied');
    if(/未経験歓迎|No experience required/.test(r.title)) assert(/経験不問|未経験歓迎|No experience required/.test(r.experience),'Experience tag mismatch');
    if(/転勤なし|No relocation/.test(r.title)) assert.equal(r.transfer_risk,'No','Transfer tag mismatch');
    if(/リモート可|Remote available/.test(r.title)) assert(['Remote','Hybrid'].includes(WORK[r.work_style]),'Remote tag mismatch');
    if(isEnglishTitle(r.title)) {
      assert(['Business','Fluent','TOEIC'].includes(EN[r.en_level]),'English title language mismatch');
      assert(r.title.startsWith(roleConfig[r.role_family][2]),'English title / role mismatch');
    }
    const products=PRODUCTS[r.role_family].map(p=>p.split('|'));
    assert(products.some(([industry])=>r.industry===industry),'Industry / role mismatch');
    if(!isEnglishTitle(r.title)) assert(products.some(([industry,product])=>industry===r.industry && r.title.includes(product)),'Industry / title mismatch: '+r.id+' '+r.title+' / '+r.industry);
    if(r.industry==='エネルギー') assert(/太陽光|energy|solar/i.test(r.title),'Energy title mismatch');
    assert(HEADER.every(k=>typeof r[k] === 'string'));
    assert(families.includes(r.role_family));
    assert(!/営業経験/.test(r.skills_must + r.skills_welcome));
    assert(/派遣/.test(r.employment_type) ? r.employment_source === 'Haken / agency' : true);
    if (WORK[r.work_style] === 'Remote') assert([IT,HR].includes(r.role_family),'Remote role mismatch');
    if (r.transfer_risk === 'High-risk') assert(/全国転勤|Nationwide Rotation/.test(r.title));
    const vague = ['全国（自宅拠点）','関東エリア'].includes(r.location);
    assert.equal(Boolean(r.location_assumed),vague,'Assumed location must be exclusive to vague rows');
    if (r.location === '関東エリア') assert(['東京都','神奈川県','埼玉県','千葉県'].includes(prefOf(r.location_assumed)));
    const locations = (r.location_assumed || r.location).split(' 又は ');
    for (const location of locations) assert(PLACES.some(([p,...cities]) => cities.some(c => p+c === location)),`Non-municipal location ${location}`);
    for (const field of ['skills_must','skills_welcome']) if (r[field]) {
      const items = r[field].split(' | '); assert(items.length >= 1 && items.length <= 4);
      const allowed = new Set([LICENSE,'Excel','Word','PowerPoint','日商簿記3級',...Object.values(roleConfig).flatMap(x=>x[3])]);
      assert(items.every(s=>allowed.has(s)),`Unnormalised skill ${r.id}`);
    }
  });
  const named = rows.filter(r=>r.company!=='非公開');
  const companyCounts = counts(named.map(r=>r.company));
  assert(Object.values(companyCounts).every(n=>n<=4),'Named-company concentration exceeds four');
  for (const name of Object.keys(companyCounts)) assert.equal(new Set(named.filter(r=>r.company===name).map(r=>r.company_origin)).size,1,'Company origin inconsistent');
  const pc = counts(rows.map(r=>prefOf(r.location_assumed || r.location)));
  const stated = counts(rows.map(r=>prefOf(r.location)).filter(Boolean));
  assert(prefs.every(p=>(pc[p]||0)>=2 && (stated[p]||0)>=2),'Every prefecture needs two stated rows');
  assert.equal(Object.keys(pc).length,47);
  const report=[];
  const share = (label,target,predicate) => {
    const actual=rows.filter(predicate).length;
    assert(Math.abs(actual/4-target)<=3+1e-9,`${label}: ${pct(actual)} vs ${target}% (±3pp)`);
    report.push([label,`${target}% ±3pp`,`${actual} (${pct(actual)})`]);
  };
  const note = (label,target,actual,ok=true) => {assert(ok,`${label}: ${actual}`);report.push([label,target,String(actual)]);};
  const dist = (key,quotas,transform=v=>v) => {
    for (const [value,target] of quotas) share(`${key}: ${value||'(blank)'}`,target,r=>transform(r[key])===value);
  };
  note('privacy: leaks','0 private titles, employers, IDs, URLs or street substrings','0; all checks passed');
  note('prefecture (from location)','47; ≥2 each',`47; stated minimum ${Math.min(...prefs.map(p=>stated[p]))}; effective minimum ${Math.min(...prefs.map(p=>pc[p]))}`);
  for(const [p,target] of Object.entries(PREF_TARGETS)) share('prefecture: '+p,target,r=>prefOf(r.location_assumed||r.location)===p);
  for(const [family,target] of Object.entries(ROLE_TARGETS)) share('role_family: '+family,target,r=>r.role_family===family);
  const municipalities=rows.flatMap(r=>r.location.split(' 又は '));
  const tokyo=TOKYO_WARDS.filter(w=>municipalities.includes('東京都'+w)).length;
  const osaka=OSAKA_WARDS.filter(w=>municipalities.includes('大阪府大阪市'+w)).length;
  note('Tokyo wards','≥15 of 23',tokyo,tokyo>=15);
  note('Osaka City wards','≥8',osaka,osaka>=8);
  note('Tokyo Tama cities','八王子市 / 立川市 / 町田市 present','Validated',['八王子市','立川市','町田市'].every(c=>municipalities.includes('東京都'+c)));
  note('Osaka other cities','堺市 / 東大阪市 / 吹田市 / 豊中市 present','Validated',['堺市堺区','東大阪市','吹田市','豊中市'].every(c=>municipalities.includes('大阪府'+c)));
  note('Tokyo business districts','Six central wards weighted heavier','Validated',TOKYO_WARDS.slice(0,6).every(w=>municipalities.filter(m=>m==='東京都'+w).length>municipalities.filter(m=>m==='東京都江戸川区').length));
  note('Osaka business districts','北 / 中央 / 西 / 淀川 weighted heavier','Validated',OSAKA_WARDS.slice(0,4).every(w=>municipalities.filter(m=>m==='大阪府大阪市'+w).length>municipalities.filter(m=>m==='大阪府大阪市城東区').length));
  note('title: distinct','≥150',new Set(rows.map(r=>r.title)).size,new Set(rows.map(r=>r.title)).size>=150);
  const tags=counts(rows.flatMap(r=>[...r.title.matchAll(/[（(【［]([^）)】］]+)[）)】］]/g)].map(m=>m[1])));
  const suffixes=counts(rows.map(r=>r.title.match(/(?:／|｜| – | \/ )([^／｜]+)$/)?.[1]).filter(Boolean));
  const maxTag=Math.max(0,...Object.values(tags)),maxSuffix=Math.max(0,...Object.values(suffixes));
  note('title: repeated bracket tag','≤8%',pct(maxTag),maxTag<=32);
  note('title: repeated suffix','≤8%',pct(maxSuffix),maxSuffix<=32);
  share('title: English',10,r=>isEnglishTitle(r.title));
  note('company: distinct named','~180 (170–190)',Object.keys(companyCounts).length,Object.keys(companyCounts).length>=170&&Object.keys(companyCounts).length<=190);
  share('company: 非公開',6,r=>r.company==='非公開');
  note('id / url','DEMO-0001…0400 / blank','400 sequential / 400 blank');
  share('location: two municipalities',8,r=>r.location.includes(' 又は '));
  share('location: vague',3,r=>Boolean(r.location_assumed));
  const bandOf=s=>{const range=salaryRange(s); if(!range)return ''; const a=range[0]; return a<4?'<4':a<6?'4-6':a<8?'6-8':a<10?'8-10':'10+';};
  dist('salary',[['<4',15],['4-6',40],['6-8',25],['8-10',12],['10+',8]],bandOf);
  note('salary: product context','8-10 / 10+ only in plausible high-pay contexts; capped products ≤6-8','0 violations');
  for(const [format,target] of [['年収',55],['月給',30],['年俸',5],['English',5],['応相談',5]]) share('salary format: '+format,target,r=>(r.salary.match(/^(年収|月給|年俸|応相談)/)?.[0]||'English')===format);
  note('salary: explicit period','All stated salaries','Validated',rows.every(r=>r.salary==='応相談'||/^(年収|月給|年俸)|JPY per year$|\/ year$/.test(r.salary)));
  const expOf=v=>!v?'':/経験不問|未経験歓迎|No experience required/.test(v)?'None':String(Math.min(7,Number(v.match(/\d+/)?.[0])));
  dist('experience',[['None',45],['1',10],['2',10],['3',15],['5',10],['7',5],['',5]],expOf);
  share('experience: required',50,r=>!['','None'].includes(expOf(r.experience)));
  dist('jp_level',[['Native',35],['Business',22],['Fluent',5],['Conversational',4],['JLPT',4],['',30]],v=>JP[v]);
  share('jp_level: filled',70,r=>Boolean(r.jp_level));
  dist('en_level',[['None required',10],['Basic',7],['Business',9],['Fluent',3],['TOEIC',6],['',65]],v=>EN[v]);
  share('en_level: filled',35,r=>Boolean(r.en_level));
  dist('company_origin',[['Japanese',86],['Foreign-affiliated',10],['',4]]);
  dist('work_style',[['On-site',52],['Hybrid',26],['Remote',7],['',15]],v=>WORK[v]);
  dist('employment_type',[['正社員',80],['契約社員',10],['派遣社員',6],['紹介予定派遣',4]]);
  dist('employment_source',[['Direct (company)',80],['Haken / agency',20]]);
  dist('employment_source_basis',[['Stated',70],['Inferred',22],['Assumed worst',8]]);
  dist('transfer_risk',[['No',58],['Possible',30],['High-risk',6],['',6]]);
  const industries=counts(rows.map(r=>r.industry)), largest=Math.max(...Object.values(industries));
  note('industry','12–15 broad groups; max ≤18%',`${Object.keys(industries).length}; max ${pct(largest)}`,Object.keys(industries).length>=12&&Object.keys(industries).length<=15&&largest<=72);
  note('industry: energy','≤4%',pct(industries['エネルギー']||0),(industries['エネルギー']||0)<=16);
  note('company: deny-list / marker','No private employer, major brand or 架空','Validated');
  note('company concentration','≤4 per named employer',Math.max(...Object.values(companyCounts)));
  share('skills_must: filled',85,r=>Boolean(r.skills_must));
  share('skills_welcome: filled',45,r=>Boolean(r.skills_welcome));
  note('skills: vocabulary','Normalised; 1–4 required; role-specific','Validated');
  dist('site',[['DemoBoard Japan',45],['Kyujin Demo',25],['Sample Careers',15],['Test Jobs JP',10],['Mock Agent',5]]);
  share('location_assumed: filled',3,r=>Boolean(r.location_assumed));
  assert(rows.filter(r=>r.site==='Mock Agent').every(r=>r.employment_source==='Haken / agency'),'Agent source must be agency');
  const foreign=rows.filter(r=>r.company_origin==='Foreign-affiliated');
  note('correlation: foreign origin','Majority metro; majority IT/medical/overseas',`${foreign.filter(r=>['東京都','大阪府','神奈川県'].includes(prefOf(r.location_assumed||r.location))).length}/40 metro; ${foreign.filter(r=>[IT,MED,OVERSEAS].includes(r.role_family)).length}/40 specialist`,foreign.filter(r=>['東京都','大阪府','神奈川県'].includes(prefOf(r.location_assumed||r.location))).length>20&&foreign.filter(r=>[IT,MED,OVERSEAS].includes(r.role_family)).length>20);
  const english=rows.filter(r=>r.en_level && EN[r.en_level]!=='None required');
  const concentrated=english.filter(r=>[IT,OVERSEAS].includes(r.role_family)||r.company_origin==='Foreign-affiliated'||prefOf(r.location_assumed||r.location)==='東京都').length;
  note('correlation: English','Majority Tokyo / IT / overseas / foreign',`${concentrated}/${english.length}`,concentrated>english.length/2);
  const before=counts(skeleton.map(r=>skeletonPref(r)+'|'+r.role_family));
  const after=counts(rows.map(r=>prefOf(r.location_assumed||r.location)+'|'+r.role_family));
  const changed=[...new Set([...Object.keys(before),...Object.keys(after)])].reduce((n,k)=>n+Math.abs((before[k]||0)-(after[k]||0)),0)/2;
  note('skeleton: prefecture × role','400 Hello Work aggregate cells rebalanced',changed+' net cell reallocations');
  return report;
}
const table = report => ['| Column / check | Target | Actual |','|---|---|---|',...report.map(r=>`| ${r.map(c=>String(c).replaceAll('|',' / ')).join(' | ')} |`)].join('\n');
function readme(report) {
  return '# Public sales showcase: synthetic demo data\n\n'+
    'This is synthetic demo data modelled on the structure of a 2026-11-27 snapshot of public ハローワーク sales (営業) listings. It contains no real vacancies. All company names are fictional and any resemblance to real companies is coincidental. Titles and source labels are synthetic. Names are checked offline against all private employers and a Japanese/English deny-list of major real firms; no external registry was consulted.\n\n'+
    '**Salary and all other distributions were adjusted for demonstration and do not represent the real market.**\n\n'+
    '## Reproduction\n\nSeed: '+SEED+'; PRNG: Mulberry32. Run node scripts/showcase-public.mjs to generate, validate and print the full report. Run with --validate to check the saved CSV and README; --self-test also runs negative validator checks. No network or third-party dependencies are used. Output is UTF-8 without BOM, CRLF, 400 rows and the exact 21-column import-guide header.\n\n'+
    '## Construction and privacy\n\nOnly the 400 ハローワーク rows supply aggregate prefecture × role cells and generic skill frequencies. Both margins are rebalanced to the requested targets, retaining existing cells where possible. The other ten rows contribute only to privacy deny-lists and leak checks. No public row is paired to a private posting. All titles, employers, salaries, experience text and municipalities are newly generated. Tokyo and Osaka use authored ward/city lists, weighted toward business districts. The one prefecture-free Kyushu skeleton row is anchored to Fukuoka before rebalancing.\n\n'+
    'Leak checks cover every private ID/URL, private employer names anywhere in public text, exact normalized private titles, private sentences of 12+ characters, and overlapping street-address substrings of at least eight characters. Authored municipality-only strings are allowed. Private title equality is used because a private title is simply 営業, a generic word also required in synthetic titles.\n\n'+
    'Non-public employer token 非公開 is missing data, not one employer; it is excluded from the named-company cap. There are 180 named fictional employers, each with at most four rows and a consistent company origin. Foreign-affiliated employers use fictional Japan K.K. names.\n\n'+
    'Role-specific products determine titles and industries together. Energy rows explicitly mention solar power. English and foreign affiliation concentrate in Tokyo / IT / medical / overseas. Remote work is restricted to IT and recruitment/advertising. Salary bands favour experience, specialist roles and metropolitan regions; dispatch has a lower selection weight. High bands (8-10 / 10+) require MR/pharmaceuticals/medical devices, IT/SaaS/cloud, specialist finance, overseas/export, foreign affiliation in metro areas, or senior/manager titles. Care products, welfare equipment, route/food sales, consumer/response sales, education and daily-life services are capped at the 6-8 band even with foreign affiliation or seniority. Generic English healthcare and wholesale export titles without an identifiable product are conservatively capped too. Whole salary values are swapped between eligible rows to preserve every band and format count. Bands refer to the annual minimum. Dispatch always uses Haken / agency, as do all Mock Agent rows. Title tags are checked against experience, work style and transfer risk.\n\n'+
    '## Target versus actual\n\nEvery share below uses all 400 rows as denominator and is asserted within ±3 percentage points. Minimum/maximum bounds are strict. The five salary-band targets sum to 100%, while 5% of salaries must be unstated: unstated rows stay unclassified, and stated band counts are proportionally reduced within the allowed tolerance. Bands use the annual minimum (monthly ×12, no bonus), never the midpoint. 応相談 is the only salary-period exception because it contains no amount. All stated amounts explicitly identify their period. Blank values are intentional.\n\n'+
    table(report)+'\n';
}
function selfTest(rows) {
  const cases = [
    ['private title',r=>{r[0].title=privateRows[0].title;},/Private title/],
    ['private employer',r=>{r[0].company=privateRows[0].company;},/Private employer/],
    ['employer hidden in another field',r=>{r[0].title+=' '+privateRows[0].company;},/Private employer/],
    ['private id in text',r=>{r[0].title+=' '+privateRows[0].id;},/Private id leaked/],
    ['private URL in text',r=>{r[0].title+=' '+privateRows[0].url;},/Private url leaked/],
    ['private street in title',r=>{r[0].title+=' '+privateRows[0].location;},/address substring leaked/],
    ['company cap',r=>{const named=r.filter(x=>x.company!=='非公開');named.slice(0,5).forEach(x=>{x.company=named[0].company;});},/concentration exceeds four/],
    ['prefecture minimum',r=>{for(const x of r) if(prefOf(x.location_assumed||x.location)==='青森県') x.location='東京都千代田区';},/Every prefecture/],
    ['target distribution',r=>{r.forEach(x=>{x.site='DemoBoard Japan';});},/site: DemoBoard Japan/],
    ['reversed salary',r=>{r[0].salary='年収600万円〜400万円';},/Invalid salary/],
    ['part-time',r=>{r[0].employment_type='パート';},/Assertion/],
    ['freelance',r=>{r[0].employment_type='業務委託';},/Assertion/],
    ['experience as skill',r=>{r[0].skills_must='営業経験';},/Assertion/],
    ['dispatch source',r=>{r.find(x=>/派遣/.test(x.employment_type)).employment_source='Direct (company)';},/Assertion/],
  ];
  // Swap rather than invent salaries: these regressions retain all quotas.
  for (const [label,predicate] of [
    ['care products',r=>/介護用品/.test(r.title)],
    ['welfare equipment',r=>/福祉用具/.test(r.title)],
    ['route sales',r=>r.role_family==='ルート・卸営業'],
    ['food sales',r=>/食品/.test(r.title)],
    ['consumer sales',r=>r.role_family==='個人・反響営業'],
    ['education',r=>r.industry==='教育'],
    ['daily-life services',r=>r.industry==='生活関連サービス'],
    ['non-specialist context',r=>!highSalaryEligible(r)]
  ]) for (const band of [8,10]) cases.push([`${label} salary ${band}`,r=>{
    const capped=r.find(predicate); assert(capped,`Missing regression fixture: ${label}`);
    const donor=r.find(x=>{const lo=salaryRange(x.salary)?.[0];return lo>=band && lo<band+2;});
    assert(donor); [capped.salary,donor.salary]=[donor.salary,capped.salary];
  },/Salary context cap/]);
  for (const product of ['介護用品','福祉用具','食品','教育','生活関連サービス']) {
    assert(!highSalaryEligible({title:product+'の営業マネージャー',industry:'その他',role_family:CORP,company_origin:'Foreign-affiliated',location:'東京都千代田区',location_assumed:''}), 'Product cap must override seniority and foreign affiliation');
  }
  assert(!highSalaryEligible({title:'食品の海外営業',industry:'卸売・商社',role_family:OVERSEAS}), 'Food cap must override overseas sales');
  cases.push(
    ['role quota',r=>{r.filter(x=>x.role_family==='建設・設備営業').slice(0,13).forEach(x=>{x.role_family='自動車営業';x.industry='自動車・輸送機器';x.title='自動車部品の提案・販売営業'+(x.transfer_risk==='High-risk'?'［総合職・全国転勤あり］':'');});},/role_family: 建設・設備営業/],
    ['energy cap',r=>{r.filter(x=>x.role_family==='建設・設備営業'&&x.industry!=='エネルギー').slice(0,8).forEach(x=>{x.industry='エネルギー';x.title='太陽光発電の法人向け提案営業'+(x.transfer_risk==='High-risk'?'［総合職・全国転勤あり］':'');});},/industry: energy/],
    ['Tokyo quota',r=>{r.filter(x=>prefOf(x.location_assumed||x.location)==='東京都').slice(0,13).forEach(x=>{x.location='大阪府大阪市北区';x.location_assumed='';});},/prefecture: 東京都/],
    ['Tokyo wards',r=>{r.filter(x=>x.location.startsWith('東京都')).forEach(x=>{x.location='東京都千代田区';});},/Tokyo wards/],
    ['Osaka wards',r=>{r.filter(x=>x.location.startsWith('大阪府')).forEach(x=>{x.location='大阪府大阪市北区';});},/Osaka City wards/],
    ['salary bands',r=>{r.forEach(x=>{if(x.salary!=='応相談')x.salary='年収348万円〜468万円';});},/salary: <4/],
    ['salary format mix',r=>{r.forEach(x=>{const range=salaryRange(x.salary);if(range)x.salary='年収'+Math.round(range[0]*100)+'万円〜'+Math.round(range[1]*100)+'万円';});},/salary format: 年収/],
    ['missing salary period',r=>{r[0].salary='450万円〜600万円';},/Salary period missing/],
    ['experience quota',r=>{r.forEach(x=>{x.experience='経験不問・入社後研修を用意';});},/experience: None/],
    ['experience years quota',r=>{r.forEach(x=>{if(x.experience.startsWith('1'))x.experience='2年以上の顧客折衝・営業の実務が必要です';});},/experience: 1/],
    ['Japanese native quota',r=>{r.forEach(x=>{if(JP[x.jp_level]==='Native')x.jp_level='Business level';});},/jp_level: Native/],
    ['Japanese fluent quota',r=>{r.forEach(x=>{if(JP[x.jp_level]==='Fluent')x.jp_level='Business level';});},/jp_level: Business|jp_level: Fluent/],
    ['repeated title suffix',r=>{r.filter(x=>!isEnglishTitle(x.title)).forEach(x=>{x.title+='／導入支援';});},/title: repeated suffix/],
    ['repeated bracket tag',r=>{r.filter(x=>!isEnglishTitle(x.title)).forEach(x=>{x.title+='（研修制度）';});},/title: repeated bracket tag/],
    ['fictional marker',r=>{r[0].company='株式会社架空ルミヴェ';},/Fictional marker/],
    ['major brand',r=>{r[0].company='Toyota Example Japan K.K.';},/major brand denied/],
    ['industry mismatch',r=>{r.find(x=>x.role_family==='ルート・卸営業').industry='物流';},/Industry \/ role mismatch/],
    ['remote tag mismatch',r=>{r.find(x=>WORK[x.work_style]==='On-site').title+='／リモート可';},/Remote tag mismatch/],
    ['junior tag mismatch',r=>{r.find(x=>/^3/.test(x.experience)).title='【未経験歓迎】'+r.find(x=>/^3/.test(x.experience)).title;},/Experience tag mismatch/]
  );
  for (const [label,mutate,pattern] of cases) {
    const bad=structuredClone(rows);mutate(bad);
    assert.throws(()=>validate(bad,encode(bad)),pattern,`Validator accepted: ${label}`);
  }
  assert.throws(()=>parseCSV(encode(rows).replace(/^title,location/,'location,title')),/Header\/order/);
  assert.throws(()=>parseCSV(encode(rows).replace(/^title,/,'title,unexpected,')),/Header\/order/);
  console.log(`PASS: ${cases.length+2} negative validation checks`);
}
export function main(args = globalThis.process?.argv || []) {
  const validateOnly=args.includes('--validate') || args.includes('--self-test');
  const generated=generate();
  const csv=validateOnly ? read(`${BASE}/jobs-sales-public.csv`) : encode(generated);
  const rows=parseCSV(csv);
  const report=validate(rows,csv);
  if (args.includes('--self-test')) selfTest(rows);
  assert.deepEqual(rows,generated,'Public data differs from deterministic seed output');
  assert.equal(csv,encode(rows),'CSV must use canonical UTF-8/CRLF encoding');
  const documentation=readme(report);
  if (validateOnly) assert.equal(read(`${BASE}/PUBLIC-README.md`),documentation,'README target/actual report is stale');
  else {
    fs.writeFileSync(`${BASE}/jobs-sales-public.csv`,csv,'utf8');
    fs.writeFileSync(`${BASE}/PUBLIC-README.md`,documentation,'utf8');
  }
  console.log(`PASS: ${rows.length} synthetic rows × ${HEADER.length} columns; seed ${SEED}\n${table(report)}`);

}
main();
