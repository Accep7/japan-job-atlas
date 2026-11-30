// Offshore pan-border Catmull-Rom curve, continuous wall clamping,
// rubber-band resistance, spring-back, and camera flight animation.

import { insideRings } from './polygon.js';

/**
 * Sample a closed centripetal Catmull-Rom spline in projected coordinates.
 */
export function panBorder(points, project) {
  const projected = Array.from(points, (pt) => Array.from(project(pt)));
  const n = projected.length;
  const polygon = [];
  if (n < 3) return polygon;

  const blend = (a, b, ta, tb, t) => [
    ((tb - t) * a[0] + (t - ta) * b[0]) / (tb - ta),
    ((tb - t) * a[1] + (t - ta) * b[1]) / (tb - ta),
  ];

  for (let i = 0; i < n; i++) {
    const q = [
      projected[(i + n - 1) % n],
      projected[i],
      projected[(i + 1) % n],
      projected[(i + 2) % n],
    ];
    const times = [0];
    for (let j = 1; j < 4; j++) {
      times.push(times[j - 1] + Math.sqrt(Math.hypot(q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1])));
    }
    const [t0, t1, t2, t3] = times;
    const chord = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]);
    const steps = Math.max(4, Math.ceil(chord / 1.5));

    for (let j = 0; j < steps; j++) {
      const t = t1 + ((t2 - t1) * j) / steps;
      const a = blend(q[0], q[1], t0, t1, t);
      const b = blend(q[1], q[2], t1, t2, t);
      const c = blend(q[2], q[3], t2, t3, t);
      polygon.push(blend(blend(a, b, t0, t2, t), blend(b, c, t1, t3, t), t1, t2, t));
    }
  }

  polygon.push(polygon[0]);
  return polygon;
}

export function nearestBorder(point, polygon) {
  let best = null;
  let bestDistSq = Infinity;
  let segment = 0;

  for (let i = 1; i < polygon.length; i++) {
    const a = polygon[i - 1];
    const b = polygon[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const denom = dx * dx + dy * dy;
    const t = denom > 0 ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / denom)) : 0;
    const qx = a[0] + t * dx;
    const qy = a[1] + t * dy;
    const dSq = (point[0] - qx) ** 2 + (point[1] - qy) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = [qx, qy];
      segment = i - 1;
    }
  }

  return best ? Object.assign(best, { segment }) : null;
}

export function sampleBorder(ring, count = 512) {
  const lengths = [0];
  for (let i = 1; i < ring.length; i++) {
    lengths.push(lengths.at(-1) + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
  }
  const total = lengths.at(-1);
  const out = [];
  let j = 1;

  for (let i = 0; i < count; i++) {
    const target = (i * total) / count;
    while (j < lengths.length - 1 && lengths[j] < target) j++;
    const span = lengths[j] - lengths[j - 1] || 1;
    const t = (target - lengths[j - 1]) / span;
    out.push([
      ring[j - 1][0] + t * (ring[j][0] - ring[j - 1][0]),
      ring[j - 1][1] + t * (ring[j][1] - ring[j - 1][1]),
    ]);
  }

  out.push(out[0]);
  return out;
}

export function minimumBorderRadius(ring) {
  let minRadius = Infinity;
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    const a = ring[(i + n - 1) % n];
    const b = ring[i];
    const c = ring[(i + 1) % n];
    const ab = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const bc = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const ac = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const cross = Math.abs((a[0] - b[0]) * (c[1] - b[1]) - (a[1] - b[1]) * (c[0] - b[0]));
    if (cross > 1e-12) {
      minRadius = Math.min(minRadius, (ab * bc * ac) / (2 * cross));
    }
  }
  return minRadius;
}

function clipPolygonToBox(wall, limits) {
  let current = wall.slice(0, -1);
  for (const axis of [0, 1]) {
    for (const side of [0, 1]) {
      const cut = limits[axis][side];
      const isInside = (p) => (side ? p[axis] <= cut : p[axis] >= cut);
      const next = [];
      for (let i = 0; i < current.length; i++) {
        const a = current[(i + current.length - 1) % current.length];
        const b = current[i];
        if (isInside(a) !== isInside(b)) {
          const t = (cut - a[axis]) / (b[axis] - a[axis]);
          next.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        }
        if (isInside(b)) next.push(b);
      }
      current = next;
    }
  }
  if (current.length >= 3) {
    current.push(current[0]);
    return current;
  }
  return wall;
}

/**
 * Constrain camera translations so the unobscured viewport centre stays within
 * the offshore pan border (plus a country-fit guard below 200% zoom).
 */
export function panConstraint(
  polygon,
  viewport,
  neutral = { x: 0, y: 0 },
  visible = () => viewport,
  { continuous = false, countryFit = true } = {}
) {
  const centre = [
    (viewport[0][0] + viewport[1][0]) / 2,
    (viewport[0][1] + viewport[1][1]) / 2,
  ];
  let previous = null;

  const constrain = (transform, _extent, bounds) => {
    const k = transform.k;
    const box = visible();
    const boxCentre = [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2];

    let xy = [transform.x, transform.y];
    let wall = typeof polygon === 'function' ? polygon(k, box) : polygon;

    if (countryFit && k === 1) {
      xy = [neutral.x, neutral.y];
    } else if (countryFit && k < 2) {
      const limits = [0, 1].map((axis) => {
        const base = axis === 0 ? neutral.x : neutral.y;
        const pad = (viewport[1][axis] - viewport[0][axis]) * 0.18;
        const lo = centre[axis] - pad - k * bounds[1][axis] - (centre[axis] - pad - bounds[1][axis] - base) / k;
        const hi = centre[axis] + pad - k * bounds[0][axis] - (centre[axis] + pad - bounds[0][axis] - base) / k;
        return [(boxCentre[axis] - base - (hi - base) / (2 - k)) / k, (boxCentre[axis] - base - (lo - base) / (2 - k)) / k];
      });
      wall = clipPolygonToBox(wall, limits);
    }

    const point = [(boxCentre[0] - xy[0]) / k, (boxCentre[1] - xy[1]) / k];

    if (!insideRings(point, [wall])) {
      let nearest = nearestBorder(point, wall);

      // During a continuous drag, track the local boundary arc to prevent medial-axis jumps.
      if (continuous && previous && previous.wall === wall && previous.k === k) {
        const step = Math.hypot(transform.x - previous.raw.x, transform.y - previous.raw.y) / k;
        if (step * k <= 32) {
          let bestDistSq = Infinity;
          for (const direction of [-1, 1]) {
            let idx = previous.segment;
            let remaining = step;
            let from = previous.point;

            for (let count = 0; count < wall.length && remaining >= 0; count++) {
              const end = direction > 0 ? wall[idx + 1] : wall[idx];
              const segLen = Math.hypot(end[0] - from[0], end[1] - from[1]);
              const ratio = Math.min(1, remaining / (segLen || 1));
              const to = [from[0] + (end[0] - from[0]) * ratio, from[1] + (end[1] - from[1]) * ratio];
              const dx = to[0] - from[0];
              const dy = to[1] - from[1];
              const denom = dx * dx + dy * dy;
              const t = denom > 0 ? Math.max(0, Math.min(1, ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy) / denom)) : 0;
              const q = [from[0] + t * dx, from[1] + t * dy];
              const dSq = (point[0] - q[0]) ** 2 + (point[1] - q[1]) ** 2;
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                nearest = q;
              }
              remaining -= segLen;
              if (ratio < 1) break;
              from = end;
              idx = (idx + direction + wall.length - 1) % (wall.length - 1);
            }
          }
        }
      }

      xy = [boxCentre[0] - k * nearest[0], boxCentre[1] - k * nearest[1]];

      if (continuous) {
        const matched = nearestBorder(nearest, wall);
        previous = {
          raw: transform,
          wall,
          k,
          point: nearest,
          segment: matched?.segment ?? 0,
        };
      }
    } else {
      previous = null;
    }

    return transform.translate((xy[0] - transform.x) / k, (xy[1] - transform.y) / k);
  };

  constrain.reset = () => {
    previous = null;
  };
  return constrain;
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
