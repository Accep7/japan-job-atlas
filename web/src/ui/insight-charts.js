// Area-panel charts: one chart form per shape of data, each optionally compared with the
// postings of all of Japan (the current filters applied, every area).
//   - stacked bar: a few options adding up to 100% (hiring conditions), colored by how
//     favorable each option is;
//   - language scale: vertical stacked bars beside a legend, highest level on top; JLPT
//     and TOEIC count only postings that state a level;
//   - columns: graded scales (experience, seniority), low to high;
//   - bars: everything else, top N with the rest folded into "Other".

import { fold, MISSING } from '../data/analytics.js';
import { el } from './dom.js';

// Better conditions get friendlier colors.
const CONDITION = {
  good: { fill: '#00b894', ink: '#04342c' },
  mid: { fill: '#257de0', ink: '#ffffff' },
  bad: { fill: '#f47230', ink: '#ffffff' },
};
const NOT_STATED = { fill: '#b4b2a9', ink: '#2c2c2a' };

export const HIRE_STACKS = [
  ['company_origin', [['Foreign-affiliated', 'good'], ['Japanese', 'bad']]],
  ['employment_type_jp', [['正社員', 'good'], ['契約社員', 'mid'], ['派遣社員', 'bad']]],
  ['work_model', [['In-house', 'good'], ['Client projects', 'mid'], ['Dispatch', 'bad']]],
  ['work_style', [['Remote', 'good'], ['Hybrid', 'mid'], ['On-site', 'bad']]],
];

// Lower proficiency is warm, higher is a strong red. Levels run from lowest to highest.
const HEAT = ['#fde7a6', '#f9c74f', '#f4a12a', '#f47230', '#e5484d', '#b8154a'];
const HEAT_INK = ['#633806', '#633806', '#412402', '#ffffff', '#ffffff', '#ffffff'];
const HEAT_PICK = { 3: [2, 4, 5], 4: [1, 3, 4, 5], 5: [1, 2, 3, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const LEVELS = ['None required', 'Basic', 'Conversational', 'Business', 'Fluent', 'Native'];

export const LANGUAGE_SCALES = [
  ['jp_level', LEVELS, false],
  ['jlpt_required', ['N5', 'N4', 'N3', 'N2', 'N1'], true],
  ['en_level', LEVELS, false],
  ['toeic_required', ['<470', '470-725', '730-855', '860+'], true],
];

export const COLUMN_SCALES = [
  ['years_bucket', ['<1', '1-2', '3-4', '5+']],
  ['seniority_clean', ['Junior', 'Mid', 'Senior', 'Manager+']],
];

export const SPECIAL_CHART_KEYS = new Set([
  ...HIRE_STACKS.map(([key]) => key),
  ...LANGUAGE_SCALES.map(([key]) => key),
  ...COLUMN_SCALES.map(([key]) => key),
]);

const TOP_N = 6;

/** Counts per value (case-insensitive) and the number of postings with no value. */
function countValues(rows, key) {
  const counts = new Map();
  let missing = 0;
  for (const p of rows) {
    const raw = p[key];
    const values = (Array.isArray(raw) ? raw : [raw]).filter((v) => v != null && String(v).trim() !== '');
    if (!values.length) missing += 1;
    for (const v of values) {
      const id = fold(v);
      const entry = counts.get(id) || { value: v, n: 0 };
      entry.n += 1;
      counts.set(id, entry);
    }
  }
  return { get: (value) => counts.get(fold(value))?.n || 0, entries: [...counts.values()], missing, total: rows.length };
}

const pct = (n, base) => (base ? Math.round((n / base) * 100) : 0);

export function hasValues(postings, key) {
  return postings.some((p) => {
    const v = p[key];
    return Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== '';
  });
}

/**
 * ctx: { rows, base (all-of-Japan rows), compare, t, translateCat }
 */

// ---------- stacked bar ----------
function stackRow(counts, pairs, label, faded, translateCat) {
  const total = counts.total;
  const listed = pairs.reduce((s, [value]) => s + counts.get(value), 0);
  const segments = [...pairs.map(([value, tone]) => [value, CONDITION[tone], counts.get(value)]), [MISSING, NOT_STATED, total - listed]];
  const bar = el('div', { class: 'ins-stack' });
  for (const [value, color, n] of segments) {
    if (!n) continue;
    const share = n / total;
    bar.append(
      el('div', {
        class: 'ins-seg',
        title: `${translateCat(value)}: ${n} (${pct(n, total)}%)`,
        style: `width:${share * 100}%;background:${color.fill};color:${color.ink}`,
        text: share >= 0.08 ? `${pct(n, total)}%` : '',
      })
    );
  }
  return el('div', { class: `ins-stack-row${faded ? ' is-japan' : ''}` }, [el('span', { class: 'ins-row-label', text: label, title: label }), bar]);
}

export function stackedChart(key, pairs, ctx) {
  const { t, translateCat, compare } = ctx;
  const area = countValues(ctx.rows, key);
  const block = el('div', { class: 'ins-block' }, [el('div', { class: 'ins-title', text: t(key) })]);
  block.append(stackRow(area, pairs, t('insArea'), false, translateCat));
  if (compare) block.append(stackRow(countValues(ctx.base, key), pairs, t('insJapan'), true, translateCat));
  block.append(
    el(
      'div',
      { class: 'ins-legend' },
      [...pairs.map(([value, tone]) => [value, CONDITION[tone]]), [MISSING, NOT_STATED]].map(([value, color]) =>
        el('span', {}, [el('i', { class: 'ins-swatch', style: `background:${color.fill}` }), translateCat(value)])
      )
    )
  );
  return block;
}

// ---------- language scale ----------
function vStack(counts, order, colorOf, base, label, faded, translateCat) {
  const box = el('div', { class: 'ins-vstack' });
  if (!base) {
    box.classList.add('is-empty');
    box.textContent = '—';
  }
  for (const value of order) {
    const n = value === MISSING ? counts.missing : counts.get(value);
    if (!n || !base) continue;
    const color = colorOf(value);
    box.append(
      el('div', {
        class: 'ins-vseg',
        title: `${translateCat(value)}: ${n} (${pct(n, base)}%)`,
        style: `height:${(n / base) * 100}%;background:${color.fill};color:${color.ink}`,
        text: n / base >= 0.09 ? `${pct(n, base)}%` : '',
      })
    );
  }
  return el('div', { class: `ins-vwrap${faded ? ' is-japan' : ''}` }, [box, el('span', { class: 'ins-vcap', text: label })]);
}

export function languageChart(key, levels, knownOnly, ctx) {
  const { t, translateCat, compare } = ctx;
  const pick = HEAT_PICK[levels.length];
  const colorOf = (value) => {
    const i = levels.indexOf(value);
    return i < 0 ? NOT_STATED : { fill: HEAT[pick[i]], ink: HEAT_INK[pick[i]] };
  };
  const area = countValues(ctx.rows, key);
  const japan = compare ? countValues(ctx.base, key) : null;
  const known = (c) => levels.reduce((s, v) => s + c.get(v), 0);
  const areaBase = knownOnly ? known(area) : area.total;
  const japanBase = japan ? (knownOnly ? known(japan) : japan.total) : 0;
  // Highest level on top, "Not stated" at the bottom (left out where only stated levels count).
  // Levels no posting uses, here or in all of Japan, are left out; colors stay tied to the level.
  const used = (v) => area.get(v) + (japan ? japan.get(v) : 0) > 0;
  const order = [...levels].reverse().filter(used).concat(knownOnly ? [] : [MISSING]);

  const head = el('div', { class: 'ins-title' }, [t(key)]);
  if (knownOnly) {
    const notStated = area.total - areaBase;
    let tip = t('insKnownTip', { ns: notStated, n: area.total, p: pct(notStated, area.total), k: areaBase });
    if (japan) tip += ` ${t('insKnownTipJapan', { k: japanBase, n: japan.total })}`;
    head.append(
      el('span', { class: 'ins-known', text: t('insKnown', { k: areaBase, n: area.total }) }),
      el('button', { type: 'button', class: 'ins-tip', 'aria-label': `${t('insHowCalc')}: ${tip}` }, [
        el('span', { 'aria-hidden': 'true', text: 'i' }),
        el('span', { class: 'ins-tipbox', role: 'tooltip', text: tip }),
      ])
    );
  }

  const legend = el(
    'div',
    { class: 'ins-vlegend' },
    order.map((value) => {
      const n = value === MISSING ? area.missing : area.get(value);
      const jn = japan ? (value === MISSING ? japan.missing : japan.get(value)) : 0;
      return el('div', {}, [
        el('i', { class: 'ins-swatch', style: `background:${colorOf(value).fill}` }),
        el('span', { class: 'ins-vname', text: translateCat(value) }),
        el('span', { class: 'ins-num', text: areaBase ? `${pct(n, areaBase)}%` : '—' }),
        el('span', { class: 'ins-japan-num', text: japan && japanBase ? `${pct(jn, japanBase)}%` : '' }),
      ]);
    })
  );
  const bars = el('div', { class: 'ins-vbars' }, [vStack(area, order, colorOf, areaBase, t('insArea'), false, translateCat)]);
  if (japan) bars.append(vStack(japan, order, colorOf, japanBase, t('insJapan'), true, translateCat));
  return el('div', { class: 'ins-block' }, [head, el('div', { class: 'ins-lang' }, [legend, bars])]);
}

// ---------- columns ----------
export function columnChart(key, levels, ctx) {
  const { t, translateCat, compare } = ctx;
  const area = countValues(ctx.rows, key);
  const japan = compare ? countValues(ctx.base, key) : null;
  const cats = [...levels];
  if (area.missing || japan?.missing) cats.push(MISSING);
  const share = (c, v) => pct(v === MISSING ? c.missing : c.get(v), c.total);
  const max = Math.max(1, ...cats.map((v) => Math.max(share(area, v), japan ? share(japan, v) : 0)));
  const H = 84;
  const plot = el('div', { class: 'ins-cols' });
  for (const v of cats) {
    const a = share(area, v);
    const col = el('div', { class: 'ins-col', title: `${translateCat(v)}: ${a}%` });
    // Small non-zero columns keep room for their label inside.
    const barH = a ? Math.max(16, (a / max) * H) : 0;
    col.append(a ? el('div', { class: 'ins-colbar', style: `height:${barH}px`, text: `${a}%` }) : el('span', { class: 'ins-zero', text: '0%' }));
    if (japan) {
      const j = share(japan, v);
      const y = (j / max) * H;
      // The Japan figure sits above its line; where it would cover the column's own label
      // (the top 16px of the column, or the 0% note), it moves up above the column.
      let labelY = y + 3;
      const ownLabelTop = a ? barH : 14;
      const ownLabelBottom = a ? barH - 16 : 0;
      if (labelY < ownLabelTop && labelY + 13 > ownLabelBottom) labelY = ownLabelTop + 2;
      col.append(el('div', { class: 'ins-colmark', style: `bottom:${y}px` }), el('span', { class: 'ins-colmlab', style: `bottom:${labelY}px`, text: `${j}%` }));
    }
    plot.append(col);
  }
  return el('div', { class: 'ins-block' }, [
    el('div', { class: 'ins-title', text: t(key) }),
    plot,
    el('div', { class: 'ins-collabels' }, cats.map((v) => el('span', { text: translateCat(v) }))),
  ]);
}

// ---------- bars ----------
/**
 * Horizontal bars in the order `stats` gives (frequencies(): ordinal scales keep their order,
 * others run largest first). Long lists show the top N and fold the rest into "Other".
 */
export function barChart(key, stats, ctx, { fold: foldRest = true } = {}) {
  const { t, translateCat, compare } = ctx;
  const total = ctx.rows.length;
  const japan = compare ? countValues(ctx.base, key) : null;
  const wrap = el('div', { class: 'ins-bars' });
  if (!stats.length) {
    wrap.append(el('p', { class: 'muted', text: t('none') }));
    return wrap;
  }
  let expanded = false;
  const canFold = foldRest && stats.length > TOP_N + 1;
  const draw = () => {
    wrap.replaceChildren();
    const shown = canFold && !expanded ? stats.slice(0, TOP_N) : stats;
    const restCount = canFold && !expanded ? stats.slice(TOP_N).reduce((s, [, n]) => s + n, 0) : 0;
    const japanShare = (value) => (japan ? pct(value === MISSING ? japan.missing : japan.get(value), japan.total) : 0);
    const max = Math.max(1, ...shown.map(([value, n]) => Math.max(pct(n, total), japanShare(value))), pct(restCount, total)) * 1.2;
    const row = (label, n, value, other) => {
      const track = el('div', { class: 'ins-track' }, [el('div', { class: `ins-fill${other ? ' is-other' : ''}`, style: `width:${(pct(n, total) / max) * 100}%` })]);
      if (japan && !other) {
        const j = japanShare(value);
        track.append(el('div', { class: 'ins-mark', style: `left:${(j / max) * 100}%` }), el('span', { class: 'ins-mlab', style: `left:calc(${(j / max) * 100}% + 5px)`, text: `${j}%` }));
      }
      return el('div', { class: 'ins-bar-row' }, [el('span', { class: 'ins-bar-label', text: label, title: label }), track, el('b', { text: `${n} · ${pct(n, total)}%` })]);
    };
    for (const [value, n] of shown) wrap.append(row(translateCat(value), n, value, false));
    if (restCount) wrap.append(row(t('insOther', { n: stats.length - TOP_N }), restCount, null, true));
    if (canFold) {
      wrap.append(
        el('button', {
          type: 'button',
          class: 'ins-more',
          text: expanded ? t('insShowTop', { n: TOP_N }) : t('insShowAll', { n: stats.length }),
          onclick: () => {
            expanded = !expanded;
            draw();
          },
        })
      );
    }
  };
  draw();
  return wrap;
}
