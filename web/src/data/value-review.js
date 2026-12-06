// Review values (IMPORT-GUIDE.md section 8.1): which columns can be fixed by hand, how a choice
// is stored, merged, applied and written to / read from the mapping CSV. Pure and testable.

import { fold } from './analytics.js';
import { localName } from '../i18n.js';

export const EXCLUDE = 'excluded';
export const LEVELS = ['Native', 'Fluent', 'Business', 'Conversational', 'Basic', 'None required'];

// kind: choice (pick an allowed value), location, salary (yearly million yen "min-max"), experience (years).
export const REVIEW_COLUMNS = [
  { column: 'location', kind: 'location' },
  { column: 'salary', kind: 'salary' },
  { column: 'experience', kind: 'experience' },
  { column: 'employment_type', kind: 'choice', options: ['正社員', '契約社員', '派遣社員', EXCLUDE] },
  { column: 'work_style', kind: 'choice', options: ['Remote', 'Hybrid', 'On-site'] },
  { column: 'jp_level', kind: 'choice', options: LEVELS },
  { column: 'en_level', kind: 'choice', options: LEVELS },
  { column: 'company_origin', kind: 'choice', options: ['Japanese', 'Foreign-affiliated'] },
  { column: 'employment_source', kind: 'choice', options: ['Direct (company)', 'Recruiter', 'Dispatch (haken)'] },
  { column: 'transfer_risk', kind: 'choice', options: ['No', 'Possible', 'High-risk'] },
  { column: 'relocation_support', kind: 'choice', options: ['Yes', 'No'] },
  { column: 'seniority', kind: 'choice', options: ['Junior', 'Mid', 'Senior', 'Manager+'] },
  {
    column: 'education',
    kind: 'choice',
    options: ['High school', 'Associate / vocational', 'Bachelor', 'Master', 'Doctorate', 'None required'],
  },
  { column: 'work_model', kind: 'choice', options: ['In-house', 'Client projects', 'Dispatch'] },
];
const BY_COLUMN = new Map(REVIEW_COLUMNS.map((c) => [c.column, c]));
export const reviewColumn = (column) => BY_COLUMN.get(column) || null;

const normalize = (value) => String(value ?? '').normalize('NFKC').trim();

/** One exact value per choice, after width and case folding. */
export function mappingKey(column, value) {
  return `${column}\u0000${fold(normalize(value))}`;
}

/** Saved choices: [{ column, original, mapped }] → Map(key → entry). '' as mapped means not stated / no place. */
export function mappingIndex(entries = []) {
  const index = new Map();
  for (const entry of entries) {
    if (!BY_COLUMN.has(entry.column) || !normalize(entry.original)) continue;
    index.set(mappingKey(entry.column, entry.original), {
      column: entry.column,
      original: normalize(entry.original),
      mapped: normalize(entry.mapped),
    });
  }
  return index;
}

/** Later entries win; returns a plain array sorted by column then value. */
export function mergeMappings(existing = [], incoming = []) {
  const index = mappingIndex(existing);
  for (const [key, entry] of mappingIndex(incoming)) index.set(key, entry);
  return [...index.values()].sort((a, b) => a.column.localeCompare(b.column) || a.original.localeCompare(b.original));
}

/** Is `mapped` a valid choice for this column? */
export function validMapped(column, mapped) {
  const def = BY_COLUMN.get(column);
  if (!def) return false;
  const value = normalize(mapped);
  if (value === '') return true;
  if (def.kind === 'choice') return def.options.includes(value);
  if (def.kind === 'location') return /^\d{5}$|^\d{2}000$/.test(value);
  if (def.kind === 'experience') return /^\d+(?:\.\d+)?$/.test(value);
  if (def.kind === 'salary') return parseMappedSalary(value) != null;
  return false;
}

/** "5-7" / "5-" / "-7" (yearly million yen) → { min, max }; '' or invalid → null. */
export function parseMappedSalary(mapped) {
  const m = normalize(mapped).match(/^(\d+(?:\.\d+)?)?\s*-\s*(\d+(?:\.\d+)?)?$/);
  if (!m || (m[1] == null && m[2] == null)) return null;
  const min = m[1] != null ? Number(m[1]) : null;
  const max = m[2] != null ? Number(m[2]) : null;
  if (min != null && max != null && min > max) return null;
  return { min, max };
}

export function formatMappedSalary(min, max) {
  const part = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? '' : String(Number(Number(v).toFixed(2))));
  const text = `${part(min)}-${part(max)}`;
  return text === '-' ? '' : text;
}

/** Yen amounts written in a pay text, e.g. 時給1,500円〜1,800円 → [1500, 1800]. */
export function yenAmounts(text) {
  return [...normalize(text).matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*円/g)].map((m) => Number(m[1].replaceAll(',', '')));
}

/** Hourly or daily pay → yearly million yen with the stated assumptions. */
export function payToYearly(amount, { per = 'hour', hoursPerDay = 8, daysPerMonth = 20 } = {}) {
  const perDay = per === 'hour' ? amount * hoursPerDay : amount;
  return Number(((perDay * daysPerMonth * 12) / 1_000_000).toFixed(2));
}

const CSV_HEADER = ['column', 'original value', 'mapped value', 'place name'];
const csvCell = (value) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Mapping file: column, original value, mapped value, place name (locations only, for reading). */
export function mappingsToCsv(entries, placeName = () => '') {
  const rows = [CSV_HEADER, ...entries.map((e) => [e.column, e.original, e.mapped, e.column === 'location' && e.mapped ? placeName(e.mapped) : ''])];
  return '﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Read a mapping file; returns { entries, skipped } (rows with an unknown column or invalid value are skipped). */
export function csvToMappings(text, Papa) {
  const parsed = Papa.parse(String(text || '').replace(/^﻿/, ''), { header: true, skipEmptyLines: 'greedy' });
  const field = (row, name) => row[Object.keys(row).find((k) => fold(k) === fold(name))] ?? '';
  const entries = [];
  let skipped = 0;
  for (const row of parsed.data) {
    const column = normalize(field(row, 'column'));
    const original = normalize(field(row, 'original value'));
    const mapped = normalize(field(row, 'mapped value'));
    if (!original || !validMapped(column, mapped)) {
      skipped += 1;
      continue;
    }
    entries.push({ column, original, mapped });
  }
  return { entries, skipped };
}

/**
 * Candidate places for a location text, from the municipality lookup: every municipality or ward whose
 * name or alias appears as a whole token (e.g. bare "Kita-ku" → all Kita wards). Returns [{ code, en, ja, label }].
 */
export function placeCandidates(text, lookup, limit = 12) {
  const value = normalize(text);
  if (!value || !lookup?.municipalities) return [];
  const folded = fold(value);
  const byCode = new Map(lookup.municipalities.map((m) => [m.code, m]));
  const found = [];
  for (const m of lookup.municipalities) {
    const names = [m.ja, m.full_ja, m.en, m.romaji, ...(m.aliases || [])].filter(Boolean);
    if (names.some((n) => fold(n) === folded || (n.length > 1 && folded.split(/[\s,、/・]+/).includes(fold(n))))) {
      found.push(m);
    }
  }
  return found
    .sort((a, b) => (b.population_2020 || 0) - (a.population_2020 || 0))
    .slice(0, limit)
    .map((m) => ({
      code: m.code,
      en: placeLabel(m, byCode, lookup, 'en'),
      ja: placeLabel(m, byCode, lookup, 'ja'),
      ru: placeLabel(m, byCode, lookup, 'ru'),
    }));
}

/** "Kita, Osaka City, Osaka" / "大阪府大阪市北区" style label for a municipality or ward entry. */
export function placeLabel(m, byCode, lookup, lang) {
  const pref = (lookup.prefectures || []).find((p) => p.code === m.prefecture);
  if (lang === 'ja') return `${pref?.ja || ''}${m.full_ja || m.ja}`;
  const parent = m.parent_city ? byCode.get(m.parent_city) : null;
  if (lang === 'ru') return [localName(m, lang), parent && localName(parent, lang), pref && localName(pref, lang)].filter(Boolean).join(', ');
  return [m.en, parent?.en, pref?.en].filter(Boolean).join(', ');
}
