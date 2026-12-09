import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { AREA_GHOST_PRESET, GHOST_LAYOUT, GLIDE_INSET, GLIDE_MIN_LAND, PAN_LIMIT_MARGIN, PAN_REACH } from '../web/src/config.js';
import {
  glideToLand,
  landIndex,
  landInView,
  panLimit,
  withinReach,
  panRect,
  rubberBand,
  springBack,
} from '../web/src/map/camera.js';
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
const bounds = d3.geoPath(projection).bounds({ type: 'FeatureCollection', features: mainland });
const rect = panRect(bounds, PAN_LIMIT_MARGIN);
const land = landIndex(mainland.flatMap((f) => f.geometry.coordinates.map((poly) => poly[0].map(projection))));
const inRect = (p, eps = 1e-6) => p[0] >= rect[0][0] - eps && p[0] <= rect[1][0] + eps && p[1] >= rect[0][1] - eps && p[1] <= rect[1][1] + eps;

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

test('the pan rectangle holds every mainland prefecture and leaves far-offshore points out', () => {
  for (const f of mainland) {
    const pt = d3.geoPath(projection).centroid(f);
    assert.ok(inRect(pt), `${f.properties.en} centre outside the pan rectangle`);
  }
  for (const offshore of [[150, 35], [142.2, 27.1], [125, 40]]) {
    assert.ok(!inRect(projection(offshore)));
  }
});

test('panLimit is idempotent and never jumps, rubberBand is bounded, and springBack settles cleanly', () => {
  const centre = [720, 450];
  const visible = () => [[0, 0], [1440, 900]];
  const hard = panLimit(rect, viewport, { x: 0, y: 0 }, visible);
  const camera = (p, k) => d3.zoomIdentity.translate(centre[0] - p[0] * k, centre[1] - p[1] * k).scale(k);

  for (const k of [1, 1.5, 2, 10, 32, 80]) {
    for (const p of [[1e5, 1e5], [-1e5, 1e5], projection([150, 35])]) {
      const clamped = hard(camera(p, k), null, bounds);
      const again = hard(clamped, null, bounds);
      assert.ok(Math.hypot(again.x - clamped.x, again.y - clamped.y) < 1e-6);
      if (k >= 2) assert.ok(inRect(clamped.invert(centre)));
    }
  }

  // Dragging along outside the limit (past the Boso peninsula, where the old coast-following
  // wall had its pocket) moves the camera smoothly: no step is longer than the drag step.
  let last = null;
  for (let lon = 139.6; lon <= 141.2; lon += 0.02) {
    const raw = camera(projection([lon, 29]), 32);
    const clamped = hard(raw, null, bounds);
    if (last) assert.ok(Math.hypot(clamped.x - last.clamped.x, clamped.y - last.clamped.y) <= Math.hypot(raw.x - last.raw.x, raw.y - last.raw.y) + 1e-6);
    last = { raw, clamped };
  }

  // Zooming out from Tokyo toward 100% slides steadily to the country view: the visible centre
  // only ever moves toward the pinned point, never away from it and back (the old flicker).
  const pinPoint = hard(camera(projection([138, 37]), 1), null, bounds).invert(centre);
  let view = camera(projection([139.7, 35.7]), 3);
  let lastDistance = Infinity;
  for (let step = 0; step < 12; step++) {
    const k = Math.max(1, view.k * 0.8);
    view = hard(camera(view.invert(centre), k), null, bounds);
    const p = view.invert(centre);
    const distance = Math.hypot(p[0] - pinPoint[0], p[1] - pinPoint[1]);
    assert.ok(distance <= lastDistance + 1e-6, `k=${k.toFixed(2)}: moved away from the country view`);
    lastDistance = distance;
  }
  assert.ok(lastDistance < 1e-6, 'ends pinned at 100%');

  const raw = camera(projection([149, 36.3]), 32).translate(-200 / 32, 200 / 32);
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
  const pinned = panLimit(rect, viewport, { x: 0, y: 0 }, visible);
  const free = panLimit(rect, viewport, { x: 0, y: 0 }, visible, { countryFit: false });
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

test('glide back to land: only when the view shows no land, and it ends with the coast in view', () => {
  const box = [[0, 0], [1440, 900]];
  const camera = (lonLat, k) => {
    const p = projection(lonLat);
    return d3.zoomIdentity.translate(720 - p[0] * k, 450 - p[1] * k).scale(k);
  };
  const worldBox = (t) => [t.invert(box[0]), t.invert(box[1])];

  // Over Tokyo, or deep inland where no coast is on screen: no glide.
  assert.equal(glideToLand(land, camera([139.75, 35.68], 32), box), null);
  assert.equal(glideToLand(land, camera([138.2, 36.2], 80), box), null);
  assert.ok(landInView(land, worldBox(camera([138.2, 36.2], 80))));

  // Open sea in the Sea of Japan at 3200%: glide to the nearest coast.
  const lost = camera([133.5, 38.5], 32);
  assert.ok(!landInView(land, worldBox(lost)));
  const back = glideToLand(land, lost, box);
  assert.ok(back);
  assert.ok(landInView(land, worldBox(back)));
  assert.equal(back.k, lost.k);
  assert.equal(glideToLand(land, back, box), null, 'settled: no second glide');
});

test('glide back to land: small islands only count once they are drawn large enough', () => {
  const box = [[0, 0], [1440, 900]];
  const camera = (lonLat, k) => {
    const p = projection(lonLat);
    return d3.zoomIdentity.translate(720 - p[0] * k, 450 - p[1] * k).scale(k);
  };
  const worldBox = (t) => [t.invert(box[0]), t.invert(box[1])];
  const opts = { inset: GLIDE_INSET, minLand: GLIDE_MIN_LAND };

  // Pacific south of the Izu peninsula at 800%: only Hachijojima and Aogashima are in view.
  const izuSea = camera([139.6, 32.5], 8);
  assert.ok(landInView(land, worldBox(izuSea)), 'the islands are in view');
  assert.equal(glideToLand(land, izuSea, box), null, 'without the size rule the specks hold the camera');
  const back = glideToLand(land, izuSea, box, opts);
  assert.ok(back, 'with the size rule the camera glides back');
  assert.equal(glideToLand(land, back, box, opts), null, 'settled: no second glide');

  // Zoomed in on Hachijojima, the island is the content: no glide.
  assert.equal(glideToLand(land, camera([139.79, 33.1], 80), box, opts), null);
  // Tsushima at 400% holds the view.
  assert.equal(glideToLand(land, camera([129.3, 34.4], 4), box, opts), null);
});

test('pan limit follows the coast: the view centre stays within reach of land, inland views are untouched', () => {
  const box = [[0, 0], [1440, 900]];
  const constrain = panLimit(rect, box, { x: 0, y: 0 }, () => box, { land, reach: PAN_REACH, minLand: GLIDE_MIN_LAND });
  const camera = (lonLat, k) => {
    const p = projection(lonLat);
    return d3.zoomIdentity.translate(720 - p[0] * k, 450 - p[1] * k).scale(k);
  };
  const centre = (t) => t.invert([720, 450]);
  const worldBox = (t) => [t.invert(box[0]), t.invert(box[1])];
  const same = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && a.k === b.k;

  // Inside the old rectangle but out at sea: south of Kii, and west of Hokkaido.
  for (const lonLat of [[136, 31.2], [138.2, 44.2]]) {
    const lost = camera(lonLat, 8);
    const held = constrain(lost, box, bounds);
    assert.ok(!same(held, lost), `pulled back from ${lonLat}`);
    assert.equal(held.k, lost.k);
    assert.ok(landInView(land, worldBox(held), (900 * GLIDE_MIN_LAND) / 8), 'coast in view');
    const radius = (900 * PAN_REACH) / 8;
    const c = centre(held);
    assert.deepEqual(withinReach(land, c, radius + 1e-6, (900 * GLIDE_MIN_LAND) / 8), c, 'settled within reach');
    assert.equal(glideToLand(land, held, box, { inset: GLIDE_INSET, minLand: GLIDE_MIN_LAND }), null, 'no glide needed');
  }

  // Over land, deep inland at full zoom, or over the Seto Inland Sea between coasts: unchanged.
  for (const [lonLat, k] of [[[139.75, 35.68], 32], [[138.2, 36.2], 80], [[133.2, 34.25], 6]]) {
    const view = camera(lonLat, k);
    assert.ok(same(constrain(view, box, bounds), view), `${lonLat} at ${k}`);
  }
});
