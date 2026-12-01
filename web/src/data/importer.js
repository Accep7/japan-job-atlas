// CSV import for Use your own data: one CSV (or TSV) in the format of web/templates/IMPORT-GUIDE.md.

import { MAX_IMPORT_ROWS } from '../config.js';
import { fold, safeLink } from './analytics.js';
import { resolvePostingLocations } from './geography.js';

const PRIVATE_COLUMN_NAMES = new Set(['transfer_evidence', 'jlpt_source', 'toeic_source']);

function isPrivateColumn(name) {
  return /^raw_/i.test(name) || PRIVATE_COLUMN_NAMES.has(name);
}

function stripBom(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function normalizeWidth(text) {
  return String(text ?? '').normalize('NFKC').trim();
}

function salaryBandFromAnnualMin(minMillions) {
  if (minMillions == null || !Number.isFinite(minMillions)) return null;
  if (minMillions >= 10) return '10+';
  if (minMillions >= 8) return '8-10';
  if (minMillions >= 6) return '6-8';
  if (minMillions >= 4) return '4-6';
  return '<4';
}

/**
 * Parse Japanese or English salary strings into annual millions of JPY.
 * Examples: "月給69万円〜76万円", "年俸828万円〜912万円", "年収840万円〜996万円",
 * "400万円〜600万円", "5M–7M", "4,000,000-6,000,000 JPY", "応相談".
 */
export function parseSalary(rawText) {
  const text = normalizeWidth(rawText);
  if (!text || /^(?:応相談|negotiable|not stated|undisclosed|unknown|-|—|n\/a)$/i.test(text)) {
    return { salary_min_m: null, salary_max_m: null, salary_band: null };
  }

  // Do not misinterpret hourly or daily wages as annual or monthly figures.
  if (/時給|日給|hourly|per\s*hour|daily|per\s*day/i.test(text)) {
    return { salary_min_m: null, salary_max_m: null, salary_band: null };
  }

  // If annual salary is stated alongside a parenthetical monthly breakdown, keep the annual part.
  const hasAnnual = /年収|年俸|annual|\/\s*year|per\s*year/i.test(text);
  const primaryText = hasAnnual ? text.replace(/\([^)]*\)/g, ' ') : text;
  const isMonthly = !hasAnnual && /月給|月額|\/\s*month|monthly|per\s*month/i.test(primaryText);
  const multiplier = isMonthly ? 12 : 1;

  // Match Japanese 万円 ranges with unit on either or both bounds (e.g. "400〜600万円", "69万円〜76万円").
  const manRange = primaryText.match(/(\d+(?:\.\d+)?)\s*(?:万円?)?\s*[~〜\-–—]\s*(\d+(?:\.\d+)?)\s*万/);
  if (manRange) {
    const lo = Number(((Number(manRange[1]) * multiplier) / 100).toFixed(2));
    const hi = Number(((Number(manRange[2]) * multiplier) / 100).toFixed(2));
    return { salary_min_m: lo, salary_max_m: hi, salary_band: salaryBandFromAnnualMin(lo) };
  }

  const manSingle = primaryText.match(/(\d+(?:\.\d+)?)\s*万/);
  if (manSingle) {
    const lo = Number(((Number(manSingle[1]) * multiplier) / 100).toFixed(2));
    return { salary_min_m: lo, salary_max_m: null, salary_band: salaryBandFromAnnualMin(lo) };
  }

  // Match "5–7M", "5M–7M", "from 5M"
  const millionRange = primaryText.match(/(\d+(?:\.\d+)?)\s*m?\s*[~〜\-–—]\s*(\d+(?:\.\d+)?)\s*m\b/i);
  if (millionRange) {
    const lo = Number((Number(millionRange[1]) * multiplier).toFixed(2));
    const hi = Number((Number(millionRange[2]) * multiplier).toFixed(2));
    return { salary_min_m: lo, salary_max_m: hi, salary_band: salaryBandFromAnnualMin(lo) };
  }

  const millionSingle = primaryText.match(/(\d+(?:\.\d+)?)\s*m\b/i);
  if (millionSingle) {
    const lo = Number((Number(millionSingle[1]) * multiplier).toFixed(2));
    return { salary_min_m: lo, salary_max_m: null, salary_band: salaryBandFromAnnualMin(lo) };
  }

  // Match raw yen figures (at least 5 digits / >= 10,000 JPY, e.g. "4,000,000-6,000,000 JPY").
  const yenMatches = [...primaryText.matchAll(/(\d{1,3}(?:,\d{3})+|\d{5,})/g)]
    .map((m) => Number(m[1].replaceAll(',', '')))
    .filter((n) => n >= 10_000);
  if (yenMatches.length) {
    const lo = Number(((yenMatches[0] * multiplier) / 1_000_000).toFixed(2));
    const hi = yenMatches[1] != null ? Number(((yenMatches[1] * multiplier) / 1_000_000).toFixed(2)) : null;
    return {
      salary_min_m: lo,
      salary_max_m: hi,
      salary_band: salaryBandFromAnnualMin(lo),
    };
  }

  return { salary_min_m: null, salary_max_m: null, salary_band: null };
}

function yearsBucketFromMin(years) {
  if (years == null || !Number.isFinite(years)) return null;
  if (years >= 5) return '5+';
  if (years >= 3) return '3-4';
  if (years >= 1) return '1-2';
  return '<1';
}

export function parseExperience(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return { years_min: null, years_bucket: null };

  // Do not match "未経験不可" (no-experience not accepted) as 0 years.
  if (/(?:未経験(?!不可)|経験不問|no experience)/i.test(text)) {
    return { years_min: 0, years_bucket: '<1' };
  }

  // Prefer the lower bound in range strings like "3〜5年" or "1-3 years".
  const rangeMatch = text.match(/(\d+(?:\.\d+)?)\s*[~〜\-–—]\s*\d+(?:\.\d+)?\s*(?:年以上|年|years?)/i);
  if (rangeMatch) {
    const years = Number(rangeMatch[1]);
    return { years_min: years, years_bucket: yearsBucketFromMin(years) };
  }

  const singleMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:\+|年以上|年|years?)/i);
  if (singleMatch) {
    const years = Number(singleMatch[1]);
    return { years_min: years, years_bucket: yearsBucketFromMin(years) };
  }

  return { years_min: null, years_bucket: null };
}

function toeicBucket(score) {
  if (score >= 865) return '865+';
  if (score >= 735) return '735-860';
  if (score >= 475) return '475-730';
  return '0-470';
}

export function parseLanguageLevel(rawText, isJapanese) {
  const text = normalizeWidth(rawText);
  if (!text) return { level: null, cert: null };

  let cert = null;
  if (isJapanese) {
    const jlpt = text.match(/N([1-5])\b/i);
    if (jlpt) cert = `N${jlpt[1]}`;
  } else {
    const toeic = text.match(/TOEIC\s*(\d{3})/i);
    if (toeic) cert = toeicBucket(Number(toeic[1]));
  }

  const lower = text.toLowerCase();
  let level = null;
  if (/native|ネイティブ|母語/.test(lower)) level = 'Native';
  else if (/fluent|流暢/.test(lower)) level = 'Fluent';
  else if (/business|ビジネス/.test(lower)) level = 'Business';
  else if (/conversational|日常会話/.test(lower)) level = 'Conversational';
  else if (/basic|基礎/.test(lower)) level = 'Basic';
  else if (/none required|不問|不要/.test(lower)) level = 'None required';

  return { level, cert };
}

export function parseWorkStyle(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return null;
  const lower = text.toLowerCase();
  if (
    /full(?:y)?[\s-]*remote|フルリモート|完全在宅|完全リモート|remote[\s-]*only|work from home|^wfh$|^remote(?: work)?$|^リモート(?:ワーク)?$|^在宅勤務$|^テレワーク$/.test(
      lower
    )
  )
    return 'Remote';
  if (/hybrid|一部在宅|一部リモート|ハイブリッド|リモート可|在宅勤務可|テレワーク可|partial(?:ly)?[\s-]*remote|週\s*\d\s*日/.test(lower))
    return 'Hybrid';
  if (/on[\s-]*site|出社|office|オフィス|常駐|in[\s-]*person/.test(lower)) return 'On-site';
  return null;
}

/**
 * Employment type: 正社員 / 契約社員 / 派遣社員. Part-time and freelance rows are excluded
 * (the atlas covers full-time jobs only); unrecognised wording is kept as written.
 */
export function parseEmploymentType(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return { value: null, excluded: null };
  const lower = text.toLowerCase();
  if (/パート|アルバイト|バイト|part[\s-]*time|casual/.test(lower)) return { value: null, excluded: 'partTime' };
  if (/業務委託|業務請負|フリーランス|個人事業|freelance/.test(lower)) return { value: null, excluded: 'freelance' };
  if (/派遣|dispatch|haken|temp[\s-]*to[\s-]*perm/.test(lower)) return { value: '派遣社員', excluded: null };
  if (/契約|有期|嘱託|contract|fixed[\s-]*term/.test(lower)) return { value: '契約社員', excluded: null };
  if (/正社員|正規|permanent|full[\s-]*time|regular/.test(lower)) return { value: '正社員', excluded: null };
  return { value: text, excluded: null };
}

// Fixed judgement categories and the Japanese / alternative spellings accepted for them.
export const CHOICES = {
  company_origin: {
    Japanese: ['日系', '日系企業', '日本企業'],
    'Foreign-affiliated': ['外資系', '外資', '外資系企業', 'Foreign', 'Foreign affiliated'],
    Unknown: [],
  },
  employment_source: {
    'Direct (company)': ['Direct', '直接雇用', '直接'],
    'Haken / agency': ['Haken', 'Agency', '派遣', '紹介会社', '派遣・紹介会社'],
  },
  basis: { Stated: ['明記'], Inferred: ['推定'], 'Assumed worst': ['最悪想定'] },
  transfer_risk: {
    No: ['転勤なし', 'なし'],
    Possible: ['転勤あり', '転勤の可能性あり', 'あり'],
    'High-risk': ['High risk', '全国転勤', '転勤必須'],
  },
  seniority: { Junior: ['ジュニア'], Mid: ['ミドル'], Senior: ['シニア'], 'Manager+': ['Manager', '管理職'] },
  education: {
    'High school': ['高卒', '高校卒'],
    'Associate / vocational': ['短大・専門卒', '短大卒', '専門卒', 'Associate', 'Vocational'],
    Bachelor: ['大卒', '学士', "Bachelor's"],
    Master: ['修士', "Master's"],
    Doctorate: ['博士', 'PhD'],
    'None required': ['学歴不問', '不問'],
  },
  work_model: {
    'In-house': ['自社内', '自社'],
    'Client projects': ['客先', 'クライアント案件', '客先・クライアント案件'],
    Dispatch: ['派遣・SES常駐', 'SES', '常駐'],
  },
  focus_direct_duty: { Yes: ['はい'], No: ['いいえ'] },
};

function normalizeChoice(value, choices) {
  const trimmed = normalizeWidth(value);
  if (!trimmed) return null;
  const key = fold(trimmed);
  for (const [canonical, aliases] of Object.entries(choices)) {
    if (fold(canonical) === key || aliases.some((a) => fold(a) === key)) return canonical;
  }
  return trimmed;
}

function splitPipeList(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return [];
  const seen = new Map();
  for (const token of text.split('|')) {
    const clean = token.trim();
    if (!clean) continue;
    const key = fold(clean);
    if (!seen.has(key)) seen.set(key, clean);
  }
  return [...seen.values()];
}

// "Not stated" placeholders (IMPORT-GUIDE section 1).
const PLACEHOLDER = /^(?:-|—|–|n\/?a|none|unknown|undisclosed|negotiable|not stated|非公開|不明|応相談)$/i;

// Columns the importer reads. Anything else is ignored and listed in the import report.
const KNOWN_COLUMNS = new Set(
  [
    'id', 'key', 'title', 'url', 'site', 'company', 'company_clean', 'client_named',
    'location', 'location_assumed', 'location_actual_city', 'location_actual_ward', 'location_assumed_city',
    'location_assumed_ward', 'prefecture', 'location_code', 'location_actual_code', 'location_assumed_code',
    'location_basis', 'salary', 'salary_min', 'salary_max', 'salary_min_m', 'salary_max_m', 'salary_band',
    'experience', 'years_min', 'years_bucket', 'jp_level', 'en_level', 'jlpt_required', 'toeic_required',
    'other_languages', 'employment_type', 'employment_type_jp', 'employment_type_basis', 'employment_source',
    'employment_source_basis', 'workplace_owner', 'role_family', 'company_origin', 'work_model', 'work_model_basis',
    'focus_duty', 'pbi_duty', 'focus_direct_duty', 'pbi_direct_duty', 'industry', 'data_domain', 'data_domain_clean',
    'seniority', 'seniority_clean', 'education', 'work_style', 'skills_must', 'skills_welcome', 'transfer_risk',
  ].map(fold)
);

// Hourly or daily pay with no monthly equivalent is left as not stated and counted.
function isHourlyOnly(text) {
  return /時給|日給|hourly|per\s*hour|daily|per\s*day/i.test(text) && !/月額|月給|monthly/i.test(text);
}

// Monthly equivalents shown next to hourly pay (e.g. Hello Work's 月額（換算額）) are used ×12.
function salaryText(text) {
  if (/時給|日給|hourly|daily/i.test(text)) {
    const at = text.search(/月額|月給|monthly/i);
    if (at >= 0) return text.slice(at);
  }
  return text;
}

// salary_min / salary_max as numbers: yen (e.g. 5000000) or millions (e.g. 5); under 1,000 = millions.
function salaryNumber(raw) {
  const num = Number(String(raw).replaceAll(',', ''));
  if (!Number.isFinite(num) || num < 0) return { ok: false, value: null };
  return { ok: true, value: num >= 1000 ? Number((num / 1_000_000).toFixed(2)) : num };
}

/**
 * Parse the Use-your-own-data CSV (one file, UTF-8, comma or tab separated).
 * Blocking problems go to `errors`; the rest is summarised in `report` for the upload status.
 */
export function importSingleCsv(csvText, geography, Papa, { maxRows = MAX_IMPORT_ROWS } = {}) {
  const errors = [];
  const warnings = [];
  let bestGuessMatches = 0;
  const report = {
    rowsRead: 0,
    excluded: { partTime: 0, freelance: 0 },
    ignoredColumns: [],
    unparsed: { salary: 0, hourly: 0, workStyle: 0, location: 0 },
  };
  const empty = { errors, warnings, bestGuessMatches, postings: [], skills: [], ignoredRawColumns: 0, report };

  const text = stripBom(csvText);
  if (!text.trim()) {
    errors.push({ file: 'postings', row: 1, message: 'The file is empty' });
    return empty;
  }

  const parsed = Papa.parse(text, { header: true, skipEmptyLines: 'greedy' });
  report.rowsRead = parsed.data.length;

  for (const err of parsed.errors) {
    if (err.code === 'UndetectableDelimiter') continue; // a one-column file is fine; missing columns are reported below
    errors.push({ file: 'postings', row: (err.row ?? 0) + 2, message: err.message });
  }
  if (parsed.meta.renamedHeaders && Object.keys(parsed.meta.renamedHeaders).length) {
    errors.push({ file: 'postings', row: 1, message: 'Duplicate column headers' });
  }
  if (parsed.data.length > maxRows) {
    errors.push({ file: 'postings', row: maxRows + 2, message: `Too many rows: ${parsed.data.length} (limit ${maxRows})` });
  }

  const rawFields = parsed.meta.fields || [];
  let ignoredRawColumns = 0;
  const fieldLookup = new Map();
  for (const f of rawFields) {
    if (isPrivateColumn(f)) {
      ignoredRawColumns += 1;
      continue;
    }
    const folded = fold(f);
    if (fieldLookup.has(folded)) {
      errors.push({ file: 'postings', row: 1, message: 'Duplicate column headers' });
    } else {
      fieldLookup.set(folded, f);
      if (!KNOWN_COLUMNS.has(folded) && String(f).trim()) report.ignoredColumns.push(String(f).trim());
    }
  }
  empty.ignoredRawColumns = ignoredRawColumns;

  if (!fieldLookup.has('title')) {
    errors.push({ file: 'postings', row: 1, message: 'Requires a title column' });
  }
  const hasLocationCol = ['location', 'location_assumed', 'location_assumed_city', 'prefecture', 'location_code'].some(
    (k) => fieldLookup.has(k)
  );
  if (!hasLocationCol) {
    errors.push({ file: 'postings', row: 1, message: 'Requires a location column' });
  }
  if (!parsed.data.length) {
    errors.push({ file: 'postings', row: 2, message: 'At least one posting is required' });
  }
  if (errors.length) return empty;

  const get = (row, name) => {
    const col = fieldLookup.get(name);
    if (!col) return '';
    const value = normalizeWidth(row[col]);
    return PLACEHOLDER.test(value) ? '' : value;
  };

  const seenKeys = new Set();
  const postings = [];
  const skills = [];

  parsed.data.forEach((rawRow, idx) => {
    const rowNum = idx + 2;

    const employment = parseEmploymentType(get(rawRow, 'employment_type') || get(rawRow, 'employment_type_jp'));
    if (employment.excluded) {
      report.excluded[employment.excluded] += 1;
      return;
    }

    const key = get(rawRow, 'id') || get(rawRow, 'key') || get(rawRow, 'url') || `row-${rowNum}`;
    if (seenKeys.has(key)) {
      errors.push({ file: 'postings', row: rowNum, message: `Duplicate key: ${key}` });
      return;
    }
    seenKeys.add(key);

    const url = get(rawRow, 'url') || null;
    if (url && !safeLink(url)) {
      errors.push({ file: 'postings', row: rowNum, message: 'URL must be an absolute http(s) link' });
    }

    const locationInput = {
      location: get(rawRow, 'location') || null,
      location_assumed: get(rawRow, 'location_assumed') || null,
      location_actual_city: get(rawRow, 'location_actual_city') || null,
      location_actual_ward: get(rawRow, 'location_actual_ward') || null,
      location_assumed_city: get(rawRow, 'location_assumed_city') || null,
      location_assumed_ward: get(rawRow, 'location_assumed_ward') || null,
      prefecture: get(rawRow, 'prefecture') || null,
      location_code: get(rawRow, 'location_code') || null,
    };

    let resolved = resolvePostingLocations(locationInput, geography);
    const isUnknownPlace = (message) => /^Unknown (?:actual |assumed )?city: /.test(message);
    if (resolved.errors.some(isUnknownPlace) && locationInput.location) {
      const parts = locationInput.location.split(/\r?\n|\/|／|又は|、|;|・/).map((part) => part.trim()).filter(Boolean);
      for (const part of parts.length > 1 ? parts : []) {
        const attempt = resolvePostingLocations({ ...locationInput, location: part }, geography);
        if (!attempt.errors.length && attempt.posting.location_code) {
          resolved = attempt;
          break;
        }
      }
    }
    const unknownPlaces = resolved.errors.filter(isUnknownPlace);
    if (unknownPlaces.length) {
      report.unparsed.location += 1;
      warnings.push({
        field: 'location',
        value: unknownPlaces[0].replace(/^Unknown (?:actual |assumed )?city: /, ''),
        reason: 'unknown-location',
        file: 'postings',
        row: rowNum,
      });
    }
    for (const message of resolved.errors.filter((m) => !isUnknownPlace(m))) {
      errors.push({ file: 'postings', row: rowNum, message });
    }
    if (resolved.bestGuess) bestGuessMatches += 1;
    for (const w of resolved.warnings) {
      warnings.push({ ...w, file: 'postings', row: rowNum });
    }

    const salaryRaw = get(rawRow, 'salary');
    const salaryParsed = parseSalary(salaryText(salaryRaw));
    if (salaryRaw && salaryParsed.salary_min_m == null) {
      if (isHourlyOnly(salaryRaw)) report.unparsed.hourly += 1;
      else report.unparsed.salary += 1;
    }
    // A single amount is both the minimum and the maximum, unless it is a lower bound ("from 5M", "500万円以上", "500万円〜").
    if (
      salaryParsed.salary_min_m != null &&
      salaryParsed.salary_max_m == null &&
      !/from|以上|[~〜]\s*$|\+\s*$/i.test(salaryRaw)
    ) {
      salaryParsed.salary_max_m = salaryParsed.salary_min_m;
    }

    const salaryField = (names, fieldName, fallback) => {
      const raw = names.map((n) => get(rawRow, n)).find(Boolean) || '';
      if (raw === '') return fallback;
      const parsedNumber = salaryNumber(raw);
      if (!parsedNumber.ok) {
        errors.push({ file: 'postings', row: rowNum, message: `${fieldName} must be a non-negative number` });
        return null;
      }
      return parsedNumber.value;
    };
    const salary_min_m = salaryField(['salary_min', 'salary_min_m'], 'salary_min', salaryParsed.salary_min_m);
    const salary_max_m = salaryField(['salary_max', 'salary_max_m'], 'salary_max', salaryParsed.salary_max_m);
    const salary_band = get(rawRow, 'salary_band') || salaryBandFromAnnualMin(salary_min_m) || salaryParsed.salary_band;

    if (salary_min_m != null && salary_max_m != null && salary_min_m > salary_max_m) {
      errors.push({ file: 'postings', row: rowNum, message: 'Salary minimum exceeds maximum' });
    }

    const exp = parseExperience(get(rawRow, 'experience'));
    const yearsRaw = get(rawRow, 'years_min');
    let years_min = exp.years_min;
    if (yearsRaw !== '') {
      const num = Number(yearsRaw);
      if (!Number.isFinite(num) || num < 0) {
        errors.push({ file: 'postings', row: rowNum, message: 'years_min must be a non-negative number' });
        years_min = null;
      } else years_min = num;
    }
    const years_bucket = get(rawRow, 'years_bucket') || yearsBucketFromMin(years_min) || exp.years_bucket;

    const jp = parseLanguageLevel(get(rawRow, 'jp_level'), true);
    const en = parseLanguageLevel(get(rawRow, 'en_level'), false);

    const companyRaw = normalizeWidth(rawRow[fieldLookup.get('company') ?? fieldLookup.get('company_clean')] ?? '');
    const company_clean =
      !companyRaw || PLACEHOLDER.test(companyRaw) || /^(?:confidential|事業所の意向により公開していません)$/i.test(companyRaw)
        ? 'Undisclosed'
        : companyRaw;

    const splitMulti = (raw) => {
      const normalized = normalizeWidth(raw);
      if (!normalized) return null;
      const items = [...new Map(normalized.split(/[|;]/).map((s) => s.trim()).filter(Boolean).map((s) => [fold(s), s])).values()];
      return items.length ? items : null;
    };

    const workStyleRaw = get(rawRow, 'work_style');
    const work_style = parseWorkStyle(workStyleRaw);
    if (workStyleRaw && !work_style) report.unparsed.workStyle += 1;

    postings.push({
      key,
      site: get(rawRow, 'site') || null,
      url,
      title: get(rawRow, 'title') || null,
      company_clean,
      client_named: get(rawRow, 'client_named') || null,
      location_actual_city: resolved.posting.location_actual_city ?? null,
      location_actual_ward: resolved.posting.location_actual_ward ?? null,
      location_assumed_city: resolved.posting.location_assumed_city ?? null,
      location_assumed_ward: resolved.posting.location_assumed_ward ?? null,
      prefecture: resolved.posting.prefecture ?? null,
      region: resolved.posting.region ?? null,
      metro_area: resolved.posting.metro_area ?? null,
      location_code: resolved.posting.location_code ?? null,
      location_actual_code: resolved.posting.location_actual_code ?? null,
      location_assumed_code: resolved.posting.location_assumed_code ?? null,
      location_basis: get(rawRow, 'location_basis') || null,
      transfer_risk: normalizeChoice(get(rawRow, 'transfer_risk'), CHOICES.transfer_risk),
      employment_type_jp: employment.value,
      employment_type_basis: normalizeChoice(get(rawRow, 'employment_type_basis'), CHOICES.basis),
      employment_source: normalizeChoice(get(rawRow, 'employment_source'), CHOICES.employment_source),
      employment_source_basis: normalizeChoice(get(rawRow, 'employment_source_basis'), CHOICES.basis),
      workplace_owner: get(rawRow, 'workplace_owner') || null,
      role_family: get(rawRow, 'role_family') || null,
      company_origin: normalizeChoice(get(rawRow, 'company_origin'), CHOICES.company_origin),
      work_model: normalizeChoice(get(rawRow, 'work_model'), CHOICES.work_model),
      work_model_basis: get(rawRow, 'work_model_basis') || null,
      focus_duty: get(rawRow, 'focus_duty') || get(rawRow, 'pbi_duty') || null,
      focus_direct_duty: normalizeChoice(
        get(rawRow, 'focus_direct_duty') || get(rawRow, 'pbi_direct_duty'),
        CHOICES.focus_direct_duty
      ),
      industry: get(rawRow, 'industry') || null,
      data_domain_clean: splitMulti(get(rawRow, 'data_domain') || get(rawRow, 'data_domain_clean')),
      seniority_clean: normalizeChoice(get(rawRow, 'seniority') || get(rawRow, 'seniority_clean'), CHOICES.seniority),
      years_min,
      years_bucket,
      education: normalizeChoice(get(rawRow, 'education'), CHOICES.education),
      jp_level: jp.level,
      jlpt_required: get(rawRow, 'jlpt_required') || jp.cert,
      en_level: en.level,
      toeic_required: get(rawRow, 'toeic_required') || en.cert,
      other_languages: splitMulti(get(rawRow, 'other_languages')),
      salary_min_m,
      salary_max_m,
      salary_band,
      work_style,
    });

    for (const skill of splitPipeList(get(rawRow, 'skills_must'))) {
      skills.push({ posting_key: key, kind: 'Must', skill, skill_category: null });
    }
    for (const skill of splitPipeList(get(rawRow, 'skills_welcome'))) {
      skills.push({ posting_key: key, kind: 'Welcome', skill, skill_category: null });
    }
  });

  if (!errors.length && !postings.length) {
    errors.push({ file: 'postings', row: 2, message: 'No full-time postings left after excluding part-time and freelance rows' });
  }

  return { errors, warnings, bestGuessMatches, postings, skills, ignoredRawColumns, report };
}
