// Filtering, grouping, ordering, skill thresholds, and statistical summaries.

import { SEPARATE_ISLANDS, locate, locationByCode } from './geography.js';

export const MISSING = 'Not stated';

export const ORDINAL_SCALES = {
  salary_band: ['10+', '8-10', '6-8', '4-6', '<4'],
  years_bucket: ['5+', '3-4', '1-2', '<1'],
  jp_level: ['Native', 'Fluent', 'Business', 'Conversational', 'Basic', 'None required'],
  en_level: ['Native', 'Fluent', 'Business', 'Conversational', 'Basic', 'None required'],
  jlpt_required: ['N1', 'N2', 'N3', 'N4', 'N5'],
  toeic_required: ['860+', '730-855', '470-725', '<470'],
  work_style: ['Remote', 'Hybrid', 'On-site'],
  seniority_clean: ['Manager+', 'Senior', 'Mid', 'Junior'],
  education: ['Doctorate', 'Master', 'Bachelor', 'Associate / vocational', 'High school', 'None required'],
  work_model: ['In-house', 'Client projects', 'Dispatch'],
  transfer_risk: ['No', 'Possible', 'High-risk'],
  relocation_support: ['Yes', 'No'],
};

// Fixed categories whose every option (Not stated included) is always listed, each with a
// one-line legend saying how a posting gets that value. Legend values are interface keys.
export const VALUE_LEGENDS = {
  relocation_support: {
    Yes: 'legendRelocYes',
    No: 'legendRelocNo',
    [MISSING]: 'legendRelocNotStated',
  },
  employment_source: {
    'Direct (company)': 'legendSourceDirect',
    Recruiter: 'legendSourceRecruiter',
    'Dispatch (haken)': 'legendSourceDispatch',
    [MISSING]: 'legendSourceNotStated',
  },
  transfer_risk: {
    No: 'legendTransferNo',
    Possible: 'legendTransferPossible',
    'High-risk': 'legendTransferHigh',
    [MISSING]: 'legendTransferNotStated',
  },
};

export const FILTER_FIELDS = [
  'matched_keywords',
  'role_family',
  'industry',
  'data_domain_clean',
  'years_bucket',
  'jp_level',
  'jlpt_required',
  'en_level',
  'toeic_required',
  'salary_band',
  'employment_type_jp',
  'employment_source',
  'company_origin',
  'work_style',
  'transfer_risk',
  'relocation_support',
  'seniority_clean',
  'work_model',
];

const SOURCE_DISPLAY_NAMES = {
  careercross: 'CareerCross',
  daijob: 'Daijob',
  'daijob-specialists': 'Daijob Specialists',
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  doda: 'doda',
  bizreach: 'BizReach',
  green: 'Green',
  wantedly: 'Wantedly',
  'en-japan': 'en Japan',
  rikunabi: 'Rikunabi',
  mynavi: 'Mynavi',
  'recruit-agent': 'Recruit Agent',
  type: 'type転職',
  'type転職': 'type転職',
  forkwell: 'Forkwell Jobs',
  'forkwell jobs': 'Forkwell Jobs',
  gaijinpot: 'GaijinPot Jobs',
  'gaijinpot jobs': 'GaijinPot Jobs',
  tokyodev: 'TokyoDev',
  'japan dev': 'Japan Dev',
  'japan-dev': 'Japan Dev',
  'yolo work': 'YOLO WORK',
  'yolo japan': 'YOLO WORK',
};

const UNKNOWN_TOKENS = new Set(['', 'undisclosed', 'unknown', 'not stated', 'n/a', 'remote', '非公開', '不明']);

export function fold(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function unknown(value) {
  return value == null || UNKNOWN_TOKENS.has(fold(value));
}

export function safeLink(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function alphabetical(a, b) {
  return fold(a).localeCompare(fold(b), 'en');
}

function normalizeCategory(value) {
  return value == null || !fold(value) ? MISSING : String(value).trim();
}

function uniqueCategories(values) {
  const seen = new Map();
  for (const value of values) {
    const key = fold(value);
    if (!seen.has(key)) seen.set(key, value);
  }
  return [...seen.values()];
}

export function categoryValues(value) {
  const list = (Array.isArray(value) ? value : [value]).map(normalizeCategory);
  return uniqueCategories(list.length ? list : [MISSING]);
}

export function categoryOrder(key, a, b, label = (v) => v, locale = 'en') {
  const missingDiff = Number(fold(a) === fold(MISSING)) - Number(fold(b) === fold(MISSING));
  if (missingDiff) return missingDiff;

  const scale = ORDINAL_SCALES[key];
  if (scale) {
    const rank = (value) => {
      if ((key === 'jp_level' || key === 'en_level') && fold(value) === 'none required') {
        return scale.length + 1;
      }
      const idx = scale.findIndex((s) => fold(s) === fold(value));
      return idx < 0 ? scale.length : idx;
    };
    return rank(a) - rank(b) || alphabetical(a, b);
  }

  return fold(label(a)).localeCompare(fold(label(b)), locale);
}

export function salaryBandOrder(a, b) {
  return categoryOrder('salary_band', a, b);
}

export function filterOptions(rows, key, selected = [], label = (v) => v, locale = 'en') {
  const atoms = rows.flatMap((row) => categoryValues(row[key]));
  if (!atoms.some((v) => fold(v) !== fold(MISSING))) return [];
  const fixed = VALUE_LEGENDS[key] ? Object.keys(VALUE_LEGENDS[key]) : [];
  return uniqueCategories([...fixed, ...atoms, ...selected.map(normalizeCategory)]).sort((a, b) =>
    categoryOrder(key, a, b, label, locale)
  );
}

export function sourceName(site) {
  const key = fold(site);
  if (SOURCE_DISPLAY_NAMES[key]) return SOURCE_DISPLAY_NAMES[key];
  const raw = String(site || '').trim();
  if (!raw) return '';
  // Preserve author casing for mixed-case display names like "DemoBoard Japan".
  if (/[A-Z]/.test(raw) && /[a-z]/.test(raw)) return raw;
  return raw
    .replace(/[-_]+/g, ' ')
    .toLowerCase()
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

export function sourceStats(rows) {
  const counts = new Map();
  const display = new Map();
  for (const row of rows) {
    const raw = row.site?.trim();
    if (!raw) continue;
    const code = fold(raw);
    counts.set(code, (counts.get(code) || 0) + 1);
    if (!display.has(code)) display.set(code, sourceName(raw));
  }

  return [...counts.entries()]
    .map(([code, count]) => ({
      code,
      name: display.get(code),
      count,
      share: rows.length ? (count / rows.length) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const POSTING_META = {
  en: { employer: 'Employer not disclosed', salary: 'Salary not stated', unit: ' M JPY/year' },
  ja: { employer: '企業名非公開', salary: '給与記載なし', unit: ' 百万円/年' },
  ru: { employer: 'Работодатель не раскрыт', salary: 'Зарплата не указана', unit: ' млн иен/год' },
};

export function postingMeta(posting, lang, translate = (v) => v) {
  const text = POSTING_META[lang] || POSTING_META.en;
  const employer = unknown(posting.company_clean) ? text.employer : translate(posting.company_clean);

  const salary = unknown(posting.salary_band)
    ? text.salary
    : translate(posting.salary_band) + text.unit;

  return `${employer} · ${salary}`;
}

/**
 * Postings that pass the filters. With `placed: false`, the ones that pass every filter but
 * have no place on the map in the current location mode (the "not on the map" panel).
 */
/**
 * The survey's keywords (from matched_keywords and required_keywords) and whether the
 * file says which of them are required.
 */
export function requiredKeywordSet(rows) {
  const seen = new Map();
  let hasRequired = false;
  for (const p of rows) {
    if (p.required_keywords?.length) hasRequired = true;
    for (const k of [...(p.matched_keywords || []), ...(p.required_keywords || [])]) {
      if (!seen.has(fold(k))) seen.set(fold(k), k);
    }
  }
  return { hasRequired, keywords: [...seen.values()] };
}

export function filterPostings(rows, filters, geography, { placed = true } = {}) {
  const categoryEntries = Object.entries(filters.categories || {});
  const mode = filters.location || 'assumed';

  return rows.filter((p) => {
    // Required keywords: 'any' keeps postings with at least one keyword among their MUST
    // requirements, 'all' those that require every keyword of the survey.
    if (filters.required === 'any' && !p.required_keywords?.length) return false;
    if (
      filters.required === 'all' &&
      !(filters.requiredKeywords || []).every((k) => (p.required_keywords || []).some((r) => fold(r) === fold(k)))
    ) {
      return false;
    }
    if (
      filters.worst === false &&
      (fold(p.employment_type_basis) === 'assumed worst' || fold(p.employment_source_basis) === 'assumed worst')
    ) {
      return false;
    }
    if (Boolean(locate(p, mode, geography)) !== placed) {
      return false;
    }
    for (const [key, selectedValues] of categoryEntries) {
      if (!selectedValues.length) continue;
      const atoms = categoryValues(p[key]);
      const matches = atoms.some((atom) => selectedValues.some((v) => fold(v) === fold(atom)));
      if (!matches) return false;
    }
    return true;
  });
}

export function groupCounts(rows, view, mode, geography) {
  const counts = {};
  for (const p of rows) {
    const loc = locate(p, mode, geography);
    if (!loc) continue;
    const key = loc[view];
    if (key != null) counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function visibleAreaKey(loc, view, municipalities = new Set(), cities = new Set()) {
  if (view !== 'region') {
    if (SEPARATE_ISLANDS.has(loc.municipality_code) || municipalities.has(loc.municipality_code)) {
      return `municipality:${loc.municipality_code}`;
    }
    if (loc.municipality_code && cities.has(loc.municipality_code)) {
      const splitWards = cities.wards || cities;
      if (splitWards.has(loc.municipality_code)) {
        return loc.ward_code ? `ward:${loc.ward_code}` : `ward-not-stated:${loc.municipality_code}`;
      }
      return `city:${loc.municipality_code}`;
    }
    if (cities.subprefectures && loc.subprefecture && (view !== 'metro_area' || loc.metro_area !== 'Sapporo')) {
      return `subprefecture:${loc.subprefecture.code}`;
    }
  }
  return loc[view];
}

export function visibleAreaCounts(rows, view, mode, geography, municipalities = new Set(), cities = new Set()) {
  const counts = {};
  for (const p of rows) {
    const loc = locate(p, mode, geography);
    if (!loc) continue;
    const key = visibleAreaKey(loc, view, municipalities, cities);
    if (key != null) counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function areaRows(rows, selection, mode, geography) {
  if (!selection) return rows;
  return rows.filter((p) => {
    const loc = locate(p, mode, geography);
    if (!loc) return false;
    if (selection.view === 'city' || selection.view === 'municipality') {
      return loc.municipality_code === selection.code;
    }
    if (selection.visibleKey != null && !selection.whole) {
      return (
        visibleAreaKey(loc, selection.mapView || selection.view, selection.municipalities, selection.cities) ===
        selection.visibleKey
      );
    }
    if (selection.view === 'subprefecture') {
      return loc.subprefecture?.code === selection.code;
    }
    if (selection.view === 'ward') {
      return loc.ward_code === selection.code;
    }
    if (selection.view === 'elsewhere') {
      const parent = locationByCode(selection.code, geography);
      return (
        loc.prefecture_code === parent?.prefecture_code &&
        !(loc.municipality_code === parent.municipality_code && loc.ward_code)
      );
    }
    if (selection.view === 'prefecture') {
      return loc.prefecture_code === selection.code;
    }
    return loc[selection.view] === selection.name;
  });
}

export function cityNotStated(rows, mode, geography) {
  const counts = {};
  for (const p of rows) {
    const loc = locate(p, mode, geography);
    if (loc && !loc.metro_area) {
      counts[loc.prefecture] = (counts[loc.prefecture] || 0) + 1;
    }
  }
  return counts;
}

export function wardNotStatedCounts(rows, mode, geography) {
  const counts = {};
  for (const p of rows) {
    const loc = locate(p, mode, geography);
    if (loc?.wards?.length && !loc.ward_code) {
      counts[loc.municipality_code] = (counts[loc.municipality_code] || 0) + 1;
    }
  }
  return counts;
}

export function frequencies(rows, key) {
  const map = new Map();
  for (const p of rows) {
    for (const v of categoryValues(p[key])) {
      const id = fold(v);
      const entry = map.get(id) || [v, 0];
      entry[1] += 1;
      map.set(id, entry);
    }
  }
  return [...map.values()].sort((a, b) => {
    if (ORDINAL_SCALES[key]) return categoryOrder(key, a[0], b[0]);
    const missingDiff = Number(fold(a[0]) === fold(MISSING)) - Number(fold(b[0]) === fold(MISSING));
    return missingDiff || b[1] - a[1] || alphabetical(a[0], b[0]);
  });
}

export function skillStats(rows, skills, kind) {
  const rowKeys = new Set(rows.map((p) => p.key));
  const targetKind = fold(kind);
  const bySkill = new Map();

  for (const s of skills) {
    if (fold(s.kind) !== targetKind || !rowKeys.has(s.posting_key)) continue;
    let set = bySkill.get(s.skill);
    if (!set) {
      set = new Set();
      bySkill.set(s.skill, set);
    }
    set.add(s.posting_key);
  }

  return [...bySkill.entries()]
    .map(([skill, set]) => ({
      skill,
      count: set.size,
      percent: rows.length ? (set.size / rows.length) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));
}

export function thresholdSkills(stats, mode, value = 10) {
  const threshold = Math.max(0, Number(value) || 0);
  if (mode === 'percent') {
    return stats.filter((s) => s.percent >= threshold);
  }
  if (mode === 'pareto') {
    const total = stats.reduce((sum, s) => sum + s.count, 0);
    const target = (total * Math.min(threshold, 100)) / 100;
    let cumulative = 0;
    return stats.filter((s) => {
      if (cumulative >= target) return false;
      cumulative += s.count;
      return true;
    });
  }
  return stats.slice(0, Math.floor(threshold));
}

export function median(rows, key) {
  const values = rows
    .map((p) => p[key])
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (!values.length) return null;
  const lo = values[Math.floor((values.length - 1) / 2)];
  const hi = values[Math.floor(values.length / 2)];
  return (lo + hi) / 2;
}
