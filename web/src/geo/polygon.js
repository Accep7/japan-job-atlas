// Planar polygon geometry: containment, pole of inaccessibility (binary max-heap),
// PCA baselines, and curved glyph placement for area/city watermarks.

/**
 * Binary max-heap keyed by `item.max` for branch-and-bound pole search.
 */
class MaxHeap {
  constructor() {
    this.items = [];
  }

  get length() {
    return this.items.length;
  }

  push(item) {
    const arr = this.items;
    arr.push(item);
    let i = arr.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (arr[parent].max >= arr[i].max) break;
      [arr[parent], arr[i]] = [arr[i], arr[parent]];
      i = parent;
    }
  }

  pop() {
    const arr = this.items;
    if (!arr.length) return undefined;
    const top = arr[0];
    const last = arr.pop();
    if (arr.length) {
      arr[0] = last;
      let i = 0;
      const n = arr.length;
      while (true) {
        const left = (i << 1) + 1;
        const right = left + 1;
        let largest = i;
        if (left < n && arr[left].max > arr[largest].max) largest = left;
        if (right < n && arr[right].max > arr[largest].max) largest = right;
        if (largest === i) break;
        [arr[i], arr[largest]] = [arr[largest], arr[i]];
        i = largest;
      }
    }
    return top;
  }
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentDistanceSq(x, y, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const denom = dx * dx + dy * dy;
  const t = denom > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / denom)) : 0;
  const px = a[0] + t * dx - x;
  const py = a[1] + t * dy - y;
  return px * px + py * py;
}

/**
 * Planar containment test for a polygon with optional holes (rings[0] = outer, rings[1..] = holes).
 * When margin > 0, also enforces minimum clearance from every edge.
 */
export function insideRings(point, rings, margin = 0) {
  const [x, y] = point;
  if (!rings.length || !pointInRing(x, y, rings[0])) return false;
  for (let r = 1; r < rings.length; r++) {
    if (pointInRing(x, y, rings[r])) return false;
  }
  if (margin > 0) {
    const marginSq = margin * margin;
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        if (segmentDistanceSq(x, y, ring[i - 1], ring[i]) < marginSq) return false;
      }
    }
  }
  return true;
}

/**
 * Signed distance from [x, y] to polygon boundary (positive inside outer ring & outside holes).
 * Computes containment and minimum edge distance in a single pass per ring.
 */
function signedDistanceToPolygon(x, y, rings) {
  let minDistSq = Infinity;
  let insideOuter = false;
  let insideHole = false;

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    let inRing = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j];
      const b = ring[i];
      const dSq = segmentDistanceSq(x, y, a, b);
      if (dSq < minDistSq) minDistSq = dSq;
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        inRing = !inRing;
      }
    }
    if (r === 0) insideOuter = inRing;
    else if (inRing) insideHole = true;
  }

  const inside = insideOuter && !insideHole;
  return (inside ? 1 : -1) * Math.sqrt(minDistSq);
}

/**
 * Pole of inaccessibility for a projected polygon (with holes).
 * Converges using a branch-and-bound max-heap so anchors stay safely inside concave coasts.
 */
export function labelAnchor(rings) {
  const outer = rings[0];
  if (!outer?.length) return [NaN, NaN];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of outer) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const cellSize = Math.min(width, height);
  if (cellSize <= 0) return outer[0];

  const makeCell = (x, y, h) => {
    const d = signedDistanceToPolygon(x, y, rings);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };

  const heap = new MaxHeap();
  const half = cellSize / 2;
  for (let x = minX; x < maxX; x += cellSize) {
    for (let y = minY; y < maxY; y += cellSize) {
      heap.push(makeCell(x + half, y + half, half));
    }
  }

  let best = makeCell((minX + maxX) / 2, (minY + maxY) / 2, 0);
  const precision = Math.max(width, height) / 250;

  while (heap.length) {
    const cell = heap.pop();
    if (cell.d > best.d) best = cell;
    if (cell.max - best.d <= precision) continue;

    const h = cell.h / 2;
    heap.push(makeCell(cell.x - h, cell.y - h, h));
    heap.push(makeCell(cell.x + h, cell.y - h, h));
    heap.push(makeCell(cell.x - h, cell.y + h, h));
    heap.push(makeCell(cell.x + h, cell.y + h, h));
  }

  return [best.x, best.y];
}

/**
 * Edge-length weighted PCA axis so dense coastline vertices do not skew the orientation.
 */
function ringPrincipalAxis(ring) {
  let totalWeight = 0;
  let meanX = 0;
  let meanY = 0;
  const edges = [];

  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1];
    const b = ring[i];
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (w <= 0) continue;
    edges.push({ a, b, w });
    totalWeight += w;
    meanX += w * (a[0] + b[0]) * 0.5;
    meanY += w * (a[1] + b[1]) * 0.5;
  }

  if (totalWeight <= 0) {
    return { mean: ring[0] || [0, 0], angle: 0 };
  }

  const mean = [meanX / totalWeight, meanY / totalWeight];
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const { a, b, w } of edges) {
    const x = a[0] - mean[0];
    const y = a[1] - mean[1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    xx += w * (x * x + x * dx + (dx * dx) / 3);
    yy += w * (y * y + y * dy + (dy * dy) / 3);
    xy += w * (x * y + (x * dy + y * dx) * 0.5 + (dx * dy) / 3);
  }

  return { mean, angle: 0.5 * Math.atan2(2 * xy, xx - yy) };
}

/**
 * Compute interior intervals along a scanline (outer ring minus all holes/obstacles).
 */
function interiorCuts(rings, axis, value) {
  const events = [];
  for (let index = 0; index < rings.length; index++) {
    const ring = rings[index];
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1];
      const b = ring[i];
      if ((a[axis] > value) !== (b[axis] > value)) {
        const cross = a[1 - axis] + ((b[1 - axis] - a[1 - axis]) * (value - a[axis])) / (b[axis] - a[axis]);
        events.push({ index, pos: cross });
      }
    }
  }

  events.sort((a, b) => a.pos - b.pos);
  const active = new Set();
  const cuts = [];

  for (let i = 0; i < events.length; i++) {
    const { index, pos } = events[i];
    if (active.has(index)) active.delete(index);
    else active.add(index);

    if (active.has(0) && active.size === 1 && events[i + 1]?.pos > pos) {
      cuts.push(pos, events[i + 1].pos);
    }
  }

  return cuts;
}

/**
 * Fit a gentle monotone-tangent quadratic baseline inside an area polygon.
 */
export function prefectureBaseline(rings, { direction } = {}) {
  const { mean, angle: principal } = ringPrincipalAxis(rings[0]);
  const angle = direction ? Math.atan2(direction[1], direction[0]) : principal;
  const u = [Math.cos(angle), Math.sin(angle)];
  const v = [-u[1], u[0]];

  const local = rings.map((r) =>
    r.map((p) => [
      (p[0] - mean[0]) * u[0] + (p[1] - mean[1]) * u[1],
      (p[0] - mean[0]) * v[0] + (p[1] - mean[1]) * v[1],
    ])
  );

  const xs = local[0].map((p) => p[0]);
  const ys = local[0].map((p) => p[1]);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const midpoints = [];

  for (let bin = 0; bin <= 40; bin++) {
    const x = lo + (hi - lo) * (0.03 + (0.94 * bin) / 40);
    const cuts = interiorCuts(local, 0, x);
    let best = null;
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      if (!best || cuts[i + 1] - cuts[i] > best[1] - best[0]) {
        best = [cuts[i], cuts[i + 1]];
      }
    }
    if (best) {
      midpoints.push({ x, y: (best[0] + best[1]) / 2, weight: best[1] - best[0] });
    }
  }

  if (midpoints.length < 3 || hi - lo < 1e-9) return [];

  // Solve weighted normal equations for quadratic y(t) = a + b*t + c*t^2.
  const centre = (lo + hi) / 2;
  const half = (hi - lo) * 0.47;
  const matrix = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];

  for (const pt of midpoints) {
    const t = (pt.x - centre) / half;
    const basis = [1, t, t * t];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) matrix[i][j] += pt.weight * basis[i] * basis[j];
      matrix[i][3] += pt.weight * basis[i] * pt.y;
    }
  }

  for (let i = 0; i < 3; i++) {
    const pivot = matrix[i][i];
    if (Math.abs(pivot) < 1e-12) return [];
    for (let j = i; j < 4; j++) matrix[i][j] /= pivot;
    for (let k = 0; k < 3; k++) {
      if (k === i) continue;
      const factor = matrix[k][i];
      for (let j = i; j < 4; j++) matrix[k][j] -= factor * matrix[i][j];
    }
  }

  const [a, b, c] = matrix.map((row) => row[3]);
  const chordAngle = (Math.max(-75, Math.min(75, ((angle + Math.atan(b / half)) * 180) / Math.PI)) * Math.PI) / 180;
  const slope = Math.tan(chordAngle - angle);
  const limit = (4 * Math.PI) / 180;
  const maxBend = (Math.min(Math.tan(chordAngle - angle + limit) - slope, slope - Math.tan(chordAngle - angle - limit)) * half) / 2;
  const curvature = Math.sign(c) * Math.min(Math.abs(c), Math.max(0, maxBend));
  const width = Math.max(...ys) - Math.min(...ys);

  const margin = (hi - lo) * 0.012;
  const marginSq = margin * margin;
  const slices = Array.from({ length: 81 }, (_, i) => {
    const x = centre + half * (-1 + (2 * i) / 80);
    const cuts = interiorCuts(local, 0, x);
    const nearEdges = [];
    for (const ring of local) {
      for (let j = 1; j < ring.length; j++) {
        const p0 = ring[j - 1];
        const p1 = ring[j];
        if (x >= Math.min(p0[0], p1[0]) - margin && x <= Math.max(p0[0], p1[0]) + margin) {
          nearEdges.push([p0, p1]);
        }
      }
    }
    return {
      x,
      contains(y) {
        let inside = false;
        for (let j = 0; j < cuts.length; j += 2) {
          if (y > cuts[j] && y < cuts[j + 1]) {
            inside = true;
            break;
          }
        }
        if (!inside) return false;
        for (const [p0, p1] of nearEdges) {
          if (segmentDistanceSq(x, y, p0, p1) < marginSq) return false;
        }
        return true;
      },
    };
  });

  const arcs = [];
  const tilts = [0, 0.1, 0.15, 0.2, 0.225, 0.25, 0.3, -0.15, -0.3];
  const flattens = [1, 0.75, 0.5, 0.25, 0];
  const shifts = [0, -0.05, 0.05, -0.075, -0.1, 0.1, -0.125, -0.15, 0.15, -0.175, -0.2, 0.2, -0.25, -0.3, 0.3];

  for (const tilt of tilts) {
    for (const flatten of flattens) {
      for (const shift of shifts) {
        const valid = [];
        const points = slices.map(({ x, contains }, i) => {
          const t = -1 + (2 * i) / 80;
          const y = a + shift * width + (slope + tilt) * half * t + flatten * curvature * t * t;
          valid.push(contains(y));
          return [mean[0] + x * u[0] + y * v[0], mean[1] + x * u[1] + y * v[1]];
        });

        const runs = [[]];
        for (let i = 0; i < points.length; i++) {
          if (valid[i]) runs[runs.length - 1].push(points[i]);
          else if (runs[runs.length - 1].length) runs.push([]);
        }
        if (runs[0].length === points.length) return points;
        arcs.push(...runs);
      }
    }
  }

  return (
    arcs
      .filter((pts) => {
        if (pts.length <= 1) return false;
        const deg = (Math.atan2(pts.at(-1)[1] - pts[0][1], pts.at(-1)[0] - pts[0][0]) * 180) / Math.PI;
        return Math.abs(deg) <= 75 + 1e-7;
      })
      .sort((p1, p2) => p2.length - p1.length)[0] || []
  );
}

function segmentsCross(a, b, c, d) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}

function pointInCutsMargin(x, cuts) {
  for (let j = 0; j < cuts.length; j += 2) {
    if (x > cuts[j] && x < cuts[j + 1]) {
      return Math.min(x - cuts[j], cuts[j + 1] - x);
    }
  }
  return -1;
}

function insideRingsBoxed(x, y, boxes, margin) {
  const outer = boxes[0];
  if (x < outer.minX || x > outer.maxX || y < outer.minY || y > outer.maxY || !pointInRing(x, y, outer.ring)) {
    return false;
  }
  for (let r = 1; r < boxes.length; r++) {
    const b = boxes[r];
    if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && pointInRing(x, y, b.ring)) {
      return false;
    }
  }
  if (margin > 0) {
    const marginSq = margin * margin;
    for (let r = 0; r < boxes.length; r++) {
      const b = boxes[r];
      if (x < b.minX - margin || x > b.maxX + margin || y < b.minY - margin || y > b.maxY + margin) {
        continue;
      }
      const ring = b.ring;
      for (let i = 1; i < ring.length; i++) {
        const p0 = ring[i - 1];
        const p1 = ring[i];
        if (
          (p0[0] < x - margin && p1[0] < x - margin) ||
          (p0[0] > x + margin && p1[0] > x + margin) ||
          (p0[1] < y - margin && p1[1] < y - margin) ||
          (p0[1] > y + margin && p1[1] > y + margin)
        ) {
          continue;
        }
        if (segmentDistanceSq(x, y, p0, p1) < marginSq) return false;
      }
    }
  }
  return true;
}

const wrapCandidateCache = new WeakMap();

function getWrapCandidates(rings, obstacles) {
  let cached = wrapCandidateCache.get(rings);
  if (
    cached &&
    cached.obstacles.length === obstacles.length &&
    cached.obstacles.every((o, i) => o === obstacles[i])
  ) {
    return cached;
  }

  const outer = rings[0];
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const [x, y] of outer) {
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return null;

  const free = [...rings, ...obstacles];
  let obsMinY = Infinity;
  let obsMaxY = -Infinity;
  let obsMaxX = -Infinity;
  for (const ring of obstacles) {
    for (const [x, y] of ring) {
      if (y < obsMinY) obsMinY = y;
      if (y > obsMaxY) obsMaxY = y;
      if (x > obsMaxX) obsMaxX = x;
    }
  }
  const midY = (obsMinY + obsMaxY) / 2;

  // Precompute scanline cuts on a dense shared Y-grid (201 rows instead of 2,025 per-pair scans).
  const gridSteps = 200;
  const cutGrid = new Array(gridSteps + 1);
  for (let i = 0; i <= gridSteps; i++) {
    cutGrid[i] = interiorCuts(free, 1, top + (height * i) / gridSteps);
  }
  const cutsAt = (y) => {
    const idx = Math.max(0, Math.min(gridSteps, Math.round(((y - top) / height) * gridSteps)));
    return cutGrid[idx];
  };

  // Precompute per-ring bounding boxes for fast distance & segment-crossing checks.
  const freeBoxes = free.map((ring) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { ring, minX, maxX, minY, maxY };
  });

  const candidates = [];
  const sampleCount = 81;
  const sliceYs = new Float64Array(sampleCount);
  const sliceCuts = new Array(sampleCount);
  const tmpMargins = new Float64Array(sampleCount);

  for (const south of [0.92, 0.85, 0.78, 0.7, 0.62]) {
    const ySouth = top + height * south;
    for (const north of [0.08, 0.16, 0.24, 0.32, 0.4]) {
      const yNorth = top + height * north;
      const dySpan = yNorth - ySouth;
      const tMid = Math.max(0, Math.min(1, (midY - ySouth) / dySpan));
      const midIdx = Math.round(tMid * 80);

      for (let i = 0; i < sampleCount; i++) {
        const y = ySouth + (dySpan * i) / 80;
        sliceYs[i] = y;
        sliceCuts[i] = cutsAt(y);
      }

      const cuts0 = sliceCuts[0];
      const cutsEnd = sliceCuts[80];
      const cutsMid = sliceCuts[40];
      if (!cuts0.length || !cutsEnd.length || !cutsMid.length) continue;

      for (let start = 0.08; start <= 0.8; start += 0.04) {
        const x0 = left + start * width;
        const m0 = pointInCutsMargin(x0, cuts0);
        if (m0 < 0) continue;

        for (let end = 0.6; end <= 0.96; end += 0.04) {
          const dx = (end - start) * width;
          if (dx <= 0) continue;
          const xEnd = left + end * width;
          const mEnd = pointInCutsMargin(xEnd, cutsEnd);
          if (mEnd < 0) continue;

          for (const bend of [0.24, 0.18, 0.12, 0.06, 0]) {
            const bend4 = 4 * bend * dx;
            const tM = midIdx / 80;
            const xAtMid = x0 + dx * tM + bend4 * tM * (1 - tM);
            if (xAtMid < obsMaxX) continue;

            const mMid = pointInCutsMargin(x0 + dx * 0.5 + bend4 * 0.25, cutsMid);
            if (mMid < 0) continue;

            tmpMargins[0] = m0;
            tmpMargins[80] = mEnd;
            tmpMargins[40] = mMid;
            let insideAll = true;
            let maxHoriz = Math.max(m0, mEnd, mMid);
            for (let i = 1; i < 80; i++) {
              if (i === 40) continue;
              const t = i / 80;
              const x = x0 + dx * t + bend4 * t * (1 - t);
              const m = pointInCutsMargin(x, sliceCuts[i]);
              if (m < 0) {
                insideAll = false;
                break;
              }
              tmpMargins[i] = m;
              if (m > maxHoriz) maxHoriz = m;
            }
            if (!insideAll) continue;

            const path = new Array(sampleCount);
            const lengths = new Array(sampleCount);
            const horiz = new Float64Array(tmpMargins);
            path[0] = [x0, sliceYs[0]];
            lengths[0] = 0;
            for (let i = 1; i < sampleCount; i++) {
              const t = i / 80;
              const px = x0 + dx * t + bend4 * t * (1 - t);
              const py = sliceYs[i];
              path[i] = [px, py];
              lengths[i] = lengths[i - 1] + Math.hypot(px - path[i - 1][0], py - path[i - 1][1]);
            }
            candidates.push({
              path,
              lengths,
              horiz,
              maxHoriz,
              length: lengths[sampleCount - 1],
              score: south - north + bend * 0.5,
            });
          }
        }
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  cached = { obstacles: obstacles.slice(), candidates, freeBoxes };
  wrapCandidateCache.set(rings, cached);
  return cached;
}

function wrapGlyphLayout(rings, obstacles, text, fontSize, ja, widths, options, scale = 1) {
  if (!obstacles.length || options.side !== 'east') return null;
  const prepared = getWrapCandidates(rings, obstacles);
  if (!prepared) return null;
  const { candidates, freeBoxes } = prepared;
  const chars = Array.from(text);

  const isPathClear = (path) => {
    let pMinX = Infinity;
    let pMaxX = -Infinity;
    let pMinY = Infinity;
    let pMaxY = -Infinity;
    for (const [x, y] of path) {
      if (x < pMinX) pMinX = x;
      if (x > pMaxX) pMaxX = x;
      if (y < pMinY) pMinY = y;
      if (y > pMaxY) pMaxY = y;
    }
    for (const { ring, minX, maxX, minY, maxY } of freeBoxes) {
      if (maxX < pMinX || minX > pMaxX || maxY < pMinY || minY > pMaxY) continue;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const sMinX = a[0] < b[0] ? a[0] : b[0];
        const sMaxX = a[0] > b[0] ? a[0] : b[0];
        const sMinY = a[1] < b[1] ? a[1] : b[1];
        const sMaxY = a[1] > b[1] ? a[1] : b[1];
        if (maxX < sMinX || minX > sMaxX || maxY < sMinY || minY > sMaxY) continue;
        for (let j = 1; j < ring.length; j++) {
          const c = ring[j - 1];
          const d = ring[j];
          if (
            (c[0] < sMinX && d[0] < sMinX) ||
            (c[0] > sMaxX && d[0] > sMaxX) ||
            (c[1] < sMinY && d[1] < sMinY) ||
            (c[1] > sMaxY && d[1] > sMaxY)
          ) {
            continue;
          }
          if (segmentsCross(a, b, c, d)) return false;
        }
      }
    }
    return true;
  };

  const minWorldSize = 2 / scale;
  for (let size = fontSize / scale; size >= minWorldSize; size *= 0.85) {
    const advances = chars.map((ch, i) => (widths?.[i] || (/[^\x00-\xff]/.test(ch) ? 1 : 0.7)) * size);
    const maxAdv = Math.max(...advances);
    const reqMargin = size * options.margin;
    const minStepReq = Math.max(size * (ja ? 1.12 : 1.05), maxAdv * 1.12);
    const viable = candidates.filter((c) => c.maxHoriz >= reqMargin && c.length > minStepReq * (chars.length - 1) + maxAdv);
    if (!viable.length) continue;

    for (let spread = ja ? 0.32 : 0.9; spread >= 0.12; spread -= 0.04) {
      for (const candidate of viable) {
        const { path, lengths, horiz, length } = candidate;
        const step = Math.max(size * (ja ? 1.12 : 1.05), (length * spread) / Math.max(1, chars.length - 1));
        if (step < maxAdv * 1.12) continue;

        const startOffset = (length - step * (chars.length - 1)) / 2;
        if (
          startOffset <= advances[0] / 2 ||
          startOffset + step * (chars.length - 1) + advances[chars.length - 1] / 2 >= length
        ) {
          continue;
        }

        const glyphs = new Array(chars.length);
        let horizOk = true;
        for (let j = 0; j < chars.length; j++) {
          const offset = startOffset + j * step;
          let i = 1;
          while (i < lengths.length - 1 && lengths[i] < offset) i++;
          if (Math.max(horiz[i - 1], horiz[i]) < reqMargin * 0.95) {
            horizOk = false;
            break;
          }
          const a = path[i - 1];
          const b = path[i];
          const t = (offset - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
          const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
          if (Math.abs(angle) > 90 || (j && Math.abs(angle - glyphs[j - 1].angle) > options.maxGlyphTurn)) {
            horizOk = false;
            break;
          }
          glyphs[j] = {
            char: chars[j],
            offset,
            point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
            angle,
          };
        }
        if (!horizOk) continue;

        let minA = Infinity;
        let maxA = -Infinity;
        const firstPt = glyphs[0].point;
        const lastPt = glyphs[chars.length - 1].point;
        const chord = (Math.atan2(lastPt[1] - firstPt[1], lastPt[0] - firstPt[0]) * 180) / Math.PI;
        let angleOk = true;
        for (let j = 0; j < glyphs.length; j++) {
          const a = glyphs[j].angle;
          if (Math.abs(a - chord) > 15 + 1e-7) {
            angleOk = false;
            break;
          }
          if (a < minA) minA = a;
          if (a > maxA) maxA = a;
        }
        if (!angleOk || maxA - minA > options.maxTurn) continue;

        let validGlyphs = true;
        for (let j = 0; j < glyphs.length; j++) {
          const g = glyphs[j];
          if (
            g.offset <= advances[j] / 2 ||
            g.offset + advances[j] / 2 >= length ||
            !insideRingsBoxed(g.point[0], g.point[1], freeBoxes, reqMargin)
          ) {
            validGlyphs = false;
            break;
          }
        }
        if (!validGlyphs) continue;

        candidate.clear ??= isPathClear(path);
        if (!candidate.clear) continue;

        return {
          glyphs:
            scale === 1
              ? glyphs
              : glyphs.map((g) => ({
                  ...g,
                  offset: g.offset * scale,
                  point: [g.point[0] * scale, g.point[1] * scale],
                })),
          fontSize: size * scale,
          path: path.map((p, i) => `${i ? 'L' : 'M'}${p[0] * scale},${p[1] * scale}`).join(''),
        };
      }
    }
  }

  return null;
}

/**
 * Lay out individual glyphs along a gentle arc inside a polygon,
 * contracting tracking before shrinking font size.
 */
export function ghostGlyphLayout(
  points,
  rings,
  text,
  fontSize = 70,
  ja = false,
  widths = null,
  { minSpanRatio = 0, wrapAround, wrapRings, obstacles = [], preset, scale = 1 } = {}
) {
  if (wrapAround) {
    const wrapped = wrapGlyphLayout(wrapRings || rings, obstacles, text, fontSize, ja, widths, wrapAround, scale);
    if (wrapped) return wrapped;
  }
  if (points.length < 2) return { glyphs: [], fontSize, path: '' };

  const ordered = points[0][0] > points.at(-1)[0] ? [...points].reverse() : points;
  const chars = Array.from(text);
  const degrees = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

  const axisAngle = minSpanRatio ? ringPrincipalAxis(rings[0]).angle : 0;
  const axisVec = [Math.cos(axisAngle), Math.sin(axisAngle)];
  const projected = rings[0].map((p) => p[0] * axisVec[0] + p[1] * axisVec[1]);
  const minSpan = minSpanRatio * (Math.max(...projected) - Math.min(...projected));

  const candidates = [];
  for (const span of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
    for (const flatten of [1, 0.75, 0.5, 0.25, 0]) {
      const trim = Math.floor(((1 - span) * (ordered.length - 1)) / 2);
      const source = ordered.slice(trim, ordered.length - trim);
      const first = source[0];
      const last = source.at(-1);
      const path = source.map((p, i) => {
        const frac = i / (source.length - 1);
        const cx = first[0] + (last[0] - first[0]) * frac;
        const cy = first[1] + (last[1] - first[1]) * frac;
        return [cx + (p[0] - cx) * flatten, cy + (p[1] - cy) * flatten];
      });

      const lengths = [0];
      for (let i = 1; i < path.length; i++) {
        lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
      }
      const at = (offset) => {
        let i = 1;
        while (i < lengths.length - 1 && lengths[i] < offset) i++;
        const t = (offset - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
        const a = path[i - 1];
        const b = path[i];
        return {
          point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
          angle: degrees(a, b),
        };
      };
      candidates.push({ path, length: lengths.at(-1), at });
    }
  }

  for (let size = fontSize; size >= 2; size *= 0.85) {
    const advances = chars.map((ch, i) => (widths?.[i] || (/[^\x00-\xff]/.test(ch) ? 1 : 0.7)) * size);
    const maxAdv = Math.max(...advances);
    const spreadStep = preset && !preset.spread ? 1 : 0.04;

    for (let spread = 0.96; spread >= 0.12; spread -= spreadStep) {
      for (const candidate of candidates) {
        const { length, at, path } = candidate;
        const tracking = preset?.letterSpacing ?? (ja ? 0.7 : 0.35);
        const natural = maxAdv + size * tracking;
        const step =
          preset && !preset.spread ? natural : Math.max(natural, (length * spread) / Math.max(1, chars.length - 1));
        if (step < maxAdv * (preset && !preset.spread ? 1.02 : 1.12)) continue;

        const startOffset = (length - step * (chars.length - 1)) / 2;
        const glyphs = chars.map((char, i) => ({
          char,
          offset: startOffset + i * step,
          ...at(startOffset + i * step),
        }));

        const spanDelta =
          (glyphs.at(-1).point[0] - glyphs[0].point[0]) * axisVec[0] +
          (glyphs.at(-1).point[1] - glyphs[0].point[1]) * axisVec[1];
        if (Math.abs(spanDelta) < minSpan) continue;

        const chord = degrees(glyphs[0].point, glyphs.at(-1).point);
        const validAngles = glyphs.every(
          (g, i) =>
            Math.abs(g.angle) <= 90 &&
            Math.abs(g.angle - chord) <= 15 + 1e-7 &&
            (!i || Math.abs(g.angle - glyphs[i - 1].angle) <= 8 + 1e-7)
        );
        if (!validAngles) continue;

        const validClearance = glyphs.every(
          (g, i) =>
            g.offset > advances[i] / 2 &&
            g.offset + advances[i] / 2 < length &&
            insideRings(g.point, rings, size * 0.28)
        );
        if (!validClearance) continue;

        candidate.inside ??= path.every((p) => insideRings(p, rings));
        if (candidate.inside) {
          return {
            glyphs,
            fontSize: size,
            path: path.map((p, i) => `${i ? 'L' : 'M'}${p.join(',')}`).join(''),
          };
        }
      }
    }
  }

  return { glyphs: [], fontSize: 0, path: '' };
}
