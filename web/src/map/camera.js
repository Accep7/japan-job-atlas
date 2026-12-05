// Camera limits and motion: a rectangle pan limit plus a reach-from-land limit, glide back
// to land when only sea is in view, rubber-band resistance, spring-back and camera flights.

import { insideRings } from '../geo/polygon.js';

/**
 * The pan limit: the mainland's projected bounds, grown on each side by `margin`
 * (a share of the mainland's width and height).
 */
export function panRect(bounds, margin = 0) {
  const mx = (bounds[1][0] - bounds[0][0]) * margin;
  const my = (bounds[1][1] - bounds[0][1]) * margin;
  return [
    [bounds[0][0] - mx, bounds[0][1] - my],
    [bounds[1][0] + mx, bounds[1][1] + my],
  ];
}

/**
 * Constrain camera translations so the centre of the unobscured viewport stays
 * inside `rect` (map coordinates). With `countryFit`, 100% pins the country fit
 * and zooms below 200% ease out of that pin.
 *
 * With `land` (a landIndex) and `reach`, the centre must also stay within `reach`
 * (share of the visible box's shorter side) of land, so the limit follows Japan's
 * diagonal shape instead of the rectangle's empty sea corners: farther out, it is
 * pulled straight back toward the nearest coast. Islands drawn smaller than `minLand`
 * (same share) do not count, as for the glide.
 */
export function panLimit(
  rect,
  viewport,
  neutral = { x: 0, y: 0 },
  visible = () => viewport,
  { countryFit = true, land = null, reach = 0, minLand = 0 } = {}
) {
  const centre = [(viewport[0][0] + viewport[1][0]) / 2, (viewport[0][1] + viewport[1][1]) / 2];

  return (transform, _extent, bounds) => {
    const k = transform.k;
    const box = visible();
    const boxCentre = [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2];
    let xy = [transform.x, transform.y];
    let limits = [0, 1].map((axis) => [rect[0][axis], rect[1][axis]]);

    if (countryFit && k === 1) {
      xy = [neutral.x, neutral.y];
    } else if (countryFit && k < 2) {
      limits = limits.map(([lo, hi], axis) => {
        const base = axis === 0 ? neutral.x : neutral.y;
        const pad = (viewport[1][axis] - viewport[0][axis]) * 0.18;
        const low = centre[axis] - pad - k * bounds[1][axis] - (centre[axis] - pad - bounds[1][axis] - base) / k;
        const high = centre[axis] + pad - k * bounds[0][axis] - (centre[axis] + pad - bounds[0][axis] - base) / k;
        const fit = [
          (boxCentre[axis] - base - (high - base) / (2 - k)) / k,
          (boxCentre[axis] - base - (low - base) / (2 - k)) / k,
        ];
        const a = Math.max(lo, fit[0]);
        const b = Math.min(hi, fit[1]);
        return a <= b ? [a, b] : fit;
      });
    }

    let point = [0, 1].map((axis) => {
      const v = (boxCentre[axis] - xy[axis]) / k;
      return Math.min(limits[axis][1], Math.max(limits[axis][0], v));
    });
    if (land?.length && reach > 0 && k > 1) {
      const side = Math.min(box[1][0] - box[0][0], box[1][1] - box[0][1]);
      point = withinReach(land, point, (side * reach) / k, (side * minLand) / k);
    }
    xy = [boxCentre[0] - k * point[0], boxCentre[1] - k * point[1]];
    return transform.translate((xy[0] - transform.x) / k, (xy[1] - transform.y) / k);
  };
}

/**
 * `point` if some land lies within `radius` of it (a square box, map units), else the point
 * `radius` away from the nearest coast, on the line toward it.
 */
export function withinReach(index, point, radius, minSize = 0) {
  const box = [
    [point[0] - radius, point[1] - radius],
    [point[0] + radius, point[1] + radius],
  ];
  if (landInView(index, box, minSize)) return point;
  const coast = nearestLand(index, point, minSize) || nearestLand(index, point);
  if (!coast) return point;
  const dx = point[0] - coast[0];
  const dy = point[1] - coast[1];
  const dist = Math.hypot(dx, dy);
  if (dist <= radius) return point;
  return [coast[0] + (dx * radius) / dist, coast[1] + (dy * radius) / dist];
}

/**
 * Index land outlines (closed rings of projected points) for the glide-back checks.
 */
export function landIndex(rings) {
  return rings
    .filter((ring) => ring.length >= 3)
    .map((ring) => {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const [x, y] of ring) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      return { ring, box: [[x0, y0], [x1, y1]], size: Math.max(x1 - x0, y1 - y0) };
    });
}

// Liang–Barsky: does segment a–b cross the rectangle?
function segmentHitsRect(a, b, rect) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const checks = [
    [-dx, a[0] - rect[0][0]],
    [dx, rect[1][0] - a[0]],
    [-dy, a[1] - rect[0][1]],
    [dy, rect[1][1] - a[1]],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return true;
}

/**
 * Is any land inside `rect` (map coordinates)? Outlines smaller than `minSize`
 * (map units, longest side) do not count.
 */
export function landInView(index, rect, minSize = 0) {
  const centre = [(rect[0][0] + rect[1][0]) / 2, (rect[0][1] + rect[1][1]) / 2];
  for (const { ring, box, size } of index) {
    if (size < minSize) continue;
    if (box[1][0] < rect[0][0] || box[0][0] > rect[1][0] || box[1][1] < rect[0][1] || box[0][1] > rect[1][1]) continue;
    for (let i = 1; i < ring.length; i++) {
      if (segmentHitsRect(ring[i - 1], ring[i], rect)) return true;
    }
    // The view sits inside this land, away from its coast.
    if (insideRings(centre, [ring])) return true;
  }
  return false;
}

/**
 * The land point nearest to `point` (map coordinates), on outlines at least `minSize` long.
 */
export function nearestLand(index, point, minSize = 0) {
  let best = null;
  let bestSq = Infinity;
  for (const { ring, box, size } of index) {
    if (size < minSize) continue;
    const ox = Math.max(box[0][0] - point[0], 0, point[0] - box[1][0]);
    const oy = Math.max(box[0][1] - point[1], 0, point[1] - box[1][1]);
    if (ox * ox + oy * oy >= bestSq) continue;
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1];
      const b = ring[i];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = dx * dx + dy * dy;
      const t = len > 0 ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / len)) : 0;
      const q = [a[0] + t * dx, a[1] + t * dy];
      const dSq = (point[0] - q[0]) ** 2 + (point[1] - q[1]) ** 2;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = q;
      }
    }
  }
  return best;
}

/**
 * When the visible screen box shows only sea, the camera that brings the nearest
 * coast `inset` (share of the box's shorter side) inside the box edge; else null.
 * Islands drawn smaller than `minLand` (share of the box's shorter side) count as
 * sea, so specks such as the Izu chain do not hold the camera far out at low zoom,
 * while zooming in on them still works.
 */
export function glideToLand(index, transform, box, { inset = 0.2, minLand = 0 } = {}) {
  const k = transform.k;
  const world = [
    [(box[0][0] - transform.x) / k, (box[0][1] - transform.y) / k],
    [(box[1][0] - transform.x) / k, (box[1][1] - transform.y) / k],
  ];
  const side = Math.min(box[1][0] - box[0][0], box[1][1] - box[0][1]);
  const minSize = (side * minLand) / k;
  if (!index.length || landInView(index, world, minSize)) return null;

  const centre = [(world[0][0] + world[1][0]) / 2, (world[0][1] + world[1][1]) / 2];
  const land = nearestLand(index, centre, minSize) || nearestLand(index, centre);
  if (!land) return null;

  const pad = side * inset;
  const screen = [transform.x + k * land[0], transform.y + k * land[1]];
  const target = [
    Math.min(box[1][0] - pad, Math.max(box[0][0] + pad, screen[0])),
    Math.min(box[1][1] - pad, Math.max(box[0][1] + pad, screen[1])),
  ];
  return transform.translate((target[0] - screen[0]) / k, (target[1] - screen[1]) / k);
}

/**
 * Diminishing radial rubber-band resistance (starts at 35%, asymptotes to 12% of viewport).
 */
export function rubberBand(transform, hard, viewport) {
  const dx = transform.x - hard.x;
  const dy = transform.y - hard.y;
  const dist = Math.hypot(dx, dy);
  const minSide = Math.min(viewport[1][0] - viewport[0][0], viewport[1][1] - viewport[0][1]);
  const cap = 0.12 * minSide;
  const factor = dist > 0 ? 0.35 / (1 + (0.35 * dist) / Math.max(1, cap)) : 0;
  return hard.translate((dx * factor) / hard.k, (dy * factor) / hard.k);
}

function defaultFrameScheduler() {
  if (typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function') {
    return {
      schedule: (fn) => requestAnimationFrame(fn),
      cancel: (id) => cancelAnimationFrame(id),
    };
  }
  return {
    schedule: (fn) => setTimeout(fn, 16),
    cancel: (id) => clearTimeout(id),
  };
}

export function springBack(
  from,
  to,
  apply,
  { duration = 250, now = Date.now, schedule, cancel, onEnd = () => {} } = {}
) {
  const clock = schedule && cancel ? { schedule, cancel } : defaultFrameScheduler();
  const start = now();
  let handle = null;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    const t = Math.min(1, (now() - start) / duration);
    const ease = 1 - (1 - t) ** 3;
    const next = t === 1 ? to : from.translate(((to.x - from.x) * ease) / from.k, ((to.y - from.y) * ease) / from.k);
    apply(next);
    if (t < 1) handle = clock.schedule(tick);
    else onEnd();
  };

  handle = clock.schedule(tick);
  return () => {
    stopped = true;
    clock.cancel(handle);
  };
}

export function animateCamera(
  from,
  to,
  apply,
  { centre = [0, 0], duration, now = Date.now, schedule, cancel, onEnd = () => {} } = {}
) {
  const clock = schedule && cancel ? { schedule, cancel } : defaultFrameScheduler();
  const start = now();
  const c0 = [(centre[0] - from.x) / from.k, (centre[1] - from.y) / from.k];
  const c1 = [(centre[0] - to.x) / to.k, (centre[1] - to.y) / to.k];

  const travelMs =
    duration ??
    Math.max(
      350,
      Math.min(
        900,
        350 +
          180 * Math.abs(Math.log(to.k / from.k)) +
          Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) * Math.min(from.k, to.k) * 0.25
      )
    );

  let handle = null;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    const t = Math.min(1, (now() - start) / travelMs);
    const u = t * t * (3 - 2 * t);
    const k = Math.exp(Math.log(from.k) * (1 - u) + Math.log(to.k) * u);
    const next =
      t === 1
        ? to
        : {
            k,
            x: centre[0] - k * (c0[0] + (c1[0] - c0[0]) * u),
            y: centre[1] - k * (c0[1] + (c1[1] - c0[1]) * u),
          };
    apply(next);
    if (t < 1) handle = clock.schedule(tick);
    else onEnd();
  };

  handle = clock.schedule(tick);
  return () => {
    stopped = true;
    clock.cancel(handle);
  };
}
