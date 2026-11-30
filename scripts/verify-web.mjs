// Release checks for the static app in web/: public-field scan, relative resources,
// first-load budget and lazy-geometry budgets. Writes tests/verification.json.
// The git-ignored local dataset (web/data/local/) is never scanned or counted.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = path.resolve('web');
const local = path.join(root, 'data', 'local');
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return full === local ? [] : walk(full);
    return [full];
  });
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const files = walk(root);

// No private identifiers in anything that ships. The importer's own filter that drops
// such columns from uploads (/^raw_/i) is the one allowed mention.
const privatePrefix = 'raw' + '_';
const forbidden = [privatePrefix, 'job' + '_description'];
const allowed = '/^' + privatePrefix + '/i';
const hits = files
  .filter((f) => forbidden.some((s) => fs.readFileSync(f, 'utf8').split(allowed).join('').includes(s)))
  .map(rel);
assert.deepEqual(hits, [], 'Disallowed identifiers in public files');

// The shipped dataset is the synthetic demo.
const meta = JSON.parse(fs.readFileSync('web/data/meta.json', 'utf8'));
assert.equal(meta.demo, true, 'web/data/meta.json must describe the synthetic demo');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync('web/vendor/papaparse-5.5.3.min.js', 'utf8'), ctx);
const demo = ctx.Papa.parse(fs.readFileSync(path.join(root, meta.dataset_url), 'utf8'), {
  header: true,
  skipEmptyLines: true,
});
for (const field of demo.meta.fields) assert.ok(!field.startsWith(privatePrefix), field);
assert.ok(demo.data.every((r) => /^DEMO-\d+$/.test(r.id)), 'Demo rows carry DEMO-#### ids');

// Every HTML resource is relative and exists.
const html = fs.readFileSync('web/index.html', 'utf8');
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const url = match[1];
  if (url.startsWith('#') || url.startsWith('data:')) continue;
  assert.ok(!url.startsWith('http'), 'HTML must have relative resources');
  assert.ok(fs.existsSync(path.join(root, url)), url);
}

// First load: the shell, every ES module, vendors and the boot data fetched by main.js init().
const modules = walk(path.join(root, 'src'))
  .filter((f) => f.endsWith('.js'))
  .map(rel)
  .sort();
const firstLoad = [
  'index.html',
  'styles/main.css',
  ...modules,
  'vendor/d3-7.9.0.min.js',
  'vendor/topojson-client-3.1.0.min.js',
  'vendor/papaparse-5.5.3.min.js',
  'data/schema.json',
  'data/meta.json',
  meta.dataset_url,
  'data/municipalities.json',
  'geo/metro-names.json',
  'geo/metro-areas.topo.json',
  'geo/metro-manifest.json',
  'geo/lakes-fit.topo.json',
];
const resources = Object.fromEntries(firstLoad.map((p) => [p, fs.statSync(path.join(root, p)).size]));
const total = Object.values(resources).reduce((a, n) => a + n, 0);
assert.ok(total <= 3_000_000, `${total} exceeds 3 MB`);
if (total > 2_850_000) console.warn(`First load ${total} exceeds the 2.85 MB warning threshold (3 MB hard budget)`);

// One national shared-arc source; every ward resource, the rings and the debug trace stay lazy.
const manifest = JSON.parse(fs.readFileSync('web/geo/metro-manifest.json', 'utf8'));
for (const [file, limit] of [['metro-areas.topo.json', 1_200_000], ...manifest.wards.map((w) => [w.url, 250_000])]) {
  assert.ok(fs.statSync('web/geo/' + file).size < limit, file);
}
const ringEntry = manifest.rings;
assert.ok(!ringEntry.municipalities, 'Ring lists stay in the lazy topology');
assert.ok(!firstLoad.includes('geo/pan-border-sketch.json'), 'Debug trace stays lazy');
const ringFile = path.join(root, 'geo', ringEntry.url);
const lazyRingBytes = fs.statSync(ringFile).size;
assert.ok(lazyRingBytes < 750_000, 'Lazy rings resource exceeds its budget');
assert.ok(!firstLoad.includes('geo/' + ringEntry.url), 'Rings must remain lazy');
const ringTopology = JSON.parse(fs.readFileSync(ringFile, 'utf8'));
for (const object of [ringEntry.object, ...Object.values(ringEntry.remainders)]) assert.ok(ringTopology.objects[object], object);

const result = {
  date: new Date().toISOString().slice(0, 10),
  public_field_scan_hits: hits.length,
  demo_postings: demo.data.length,
  demo_columns: demo.meta.fields.length,
  unmatched: JSON.parse(fs.readFileSync('web/geo/match-report.json', 'utf8')).unmatched,
  first_load_budget_bytes: 3_000_000,
  first_load_warning_bytes: 2_850_000,
  first_load_bytes: total,
  first_load_MB: Number((total / 1_000_000).toFixed(3)),
  resources,
  lazy_municipality_bytes: lazyRingBytes,
};
fs.writeFileSync('tests/verification.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
