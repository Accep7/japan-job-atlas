// Station → ward/municipality table for the location parser (web/data/stations.json).
// Source: MLIT 国土数値情報 鉄道データ N02, 2025 edition (CC BY 4.0), station layer.
//   curl -L -o scripts/web-cache/N02-25_GML.zip https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-25/N02-25_GML.zip
//   unzip -j scripts/web-cache/N02-25_GML.zip "N02-25_GML/UTF-8/N02-25_Station.geojson" -d scripts/web-cache/n02
//   node scripts/build-stations.mjs
// Each station is a short line along its platform, one per operator and line. Its midpoint is
// placed in the 2024 ward/municipality polygons (scripts/web-cache/municipalities-2024.topo.json);
// a midpoint just outside a simplified coastline goes to the nearest area. A name gets one entry
// per area it lies in (新宿 is in Shinjuku and Shibuya wards), with the number of lines stopping there.
import fs from 'node:fs';
import vm from 'node:vm';
import { insideRings } from '../web/src/geo/polygon.js';

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync('web/vendor/topojson-client-3.1.0.min.js', 'utf8'), ctx);
const topo = JSON.parse(fs.readFileSync('scripts/web-cache/municipalities-2024.topo.json', 'utf8'));
const areas = ctx.topojson
  .feature(topo, topo.objects.areas)
  .features.filter((f) => f.geometry && /^\d{5}$/.test(f.properties.code))
  .map((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const xs = polys.flatMap((p) => p[0].map((c) => c[0]));
    const ys = polys.flatMap((p) => p[0].map((c) => c[1]));
    return { code: f.properties.code, polys, bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
const inBox = (pt, b, pad = 0) => pt[0] >= b[0] - pad && pt[0] <= b[2] + pad && pt[1] >= b[1] - pad && pt[1] <= b[3] + pad;
const distanceSq = (pt, area) => {
  let d = Infinity;
  for (const p of area.polys) for (const ring of p) for (const [x, y] of ring) d = Math.min(d, (x - pt[0]) ** 2 + (y - pt[1]) ** 2);
  return d;
};

const features = JSON.parse(fs.readFileSync('scripts/web-cache/n02/N02-25_Station.geojson', 'utf8')).features;
const byName = new Map();
let snapped = 0;
for (const f of features) {
  const c = f.geometry.coordinates;
  const pt = [(c[0][0] + c.at(-1)[0]) / 2, (c[0][1] + c.at(-1)[1]) / 2];
  let area = areas.find((a) => inBox(pt, a.bbox) && a.polys.some((p) => insideRings(pt, p)));
  if (!area) {
    area = areas.filter((a) => inBox(pt, a.bbox, 0.1)).sort((a, b) => distanceSq(pt, a) - distanceSq(pt, b))[0];
    snapped += 1;
  }
  const name = f.properties.N02_005.normalize('NFKC');
  const places = byName.get(name) || new Map();
  places.set(area.code, (places.get(area.code) || new Set()).add(`${f.properties.N02_004}|${f.properties.N02_003}`));
  byName.set(name, places);
}

const stations = {};
for (const name of [...byName.keys()].sort()) {
  stations[name] = [...byName.get(name)].map(([code, lines]) => [code, lines.size]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
const out = {
  source: 'MLIT National Land Numerical Information, Railway N02 (2025), station layer; CC BY 4.0',
  source_url: 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html',
  retrieved: '2026-12-10',
  format: 'station name -> [[ward or municipality code, lines stopping there], ...]',
  stations,
};
fs.writeFileSync('web/data/stations.json', JSON.stringify(out));
console.log({ platforms: features.length, snapped, names: byName.size, bytes: fs.statSync('web/data/stations.json').size });
