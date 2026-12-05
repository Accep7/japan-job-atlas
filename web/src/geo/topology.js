// TopoJSON layer decoding, arc-identity unification, shared border meshes,
// and watertight half-edge polygon subtraction.

import { insideRings } from './polygon.js';

const decodedLayerCache = new WeakMap();

export function layerFeatures(topo, objectName, topojsonLib = globalThis.topojson) {
  let byObject = decodedLayerCache.get(topo);
  if (!byObject) {
    byObject = new Map();
    decodedLayerCache.set(topo, byObject);
  }
  if (!byObject.has(objectName)) {
    byObject.set(objectName, topojsonLib.feature(topo, topo.objects[objectName]).features);
  }
  return byObject.get(objectName);
}

export function arcIds(geometry) {
  const ids = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
    } else {
      ids.add(node < 0 ? ~node : node);
    }
  };
  visit(geometry.arcs);
  return ids;
}

/**
 * Compact string key for a quantized TopoJSON arc (faster and lighter than JSON.stringify).
 */
function arcKey(arc) {
  let out = '';
  for (let i = 0; i < arc.length; i++) {
    if (i) out += ';';
    out += `${arc[i][0]},${arc[i][1]}`;
  }
  return out;
}

function pointKey(point) {
  return `${point[0]},${point[1]}`;
}

function edgeKey(a, b) {
  const ka = pointKey(a);
  const kb = pointKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/**
 * Filter a prefecture/region/metro feature to Japan's main islands.
 * Okinawa is rendered in its dedicated bottom-left inset.
 */
export function mainLand(feature) {
  const polys = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const kept = polys.filter((poly) =>
    poly[0].some((p) => p[1] >= 30 && p[1] <= 45.7 && p[0] >= 128 && p[0] <= 146)
  );
  return {
    ...feature,
    geometry: { type: 'MultiPolygon', coordinates: kept },
  };
}

/**
 * Geometry the camera fits for a selected prefecture or region (quick jumps and title links).
 * Tokyo fits its mainland and Tokyo Bay land, without the Izu/Ogasawara chain; Hokkaido omits
 * the Northern Territories villages (the islands layer, prefecture 01). Selection, panel totals
 * and the outline still use all land. Island-only areas such as Okinawa keep their own geometry.
 */
export function fitGeometry(base, area, feature, topojsonLib = globalThis.topojson) {
  let fitted = feature;
  if (area.view === 'prefecture' || area.view === 'region') {
    const arcId = (a) => (a < 0 ? ~a : a);
    const excluded = new Set(
      base.objects.islands.geometries
        .filter((g) => g.properties.prefecture === '01')
        .flatMap((g) => g.arcs.flat(Infinity).map(arcId))
    );
    const keepPolygon = (g, polygonArcs) =>
      g.properties.code === '13'
        ? topojsonLib
            .feature(base, { type: 'Polygon', arcs: polygonArcs })
            .geometry.coordinates[0].some((c) => c[1] >= 35)
        : !polygonArcs.flat(Infinity).every((a) => excluded.has(arcId(a)));
    const geoms = base.objects.areas.geometries
      .filter((g) => (area.view === 'region' ? g.properties.region === area.name : g.properties.code === area.code))
      .map((g) => (g.type === 'MultiPolygon' ? { ...g, arcs: g.arcs.filter((p) => keepPolygon(g, p)) } : g));
    if (geoms.length) {
      fitted =
        area.view === 'region'
          ? { type: 'Feature', geometry: topojsonLib.merge(base, geoms) }
          : topojsonLib.feature(base, geoms[0]);
    }
  }
  const land = mainLand(fitted);
  return land.geometry.coordinates.length ? land : fitted;
}

/**
 * Return the largest mainland polygon for a feature so offshore islets do not pull labels away.
 */
export function primaryPolygon(feature, d3Lib = globalThis.d3) {
  const polys = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  let largest = null;
  let largestArea = -1;
  for (const coordinates of polys) {
    const poly = { type: 'Polygon', coordinates };
    const area = d3Lib.geoArea(poly);
    if (area > largestArea) {
      largestArea = area;
      largest = poly;
    }
  }
  return largest || feature;
}

function appendTopologyArcs(arcs, index, sourceArcs) {
  return sourceArcs.map((arc) => {
    const key = arcKey(arc);
    let id = index.get(key);
    if (id === undefined) {
      id = arcs.length;
      index.set(key, id);
      arcs.push(arc);
    }
    return id;
  });
}

function remapArcs(node, idMap) {
  if (Array.isArray(node)) {
    return node.map((item) => remapArcs(item, idMap));
  }
  return node < 0 ? ~idMap[~node] : idMap[node];
}

const partitionCache = new WeakMap();

/**
 * Merge base, municipality rings, and Hokkaido subprefecture topologies onto one arc table.
 */
export function partitionTopology(base, rings, subprefectures = null) {
  const cacheKey = rings || base;
  const cached = partitionCache.get(cacheKey);
  if (cached && cached.subSource === subprefectures) return cached;

  const arcs = base.arcs.slice();
  const index = new Map(arcs.map((a, i) => [arcKey(a), i]));

  let ringLeaves = [];
  let displaySlivers = [];
  if (rings) {
    const ringMap = appendTopologyArcs(arcs, index, rings.arcs);
    ringLeaves = rings.objects.rings.geometries.map((g) => ({ ...g, arcs: remapArcs(g.arcs, ringMap) }));
    displaySlivers = (rings.objects.slivers?.geometries || []).map((g) => ({
      ...g,
      arcs: remapArcs(g.arcs, ringMap),
    }));
  }

  const leaves = [
    ...base.objects.cities.geometries,
    ...(base.objects.islands?.geometries || []),
    ...ringLeaves,
  ];

  const objects = {
    ...base.objects,
    leaves: { type: 'GeometryCollection', geometries: leaves },
    displaySlivers: { type: 'GeometryCollection', geometries: displaySlivers },
  };

  if (subprefectures) {
    const subMap = appendTopologyArcs(arcs, index, subprefectures.arcs);
    for (const key of ['areas', 'metroRest']) {
      objects[`sub-${key}`] = {
        type: 'GeometryCollection',
        geometries: subprefectures.objects[key].geometries.map((g) => ({
          ...g,
          arcs: remapArcs(g.arcs, subMap),
        })),
      };
    }
  }

  const combined = { ...base, arcs, subSource: subprefectures, objects };
  partitionCache.set(cacheKey, combined);
  return combined;
}

/**
 * Extend the unified topology with any lazily loaded ward files for shared-arc mesh borders.
 */
export function buildBorderTopology(topologies, names, cache) {
  const loadedCities = names.cities.filter((c) => topologies[c.en]);
  const key = [
    Boolean(topologies.rings),
    Boolean(topologies.subprefectures),
    ...loadedCities.map((c) => c.en),
  ].join('/');

  if (cache.has(key)) return cache.get(key);

  const base = partitionTopology(topologies.prefectures, topologies.rings, topologies.subprefectures);
  const arcs = base.arcs.slice();
  const index = new Map(arcs.map((a, i) => [arcKey(a), i]));
  const wards = [];

  for (const city of loadedCities) {
    const source = topologies[city.en];
    const wardMap = appendTopologyArcs(arcs, index, source.arcs);
    for (const g of source.objects.areas.geometries) {
      wards.push({ ...g, arcs: remapArcs(g.arcs, wardMap) });
    }
  }

  const result = {
    ...base,
    arcs,
    objects: {
      ...base.objects,
      wards: { type: 'GeometryCollection', geometries: wards },
    },
  };
  // Keep only the latest merged topology so intermediate ward-load snapshots do not accumulate.
  cache.clear();
  cache.set(key, result);
  return result;
}

// The excluded sets (coastline, prefecture and city-outline arcs) repeat across map redraws, and
// rebuilding their edge set from thousands of coast arcs was most of the cost of a redraw after
// zooming. Keep the last few per topology, keyed by an order-independent signature of the arc IDs.
const forbiddenCache = new WeakMap();
const FORBIDDEN_CACHE_SIZE = 32;
// Finished meshes, per topology and arc sets: zooming back and forth asks for the same
// border meshes again, so they are not rebuilt on every settle.
const meshCache = new WeakMap();
const MESH_CACHE_SIZE = 48;

function arcSetSignature(ids) {
  let sum = 0;
  let mix = 0;
  for (const id of ids) {
    const h = Math.imul((id | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    sum = (sum + h) >>> 0;
    mix ^= Math.imul(h, 0xc2b2ae35) >>> 0;
  }
  return `${ids.size}:${sum}:${mix >>> 0}`;
}

function forbiddenEdges(topo, excluded, toMesh) {
  let cache = forbiddenCache.get(topo);
  if (!cache) {
    cache = new Map();
    forbiddenCache.set(topo, cache);
  }
  const key = arcSetSignature(excluded);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const forbidden = new Set();
  for (const line of toMesh(excluded).coordinates) {
    for (let i = 1; i < line.length; i++) {
      forbidden.add(edgeKey(line[i - 1], line[i]));
    }
  }
  cache.set(key, forbidden);
  if (cache.size > FORBIDDEN_CACHE_SIZE) cache.delete(cache.keys().next().value);
  return forbidden;
}

/**
 * Build a GeoJSON MultiLineString mesh from arc IDs while removing coincident excluded segments.
 * `excluded` is a Set of arc IDs, or an array of Sets whose union is excluded. Passing the fixed parts
 * (coastline, prefecture borders) as their own Sets lets their edge sets stay cached, so only the
 * small changing part is rebuilt when the map splits further.
 */
export function arcMesh(topo, ids, excluded = new Set(), topojsonLib = globalThis.topojson) {
  const parts = (Array.isArray(excluded) ? excluded : [excluded]).filter((part) => part.size);
  let cache = meshCache.get(topo);
  if (!cache) {
    cache = new Map();
    meshCache.set(topo, cache);
  }
  const key = [ids, ...parts].map((set) => arcSetSignature(set instanceof Set ? set : new Set(set))).join('|');
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const mesh = buildArcMesh(topo, ids, parts, topojsonLib);
  cache.set(key, mesh);
  if (cache.size > MESH_CACHE_SIZE) cache.delete(cache.keys().next().value);
  return mesh;
}

function buildArcMesh(topo, ids, parts, topojsonLib) {
  const toMesh = (refs) => topojsonLib.mesh(topo, { type: 'MultiLineString', arcs: [...refs].map((a) => [a]) });
  const result = toMesh(ids);
  if (!parts.length) return result;

  const forbiddenSets = parts.map((part) => forbiddenEdges(topo, part, toMesh));
  const forbidden = { has: (key) => forbiddenSets.some((set) => set.has(key)) };

  const coordinates = [];
  for (const line of result.coordinates) {
    let segment = [];
    for (let i = 1; i < line.length; i++) {
      if (forbidden.has(edgeKey(line[i - 1], line[i]))) {
        if (segment.length > 1) coordinates.push(segment);
        segment = [];
      } else {
        if (!segment.length) segment.push(line[i - 1]);
        segment.push(line[i]);
      }
    }
    if (segment.length > 1) coordinates.push(segment);
  }

  return { type: 'MultiLineString', coordinates };
}

/**
 * Find first non-degenerate tangent angle along a projected polyline.
 */
function edgeTangent(points, fromEnd) {
  if (!fromEnd) {
    for (let i = 1; i < points.length; i++) {
      const dx = points[i][0] - points[0][0];
      const dy = points[i][1] - points[0][1];
      if (Math.abs(dx) > 1e-12 || Math.abs(dy) > 1e-12) return Math.atan2(dy, dx);
    }
    return 0;
  }
  const last = points.length - 1;
  for (let i = last - 1; i >= 0; i--) {
    const dx = points[last][0] - points[i][0];
    const dy = points[last][1] - points[i][1];
    if (Math.abs(dx) > 1e-12 || Math.abs(dy) > 1e-12) return Math.atan2(dy, dx);
  }
  return 0;
}

/**
 * Topologically subtract child geometries from a parent geometry on shared arcs,
 * tracing closed loops via land-side turns to preserve watertight polygons and holes.
 */
export function subtractAreas(
  topo,
  parent,
  cuts,
  proj,
  topojsonLib = globalThis.topojson,
  d3Lib = globalThis.d3
) {
  const boundary = new Map();
  const addArcs = (geom, isCut) => {
    const visit = (node) => {
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }
      const id = node < 0 ? ~node : node;
      if (boundary.has(id)) boundary.delete(id);
      else boundary.set(id, isCut ? ~node : node);
    };
    visit(geom.arcs);
  };

  addArcs(parent, false);
  for (const cut of cuts) addArcs(cut, true);

  const outgoing = new Map();
  const edges = [];

  for (const arcRef of boundary.values()) {
    const coords = topojsonLib.feature(topo, { type: 'LineString', arcs: [arcRef] }).geometry.coordinates;
    const projected = coords.map(proj);
    const start = pointKey(coords[0]);
    const end = pointKey(coords.at(-1));
    const edge = {
      arcRef,
      start,
      end,
      enter: edgeTangent(projected, false),
      exit: edgeTangent(projected, true),
      used: false,
    };
    edges.push(edge);
    let bucket = outgoing.get(start);
    if (!bucket) {
      bucket = [];
      outgoing.set(start, bucket);
    }
    bucket.push(edge);
  }

  const lines = [];
  for (const first of edges) {
    if (first.used) continue;
    const chain = [];
    let current = first;
    while (current) {
      current.used = true;
      chain.push(current.arcRef);
      if (current.end === first.start) break;

      const candidates = (outgoing.get(current.end) || []).filter((e) => !e.used);
      if (!candidates.length) {
        current = null;
        break;
      }
      const exitAngle = current.exit;
      candidates.sort((a, b) => {
        const turnA = (exitAngle + Math.PI - a.enter + Math.PI * 2) % (Math.PI * 2);
        const turnB = (exitAngle + Math.PI - b.enter + Math.PI * 2) % (Math.PI * 2);
        return turnA - turnB;
      });
      current = candidates[0];
    }
    if (current) {
      lines.push(topojsonLib.feature(topo, { type: 'LineString', arcs: chain }).geometry.coordinates);
    }
  }

  const loops = lines
    .map((ring) => ({ ring, proj: ring.map(proj) }))
    .filter((loop) => Math.abs(d3Lib.polygonArea(loop.proj)) > 1e-10)
    .sort((a, b) => Math.abs(d3Lib.polygonArea(b.proj)) - Math.abs(d3Lib.polygonArea(a.proj)));

  const polygons = [];
  for (let i = 0; i < loops.length; i++) {
    const loop = loops[i];
    let owner = null;
    for (let j = i - 1; j >= 0; j--) {
      if (insideRings(loop.proj[0], [loops[j].proj])) {
        owner = loops[j];
        break;
      }
    }
    loop.depth = owner ? owner.depth + 1 : 0;
    const isHole = loop.depth % 2 === 1;
    if ((d3Lib.polygonArea(loop.proj) > 0) !== isHole) {
      loop.ring.reverse();
    }
    if (isHole) {
      loop.polygon = owner.polygon;
      loop.polygon.push(loop.ring);
    } else {
      loop.polygon = [loop.ring];
      polygons.push(loop.polygon);
    }
  }

  return { type: 'MultiPolygon', coordinates: polygons };
}
