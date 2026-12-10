import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  areaRows,
  filterPostings,
  frequencies,
  groupCounts,
  median,
  salaryBandOrder,
  skillStats,
  sourceName,
  sourceStats,
  thresholdSkills,
} from '../web/src/data/analytics.js';
import { attachStations, createGeography, locate, parseLocation } from '../web/src/data/geography.js';
import { MAX_IMPORT_ROWS } from '../web/src/config.js';
import {
  importSingleCsv,
  parseEmploymentType,
  parseExperience,
  parseLanguageLevel,
  parseSalary,
  parseWorkStyle,
} from '../web/src/data/importer.js';
import { translateCategory, ui } from '../web/src/i18n.js';

const root = new URL('../', import.meta.url);
const readText = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const readJson = (p) => JSON.parse(readText(p));

const ctx = vm.createContext({});
vm.runInContext(readText('web/vendor/papaparse-5.5.3.min.js'), ctx);
const { Papa } = ctx;

const lookup = readJson('web/data/municipalities.json');
const names = readJson('web/geo/metro-names.json');
const remainders = readJson('web/geo/metro-areas.topo.json').objects.remainders.geometries.map((g) => g.properties);
const geography = createGeography(lookup, names, remainders);

test('built-in synthetic demo-sales.csv imports cleanly with all 400 rows and 47 prefectures', () => {
  const csv = readText('web/data/demo-sales.csv');
  assert.equal(csv, readText('datasets/sales-demo.csv'), 'the app copy matches datasets/sales-demo.csv');
  const result = importSingleCsv(csv, geography, Papa);

  assert.deepEqual(result.errors, []);
  assert.equal(result.postings.length, 400);
  assert.ok(result.skills.length > 500);

  const prefCounts = groupCounts(result.postings, 'prefecture', 'assumed', geography);
  assert.equal(Object.keys(prefCounts).length, 47, 'All 47 prefectures should be populated');
  assert.equal(prefCounts.Tokyo, 80);

  // Every posting in assumed mode locates cleanly on the map.
  const mappedAssumed = filterPostings(result.postings, { location: 'assumed', worst: true }, geography);
  assert.equal(mappedAssumed.length, 400);

  // Stated-only mode excludes remote/nationwide/regional rows without an actual city;
  // DEMO-0006 (関東エリア) must NOT leak into Gifu Prefecture.
  const mappedStated = filterPostings(result.postings, { location: 'stated', worst: true }, geography);
  assert.ok(mappedStated.length < 400 && mappedStated.length > 300);
  const demo6 = result.postings.find((p) => p.key === 'DEMO-0006');
  assert.equal(demo6.location_actual_code, null);
  assert.equal(demo6.location_assumed_code, '13103');

  // Demo skills translate cleanly into English after NFKC normalization.
  assert.equal(translateCategory('普通自動車運転免許(AT限定可)', 'en'), 'Driver’s license (AT OK)');
  assert.equal(translateCategory('普通自動車運転免許（AT限定可）', 'en'), 'Driver’s license (AT OK)');
  assert.equal(translateCategory('日商簿記3級', 'en'), 'Bookkeeping Grade 3 (Nissho)');
});

test('salary, experience, language, and work style parsers handle JP and EN ranges and edge cases', () => {
  assert.deepEqual(parseSalary('月給69万円〜76万円'), { salary_min_m: 8.28, salary_max_m: 9.12, salary_band: '8-10' });
  assert.deepEqual(parseSalary('年収840万円〜996万円'), { salary_min_m: 8.4, salary_max_m: 9.96, salary_band: '8-10' });
  assert.deepEqual(parseSalary('年収400〜600万円'), { salary_min_m: 4, salary_max_m: 6, salary_band: '4-6' });
  assert.deepEqual(parseSalary('月給25〜35万円'), { salary_min_m: 3, salary_max_m: 4.2, salary_band: '<4' });
  assert.deepEqual(parseSalary('年収600万円〜800万円（月給50万円）'), { salary_min_m: 6, salary_max_m: 8, salary_band: '6-8' });
  assert.deepEqual(parseSalary('5–7M JPY'), { salary_min_m: 5, salary_max_m: 7, salary_band: '4-6' });
  assert.deepEqual(parseSalary('時給1,500円'), { salary_min_m: null, salary_max_m: null, salary_band: null });
  assert.deepEqual(parseSalary('応相談'), { salary_min_m: null, salary_max_m: null, salary_band: null });

  assert.deepEqual(parseExperience('5年以上の顧客折衝・営業の実務が必要です'), { years_min: 5, years_bucket: '5+' });
  assert.deepEqual(parseExperience('3〜5年'), { years_min: 3, years_bucket: '3-4' });
  assert.deepEqual(parseExperience('1-3 years'), { years_min: 1, years_bucket: '1-2' });
  assert.deepEqual(parseExperience('未経験歓迎・基礎から学べる仕事'), { years_min: 0, years_bucket: '<1' });
  assert.deepEqual(parseExperience('未経験不可'), { years_min: null, years_bucket: null });
  assert.deepEqual(parseExperience('3+ years of sales experience'), { years_min: 3, years_bucket: '3-4' });

  assert.deepEqual(parseLanguageLevel('日本語能力試験 JLPT N2', true), { level: null, cert: 'N2' });
  assert.deepEqual(parseLanguageLevel('ネイティブ', true), { level: 'Native', cert: null });
  assert.deepEqual(parseLanguageLevel('TOEIC 730+', false), { level: null, cert: '730-855' });
  assert.deepEqual(parseLanguageLevel('TOEIC 860以上', false), { level: null, cert: '860+' });
  assert.deepEqual(parseLanguageLevel('TOEIC 725', false), { level: null, cert: '470-725' });
  assert.deepEqual(parseLanguageLevel('TOEIC 465', false), { level: null, cert: '<470' });

  assert.equal(parseWorkStyle('フルリモート'), 'Remote');
  assert.equal(parseWorkStyle('一部在宅'), 'Hybrid');
  assert.equal(parseWorkStyle('出社'), 'On-site');
});

test('importSingleCsv reports invalid location codes, negative salaries, and duplicate headers', () => {
  const badLoc = importSingleCsv('title,location_code\nDev,99999', geography, Papa);
  assert.ok(badLoc.errors.some((e) => e.message.includes('Invalid location_code')));

  const negSal = importSingleCsv('title,location,salary_min\nDev,Tokyo,-5', geography, Papa);
  assert.ok(negSal.errors.some((e) => e.message.includes('non-negative number')));

  const dupHdr = importSingleCsv('Title,title,location\nA,B,Tokyo', geography, Papa);
  assert.ok(dupHdr.errors.some((e) => e.message.includes('Duplicate column headers')));
});

test('import guide rules: required columns, empty file, row limit, placeholders, ignored and private columns', () => {
  const msg = (r) => r.errors.map((e) => e.message);
  assert.deepEqual(msg(importSingleCsv('', geography, Papa)), ['The file is empty']);
  assert.deepEqual(msg(importSingleCsv('\uFEFF \r\n', geography, Papa)), ['The file is empty']);
  assert.ok(msg(importSingleCsv('location\nTokyo', geography, Papa)).includes('Requires a title column'));
  assert.ok(msg(importSingleCsv('title,company\nA,B', geography, Papa)).some((m) => m.startsWith('Requires a location column')));
  // A single location column is enough on its own (no delimiter to detect).
  assert.deepEqual(msg(importSingleCsv('title\tlocation\nA\tTokyo', geography, Papa)), []);

  assert.equal(MAX_IMPORT_ROWS, 10_000);
  const three = 'title,location\nA,Tokyo\nB,Osaka\nC,Kyoto';
  assert.ok(msg(importSingleCsv(three, geography, Papa, { maxRows: 2 })).some((m) => m.startsWith('Too many rows: 3')));
  assert.deepEqual(msg(importSingleCsv(three, geography, Papa, { maxRows: 3 })), []);

  const r = importSingleCsv(
    'title,location,company,salary,url,raw_notes,favourite_colour\nA,n/a,非公開,応相談,javascript:alert(1),secret,blue',
    geography,
    Papa
  );
  assert.ok(msg(r).includes('URL must be an absolute http(s) link'));
  const ok = importSingleCsv('title,location,company,salary,raw_notes,favourite_colour\nA,n/a,非公開,応相談,secret,blue', geography, Papa);
  assert.deepEqual(ok.errors, []);
  const [p] = ok.postings;
  assert.equal(p.location_code, null);
  assert.equal(p.company_clean, 'Undisclosed');
  assert.equal(p.salary_min_m, null);
  assert.equal(ok.ignoredRawColumns, 1);
  assert.deepEqual(ok.report.ignoredColumns, ['favourite_colour']);
});

test('employment type, work style and fixed categories are normalised; part-time and freelance rows are excluded', () => {
  assert.deepEqual(parseEmploymentType('Permanent'), { value: '正社員', excluded: null });
  assert.deepEqual(parseEmploymentType('Full-time'), { value: null, excluded: null }, 'hours, not contract: not stated');
  assert.deepEqual(parseEmploymentType('Full-time employee (no fixed term), 3-month probation'), { value: '正社員', excluded: null });
  assert.deepEqual(parseEmploymentType('Permanent or fixed-term contract'), { value: null, excluded: null });
  assert.deepEqual(parseEmploymentType('Internship'), { value: null, excluded: null, unknown: true });
  assert.deepEqual(parseEmploymentType('紹介予定派遣'), { value: '派遣社員', excluded: null });
  assert.deepEqual(parseEmploymentType('有期雇用'), { value: '契約社員', excluded: null });
  assert.deepEqual(parseEmploymentType('Full-time contract'), { value: '契約社員', excluded: null });
  assert.deepEqual(parseEmploymentType('パート・アルバイト'), { value: null, excluded: 'partTime' });
  assert.deepEqual(parseEmploymentType('業務委託'), { value: null, excluded: 'freelance' });

  assert.equal(parseWorkStyle('Fully remote'), 'Remote');
  assert.equal(parseWorkStyle('在宅勤務'), 'Remote');
  assert.equal(parseWorkStyle('在宅勤務可'), 'Hybrid');
  assert.equal(parseWorkStyle('週2日出社'), 'Hybrid');
  assert.equal(parseWorkStyle('Office'), 'On-site');
  assert.equal(parseWorkStyle('flexible'), null);

  const csv = [
    'id,title,location,employment_type,work_style,company_origin,employment_source,transfer_risk,education,seniority,work_model',
    '1,A,Tokyo,正社員,flexible,外資系,直接雇用,転勤なし,大卒,管理職,客先',
    '2,B,Osaka,パート,,,,,,,',
    '3,C,Kyoto,業務委託,,,,,,,',
    '4,D,Nagoya,Contract,Hybrid,日系,派遣,全国転勤,学歴不問,シニア,自社内',
  ].join('\n');
  const r = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.postings.map((p) => p.key), ['1', '4']);
  assert.deepEqual(r.report.excluded, { partTime: 1, freelance: 1, chosen: 0 });
  assert.equal(r.report.unparsed.workStyle, 1);
  const [a, d] = r.postings;
  assert.deepEqual(
    [a.employment_type_jp, a.work_style, a.company_origin, a.employment_source, a.transfer_risk, a.education, a.seniority_clean, a.work_model],
    ['正社員', null, 'Foreign-affiliated', 'Direct (company)', 'No', 'Bachelor', 'Manager+', 'Client projects']
  );
  assert.deepEqual(
    [d.employment_type_jp, d.work_style, d.company_origin, d.employment_source, d.transfer_risk, d.education, d.seniority_clean, d.work_model],
    ['契約社員', 'Hybrid', 'Japanese', 'Dispatch (haken)', 'High-risk', 'None required', 'Senior', 'In-house']
  );

  const onlyPartTime = importSingleCsv('title,location,employment_type\nA,Tokyo,アルバイト', geography, Papa);
  assert.ok(onlyPartTime.errors.some((e) => e.message.startsWith('No full-time postings left')));
});

test('salary rules: single amounts, lower bounds, numeric columns in yen or millions, hourly pay', () => {
  const salaries = (rows) =>
    importSingleCsv(['title,location,salary,salary_min,salary_max', ...rows].join('\n'), geography, Papa).postings.map((p) => [
      p.salary_min_m,
      p.salary_max_m,
    ]);
  assert.deepEqual(salaries(['A,Tokyo,年収800万円,,']), [[8, 8]]);
  assert.deepEqual(salaries(['A,Tokyo,500万円以上,,']), [[5, null]]);
  assert.deepEqual(salaries(['A,Tokyo,from 5M,,']), [[5, null]]);
  assert.deepEqual(salaries(['A,Tokyo,,5000000,7000000']), [[5, 7]]);
  assert.deepEqual(salaries(['A,Tokyo,,5.5,7']), [[5.5, 7]]);
  assert.deepEqual(salaries(['A,Tokyo,時給1500円（月額（換算額）25万円）,,']), [[3, 3]]);
  const hourly = importSingleCsv('title,location,salary\nA,Tokyo,時給1500円\nB,Tokyo,a lot', geography, Papa);
  assert.deepEqual(hourly.postings.map((p) => p.salary_min_m), [null, null]);
  assert.deepEqual(hourly.report.unparsed, { salary: 1, hourly: 1, workStyle: 0, location: 0 });
  // Yen amounts with one thousands separator (Hello Work style).
  assert.deepEqual(salaries(['A,Tokyo,"月給 230,000円〜250,000円",,']), [[2.76, 3]]);
  assert.deepEqual(salaries(['A,Tokyo,"年収 4,000,000円",,']), [[4, 4]]);
});

test('a blank location_actual_code keeps the posting out of "Stated locations only"', () => {
  const csv = [
    'title,location,location_code,location_actual_code,location_assumed_code',
    'Undisclosed workplace,Undisclosed,13101,,13101',
    'Stated workplace,"Tokyo, Minato-ku",13103,13103,13103',
  ].join('\n');
  const { postings, errors } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.equal(locate(postings[0], 'stated', geography), null);
  assert.equal(locate(postings[0], 'assumed', geography)?.location_code, '13101');
  assert.equal(locate(postings[1], 'stated', geography)?.location_code, '13103');

  // The "not on the map" panel gets exactly the filtered postings the map leaves out.
  const filters = { location: 'stated', categories: {}, worst: true, required: 'off' };
  assert.deepEqual(filterPostings(postings, filters, geography).map((p) => p.title), ['Stated workplace']);
  assert.deepEqual(
    filterPostings(postings, filters, geography, { placed: false }).map((p) => p.title),
    ['Undisclosed workplace']
  );
  assert.deepEqual(filterPostings(postings, { ...filters, location: 'assumed' }, geography, { placed: false }), []);
});

test('unrecognised locations do not block loading: other listed places are tried, else the posting is kept unplaced', () => {
  const r = importSingleCsv(
    ['id,title,location', '1,A,"Japan\nTokyo"', '2,B,担当エリア:九州全域/自宅からの直行直帰', '3,C,47都道府県で在宅勤務可能', '4,D,大阪府大阪市北区', '5,E,ムーミン谷'].join('\n'),
    geography,
    Papa
  );
  assert.deepEqual(r.errors, []);
  assert.equal(r.postings.length, 5);
  assert.equal(r.postings[0].prefecture, 'Tokyo');
  assert.equal(r.postings[3].location_code, '27127');
  // A whole region or "all 47 prefectures" names no place: not stated, and not sent to the review.
  assert.equal(r.postings[1].location_code, null);
  assert.equal(r.postings[2].location_code, null);
  assert.equal(r.report.unparsed.location, 1);
  assert.deepEqual(r.warnings.filter((w) => w.reason === 'unknown-location').map((w) => w.row), [6]);
  assert.deepEqual(r.report.unmapped.flatMap((g) => g.items).map((i) => i.value), ['ムーミン谷']);
  // An invalid explicit code still stops loading.
  assert.ok(importSingleCsv('title,location_code\nA,99999', geography, Papa).errors.length > 0);
});

test('locations named only by prefecture, in lists or on several lines', () => {
  const rows = [
    ['1', '東京都内'],
    ['2', '東京および近郊'],
    ['3', '東京'],
    ['4', '"東京都, 神奈川県, 千葉県, 埼玉県"'],
    ['5', '東京・神奈川・埼玉・千葉を中心としたプロジェクト先'],
    ['6', '"東京都港区三田1-1-1\n東京都中野区中野1-1-1"'],
    ['7', '【東京本社】 / 東京都渋谷区桜丘町1-1'],
    ['8', '"Japan\nTokyo\nToshima"'],
    ['9', '全国どこでも勤務OK!'],
    ['10', '"愛知県東海市名和町1-1\n名古屋営業所"'],
  ];
  const r = importSingleCsv(['id,title,location', ...rows.map(([id, loc]) => `${id},T,${loc}`)].join('\n'), geography, Papa);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.report.unmapped, []);
  assert.deepEqual(
    r.postings.map((p) => p.location_code),
    ['13000', '13000', '13000', '13000', '13000', '13103', '13113', '13116', null, '23222']
  );
});

test('stations place a posting only when no city or ward is named', () => {
  // Its own geography, so the other tests run without the station table, as the demo does.
  const geo = attachStations(createGeography(lookup, names, remainders), readJson('web/data/stations.json'));
  const code = (text) => parseLocation(text, geo)?.location_code ?? null;
  assert.equal(code('新宿'), '13104');
  assert.equal(code('JR博多駅'), '40132');
  assert.equal(code('品川駅'), '13103'); // Shinagawa Station is in Minato ward
  assert.equal(code('大手町駅'), '13101'); // Tokyo has 5 lines there, Matsuyama 1
  assert.equal(code('愛知県 栄駅'), '23106'); // the prefecture decides
  assert.equal(code('東京本社 「新富町駅」より徒歩3分'), '13102'); // not 新富町 in Miyazaki
  assert.equal(parseLocation('新富町駅', geo).warning, 'ambiguous-ward'); // Tokyo or Toyama: the review
  assert.equal(code('東京都府中市府中駅前'), '13206'); // a named city wins
  assert.equal(code('最寄り駅から徒歩5分'), null);
  // An address on a later line wins over the nearest station on the first.
  const r = importSingleCsv('id,title,location\n1,T,"★「小伝馬町駅」より徒歩2分\n東京都千代田区岩本町1-1-1"', geo, Papa);
  assert.equal(r.postings[0].location_code, '13101');
});

test('review values carry links to the postings behind them', () => {
  const rows = ['id,title,location,url,employment_type'];
  for (let i = 1; i <= 7; i++) rows.push(`${i},T,東京都港区,https://example.com/job/${i},研修生`);
  rows.push('8,T,東京都港区,,研修生');
  const r = importSingleCsv(rows.join('\n'), geography, Papa);
  assert.deepEqual(r.errors, []);
  const [item] = r.report.unmapped.flatMap((g) => g.items);
  assert.equal(item.count, 8); // row 8 has no link
  assert.deepEqual(item.links, [1, 2, 3, 4, 5].map((i) => `https://example.com/job/${i}`)); // at most five
});

test('experience, employment, language and work style wordings from the friend datasets', () => {
  const years = (text) => parseExperience(text).years_min;
  assert.equal(years('6ヶ月以上のシステム開発経験'), 0.5);
  assert.equal(years('6ヵ月以上'), 0.5);
  assert.equal(years('半年以上目安'), 0.5);
  assert.equal(years('学習経験(2ヶ月以上)'), 0.2);
  assert.equal(years('3年以上の実務経験(6ヶ月以上の…)'), 3);
  assert.equal(years('開発経験(年数不問)'), 0);
  assert.equal(years('あれば尚可 営業経験'), 0);
  assert.equal(years('必須 営業経験、管理経験あれば尚可 ※お持ちの方'), null);
  assert.equal(parseEmploymentType('準社員').value, '契約社員');
  assert.equal(parseLanguageLevel('業務内容は日本語中心の業務となります', true).level, 'Business');
  assert.equal(parseWorkStyle('仙台市を中心に営業活動は自宅からの直行、直帰のお仕事です'), 'On-site');
  assert.equal(parseWorkStyle('ご自宅を拠点とし、九州全般を訪問'), 'On-site');
  // "100%自社内" is a workplace (work_model In-house), never a work-style review value.
  const r = importSingleCsv('id,title,location,work_style\n1,T,東京都港区,100%自社内\n2,U,東京都港区,客先常駐なし', geography, Papa);
  assert.deepEqual(r.report.unmapped, []);
  assert.deepEqual(r.postings.map((p) => [p.work_style, p.work_model]), [[null, 'In-house'], [null, 'In-house']]);
});

test('analytics: skill thresholds, medians, salary ordering, source stats, and filters', () => {
  const stats = [
    { skill: 'SQL', count: 6, percent: 60 },
    { skill: 'Python', count: 3, percent: 30 },
    { skill: 'R', count: 1, percent: 10 },
  ];
  assert.deepEqual(thresholdSkills(stats, 'top', 2), stats.slice(0, 2));
  assert.deepEqual(thresholdSkills(stats, 'percent', 30), stats.slice(0, 2));
  assert.deepEqual(thresholdSkills(stats, 'pareto', 80), stats.slice(0, 2));
  assert.deepEqual(thresholdSkills(stats, 'pareto', 0), []);

  assert.equal(median([{ x: 2 }, { x: null }, { x: 4 }, { x: 6 }, { x: 8 }], 'x'), 5);
  assert.equal(median([{ x: null }], 'x'), null);

  assert.deepEqual(
    ['not stated', '<4', '4-6', '6-8', '8-10', '10+'].sort(salaryBandOrder),
    ['10+', '8-10', '6-8', '4-6', '<4', 'not stated']
  );

  assert.deepEqual(
    frequencies([{ x: ['a', 'a', 'b'] }, { x: ['a'] }], 'x'),
    [['a', 2], ['b', 1]]
  );

  const skillRows = [
    { posting_key: 'a', kind: 'must', skill: 'SQL' },
    { posting_key: 'a', kind: 'must', skill: 'SQL' },
    { posting_key: 'b', kind: 'must', skill: 'SQL' },
    { posting_key: 'a', kind: 'welcome', skill: 'Python' },
  ];
  assert.deepEqual(skillStats([{ key: 'a' }, { key: 'b' }], skillRows, 'must'), [
    { skill: 'SQL', count: 2, percent: 100 },
  ]);

  assert.equal(sourceName('careercross'), 'CareerCross');
  assert.equal(sourceName('DemoBoard Japan'), 'DemoBoard Japan');
  const sources = sourceStats([{ site: 'DAIJOB' }, { site: 'daijob' }, { site: 'linkedin' }]);
  assert.equal(sources[0].name, 'Daijob');
  assert.equal(sources[0].count, 2);

  // Elsewhere + wards partition a prefecture's rows.
  const demo = importSingleCsv(readText('web/data/demo-sales.csv'), geography, Papa);
  const tokyoTotal = demo.postings.filter((p) => locate(p, 'assumed', geography)?.prefecture === 'Tokyo').length;
  let partitioned = areaRows(demo.postings, { view: 'elsewhere', city: 'Tokyo', code: '13100' }, 'assumed', geography).length;
  for (const code of names.cities.find((c) => c.en === 'Tokyo').ward_codes) {
    partitioned += areaRows(demo.postings, { view: 'ward', city: 'Tokyo', code }, 'assumed', geography).length;
  }
  assert.equal(partitioned, tokyoTotal);
});

test('i18n EN and JA dictionaries have identical keys and no mojibake', () => {
  assert.deepEqual(Object.keys(ui.en).sort(), Object.keys(ui.ja).sort());
  for (const [lang, dict] of Object.entries(ui)) {
    for (const [key, val] of Object.entries(dict)) {
      assert.ok(!val.includes('???') && !val.includes('publisher?s'), `Mojibake in ${lang}.${key}: ${val}`);
    }
  }
});

test('generic rules from the cleaning dictionaries: languages, work style, education, salary and experience wording', async () => {
  const { parseEducation } = await import('../web/src/data/importer.js');
  const level = (v, ja = true) => parseLanguageLevel(v, ja).level;
  assert.equal(level('Daily Conversation Level'), 'Conversational');
  assert.equal(level('Fluency in Japanese'), 'Fluent');
  assert.equal(level('Professional working proficiency'), 'Business');
  assert.equal(level('native or business-level'), 'Business', 'the lowest level named is the requirement');
  assert.equal(level('Not required (JD); business English preferred', false), 'None required');
  assert.equal(level('None'), 'None required');
  assert.equal(level('Business Conversation Level (TOEIC 735–860)', false), 'Business');
  assert.equal(parseLanguageLevel('TOEIC：800程度', false).cert, '730-855');

  assert.equal(parseWorkStyle('Remote Work and WFH Flex Time'), 'Hybrid');
  assert.equal(parseWorkStyle('※リモートワーク・ハイブリッドワーク不可'), 'On-site');
  assert.equal(parseWorkStyle('*No remote/hybrid work available'), 'On-site');
  assert.equal(parseWorkStyle('※原則、週5日オフィス出社（※月1日程度の在宅勤務が可能）'), 'On-site');
  assert.equal(parseWorkStyle('原則在宅勤務可・週1出社のみ'), 'Hybrid');
  assert.equal(parseWorkStyle('リモートワーク：週1回程度'), 'Hybrid');
  assert.equal(parseWorkStyle('在宅/オフィス勤務の柔軟な勤務'), 'Hybrid');
  assert.equal(parseWorkStyle('Work remotely'), 'Remote');

  assert.equal(parseEducation("Minimum Education Level: Bachelor's Degree"), 'Bachelor');
  assert.equal(parseEducation('Minimum Education Level: Technical/Vocational College'), 'Associate / vocational');
  assert.equal(parseEducation("Bachelor's or Master's degree in Finance"), 'Bachelor');
  assert.equal(parseEducation('高校卒以上（大学院、大学、短期大学含む）'), 'High school');
  assert.equal(parseEducation('University graduate'), 'Bachelor');
  assert.equal(parseEducation('大卒'), 'Bachelor');

  assert.deepEqual(parseSalary('4.5 million yen ~ 8.5 million yen'), { salary_min_m: 4.5, salary_max_m: 8.5, salary_band: '4-6' });
  assert.deepEqual(parseSalary('JPY - Japanese Yen JPY 10000K - JPY 20000K'), { salary_min_m: 10, salary_max_m: 20, salary_band: '10+' });
  assert.equal(parseSalary('JPY 3500K Over').salary_min_m, 3.5);

  assert.deepEqual(parseExperience('At least three years’ experience'), { years_min: 3, years_bucket: '3-4' });
});

test('seniority, education and work model: tighter education wording, JA aliases, filters and charts', async () => {
  const { parseEducation } = await import('../web/src/data/importer.js');
  const { FILTER_FIELDS, ORDINAL_SCALES } = await import('../web/src/data/analytics.js');
  // 専門 alone (専門知識, 専門性) is not a school.
  assert.equal(parseEducation('専門知識があれば尚可'), null);
  assert.equal(parseEducation('専門学校卒以上'), 'Associate / vocational');
  assert.equal(parseEducation('高専卒以上'), 'Associate / vocational');

  const csv = 'title,location,seniority,education,work_model\nA,Tokyo,若手,大卒,自社内\nB,Osaka,中堅,修士,SES\nC,Kyoto,管理職以上,,客先';
  const { postings, errors } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.deepEqual(postings.map((p) => p.seniority_clean), ['Junior', 'Mid', 'Manager+']);
  assert.deepEqual(postings.map((p) => p.education), ['Bachelor', 'Master', null]);
  assert.deepEqual(postings.map((p) => p.work_model), ['In-house', 'Dispatch', 'Client projects']);

  assert.ok(FILTER_FIELDS.includes('seniority_clean') && FILTER_FIELDS.includes('work_model'));
  assert.ok(!FILTER_FIELDS.includes('education'), 'education is a chart only');
  assert.deepEqual(ORDINAL_SCALES.work_model, ['In-house', 'Client projects', 'Dispatch']);
  for (const key of ['seniority_clean', 'education', 'work_model']) {
    assert.ok(ui.en[key] && ui.ja[key], `label for ${key}`);
  }
  assert.equal(translateCategory('Native', 'ja'), 'ネイティブ');
  assert.equal(translateCategory('Junior', 'ja'), 'ジュニア');
});

test('transfer risk: stated values only, Not stated always listed, a legend for every option', async () => {
  const { filterOptions, VALUE_LEGENDS, MISSING } = await import('../web/src/data/analytics.js');
  const { PROMPT_TEMPLATE } = await import('../web/src/data/agent-prompt.js');
  const csv = [
    'title,location,transfer_risk',
    'A,Tokyo,転勤無',
    'B,Osaka,勤務地変更の可能性あり',
    'C,Kyoto,定期的な異動',
    'D,Nagoya,記載なし',
    'E,Sendai,not mentioned',
    'F,Fukuoka,',
  ].join('\n');
  const { postings, errors } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.deepEqual(postings.map((p) => p.transfer_risk), ['No', 'Possible', 'High-risk', null, null, null]);

  // Every option is listed, Not stated last, even when a dataset has none of some values.
  assert.deepEqual(filterOptions(postings.slice(0, 1), 'transfer_risk'), ['No', 'Possible', 'High-risk', MISSING]);
  assert.deepEqual(filterOptions(postings.slice(3), 'transfer_risk'), [], 'hidden when nothing is stated');
  for (const lang of ['en', 'ja', 'ru']) {
    const dict = lang === 'ru' ? (await import('../web/src/i18n-ru.js')).RU_UI : ui[lang];
    for (const key of Object.values(VALUE_LEGENDS.transfer_risk)) assert.ok(dict[key], `${lang} ${key}`);
  }
  assert.match(PROMPT_TEMPLATE, /transfer_risk +from the posting text only/);
  assert.match(PROMPT_TEMPLATE, /Never infer it from a missing or assumed location/);
});

test('every interface language has the same keys and placeholders (EN / JA / RU)', async () => {
  const { LANGUAGE_CODES, localName, cyrillic } = await import('../web/src/i18n.js');
  const { GUIDE } = await import('../web/src/ui/import-guide.js');
  const { PROMPT_TEXT } = await import('../web/src/ui/agent-prompt-form.js');
  const { REVIEW_TEXT } = await import('../web/src/ui/review-dialog.js');
  const flat = (o, pre = '') =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${pre}${k}.`) : [[`${pre}${k}`, v]]));
  const marks = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  assert.deepEqual(LANGUAGE_CODES, ['en', 'ja', 'ru']);
  for (const [name, table] of [['ui', ui], ['GUIDE', GUIDE], ['PROMPT_TEXT', PROMPT_TEXT], ['REVIEW_TEXT', REVIEW_TEXT]]) {
    const en = new Map(flat(table.en));
    for (const lang of LANGUAGE_CODES) {
      const other = new Map(flat(table[lang]));
      assert.deepEqual([...other.keys()].sort(), [...en.keys()].sort(), `${name}.${lang} keys`);
      for (const [k, v] of en) assert.equal(marks(other.get(k)), marks(v), `${name}.${lang}.${k} placeholders`);
    }
  }
  assert.equal(localName({ code: '13', en: 'Tokyo', ja: '東京都' }, 'ru'), 'Токио');
  assert.equal(localName({ code: '13104', en: 'Shinjuku', ja: '新宿区' }, 'ru'), 'Синдзюку');
  assert.equal(cyrillic('Hachioji'), 'Хатиодзи');
  assert.equal(cyrillic('Sendai'), 'Сэндай');
  assert.equal(translateCategory('Native', 'ru'), 'Родной');
  assert.equal(translateCategory('正社員', 'ru'), 'Бессрочный договор (сэйсяин)');
});

test('required keywords: read from the file, filter at least one / all, prompt asks for them', async () => {
  const { requiredKeywordSet } = await import('../web/src/data/analytics.js');
  const { buildAgentPrompt } = await import('../web/src/data/agent-prompt.js');
  const csv = [
    'title,location,matched_keywords,required_keywords',
    'Both required,Tokyo,Power BI | Tableau,Power BI | Tableau',
    'One required,Osaka,Power BI | Tableau,Power BI',
    'None required,Kyoto,Tableau,',
  ].join('\n');
  const { postings, errors } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.deepEqual(postings.map((p) => p.required_keywords), [['Power BI', 'Tableau'], ['Power BI'], null]);
  const req = requiredKeywordSet(postings);
  assert.deepEqual(req, { hasRequired: true, keywords: ['Power BI', 'Tableau'] });
  const base = { location: 'assumed', categories: {}, worst: true, requiredKeywords: req.keywords };
  const titles = (required) => filterPostings(postings, { ...base, required }, geography).map((p) => p.title);
  assert.deepEqual(titles('off'), ['Both required', 'One required', 'None required']);
  assert.deepEqual(titles('any'), ['Both required', 'One required']);
  assert.deepEqual(titles('all'), ['Both required']);

  const opts = { purpose: 'private', subject: 'Power BI, Tableau', sites: ['Indeed'], maxPostings: 100, period: { mode: 'any' } };
  const basic = buildAgentPrompt({ ...opts, subjectType: 'keyword', depth: 'basic' });
  assert.match(basic, /\nrequired_keywords which of the matched keywords are MUST requirements/);
  assert.doesNotMatch(basic, /focus_duty/, 'the duty level is Full depth only');
  const full = buildAgentPrompt({ ...opts, subjectType: 'keyword', depth: 'full' });
  assert.match(full, /\nfocus_duty {8}Core/);
  assert.doesNotMatch(full, /focus_direct_duty/, 'direct duty is no longer asked for');
  assert.doesNotMatch(buildAgentPrompt({ ...opts, subjectType: 'occupation', depth: 'full' }), /required_keywords|focus_duty/);
});

test('repeats are skipped, not fatal: IDs count per site, the same link is a repeat', async () => {
  const csv = [
    'title,location,id,url,site',
    'Cross-source Tokyo,東京都港区,123,https://example.com/a/123,Board A',
    'Cross-source Osaka,大阪府大阪市北区,123,https://example.com/b/123,Board B',
    'Same site and ID,Tokyo,123,https://example.com/a/999,Board A',
    'Same link again,Tokyo,,https://example.com/a/123/,Board A',
  ].join('\n');
  const { postings, errors, report } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.deepEqual(postings.map((p) => p.title), ['Cross-source Tokyo', 'Cross-source Osaka']);
  assert.equal(report.duplicates, 2);
  assert.equal(new Set(postings.map((p) => p.key)).size, 2, 'posting keys stay unique');
});

test('a shared search-page link with different job numbers is not a repeat (Hello Work)', () => {
  const search = 'https://www.example.go.jp/kensaku/search.do';
  const csv = [
    'title,location,id,url,site',
    `Tester A,神奈川県横浜市西区,1000-1,${search},ハローワーク`,
    `Tester B,福岡県福岡市博多区,1000-2,${search},ハローワーク`,
    `Tester A again,神奈川県横浜市西区,1000-1,${search},ハローワーク`,
    `No number,東京都港区,,${search},ハローワーク`,
  ].join('\n');
  const { postings, errors, report } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.deepEqual(postings.map((p) => p.title), ['Tester A', 'Tester B']);
  assert.equal(report.duplicates, 2, 'same job number, and a link with no number, are still repeats');
});

test('Shift_JIS files from Japanese Excel are decoded; UTF-8 stays as is', async () => {
  const { decodeCsvBytes } = await import('../web/src/data/importer.js');
  // テスト,東京都港区 in Shift_JIS (CP932).
  const sjis = new Uint8Array([0x83, 0x65, 0x83, 0x58, 0x83, 0x67, 0x2c, 0x93, 0x8c, 0x8b, 0x9e, 0x93, 0x73, 0x8d, 0x60, 0x8b, 0xe6]);
  assert.deepEqual(decodeCsvBytes(sjis), { text: 'テスト,東京都港区', encoding: 'shift_jis' });
  const utf8 = new TextEncoder().encode('テスト,東京都港区');
  assert.deepEqual(decodeCsvBytes(utf8), { text: 'テスト,東京都港区', encoding: 'utf-8' });
});

test('relocation support: read from the file, filterable with Not stated, every option has a legend', async () => {
  const { filterOptions, VALUE_LEGENDS, MISSING, FILTER_FIELDS } = await import('../web/src/data/analytics.js');
  const csv = ['title,location,relocation_support', 'A,Tokyo,Yes', 'B,Osaka,ビザサポートなし', 'C,Kyoto,'].join('\n');
  const { postings, errors } = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(errors, []);
  assert.deepEqual(postings.map((p) => p.relocation_support), ['Yes', 'No', null]);
  assert.ok(FILTER_FIELDS.includes('relocation_support'));
  assert.deepEqual(filterOptions(postings, 'relocation_support'), ['Yes', 'No', MISSING]);
  for (const key of Object.values(VALUE_LEGENDS.relocation_support)) assert.ok(ui.en[key] && ui.ja[key], key);
  const filters = { location: 'assumed', categories: { relocation_support: ['Yes'] }, worst: true };
  assert.deepEqual(filterPostings(postings, filters, geography).map((p) => p.title), ['A']);
});

test('singular forms: a count of 1 uses the "One" text where a language has one', async () => {
  const { createTranslator } = await import('../web/src/i18n.js');
  const t = createTranslator('en');
  assert.equal(t('loadSuccess', { n: 1 }), 'Loaded 1 posting. The map now uses your file.');
  assert.equal(t('loadSuccess', { n: 2 }), 'Loaded 2 postings. The map now uses your file.');
  assert.equal(t('count', { n: 1, total: 1, plural: 1 }), '1 of 1 posting');
  assert.equal(t('count', { n: 1, total: 3, plural: 3 }), '1 of 3 postings');
});

test('wordings from the System engineer run: remote, Japanese and English levels, TOEIC with (R)', () => {
  assert.equal(parseWorkStyle('フルリモ―ト可'), 'Remote');
  assert.equal(parseWorkStyle('フルリモ可'), 'Remote');
  assert.equal(parseWorkStyle('フルリモート不可'), 'On-site');
  assert.equal(parseWorkStyle('フルリモ不可'), 'On-site');
  assert.equal(parseLanguageLevel('ネイティヴレベル', true).level, 'Native');
  assert.equal(parseLanguageLevel('母国語レベルの日本語力', true).level, 'Native');
  const en = (text) => parseLanguageLevel(text, false);
  assert.deepEqual(en('なし'), { level: 'None required', cert: null });
  assert.equal(en('海外対応可能な英語スキル').level, 'Business');
  assert.equal(en('ネイティヴレベル').level, 'Native');
  assert.deepEqual(en('英語スキル(TOEIC(R)テスト500点以上)'), { level: null, cert: '470-725' });
  assert.deepEqual(en('英語でのコミュニケーション、作業調整ができるレベル。TOEIC(R)テスト700点相当を想定'), { level: 'Business', cert: '470-725' });
  assert.equal(en('英語での会話が可能な方').level, 'Conversational');
  assert.equal(en('英語での書面によるコミュニケーション').level, 'Business');
  // Existing wordings keep their meaning.
  assert.equal(en('日常会話レベル').level, 'Conversational');
  assert.deepEqual(en('TOEIC 800'), { level: null, cert: '730-855' });
  assert.equal(en('TOEIC® L&R 860点').cert, '860+');
});

test('employment_source: Direct, Recruiter and Dispatch, with the old combined value read as dispatch', async () => {
  const { CHOICES } = await import('../web/src/data/importer.js');
  const pick = (v) => Object.entries(CHOICES.employment_source).find(([k, a]) => k.toLowerCase() === v.toLowerCase() || a.some((x) => x.toLowerCase() === v.toLowerCase()))?.[0];
  assert.equal(pick('Direct'), 'Direct (company)');
  assert.equal(pick('Recruiter'), 'Recruiter');
  assert.equal(pick('人材紹介'), 'Recruiter');
  assert.equal(pick('紹介会社'), 'Recruiter');
  assert.equal(pick('Haken / agency'), 'Dispatch (haken)');
  assert.equal(pick('派遣'), 'Dispatch (haken)');
  assert.equal(pick('派遣・紹介会社'), 'Dispatch (haken)');
});

test('wordings from 2026-12-07: no fixed term, in-house work, business Japanese, pay decided later', async () => {
  const { isSalaryUndisclosed, isInHouseNote } = await import('../web/src/data/importer.js');
  assert.equal(parseEmploymentType('期間の定めなし。試用期間3カ月。').value, '正社員');
  assert.equal(parseEmploymentType('雇用期間の定め：無').value, '正社員');
  assert.equal(parseEmploymentType('期間の定めあり（1年更新）').value, '契約社員');
  assert.equal(parseWorkStyle('100%自社内勤務'), null);
  assert.equal(parseWorkStyle('100%自社内'), null);
  assert.equal(parseWorkStyle('客先常駐なし'), null);
  assert.equal(parseWorkStyle('100%自社内勤務・週2日在宅'), 'Hybrid');
  assert.equal(parseWorkStyle('客先常駐'), 'On-site');
  assert.ok(isInHouseNote('100%自社内'));
  assert.equal(parseLanguageLevel('日本語による業務遂行が可能な方を対象としています', true).level, 'Business');
  for (const text of ['経験と能力に基づく', '経験・能力を考慮の上、決定', '当社規定による', 'Based on experience']) {
    assert.ok(isSalaryUndisclosed(text), text);
  }
  assert.ok(!isSalaryUndisclosed('経験と能力に基づき年収500万円〜'), 'an amount is a real salary');

  const csv = [
    'id,title,location,salary,work_style,work_model',
    '1,A,Tokyo,経験と能力に基づく,100%自社内勤務,',
    '2,B,Osaka,,100%自社内,Client projects',
    '3,C,Kyoto,,,100%自社内',
  ].join('\n');
  const r = importSingleCsv(csv, geography, Papa);
  assert.deepEqual(r.errors, []);
  assert.equal(r.report.unparsed.workStyle, 0, 'in-house wording is not an unread work style');
  assert.equal(r.report.unparsed.salary, 0, 'pay decided later is not an unread salary');
  assert.deepEqual(r.postings.map((p) => [p.work_style, p.work_model]), [[null, 'In-house'], [null, 'Client projects'], [null, 'In-house']]);
});

test('QA-run wordings: 日給月給制 is monthly pay, undisclosed pay, home-included work, flextime, language phrases', async () => {
  const { parseSalary, isSalaryUndisclosed, parseWorkStyle, parseLanguageLevel } = await import('../web/src/data/importer.js');
  assert.deepEqual(parseSalary('予定年収530万円~620万円(日給月給制)'), { salary_min_m: 5.3, salary_max_m: 6.2, salary_band: '4-6' });
  assert.equal(parseSalary('月給25万円～（日給月給制）').salary_min_m, 3);
  assert.equal(parseSalary('日給1万円').salary_min_m, null, 'real daily pay stays unread');
  for (const t of ['Depends on experience', 'Salary not disclosed', '年収額:応相談(昇給/賞与あり、固定残業代月35時間分含む)']) assert.equal(isSalaryUndisclosed(t), true, t);
  assert.equal(isSalaryUndisclosed('応相談（400万円以上）'), false, 'an amount is a salary');
  assert.equal(parseWorkStyle('Work-from-home system available'), 'Hybrid');
  assert.equal(parseWorkStyle('雇入れ直後の就業場所に労働者の自宅を含む'), 'Hybrid');
  assert.equal(parseWorkStyle('自宅を拠点に直行直帰'), 'On-site');
  assert.deepEqual(parseLanguageLevel('TOEIC score of 600 or higher (or equivalent)', false), { level: null, cert: '470-725' });
  assert.equal(parseLanguageLevel('None (Minimum Japanese Level: None)', true).level, 'None required');
  for (const t of ['Great written and verbal communication skills in Japanese', '日本語での円滑なコミュニケーション能力', '社内メンバーと円滑に業務協働・議論ができる日本語コミュニケーション能力', 'Japanese (総合 - 3 - 上級)'])
    assert.equal(parseLanguageLevel(t, true).level, 'Business', t);
  assert.equal(parseLanguageLevel('日常会話レベル', true).level, 'Conversational');

  const csv = ['title,location,work_style,salary', 'Flex,東京都港区,フレックス制(コアタイム11:00-15:00),', 'Flex2,東京都港区,Flex Time,Depends on experience'].join('\n');
  const { report } = importSingleCsv(csv, geography, Papa);
  assert.equal(report.unparsed.workStyle, 0, 'flextime is working hours, never sent to the review');
  assert.equal(report.unparsed.salary, 0);
  assert.deepEqual(report.unmapped, []);
});
