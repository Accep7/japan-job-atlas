// Screen-space viewport layout, semantic zoom thresholds, and collision-free label placement.

import { SPLIT_FLOOR_ZOOM } from '../config.js';

export function unionBounds(boundsList) {
  const valid = boundsList.filter((b) => b?.flat().every(Number.isFinite));
  if (!valid.length) return null;
  return [
    [Math.min(...valid.map((b) => b[0][0])), Math.min(...valid.map((b) => b[0][1]))],
    [Math.max(...valid.map((b) => b[1][0])), Math.max(...valid.map((b) => b[1][1]))],
  ];
}

export function dataBounds(items, counts) {
  return unionBounds(items.filter((i) => !i.inset && (counts[i.name] || 0) > 0).map((i) => i.bounds));
}

export function fitData(bounds, viewport, { padding = 28, minZoom = 1, maxZoom = 4 } = {}) {
  if (!bounds) return { k: 1, x: 0, y: 0 };
  const [[l, t], [r, b]] = viewport;
  const w = Math.max(1, r - l);
  const h = Math.max(1, b - t);
  const [[x0, y0], [x1, y1]] = bounds;
  const k = Math.max(
    minZoom,
    Math.min(maxZoom, (w - 2 * padding) / Math.max(x1 - x0, 1), (h - 2 * padding) / Math.max(y1 - y0, 1))
  );
  return {
    k,
    x: (l + r) / 2 - (k * (x0 + x1)) / 2,
    y: (t + b) / 2 - (k * (y0 + y1)) / 2,
  };
}

/**
 * Largest unobscured rectangle inside viewport given rectangular UI overlays.
 */
export function visibleBox(viewport, obstacles = []) {
  const [[l, t], [r, b]] = viewport;
  const boxes = obstacles
    .filter((o) => o.w > 0 && o.h > 0 && o.x < r && o.y < b && o.x + o.w > l && o.y + o.h > t)
    .map((o) => ({
      x: Math.max(l, o.x),
      y: Math.max(t, o.y),
      r: Math.min(r, o.x + o.w),
      b: Math.min(b, o.y + o.h),
    }));

  const xs = [...new Set([l, r, ...boxes.flatMap((o) => [o.x, o.r])])].sort((a, b2) => a - b2);
  let best = viewport;
  let bestArea = 0;

  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      const blocked = boxes
        .filter((o) => o.x < xs[j] && o.r > xs[i])
        .sort((a, b2) => a.y - b2.y);
      let y = t;
      for (const o of [...blocked, { y: b, b }]) {
        const area = (xs[j] - xs[i]) * (o.y - y);
        if (area > bestArea) {
          bestArea = area;
          best = [
            [xs[i], y],
            [xs[j], o.y],
          ];
        }
        y = Math.max(y, o.b);
      }
    }
  }

  return best;
}

export function countryLayout(
  width,
  height,
  { mobile = false, top = 215, overlays = [], leftPanel = 0, rightPanel = 0 } = {}
) {
  const inset = { x: 12, y: height - 104, w: mobile ? 94 : 130, h: 92 };
  const right = width - (mobile ? 68 : 60) - rightPanel;
  const shelfTop = Math.min(inset.y, ...overlays.filter((b) => b.w > 0 && b.h > 0).map((b) => b.y));
  return {
    inset,
    viewport: [
      [16 + leftPanel, top],
      [Math.max(17 + leftPanel, right), Math.max(top + 1, shelfTop - 12)],
    ],
  };
}

export function areaTarget(item, point, bounds) {
  const minDim = Math.min(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]);
  return {
    name: item.name,
    city: item.city || null,
    point,
    bounds,
    radius: minDim < 44 ? 22 : 0,
  };
}

export function cityStageZoom(span) {
  return Math.max(SPLIT_FLOOR_ZOOM, 65 / span);
}

export function semanticOpacity(k, span) {
  if (k < SPLIT_FLOOR_ZOOM) return { borders: 0, labels: 0 };
  const size = k * span;
  return {
    borders: Math.max(0, Math.min(1, (size - 65) / 35)),
    labels: Math.max(0, Math.min(1, (size - 115) / 40)),
  };
}

function smoothstep(lo, hi, value) {
  const t = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

export function areaNameVisibility(bounds, viewport, k) {
  const extent = Math.max(
    ((bounds[1][0] - bounds[0][0]) * k) / Math.max(1, viewport[1][0] - viewport[0][0]),
    ((bounds[1][1] - bounds[0][1]) * k) / Math.max(1, viewport[1][1] - viewport[0][1])
  );
  return {
    extent,
    handover: smoothstep(0.5, 0.7, extent) * smoothstep(1.15, 1.5, k),
    retirement: 1 - smoothstep(2.5, 3.5, extent),
  };
}

export function areaNameOpacity(bounds, viewport, k) {
  const { handover, retirement } = areaNameVisibility(bounds, viewport, k);
  return handover * retirement;
}

/**
 * Priority-ordered, collision-free label placement with bounded backtracking
 * in dense ward clusters.
 */
export function placeLabels(candidates, viewport, obstacles = []) {
  const [[l, t], [r, b]] = viewport;
  const placed = [];
  const overlaps = (a, o) => a.x < o.x + o.w && a.x + a.w > o.x && a.y < o.y + o.h && a.y + a.h > o.y;

  function* positions(c) {
    const text = c.textBounds || { x: -c.width / 2, y: -8, w: c.width, h: 16 };
    const pad = 3;

    // Occluded anchors hide rather than migrating into a neighbouring area.
    if (obstacles.some((o) => c.point[0] >= o.x && c.point[0] <= o.x + o.w && c.point[1] >= o.y && c.point[1] <= o.y + o.h)) {
      return;
    }

    const offsets = [[0, 0]];
    // A label already on screen tries its own point, then its current spot, so it does not jump when the zoom settles.
    if (c.preferOffset && (c.preferOffset[0] || c.preferOffset[1])) offsets.push(c.preferOffset);
    if (c.reposition) {
      for (const row of [-1, 0, 1]) {
        for (const col of [-1, 0, 1]) {
          if (row || col) offsets.push([col * (text.w / 5 + 4), row * (text.h / 2 + 3)]);
        }
      }
      for (const step of [1, 2, 3]) {
        const dx = step * (text.w / 2 + 8);
        const dy = step * (text.h + 6);
        offsets.push([0, -dy], [0, dy], [-dx, 0], [dx, 0], [-dx, -dy], [dx, -dy], [-dx, dy], [dx, dy]);
      }
      const gaps = [];
      for (let row = -6; row <= 6; row++) {
        for (let col = -3; col <= 3; col++) {
          gaps.push([col * (text.w + 6), row * (text.h + 6)]);
        }
      }
      offsets.push(...gaps.sort((a, b2) => Math.hypot(a[0], a[1]) - Math.hypot(b2[0], b2[1])));
    }

    if (c.alternativePoints) {
      offsets.push(
        ...c.alternativePoints
          .map((p) => [p[0] - c.point[0], p[1] - c.point[1]])
          .sort((a, b2) => Math.hypot(a[0], a[1]) - Math.hypot(b2[0], b2[1]))
      );
    }

    for (const [dx, dy] of offsets) {
      const point = [c.point[0] + dx, c.point[1] + dy];
      const [x, y] = point;
      const box = { x: x + text.x - pad, y: y + text.y - pad, w: text.w + pad * 2, h: text.h + pad * 2 };

      if (!Number.isFinite(x) || !Number.isFinite(y) || box.x < l || box.x + box.w > r || box.y < t || box.y + box.h > b) {
        continue;
      }
      if (obstacles.some((o) => overlaps(box, o))) continue;
      if (c.keepInside && (dx || dy) && !c.containsPoint?.(point)) continue;

      if (c.boxInside && (dx || dy) && c.containsPoint) {
        const corners = [
          [box.x + 2, box.y + 2],
          [box.x + box.w - 2, box.y + 2],
          [box.x + 2, box.y + box.h - 2],
          [box.x + box.w - 2, box.y + box.h - 2],
        ];
        if (!corners.every((pt) => c.containsPoint(pt))) continue;
      }

      const hitWidth = Math.max(44, text.w + 12);
      const hitBox = { x: x - hitWidth / 2, y: y - 22, w: hitWidth, h: 44 };
      const isOutside = Boolean((dx || dy) && (!c.containsPoint || !c.containsPoint(point)));
      const leaderEnd = [
        Math.max(box.x, Math.min(c.point[0], box.x + box.w)),
        Math.max(box.y, Math.min(c.point[1], box.y + box.h)),
      ];
      yield { point, box, hitBox, leader: isOutside ? [c.point, leaderEnd] : null };
    }
  }

  function* lazyChoices(entry) {
    yield* entry.options;
    while (!entry.complete) {
      const next = entry.iterator.next();
      if (next.done) {
        entry.complete = true;
        break;
      }
      entry.options.push(next.value);
      yield next.value;
    }
  }

  const ordered = [...candidates].sort(
    (a, b2) =>
      (b2.priority || 0) - (a.priority || 0) ||
      Number(b2.count > 0) - Number(a.count > 0) ||
      (Number(b2.count) || 0) - (Number(a.count) || 0) ||
      (b2.constraint || 0) - (a.constraint || 0) ||
      a.name.localeCompare(b2.name, 'en')
  );

  for (const c of ordered) {
    const entry = { c, options: [], iterator: positions(c), complete: false, choice: null };
    for (const option of lazyChoices(entry)) {
      if (!placed.some((p) => overlaps(option.box, p.choice.box))) {
        entry.choice = option;
        break;
      }
    }

    if (!entry.choice && c.count > 0) {
      let attempts = 0;
      const snapshot = () => placed.map((p) => p.choice);
      const restore = (saved) => placed.forEach((p, i) => { p.choice = saved[i]; });

      const relocate = (p, depth, locked) => {
        if ((p.c.priority || 0) > (c.priority || 0)) return false;
        for (const alt of lazyChoices(p)) {
          if (++attempts > 5000) return false;
          if (locked.some((q) => overlaps(alt.box, q.choice.box))) continue;
          const conflicts = placed.filter((q) => q !== p && !locked.includes(q) && overlaps(alt.box, q.choice.box));
          if (conflicts.length > 2 || (!depth && conflicts.length)) continue;
          const saved = snapshot();
          p.choice = alt;
          if (conflicts.every((q) => !overlaps(p.choice.box, q.choice.box) || relocate(q, depth - 1, [...locked, p]))) {
            return true;
          }
          restore(saved);
        }
        return false;
      };

      for (const option of lazyChoices(entry)) {
        const conflicts = placed.filter((p) => overlaps(option.box, p.choice.box));
        if (conflicts.length > 3 || conflicts.some((p) => (p.c.priority || 0) > (c.priority || 0))) continue;
        const saved = snapshot();
        entry.choice = option;
        if (conflicts.every((p) => !overlaps(option.box, p.choice.box) || relocate(p, 2, [entry]))) break;
        restore(saved);
        entry.choice = null;
        if (attempts > 5000) break;
      }
    }

    if (entry.choice) placed.push(entry);
  }

  return placed.map((p) => ({ ...p.c, ...p.choice, anchor: p.c.point }));
}
