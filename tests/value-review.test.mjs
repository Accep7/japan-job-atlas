import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createGeography } from '../web/src/data/geography.js';
import { importSingleCsv } from '../web/src/data/importer.js';
import {
  csvToMappings,
  EXCLUDE,
  formatMappedSalary,
  mappingIndex,
  mappingKey,
  mappingsToCsv,
  mergeMappings,
  parseMappedSalary,
  payToYearly,
  placeCandidates,
  validMapped,
  yenAmounts,
} from '../web/src/data/value-review.js';
import { REVIEW_TEXT } from '../web/src/ui/review-dialog.js';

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

const CSV = [
  'id,title,location,salary,experience,employment_type,work_style,jp_level,education',
  '1,A,Kita-ku,"時給1,500円",経験3年程度,準社員,sometimes,ok,大卒',
  '2,B,Tokyo,Competitive,5 years,正社員,Hybrid,Business,',
  '3,C,Osaka,年収500万円,,Internship,Remote,,somewhere',
  '4,D,Ｋｉｔａ－ｋｕ,月給30万円,,正社員,SOMETIMES,,',
].join('\n');

test('review values: unreadable values are grouped per column, most frequent first, with ambiguity and hourly flags', () => {
  const r = importSingleCsv(CSV, geography, Papa);
  assert.deepEqual(r.errors, []);
  const groups = Object.fromEntries(r.report.unmapped.map((g) => [g.column, g.items]));
  assert.deepEqual(Object.keys(groups), ['location', 'salary', 'employment_type', 'work_style', 'jp_level', 'education']);
  assert.equal(groups.location[0].count, 2, 'Kita-ku and its full-width spelling are one value');
  assert.equal(groups.location[0].ambiguous, true);
  assert.deepEqual(groups.salary.map((i) => [i.value, i.hourly]), [['時給1,500円', true], ['Competitive', false]].sort((a, b) => a[0].localeCompare(b[0])));
  assert.equal(groups.work_style[0].count, 2);
  assert.equal(r.report.autoFilled, 0);
});

test('review values: saved choices are applied to exact values and reported; leaving out a row works', () => {
  const mappings = [
    { column: 'location', original: 'kita-ku', mapped: '27127' },
    { column: 'salary', original: '時給1,500円', mapped: '2.88-' },
    { column: 'salary', original: 'Competitive', mapped: '' },
    { column: 'employment_type', original: '準社員', mapped: '契約社員' },
    { column: 'employment_type', original: 'Internship', mapped: EXCLUDE },
    { column: 'work_style', original: 'Sometimes', mapped: 'Hybrid' },
    { column: 'jp_level', original: 'OK', mapped: 'Business' },
    { column: 'education', original: 'somewhere', mapped: '' },
  ];
  const r = importSingleCsv(CSV, geography, Papa, { mappings });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.report.unmapped, []);
  assert.equal(r.report.autoFilled, 7, 'distinct values filled (one value maps nothing here: education somewhere is on the left-out row)');
  assert.equal(r.report.excluded.chosen, 1);
  const [a, b, d] = r.postings;
  assert.deepEqual([a.location_code, a.salary_min_m, a.salary_max_m, a.employment_type_jp, a.work_style, a.jp_level], ['27127', 2.88, null, '契約社員', 'Hybrid', 'Business']);
  assert.equal(a.salary_basis, 'annual');
  assert.deepEqual([b.salary_min_m, b.salary_max_m], [null, null]);
  assert.equal(d.location_code, '27127', 'full-width spelling matches the same choice');
  assert.equal(d.work_style, 'Hybrid');
  assert.equal(r.postings.length, 3);
});

test('mapping helpers: keys, merge, validation, salary format, hourly conversion, CSV round trip', () => {
  assert.equal(mappingKey('work_style', 'ＳＯＭＥＴＩＭＥＳ '), mappingKey('work_style', 'sometimes'));
  const merged = mergeMappings(
    [{ column: 'work_style', original: 'x', mapped: 'Remote' }],
    [{ column: 'work_style', original: 'X', mapped: 'Hybrid' }, { column: 'nope', original: 'y', mapped: '' }]
  );
  assert.deepEqual(merged, [{ column: 'work_style', original: 'X', mapped: 'Hybrid' }]);
  assert.equal(mappingIndex(merged).size, 1);

  assert.ok(validMapped('work_style', 'Hybrid'));
  assert.ok(!validMapped('work_style', 'Sometimes'));
  assert.ok(validMapped('location', '13101') && validMapped('location', ''));
  assert.ok(validMapped('salary', '3.6-4.2') && validMapped('salary', '5-') && !validMapped('salary', '7-5'));
  assert.ok(validMapped('employment_type', EXCLUDE));
  assert.deepEqual(parseMappedSalary('-4.2'), { min: null, max: 4.2 });
  assert.equal(formatMappedSalary(3.6, ''), '3.6-');
  assert.equal(formatMappedSalary('', ''), '');

  assert.deepEqual(yenAmounts('時給1,500円〜1,800円'), [1500, 1800]);
  assert.equal(payToYearly(1500), 2.88);
  assert.equal(payToYearly(12000, { per: 'day', daysPerMonth: 21 }), 3.02);

  const entries = [
    { column: 'location', original: 'Kita-ku, "central"', mapped: '27127' },
    { column: 'salary', original: 'Competitive', mapped: '' },
  ];
  const csv = mappingsToCsv(entries, (code) => (code === '27127' ? 'Kita, Osaka, Osaka' : ''));
  assert.match(csv, /^﻿column,original value,mapped value,place name\r\n/);
  assert.match(csv, /"Kita-ku, ""central""",27127,"Kita, Osaka, Osaka"/);
  const back = csvToMappings(csv + 'work_style,foo,NotAValue,\r\n', Papa);
  assert.deepEqual(back.entries, entries);
  assert.equal(back.skipped, 1);
});

test('location candidates list every ward with that name, most populous first', () => {
  const kita = placeCandidates('Kita-ku', lookup, 20);
  assert.ok(kita.length >= 8);
  assert.ok(kita.some((c) => c.code === '27127' && c.en === 'Kita, Osaka, Osaka'));
  assert.ok(kita.some((c) => c.ja === '東京都北区'));
  assert.deepEqual(placeCandidates('九州全域', lookup), []);
});

test('review screen text has matching EN/JA keys', () => {
  const keys = (o) =>
    Object.entries(o)
      .map(([k, v]) => (v && typeof v === 'object' ? `${k}{${keys(v)}}` : k))
      .sort()
      .join(',');
  assert.equal(keys(REVIEW_TEXT.ja), keys(REVIEW_TEXT.en));
});

test('the salary basis marks monthly and yearly figures, for the mixed-basis note', () => {
  const r = importSingleCsv('title,location,salary\nA,Tokyo,月給30万円\nB,Tokyo,年収500万円\nC,Tokyo,5M', geography, Papa);
  assert.deepEqual(r.postings.map((p) => p.salary_basis), ['monthly', 'annual', 'annual']);
});
