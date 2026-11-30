// CSV parsers for both the single-file format (demo / IMPORT-GUIDE) and the two-file template format.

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
  const yenMatches = [...primaryText.matchAll(/(\d{1,3}(?:,\d{3}){2,}|\d{5,})/g)].map((m) =>
    Number(m[1].replaceAll(',', ''))
  );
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
  if (/full\s*remote|フルリモート|^remote$|^リモート$/.test(lower)) return 'Remote';
  if (/hybrid|一部在宅|ハイブリッド|リモート可/.test(lower)) return 'Hybrid';
  if (/on-?site|出社/.test(lower)) return 'On-site';
  return text;
}

function normalizeChoice(value, allowed) {
  const trimmed = normalizeWidth(value);
  if (!trimmed) return null;
  const match = allowed.find((item) => fold(item) === fold(trimmed));
  return match ?? trimmed;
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

/**
 * Parse a single CSV file (such as data/demo-sales.csv or user CSV following IMPORT-GUIDE).
 */
export function importSingleCsv(csvText, geography, Papa) {
  const errors = [];
  const warnings = [];
  let bestGuessMatches = 0;

  const parsed = Papa.parse(stripBom(csvText), {
    header: true,
    skipEmptyLines: 'greedy',
  });

  for (const err of parsed.errors) {
    errors.push({ file: 'postings', row: (err.row ?? 0) + 2, message: err.message });
  }
  if (parsed.meta.renamedHeaders && Object.keys(parsed.meta.renamedHeaders).length) {
    errors.push({ file: 'postings', row: 1, message: 'Duplicate column headers' });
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
    }
  }

  const hasLocationCol = ['location', 'location_assumed', 'location_assumed_city', 'prefecture', 'location_code'].some(
    (k) => fieldLookup.has(k)
  );
  if (!hasLocationCol) {
    errors.push({ file: 'postings', row: 1, message: 'Requires prefecture or location_assumed_city column' });
  }
  if (!parsed.data.length) {
    errors.push({ file: 'postings', row: 2, message: 'At least one posting is required' });
  }
  if (errors.length) {
    return { errors, warnings, bestGuessMatches, postings: [], skills: [], ignoredRawColumns };
  }

  const get = (row, name) => {
    const col = fieldLookup.get(name);
    return col ? normalizeWidth(row[col]) : '';
  };

  const seenKeys = new Set();
  const postings = [];
  const skills = [];

  parsed.data.forEach((rawRow, idx) => {
    const rowNum = idx + 2;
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

    const resolved = resolvePostingLocations(locationInput, geography);
    for (const message of resolved.errors) {
      errors.push({ file: 'postings', row: rowNum, message });
    }
    if (resolved.bestGuess) bestGuessMatches += 1;
    for (const w of resolved.warnings) {
      warnings.push({ ...w, file: 'postings', row: rowNum });
    }

    const salaryParsed = parseSalary(get(rawRow, 'salary'));
    const parseOptionalNonNeg = (rawVal, fieldName, fallback) => {
      if (rawVal === '') return fallback;
      const num = Number(rawVal);
      if (!Number.isFinite(num) || num < 0) {
        errors.push({ file: 'postings', row: rowNum, message: `${fieldName} must be a non-negative number` });
        return null;
      }
      return num;
    };

    const salary_min_m = parseOptionalNonNeg(
      get(rawRow, 'salary_min') || get(rawRow, 'salary_min_m'),
      'salary_min',
      salaryParsed.salary_min_m
    );
    const salary_max_m = parseOptionalNonNeg(
      get(rawRow, 'salary_max') || get(rawRow, 'salary_max_m'),
      'salary_max',
      salaryParsed.salary_max_m
    );
    const salary_band = get(rawRow, 'salary_band') || salaryBandFromAnnualMin(salary_min_m) || salaryParsed.salary_band;

    if (salary_min_m != null && salary_max_m != null && salary_min_m > salary_max_m) {
      errors.push({ file: 'postings', row: rowNum, message: 'Salary minimum exceeds maximum' });
    }

    const exp = parseExperience(get(rawRow, 'experience'));
    const years_min = parseOptionalNonNeg(get(rawRow, 'years_min'), 'years_min', exp.years_min);
    const years_bucket = get(rawRow, 'years_bucket') || yearsBucketFromMin(years_min) || exp.years_bucket;

    const jp = parseLanguageLevel(get(rawRow, 'jp_level'), true);
    const en = parseLanguageLevel(get(rawRow, 'en_level'), false);

    const companyRaw = get(rawRow, 'company') || get(rawRow, 'company_clean');
    const company_clean =
      !companyRaw || /^(?:非公開|confidential|事業所の意向により公開していません)$/i.test(companyRaw)
        ? 'Undisclosed'
        : companyRaw;

    const splitMulti = (raw) => {
      const normalized = normalizeWidth(raw);
      if (!normalized) return null;
      const items = [...new Map(normalized.split(/[|;]/).map((s) => s.trim()).filter(Boolean).map((s) => [fold(s), s])).values()];
      return items.length ? items : null;
    };

    const dataDomain = splitMulti(get(rawRow, 'data_domain') || get(rawRow, 'data_domain_clean'));
    const otherLanguages = splitMulti(get(rawRow, 'other_languages'));

    const posting = {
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
      transfer_risk: normalizeChoice(get(rawRow, 'transfer_risk'), ['No', 'Possible', 'High-risk']),
      employment_type_jp: get(rawRow, 'employment_type') || get(rawRow, 'employment_type_jp') || null,
      employment_type_basis: normalizeChoice(get(rawRow, 'employment_type_basis'), ['Stated', 'Inferred', 'Assumed worst']),
      employment_source: normalizeChoice(get(rawRow, 'employment_source'), ['Direct (company)', 'Haken / agency']),
      employment_source_basis: normalizeChoice(get(rawRow, 'employment_source_basis'), ['Stated', 'Inferred', 'Assumed worst']),
      workplace_owner: get(rawRow, 'workplace_owner') || null,
      role_family: get(rawRow, 'role_family') || null,
      company_origin: normalizeChoice(get(rawRow, 'company_origin'), ['Japanese', 'Foreign-affiliated', 'Unknown']),
      work_model: normalizeChoice(get(rawRow, 'work_model'), ['In-house', 'Client projects', 'Dispatch']),
      work_model_basis: get(rawRow, 'work_model_basis') || null,
      focus_duty: get(rawRow, 'focus_duty') || get(rawRow, 'pbi_duty') || null,
      focus_direct_duty: normalizeChoice(get(rawRow, 'focus_direct_duty') || get(rawRow, 'pbi_direct_duty'), ['Yes', 'No']),
      industry: get(rawRow, 'industry') || null,
      data_domain_clean: dataDomain,
      seniority_clean: normalizeChoice(get(rawRow, 'seniority') || get(rawRow, 'seniority_clean'), ['Junior', 'Mid', 'Senior', 'Manager+']),
      years_min,
      years_bucket,
      education: get(rawRow, 'education') || null,
      jp_level: jp.level,
      jlpt_required: get(rawRow, 'jlpt_required') || jp.cert,
      en_level: en.level,
      toeic_required: get(rawRow, 'toeic_required') || en.cert,
      other_languages: otherLanguages,
      salary_min_m,
      salary_max_m,
      salary_band,
      work_style: parseWorkStyle(get(rawRow, 'work_style')),
    };

    postings.push(posting);

    for (const skill of splitPipeList(get(rawRow, 'skills_must'))) {
      skills.push({ posting_key: key, kind: 'Must', skill, skill_category: null });
    }
    for (const skill of splitPipeList(get(rawRow, 'skills_welcome'))) {
      skills.push({ posting_key: key, kind: 'Welcome', skill, skill_category: null });
    }
  });

  return { errors, warnings, bestGuessMatches, postings, skills, ignoredRawColumns };
}

/**
 * Validate and load the strict two-file template pair (postings CSV + skills CSV).
 */
export function importDualCsv(postingCsv, skillCsv, schema, Papa) {
  const errors = [];
  const warnings = [];
  let bestGuessMatches = 0;

  const parseFile = (text, file) => {
    const result = Papa.parse(stripBom(text), { header: true, skipEmptyLines: 'greedy' });
    for (const err of result.errors) {
      errors.push({ file, row: (err.row ?? 0) + 2, message: err.message });
    }
    if (result.meta.renamedHeaders && Object.keys(result.meta.renamedHeaders).length) {
      errors.push({ file, row: 1, message: 'Duplicate column headers' });
    }
    return result;
  };

  const p = parseFile(postingCsv, 'postings');
  const s = parseFile(skillCsv, 'skills');

  // Strip private/raw columns before validation.
  let ignoredRawColumns = 0;
  for (const result of [p, s]) {
    const rawCols = (result.meta.fields || []).filter(isPrivateColumn);
    ignoredRawColumns += rawCols.length;
    for (const row of result.data) {
      for (const k of rawCols) delete row[k];
    }
    result.meta.fields = (result.meta.fields || []).filter((k) => !rawCols.includes(k));
  }

  // Legacy header aliases (pbi_duty / pbi_direct_duty -> focus_duty / focus_direct_duty).
  for (const [legacy, canonical] of [
    ['pbi_duty', 'focus_duty'],
    ['pbi_direct_duty', 'focus_direct_duty'],
  ]) {
    if (p.meta.fields?.includes(legacy)) {
      for (const row of p.data) {
        row[canonical] = row[canonical] || row[legacy];
        delete row[legacy];
      }
      p.meta.fields = p.meta.fields.filter((k) => k !== legacy);
      if (!p.meta.fields.includes(canonical)) p.meta.fields.push(canonical);
    }
  }

  const freeLocationAliases = ['location', 'location_assumed'];
  const originalFields = p.meta.fields || [];
  p.meta.fields = originalFields.filter((k) => !freeLocationAliases.includes(k));
  if (originalFields.some((k) => freeLocationAliases.includes(k))) {
    p.meta.fields = [...new Set([...p.meta.fields, 'location_assumed_city'])];
  }

  const requireCols = (parsed, cols, file) => {
    for (const col of cols) {
      if (!parsed.meta.fields?.includes(col)) {
        errors.push({ file, row: 1, message: `Missing required column: ${col}` });
      }
    }
  };

  requireCols(p, ['key'], 'postings');
  if (!p.meta.fields?.some((k) => ['prefecture', 'location_assumed_city', 'location_code'].includes(k))) {
    errors.push({ file: 'postings', row: 1, message: 'Requires prefecture or location_assumed_city column' });
  }
  requireCols(s, ['posting_key', 'kind', 'skill'], 'skills');
  if (!p.data.length) {
    errors.push({ file: 'postings', row: 2, message: 'At least one posting is required' });
  }

  for (const [parsed, defs, file] of [
    [p, schema.columns, 'postings'],
    [s, schema.skills, 'skills'],
  ]) {
    for (const col of parsed.meta.fields || []) {
      if (!Object.hasOwn(defs, col)) {
        errors.push({ file, row: 1, message: `Unsupported column: ${col}` });
      }
    }
  }

  const keys = new Set();

  const convertRow = (row, defs, file, index) => {
    const out = {};
    for (const [col, def] of Object.entries(defs)) {
      let val = (row[col] ?? '').trim();
      if (!val) {
        out[col] = null;
        if (def.required) {
          errors.push({ file, row: index + 2, message: `${col} must not be blank` });
        }
        continue;
      }
      if (def.type === 'number') {
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) {
          errors.push({ file, row: index + 2, message: `${col} must be a non-negative number` });
        }
        out[col] = num;
        continue;
      }
      let values = def.type.startsWith('list')
        ? val
            .split(/[;,]/)
            .map((x) => x.trim())
            .filter(Boolean)
        : [val];
      if (def.allowed) {
        values = values.map((x) => def.allowed.find((a) => fold(a) === fold(x)) ?? x);
      }
      if (def.allowed && col !== 'salary_band') {
        for (const x of values) {
          if (!def.allowed.includes(x)) {
            errors.push({ file, row: index + 2, message: `Unknown ${col}: ${x}` });
          }
        }
      }
      out[col] = def.type.startsWith('list') ? values : values[0];
    }
    return out;
  };

  const postings = p.data.map((row, idx) => {
    const resolved = resolvePostingLocations(row, schema.geography);
    const converted = convertRow({ ...row, ...resolved.posting }, schema.columns, 'postings', idx);
    const pushErr = (message) => errors.push({ file: 'postings', row: idx + 2, message });

    for (const message of resolved.errors) pushErr(message);
    warnings.push(...resolved.warnings.map((w) => ({ ...w, file: 'postings', row: idx + 2 })));
    if (resolved.bestGuess) bestGuessMatches += 1;

    if (keys.has(converted.key)) pushErr(`Duplicate key: ${converted.key}`);
    keys.add(converted.key);

    if (!converted.location_code && !warnings.some((w) => w.row === idx + 2) && !resolved.errors.length) {
      pushErr('Requires prefecture or location_assumed_city');
    }
    if (
      converted.salary_min_m != null &&
      converted.salary_max_m != null &&
      converted.salary_min_m > converted.salary_max_m
    ) {
      pushErr('Salary minimum exceeds maximum');
    }
    if (converted.url && !safeLink(converted.url)) {
      pushErr('URL must be an absolute http(s) link');
    }
    return converted;
  });

  const skills = s.data.map((row, idx) => {
    const converted = convertRow(row, schema.skills, 'skills', idx);
    if (!keys.has(converted.posting_key)) {
      errors.push({ file: 'skills', row: idx + 2, message: `Orphan posting_key: ${converted.posting_key}` });
    }
    return converted;
  });

  return { errors, warnings, bestGuessMatches, postings, skills, ignoredRawColumns };
}
