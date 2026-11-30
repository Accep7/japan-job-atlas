import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  createGeography,
  displayCityName,
  displaySliverOwners,
  locate,
  locationByCode,
  municipalityName,
  parseLocation,
  placeTitle,
  quickAreaNames,
  resolvePostingLocations,
  SEPARATE_ISLANDS,
} from '../web/src/data/geography.js';

const root = new URL('../', import.meta.url);
const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));

const lookup = readJson('web/data/municipalities.json');
const names = readJson('web/geo/metro-names.json');
const mainTopo = readJson('web/geo/metro-areas.topo.json');
const remainders = mainTopo.objects.remainders.geometries.map((g) => g.properties);
const geography = createGeography(lookup, names, remainders);

test('createGeography produces all 47 prefectures, 16 core cities, and disambiguated homonyms', () => {
  const prefRows = geography.filter((g) => g.municipality_code === null);
  assert.equal(prefRows.length, 47);

  // Osaka Prefecture has no remainder -> whole prefecture belongs to Keihanshin.
  const osakaPref = locationByCode('27000', geography);
  assert.equal(osakaPref.metro_area, 'Keihanshin');

  // Tokyo Prefecture is partial -> prefecture-only row has null metro_area.
  const tokyoPref = locationByCode('13000', geography);
  assert.equal(tokyoPref.metro_area, null);

  // Homonyms inside one prefecture get qualifiers.
  const qualified = geography.filter((g) => g.qualifier);
  assert.ok(qualified.length > 0);
  for (const g of qualified) {
    assert.ok(municipalityName(g, 'en').includes(`(${g.qualifier.en})`));
  }
});

test('parseLocation resolves Japanese kanji, English romaji, multi-location cells, and wards', () => {
  const multi = parseLocation('東京都千代田区 又は 東京都町田市', geography);
  assert.equal(multi.location_code, '13101');
  assert.equal(multi.ward, 'Chiyoda');
  assert.equal(multi.prefecture, 'Tokyo');

  const yokohamaWard = parseLocation('神奈川県横浜市西区', geography);
  assert.equal(yokohamaWard.location_code, '14103');
  assert.equal(yokohamaWard.city, 'Yokohama');

  const romaji = parseLocation('Minato-ku, Tokyo', geography);
  assert.equal(romaji.location_code, '13103');

  const ambiguousPref = parseLocation('Fuchu', geography, { prefecture: 'Hiroshima' });
  assert.equal(ambiguousPref.location_code, '34208');

  const bareFuchu = parseLocation('Fuchu', geography);
  assert.equal(bareFuchu.location_code, '13206');
  assert.equal(bareFuchu.best_guess, true);
});

test('ambiguous bare wards warn without guessing a random city', () => {
  const bareChuo = parseLocation('Chuo-ku', geography);
  assert.equal(bareChuo.warning, 'ambiguous-ward');
  assert.equal(bareChuo.location_code, null);

  const sapporoChuo = parseLocation('Chuo-ku', geography, { city: 'Sapporo' });
  assert.equal(sapporoChuo.location_code, '01101');
});

test('resolvePostingLocations keeps actual and assumed evidence separate', () => {
  const res = resolvePostingLocations(
    { location: '全国（自宅拠点）', location_assumed: '奈良県奈良市' },
    geography
  );
  assert.deepEqual(res.errors, []);
  assert.equal(res.posting.location_actual_code, null);
  assert.equal(res.posting.location_assumed_code, '29201');
  assert.equal(res.posting.prefecture, 'Nara');
  assert.equal(locate(res.posting, 'stated', geography), null);
  assert.equal(locate(res.posting, 'assumed', geography).city, 'Nara');
});

test('regional phrases like 関東エリア never mis-map to 1-kanji municipalities in stated mode', () => {
  const kantoRemote = resolvePostingLocations(
    { location: '関東エリア', location_assumed: '東京都港区' },
    geography
  );
  assert.deepEqual(kantoRemote.errors, []);
  assert.equal(kantoRemote.posting.location_actual_code, null);
  assert.equal(kantoRemote.posting.location_assumed_code, '13103');
  assert.equal(locate(kantoRemote.posting, 'stated', geography), null);

  for (const phrase of ['関西エリア', '関西圏', '東日本', '東北エリア', 'リモート']) {
    const r = resolvePostingLocations({ location: phrase, location_assumed: '大阪府大阪市北区' }, geography);
    assert.equal(r.posting.location_actual_code, null, `${phrase} must not resolve to an actual city`);
  }
});

test('Naka-ku Yokohama and Sakai Osaka disambiguate cleanly', () => {
  const nakaYokohama = parseLocation('Naka-ku, Yokohama', geography);
  assert.equal(nakaYokohama.location_code, '14104');
  assert.equal(nakaYokohama.city, 'Yokohama');

  const sakaiCity = parseLocation('Sakai, Osaka', geography);
  assert.equal(sakaiCity.location_code, '27140');
  assert.equal(sakaiCity.ward_code, null);

  // Standalone Latin token appearing after an embedded substring must still match,
  // and stripping the matched city alias must respect word boundaries.
  const repeatedLatin = parseLocation('Yokohamashi Yokohama', geography, { prefecture: 'Kanagawa' });
  assert.equal(repeatedLatin.location_code, '14100');

  const repeatedSakai = parseLocation('Sakaishi Sakai', geography, { prefecture: 'Osaka' });
  assert.equal(repeatedSakai.location_code, '27140');
  assert.equal(repeatedSakai.ward_code, null);

  // Numeric code aliases must not match as substrings of longer numbers (e.g. postal/ID digits).
  assert.equal(parseLocation('131010', geography), null);
  assert.equal(parseLocation('914100', geography), null);
});

test('placeTitle and displayCityName format EN/JA places and remainders consistently', () => {
  const tokyoWard = placeTitle({ view: 'ward', name: 'Minato', code: '13103' }, 'en', names, geography);
  assert.equal(tokyoWard.line1, 'Minato City');
  assert.equal(tokyoWard.line2, 'Tokyo');

  const osakaWard = placeTitle({ view: 'ward', name: 'Kita', code: '27127' }, 'en', names, geography);
  assert.equal(osakaWard.line1, 'Kita Ward');
  assert.equal(osakaWard.parentCity, 'Osaka City');
  assert.equal(osakaWard.line2, 'Osaka Prefecture');

  const remainderJa = placeTitle({ view: 'prefecture', name: 'Tokyo', code: '13', remainder: true }, 'ja', names, geography);
  assert.equal(remainderJa.line1, '東京都（その他）');

  assert.equal(displayCityName('Tokyo', 'ja', names), '東京23区');
  assert.equal(displayCityName('Osaka', 'en', names), 'Osaka City');
});

test('quickAreaNames returns population-sorted regions, metros, and core prefectures', () => {
  assert.equal(quickAreaNames('region', geography, names).length, 8);
  assert.equal(quickAreaNames('metro_area', geography, names)[0], 'Greater Tokyo');
  assert.equal(quickAreaNames('prefecture', geography, names)[0], 'Tokyo');
});

test('displaySliverOwners assigns enclosed slivers to longest split neighbour without mutating sets', () => {
  const ringsTopo = readJson('web/geo/metro-rings-2024.topo.json');
  const slivers = ringsTopo.objects.slivers.geometries;
  assert.ok(slivers.length > 0);
  const munis = new Set(['12204']);
  const cities = new Set();
  const owners = displaySliverOwners(slivers, munis, cities, names.cities);
  assert.equal(munis.size, 1);
  assert.equal(cities.size, 0);
  assert.ok(owners.size >= 1);
  assert.equal(displaySliverOwners(slivers, new Set(), new Set(), names.cities).size, 0);
});

test('SEPARATE_ISLANDS matches islands object in metro-areas.topo.json', () => {
  const topoIslands = new Set(mainTopo.objects.islands.geometries.map((g) => g.id));
  assert.deepEqual([...topoIslands].sort(), [...SEPARATE_ISLANDS].sort());
});

test('all 16 ward topologies and main layers are valid TopoJSON with zero missing files', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('web/vendor/topojson-client-3.1.0.min.js', root), 'utf8'), ctx);
  const manifest = readJson('web/geo/metro-manifest.json');
  assert.equal(manifest.wards.length, 16);
  for (const w of manifest.wards) {
    const topo = readJson(`web/geo/${w.url}`);
    const features = ctx.topojson.feature(topo, topo.objects[w.object]).features;
    assert.ok(features.length >= 3, `${w.en} should have >= 3 wards`);
  }
});
