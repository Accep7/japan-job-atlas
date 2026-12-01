import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { AREA_GHOST_PRESET, GHOST_LAYOUT, PAN_BORDER } from '../web/src/config.js';
import {
  minimumBorderRadius,
  nearestBorder,
  panBorder,
  panConstraint,
  rubberBand,
  springBack,
} from '../web/src/geo/pan-border.js';
import {
  ghostGlyphLayout,
  insideRings,
  labelAnchor,
  prefectureBaseline,
} from '../web/src/geo/polygon.js';
import { arcMesh, fitGeometry, layerFeatures, mainLand, subtractAreas } from '../web/src/geo/topology.js';
import {
  darkRamp,
  labelInk,
  lightenFill,
  luminance,
  PALETTES,
} from '../web/src/map/colors.js';
import {
  areaTarget,
  countryLayout,
  dataBounds,
  fitData,
  placeLabels,
  semanticOpacity,
  visibleBox,
} from '../web/src/map/layout.js';

const root = new URL('../', import.meta.url);
const readText = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const readJson = (p) => JSON.parse(readText(p));

const ctx = vm.createContext({});
for (const file of ['d3-7.9.0.min.js', 'topojson-client-3.1.0.min.js']) {
  vm.runInContext(readText(`web/vendor/${file}`), ctx);
}
const { d3, topojson } = ctx;

const mainTopo = readJson('web/geo/metro-areas.topo.json');
const prefFeatures = layerFeatures(mainTopo, 'prefectures', topojson);
const mainland = prefFeatures
  .filter((f) => f.properties.en !== 'Okinawa')
  .map(mainLand)
  .filter((f) => f.geometry.coordinates.length);

const viewport = countryLayout(1440, 900).viewport;
const projection = d3.geoMercator().fitExtent(viewport, { type: 'FeatureCollection', features: mainland });
const border = panBorder(PAN_BORDER, projection);
const bounds = d3.geoPath(projection).bounds({ type: 'FeatureCollection', features: mainland });

test('labelAnchor finds interior pole for concave C-shaped polygon and polygon with hole', () => {
  // Concave C-shape: centroid falls outside, pole of inaccessibility must lie inside.
  const cShape = [[
    [0, 0], [100, 0], [100, 20], [20, 20], [20, 80], [100, 80], [100, 100], [0, 100], [0, 0],
  ]];
  const anchor = labelAnchor(cShape);
  assert.equal(insideRings(anchor, cShape, 5), true);

  // Square with large central hole: pole must avoid the hole.
  const donut = [
    [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]],
    [[25, 25], [75, 25], [75, 75], [25, 75], [25, 25]],
  ];
  const donutAnchor = labelAnchor(donut);
  assert.equal(insideRings(donutAnchor, donut, 5), true);
});

test('PAN_BORDER spline is a simple closed loop with >= 60 km ground curvature radius', () => {
  const metric = d3.geoMercator().scale(6371).translate([0, 0]);
  const ring = panBorder(PAN_BORDER, metric);
  assert.deepEqual(ring[0], ring.at(-1));
  const minGroundKm = minimumBorderRadius(ring) * Math.cos((46.1 * Math.PI) / 180);
  assert.ok(minGroundKm >= 60, `Expected >= 60 km curvature floor, got ${minGroundKm}`);

  // All 46 mainland prefecture anchors stay inside PAN_BORDER.
  for (const f of mainland) {
    const primary = f.geometry.coordinates
      .map((coordinates) => ({ type: 'Polygon', coordinates }))
      .sort((a, b) => d3.geoArea(b) - d3.geoArea(a))[0];
    const pt = d3.geoPath(projection).centroid(primary);
    assert.equal(insideRings(pt, [border]), true, `${f.properties.en} anchor outside PAN_BORDER`);
  }

  // Far-offshore points are outside PAN_BORDER.
  for (const offshore of [[135, 40], [150, 35], [142.2, 27.1]]) {
    assert.equal(insideRings(projection(offshore), [border]), false);
  }
});

test('panConstraint is idempotent, rubberBand is bounded, and springBack settles cleanly', () => {
  const centre = [720, 450];
  const visible = () => [[0, 0], [1440, 900]];
  const hard = panConstraint(border, viewport, { x: 0, y: 0 }, visible);
  const camera = (p, k) => d3.zoomIdentity.translate(centre[0] - p[0] * k, centre[1] - p[1] * k).scale(k);

  for (const k of [1, 1.5, 2, 10, 32, 80]) {
    for (const p of [[1e5, 1e5], [-1e5, 1e5], projection([150, 35])]) {
      const clamped = hard(camera(p, k), null, bounds);
      const again = hard(clamped, null, bounds);
      assert.ok(Math.hypot(again.x - clamped.x, again.y - clamped.y) < 1e-6);
      const pt = clamped.invert(centre);
      const dist = Math.hypot(pt[0] - nearestBorder(pt, border)[0], pt[1] - nearestBorder(pt, border)[1]);
      assert.ok(insideRings(pt, [border]) || dist < 1e-6);
    }
  }

  const raw = camera(projection([142, 36.3]), 32).translate(-200 / 32, 200 / 32);
  const target = hard(raw, null, bounds);
  const soft = rubberBand(raw, target, visible());
  const overshoot = Math.hypot(soft.x - target.x, soft.y - target.y);
  assert.ok(overshoot > 0 && overshoot <= 108);

  let now = 0;
  let nextCb = null;
  const frames = [];
  let ended = 0;
  springBack(soft, target, (tr) => frames.push(tr), {
    now: () => now,
    schedule: (fn) => { nextCb = fn; return 1; },
    cancel: () => {},
    onEnd: () => { ended += 1; },
  });
  for (now = 16; now <= 256; now += 16) nextCb();
  assert.deepEqual(frames.at(-1), target);
  assert.equal(ended, 1);

  // Cancelled springBack never fires onEnd.
  let cancelledEnded = 0;
  let cancelledCb = null;
  const stop = springBack(soft, target, () => {}, {
    now: () => 0,
    schedule: (fn) => { cancelledCb = fn; return 1; },
    cancel: () => {},
    onEnd: () => { cancelledEnded += 1; },
  });
  stop();
  cancelledCb();
  assert.equal(cancelledEnded, 0);
});

test('subtractAreas produces watertight remainder polygons when subtracting Tokyo 23 wards from Greater Tokyo', () => {
  const tokyoCity = mainTopo.objects.cities.geometries.find((g) => g.id === '13100');
  const greaterTokyo = mainTopo.objects.metros.geometries.find((g) => g.id === 'greater-tokyo');
  const diff = subtractAreas(mainTopo, greaterTokyo, [tokyoCity], projection, topojson, d3);
  assert.equal(diff.type, 'MultiPolygon');
  assert.ok(diff.coordinates.length >= 1);
  // Every ring must be closed.
  for (const poly of diff.coordinates) {
    for (const ring of poly) {
      assert.deepEqual(ring[0], ring.at(-1));
    }
  }
});

test('prefectureBaseline and ghostGlyphLayout fit gentle curved text inside Tokyo', () => {
  const tokyo = prefFeatures.find((f) => f.properties.en === 'Tokyo');
  const primary = mainLand(tokyo).geometry.coordinates.sort((a, b) => d3.geoArea({ type: 'Polygon', coordinates: b }) - d3.geoArea({ type: 'Polygon', coordinates: a }))[0];
  const rings = primary.map((r) => r.map((p) => projection(p).map((v) => v * 8)));
  const baseline = prefectureBaseline(rings);
  assert.ok(baseline.length > 2);
  const layout = ghostGlyphLayout(baseline, rings, 'TOKYO', 48, false);
  assert.equal(layout.glyphs.length, 5);
  assert.ok(layout.path.startsWith('M'));
});

test('wrapGlyphLayout fits Osaka-remainder watermark east of Osaka/Sakai across zoom scales', () => {
  const osakaPref = prefFeatures.find((f) => f.properties.en === 'Osaka');
  const cities = layerFeatures(mainTopo, 'cities', topojson);
  const osakaCity = cities.find((f) => f.properties.en === 'Osaka');
  const sakaiCity = cities.find((f) => f.properties.en === 'Sakai');
  const parentRings = mainLand(osakaPref)
    .geometry.coordinates.sort(
      (a, b) => d3.geoArea({ type: 'Polygon', coordinates: b }) - d3.geoArea({ type: 'Polygon', coordinates: a })
    )[0]
    .map((r) => r.map(projection));
  const obstacles = [osakaCity, sakaiCity].flatMap((u) =>
    (u.geometry.type === 'Polygon' ? [u.geometry.coordinates] : u.geometry.coordinates).flatMap((poly) =>
      poly.map((r) => r.map(projection))
    )
  );
  const free = [...parentRings, ...obstacles];

  for (const scale of [8, 16, 32]) {
    const enLayout = ghostGlyphLayout([], free, 'OSAKA', Math.min(70, 32 + scale * 2), false, null, {
      ...GHOST_LAYOUT['Osaka-remainder'],
      preset: AREA_GHOST_PRESET,
      wrapRings: parentRings,
      obstacles,
      scale,
    });
    assert.equal(enLayout.glyphs.length, 5, `EN Osaka wrap failed at scale ${scale}`);
    assert.ok(enLayout.fontSize > 0 && enLayout.path.startsWith('M'));

    const jaLayout = ghostGlyphLayout([], free, '大阪府', Math.min(70, 32 + scale * 2), true, null, {
      ...GHOST_LAYOUT['Osaka-remainder'],
      preset: AREA_GHOST_PRESET,
      wrapRings: parentRings,
      obstacles,
      scale,
    });
    assert.equal(jaLayout.glyphs.length, 3, `JA Osaka wrap failed at scale ${scale}`);
    assert.ok(jaLayout.fontSize > 0 && jaLayout.path.startsWith('M'));
  }
});

test('color palettes meet WCAG contrast and darkRamp increases smoothly', () => {
  for (const mode of ['light', 'dark']) {
    const pal = PALETTES[mode];
    const lums = pal.ramp.map(luminance);
    if (mode === 'light') assert.ok(lums[0] > lums[1] && lums[1] > lums[2]);
    else assert.ok(lums[0] < lums[1] && lums[1] < lums[2]);

    for (const fill of [...pal.ramp, pal.zero]) {
      const ink = labelInk(fill).fill;
      const ratio = (Math.max(luminance(fill), luminance(ink)) + 0.05) / (Math.min(luminance(fill), luminance(ink)) + 0.05);
      assert.ok(ratio > 4.5, `Contrast ${ratio} < 4.5 for ${mode} ${fill}`);
      assert.ok(luminance(lightenFill(fill)) > luminance(fill));
    }
  }
  assert.ok(luminance(darkRamp(0.9)) > luminance(darkRamp(0.1)));
});

test('placeLabels resolves dense ward collisions without overlap and respects obstacles', () => {
  const wards = [
    ['Minato', 69, [180, 180]],
    ['Chiyoda', 68, [177, 153]],
    ['Chuo', 50, [205, 162]],
  ].map(([name, count, point]) => ({
    name,
    count,
    point,
    textBounds: { x: -28, y: -8, w: 56, h: 16 },
    reposition: true,
    containsPoint: () => false,
  }));

  const placed = placeLabels(wards, [[0, 0], [500, 400]]);
  assert.deepEqual(placed.map((p) => p.name), ['Minato', 'Chiyoda', 'Chuo']);
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i].box;
      const b = placed[j].box;
      assert.equal(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y, false);
    }
  }

  // Occluded anchor hides completely.
  const occluded = placeLabels([wards[0]], [[0, 0], [500, 400]], [{ x: 150, y: 150, w: 60, h: 60 }]);
  assert.equal(occluded.length, 0);
});

test('layout helpers: dataBounds, fitData, visibleBox, areaTarget, and semanticOpacity', () => {
  const items = [
    { name: 'Tokyo', bounds: [[100, 200], [140, 230]] },
    { name: 'Okinawa', bounds: [[10, 700], [90, 780]], inset: true },
  ];
  assert.deepEqual(dataBounds(items, { Tokyo: 5, Okinawa: 2 }), [[100, 200], [140, 230]]);
  assert.equal(dataBounds(items, { Okinawa: 2 }), null);
  assert.equal(fitData(dataBounds(items, { Tokyo: 1 }), [[0, 0], [800, 600]]).k, 4);
  assert.equal(areaTarget({ name: 'Tokyo' }, [80, 90], [[77, 85], [83, 95]]).radius, 22);
  assert.deepEqual(semanticOpacity(9, 20), { borders: 0, labels: 0 });
  assert.ok(semanticOpacity(15, 8).labels > 0);

  const box = visibleBox([[0, 0], [1200, 800]], [{ x: 900, y: 0, w: 300, h: 800 }]);
  assert.deepEqual(box, [[0, 0], [900, 800]]);
});

test('Part P: quick-jump fit geometry drops far islands, fitData allows a minZoom, and selection fits skip the country pin', () => {
  const base = { ...mainTopo, objects: { ...mainTopo.objects, areas: mainTopo.objects.prefectures } };
  const pref = (code) => prefFeatures.find((f) => f.properties.code === code);
  const lats = (f) => f.geometry.coordinates.flat(2).map((c) => c[1]);
  const lons = (f) => f.geometry.coordinates.flat(2).map((c) => c[0]);

  // Tokyo: mainland and Tokyo Bay land only (Izu/Ogasawara reach ~24°N).
  const tokyo = fitGeometry(base, { view: 'prefecture', code: '13' }, pref('13'), topojson);
  assert.ok(Math.min(...lats(pref('13'))) < 30);
  assert.ok(Math.min(...lats(tokyo)) > 35);
  assert.ok(Math.max(...lons(tokyo)) > 139.8, 'Tokyo Bay land is kept');

  // Hokkaido: no Northern Territories villages (Etorofu reaches ~148.9°E, Kunashiri/Shikotan ~146.6–147°E).
  // The Habomai islets (to ~146.4°E) belong to Nemuro City and stay, as in the old app.
  const hokkaido = fitGeometry(base, { view: 'prefecture', code: '01' }, pref('01'), topojson);
  assert.ok(Math.max(...lons(pref('01'))) > 147);
  assert.ok(Math.max(...lons(hokkaido)) < 146.5);

  // Regions use the same exclusions, so Kanto does not centre over the offshore chain.
  const kantoAll = { type: 'Feature', geometry: topojson.merge(base, base.objects.areas.geometries.filter((g) => g.properties.region === 'Kanto')) };
  const kanto = fitGeometry(base, { view: 'region', name: 'Kanto' }, kantoAll, topojson);
  assert.ok(Math.min(...lats(kanto)) > 34.5);

  // Island-only areas keep their own geometry instead of an empty fit.
  const okinawa = fitGeometry(base, { view: 'prefecture', code: '47' }, pref('47'), topojson);
  assert.ok(okinawa.geometry.coordinates.length > 0);

  // fitData: a large area may fit below 100% only when asked to.
  const wide = [[-2000, -2000], [4000, 4000]];
  assert.equal(fitData(wide, [[0, 0], [800, 600]]).k, 1);
  assert.ok(fitData(wide, [[0, 0], [800, 600]], { minZoom: 0.01 }).k < 1);

  // At 100% the default constraint pins the camera to the country fit; selection fits do not.
  const visible = () => [[0, 0], [1440, 900]];
  const pinned = panConstraint(border, viewport, { x: 0, y: 0 }, visible);
  const free = panConstraint(border, viewport, { x: 0, y: 0 }, visible, { countryFit: false });
  const p = projection([130.5, 32.8]);
  const camera = d3.zoomIdentity.translate(720 - p[0], 450 - p[1]).scale(1);
  const a = pinned(camera, null, bounds);
  const b = free(camera, null, bounds);
  assert.ok(Math.hypot(a.x, a.y) < 10, 'pinned near the country fit');
  assert.ok(Math.hypot(camera.x, camera.y) > 100, 'the test camera is far from the country fit');
  assert.ok(Math.hypot(b.x - camera.x, b.y - camera.y) < 1e-6);
});

test('arcMesh: excluded arcs given as parts give the same mesh as one merged set, also from the cache', () => {
  const arcIdsOf = (g) => new Set(g.arcs.flat(Infinity).map((a) => (a < 0 ? ~a : a)));
  const prefs = mainTopo.objects.prefectures.geometries;
  const tokyo = arcIdsOf(prefs.find((g) => g.properties.code === '13'));
  const kanagawa = arcIdsOf(prefs.find((g) => g.properties.code === '14'));
  const saitama = arcIdsOf(prefs.find((g) => g.properties.code === '11'));
  const ids = new Set([...tokyo, ...kanagawa]);
  const merged = new Set([...saitama, ...[...kanagawa].slice(0, 5)]);
  const parts = [saitama, new Set([...kanagawa].slice(0, 5))];
  const expected = arcMesh(mainTopo, ids, merged, topojson);
  assert.deepEqual(arcMesh(mainTopo, ids, parts, topojson), expected);
  assert.deepEqual(arcMesh(mainTopo, ids, parts, topojson), expected, 'second call is served from the cache');
  assert.deepEqual(arcMesh(mainTopo, ids, [], topojson), arcMesh(mainTopo, ids, new Set(), topojson));
  assert.ok(expected.coordinates.length > 0);
});
