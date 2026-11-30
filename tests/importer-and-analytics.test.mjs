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
import { createGeography, locate } from '../web/src/data/geography.js';
import {
  importDualCsv,
  importSingleCsv,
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
const schema = readJson('web/data/schema.json');
const geography = createGeography(lookup, names, remainders);

test('built-in synthetic demo-sales.csv imports cleanly with all 400 rows and 47 prefectures', () => {
  const csv = readText('web/data/demo-sales.csv');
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
  assert.deepEqual(parseLanguageLevel('TOEIC 730+', false), { level: null, cert: '475-730' });
  assert.deepEqual(parseLanguageLevel('TOEIC 860以上', false), { level: null, cert: '735-860' });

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

test('two-file template CSV importer validates good fixtures and rejects broken fixtures', () => {
  const good = importDualCsv(
    readText('tests/fixtures/good-postings.csv'),
    readText('tests/fixtures/good-skills.csv'),
    { ...schema, geography },
    Papa
  );
  assert.deepEqual(good.errors, []);
  assert.equal(good.postings[0].title, 'Analyst, reporting');
  assert.equal(good.postings[0].salary_min_m, 6);
  assert.equal(good.postings[1].salary_min_m, null);
  assert.equal(locate(good.postings[0], 'assumed', geography).region, 'Kanto');

  const broken = importDualCsv(
    readText('tests/fixtures/broken-postings.csv'),
    readText('tests/fixtures/broken-skills.csv'),
    { ...schema, geography },
    Papa
  );
  for (const needle of [
    'Unknown prefecture',
    'Unknown Tokyo ward',
    'non-negative number',
    'Unknown jp_level',
    'Duplicate key',
    'Salary minimum exceeds',
    'key must not be blank',
    'Orphan',
    'Unknown kind',
    'Unknown skill',
  ]) {
    assert.ok(broken.errors.some((e) => e.message.includes(needle)), `Expected error matching: ${needle}`);
  }

  // Reject javascript: URLs and strip private raw_ columns.
  const badUrl = importDualCsv(
    'key,prefecture,url,raw_notes\nx,Tokyo,javascript:alert(1),secret',
    'posting_key,kind,skill',
    { ...schema, geography },
    Papa
  );
  assert.equal(badUrl.ignoredRawColumns, 1);
  assert.ok(badUrl.errors.some((e) => e.message.includes('http(s)')));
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
