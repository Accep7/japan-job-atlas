// CSV import for Use your own data: one CSV (or TSV) in the format of web/templates/IMPORT-GUIDE.md.

import { MAX_IMPORT_ROWS } from '../config.js';
import { fold, safeLink } from './analytics.js';
import { resolvePostingLocations } from './geography.js';
import { EXCLUDE, mappingIndex, mappingKey, parseMappedSalary, REVIEW_COLUMNS } from './value-review.js';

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
// Hourly or daily pay. 日給月給(制) is a monthly salary with deductions for absence, so it does not count.
const HOURLY_OR_DAILY = /時給|日給(?!月給)|hourly|per\s*hour|daily|per\s*day/i;

export function parseSalary(rawText) {
  const text = normalizeWidth(rawText);
  if (!text || /^(?:応相談|negotiable|not stated|undisclosed|unknown|-|—|n\/a)$/i.test(text)) {
    return { salary_min_m: null, salary_max_m: null, salary_band: null };
  }

  // Do not misinterpret hourly or daily wages as annual or monthly figures.
  if (HOURLY_OR_DAILY.test(text)) {
    return { salary_min_m: null, salary_max_m: null, salary_band: null };
  }

  // If annual salary is stated alongside a parenthetical monthly breakdown, keep the annual part.
  const hasAnnual = /年収|年俸|annual|\/\s*year|per\s*year/i.test(text);
  const primaryText = hasAnnual ? text.replace(/\([^)]*\)/g, ' ') : text;
  const isMonthly = !hasAnnual && /月給|月額|\/\s*month|monthly|per\s*month/i.test(primaryText);
  // "4 million yen ~ 6 million yen" → "4M ~ 6M"
  const millionText = primaryText.replace(/(\d+(?:\.\d+)?)\s*million(?:\s*(?:yen|jpy))?/gi, '$1M');
  const yenText = primaryText.replace(/(\d+(?:\.\d+)?)\s*K\b/g, (_, n) => String(Math.round(Number(n) * 1000)));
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
  const millionRange = millionText.match(/(\d+(?:\.\d+)?)\s*m?\s*[~〜\-–—]\s*(\d+(?:\.\d+)?)\s*m\b/i);
  if (millionRange) {
    const lo = Number((Number(millionRange[1]) * multiplier).toFixed(2));
    const hi = Number((Number(millionRange[2]) * multiplier).toFixed(2));
    return { salary_min_m: lo, salary_max_m: hi, salary_band: salaryBandFromAnnualMin(lo) };
  }

  const millionSingle = millionText.match(/(\d+(?:\.\d+)?)\s*m\b/i);
  if (millionSingle) {
    const lo = Number((Number(millionSingle[1]) * multiplier).toFixed(2));
    return { salary_min_m: lo, salary_max_m: null, salary_band: salaryBandFromAnnualMin(lo) };
  }

  // Match raw yen figures (at least 5 digits / >= 10,000 JPY, e.g. "4,000,000-6,000,000 JPY").
  const yenMatches = [...yenText.matchAll(/(\d{1,3}(?:,\d{3})+|\d{5,})/g)]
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

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

export function parseExperience(rawText) {
  const text = normalizeWidth(rawText).replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?=[\s-]*(?:\+|years?|yrs?))/gi,
    (word) => String(NUMBER_WORDS[word.toLowerCase()])
  );
  if (!text) return { years_min: null, years_bucket: null };

  // Do not match "未経験不可" (no-experience not accepted) as 0 years.
  if (/(?:未経験(?!不可)|経験不問|(?:経験)?年数不問|(?:職歴|経験|資格)(?:は|を)?(?:全く|一切|特に)?(?:問いません|問わない)|特別な応募資格はありません|no experience)/i.test(text)) {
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

  // Months: "6ヶ月以上", "6ヵ月以上", "半年以上目安", "学習経験(2ヶ月以上)".
  const monthMatch = text.match(/(\d+)\s*(?:ヶ月|ヵ月|か月|カ月|ケ月|箇月|months?)/i);
  const months = monthMatch ? Number(monthMatch[1]) : /半年/.test(text) ? 6 : null;
  if (months != null) {
    const years = Math.round((months / 12) * 10) / 10;
    return { years_min: years, years_bucket: yearsBucketFromMin(years) };
  }

  // Only nice-to-haves ("あれば尚可 …", "… 優遇"), nothing asked for: no experience required.
  if (/尚可|優遇/.test(text) && !/必須|必要|お持ちの方|ある方|できる方|required/i.test(text)) {
    return { years_min: 0, years_bucket: '<1' };
  }

  return { years_min: null, years_bucket: null };
}

// Official TOEIC Listening & Reading proficiency levels: A 860+, B 730–855, C 470–725 (D and E below).
function toeicBucket(score) {
  if (score >= 860) return '860+';
  if (score >= 730) return '730-855';
  if (score >= 470) return '470-725';
  return '<470';
}

// toeic_required as a clean column: current buckets, a bare score, or the pre-2026-12-02 buckets.
const LEGACY_TOEIC = { '0-470': '<470', '475-730': '470-725', '735-860': '730-855', '865+': '860+' };
const TOEIC_BUCKETS = new Set(['860+', '730-855', '470-725', '<470']);
function cleanToeic(value) {
  if (!value) return null;
  const text = normalizeWidth(value);
  if (TOEIC_BUCKETS.has(text)) return text;
  if (LEGACY_TOEIC[text]) return LEGACY_TOEIC[text];
  return /^\d{1,3}$/.test(text) ? toeicBucket(Number(text)) : text;
}

// Level wording, highest first. When a text names several levels ("native or business-level",
// "not required; business preferred"), the lowest one is the minimum requirement.
const LEVEL_PATTERNS = [
  ['Native', /native|ネイティ[ブヴ]|母語|母国語/],
  ['Fluent', /fluen(?:t|cy)|流暢|堪能/],
  // Includes workplace wordings: 海外対応, 作業調整, 英語での(書面による)コミュニケーション.
  ['Business', /business|ビジネス|professional|業務(?:上|で)|業務遂行|(?:日本語|英語)中心|strong (?:oral|written|spoken)|clear (?:written|spoken)|negotiat|交渉|海外(?:との)?対応|作業調整|(?:日本語|英語)(?:で|での)[^。]{0,12}コミュニケーション|(?:日本語|英語)コミュニケーション能力|(?:great|strong|excellent|good|fluent)[^.]{0,30}communication skills in (?:japanese|english)|公用語|上級|advanced/],
  ['Conversational', /conversation|日常会話|intermediate|中級|会話レベル|会話(?:が)?(?:できる|可能)/],
  ['Basic', /basic|基礎|初級|minimum communication|reading|読解|読み書き/],
  ['None required', /none required|not required|no requirement|不問|不要|必須ではない|^(?:なし|無し)$/],
];

export function parseLanguageLevel(rawText, isJapanese) {
  const text = normalizeWidth(rawText);
  if (!text) return { level: null, cert: null };

  let cert = null;
  if (isJapanese) {
    const jlpt = text.match(/N([1-5])\b/i);
    if (jlpt) cert = `N${jlpt[1]}`;
  } else {
    const toeic = text.match(/TOEIC\s*(?:\(R\)|®)?\s*(?:L\s*&\s*R|listening\s*(?:&|and)\s*reading)?\s*(?:テスト|test)?\s*(?:score\s*(?:of)?|スコア)?\s*[：:]?\s*(\d{3})/i);
    if (toeic) cert = toeicBucket(Number(toeic[1]));
  }

  const lower = text.toLowerCase();
  if (/^none(?:\s*\(.*\))?$|level:\s*none\b/.test(lower)) return { level: 'None required', cert };
  // "Business Conversation Level" is business-level conversation, not "Conversational".
  const scan = lower.replace(/business conversation/g, 'business');
  const named = LEVEL_PATTERNS.filter(([, re]) => re.test(scan)).map(([level]) => level);
  return { level: named.length ? named[named.length - 1] : null, cert };
}
const REMOTE_WORDS = /remote|wfh|work[\s-]*from[\s-]*home|telework|リモート|在宅|テレワーク|自宅を含む/;
// Work at the employer's own office rather than at a client: a workplace (work_model In-house), not a work style.
const IN_HOUSE_NOTE = /(?:100\s*[%％]\s*)?自社内(?:勤務|開発|での勤務)?|自社勤務|自社オフィス(?:で|での)?勤務|客先常駐(?:なし|無し|はありません|ではありません)/g;
// Where a location cell with several places is cut into parts.
const LOCATION_PARTS = /\r?\n|\/|／|又は|、|;|・/;
// Location text that names no place we could map: nationwide, remote, a whole region, or the employer's own office.
const NOT_PLACED = /全国|都道府県|リモート|在宅|テレワーク|自社内|全域|関東|関西|近畿|東海|東北|北陸|甲信越|四国|九州|中国地方|首都圏|remote|nationwide|anywhere/i;
// Flextime or core hours alone: working hours, not a work style.
const isHoursNote = (text) => !parseWorkStyle(text) && /flex(?:ible)?[\s-]*time|flextime|フレックス|コアタイム|core[\s-]*time/i.test(normalizeWidth(text));
export const isInHouseNote = (text) => new RegExp(IN_HOUSE_NOTE.source).test(normalizeWidth(text));

export function parseWorkStyle(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return null;
  const lower = text.toLowerCase();
  // "No remote/hybrid work available", "リモートワーク・ハイブリッドワーク不可"
  if (/no (?:remote|hybrid|wfh)|(?:remote|hybrid|リモ|ハイブリッド|在宅|テレワーク)[^。.]{0,20}(?:不可|なし|not (?:available|allowed|possible))/.test(lower))
    return 'On-site';
  // Office as a rule, at most occasional home days ("原則、週5日オフィス出社").
  const officeRule = lower.match(/原則[^。]{0,10}出社|出社が基本|基本(?:的に)?出社|週\s*5\s*日[^。]{0,6}出社|fully (?:in[\s-]*)?office/);
  if (officeRule && !/在宅|リモート|remote/.test(officeRule[0])) return 'On-site';
  // A set number of office or home days per week is hybrid.
  if (/週\s*[1-4]\s*(?:日|回)[^。]{0,8}(?:出社|リモート|在宅|テレワーク)|(?:出社|リモート|在宅|テレワーク)[^。]{0,8}週\s*[1-4]\s*(?:日|回)|[1-4]\s*days? (?:a|per) week|[1-4]\s*days? in (?:the )?office/.test(lower))
    return 'Hybrid';
  if (/full(?:y)?[\s-]*remote|フルリモ|完全在宅|完全リモート|remote[\s-]*only|^wfh$|^remote(?: work)?$|^work(?:ing)? remotely$|^リモート(?:ワーク)?$|^在宅勤務$|^テレワーク$/.test(lower))
    return 'Remote';
  if (/hybrid|ハイブリッド|一部在宅|一部リモート|partial(?:ly)?[\s-]*remote/.test(lower) || REMOTE_WORDS.test(lower)) return 'Hybrid';
  if (/on[\s-]*site|出社|office|オフィス|常駐|in[\s-]*person/.test(lower.replace(IN_HOUSE_NOTE, ''))) return 'On-site';
  // Field work from home ("自宅からの直行直帰", "自宅を拠点に"): the work is on site, at customers.
  if (/直行[、,・\s]*直帰|自宅を拠点/.test(lower)) return 'On-site';
  return null;
}
/**
 * Employment type: 正社員 / 契約社員 / 派遣社員. Part-time and freelance rows are excluded
 * (the atlas covers full-time jobs only); unrecognized wording is kept as written.
 */
export function parseEmploymentType(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return { value: null, excluded: null };
  const lower = text.toLowerCase();
  if (/パート|アルバイト|バイト|part[\s-]*time|casual/.test(lower)) return { value: null, excluded: 'partTime' };
  if (/業務委託|業務請負|フリーランス|個人事業|freelance/.test(lower)) return { value: null, excluded: 'freelance' };
  // "(雇用)期間の定めなし" (no fixed term) is permanent; "期間の定めあり" is fixed-term.
  const noTerm = /期間の定め\s*[：:]?\s*[がは]?\s*(?:なし|無し|無(?!期)|ない|ありません)/.test(lower);
  const hasTerm = /期間の定め\s*[：:]?\s*[がは]?\s*(?:あり|有り|有(?!期)|ある)/.test(lower);
  const permanent = noTerm || /正社員|正規|permanent|no fixed[\s-]*term|indefinite|無期|regular employee/.test(lower);
  const contract = hasTerm || /契約社員|準社員|有期|嘱託|contract|fixed[\s-]*term(?! *\.?\s*$)/.test(lower.replace(/no fixed[\s-]*term/g, ''));
  if (permanent && contract && /\bor\b|または|もしくは/.test(lower)) return { value: null, excluded: null };
  if (permanent) return { value: '正社員', excluded: null };
  if (/派遣|dispatch|haken|temp[\s-]*to[\s-]*perm|temporary/.test(lower)) return { value: '派遣社員', excluded: null };
  if (contract || /契約/.test(lower)) return { value: '契約社員', excluded: null };
  // "Full-time" alone says the hours, not the contract: not stated.
  if (/^full[\s-]*time\b(?!\s*(?:contract|fixed))|^フルタイム/.test(lower)) return { value: null, excluded: null };
  return { value: null, excluded: null, unknown: true };
}

/** Minimum required education from free text; a stated "Minimum Education Level" wins. */
export function parseEducation(rawText) {
  const text = normalizeWidth(rawText);
  if (!text) return null;
  const known = normalizeChoice(text, CHOICES.education);
  if (Object.keys(CHOICES.education).includes(known)) return known;
  const lower = text.toLowerCase();
  const levels = [
    ['Doctorate', /doctor|ph\.?d|博士/],
    ['Master', /master|修士|大学院/],
    ['Bachelor', /bachelor|university|college degree|\bdegree\b|学士|学位|大学卒|大卒|四年制/],
    // 専門 alone also matches 専門知識 / 専門性, so only school words count.
    ['Associate / vocational', /associate|vocational|technical college|diploma|短大|短期大学|専門学校|専門卒|専修学校|高専|高等専門学校/],
    ['High school', /high[\s-]*school|高卒|高校/],
    ['None required', /学歴不問|no degree|not required|不問/],
  ];
  // The lowest level named is the requirement ("Bachelor's or Master's", "高校卒以上（大学院、大学…含む）").
  const named = levels.filter(([, re]) => re.test(lower)).map(([level]) => level);
  return named.length ? named[named.length - 1] : null;
}
// Fixed judgment categories and the Japanese / alternative spellings accepted for them.
export const CHOICES = {
  company_origin: {
    Japanese: ['日系', '日系企業', '日本企業'],
    'Foreign-affiliated': ['外資系', '外資', '外資系企業', 'Foreign', 'Foreign affiliated'],
    Unknown: [],
  },
  employment_source: {
    'Direct (company)': ['Direct', '直接雇用', '直接'],
    // A recruiter posts for a client company, which hires the worker directly.
    Recruiter: ['Recruitment agency', 'Placement', 'Agency', '人材紹介', '紹介会社', 'エージェント', '転職エージェント'],
    // The old combined value "Haken / agency" reads as dispatch, its worst case.
    'Dispatch (haken)': ['Dispatch', 'Haken', 'Haken / agency', '派遣', '派遣会社', '派遣・紹介会社', '紹介予定派遣'],
  },
  basis: { Stated: ['明記'], Inferred: ['推定'], 'Assumed worst': ['最悪想定'] },
  transfer_risk: {
    No: ['転勤なし', '転勤無', '転勤無し', 'なし', 'No transfers', 'No relocation'],
    Possible: ['転勤あり', '転勤の可能性あり', '勤務地変更の可能性あり', 'あり', 'Transfers possible', 'Possible transfer'],
    'High-risk': ['High risk', '全国転勤', '転勤必須', '定期的な異動', 'Transfer required', 'Relocation required'],
  },
  seniority: { Junior: ['ジュニア', '若手'], Mid: ['ミドル', '中堅'], Senior: ['シニア'], 'Manager+': ['Manager', '管理職', '管理職以上'] },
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
  relocation_support: {
    Yes: ['はい', 'あり', 'Offered', 'Available', 'Supported', 'Visa sponsorship', 'ビザサポートあり'],
    No: ['いいえ', 'なし', 'Not offered', 'Not available', 'Not supported', 'No visa sponsorship', 'ビザサポートなし'],
  },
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

// Yearly or monthly basis of a salary, for the mixed-basis note. Numeric columns are yearly.
function salaryBasis(text, parsed, hasValue) {
  if (!hasValue) return null;
  if (parsed.salary_min_m == null && parsed.salary_max_m == null) return 'annual';
  if (/年収|年俸|annual|\/\s*year|per\s*year/i.test(text)) return 'annual';
  if (/月給|月額|\/\s*month|monthly|per\s*month/i.test(text)) return 'monthly';
  return 'annual';
}

// "Not stated" placeholders (IMPORT-GUIDE section 1).
const PLACEHOLDER = /^(?:-|—|–|n\/?a|none|unknown|undisclosed|negotiable|not stated|not mentioned|非公開|不明|応相談|記載なし)$/i;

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
    'focus_duty', 'pbi_duty', 'focus_direct_duty', 'pbi_direct_duty', 'matched_keywords', 'required_keywords', 'relocation_support', 'industry', 'data_domain', 'data_domain_clean',
    'seniority', 'seniority_clean', 'education', 'work_style', 'skills_must', 'skills_welcome', 'transfer_risk',
  ].map(fold)
);

// Pay to be decided later ("経験と能力に基づく", "経験・能力を考慮の上、決定", "当社規定による") with no amount: not stated.
export function isSalaryUndisclosed(text) {
  const t = normalizeWidth(text);
  if (!t || /\d[\d,.]*\s*(?:万|円|千|億|million|m\b|k\b|jpy|yen)|[¥￥$]\s*\d/i.test(t)) return false;
  return /応相談|not disclosed|undisclosed|confidential|depends? on (?:experience|skills?|qualifications?|ability)|(?:経験|能力|スキル|前職|年齢)[^。]{0,12}(?:基づ|考慮|応じ|により|による|より|勘案|決定)|(?:当社|弊社)?規定(?:により|による|に基づ|に準ず)|面談(?:の上|にて)|要相談|相談の上|based on (?:experience|skills?|qualifications?|ability)|commensurate with|depending on (?:experience|skills?)|\bdoe\b/i.test(t);
}

// Hourly or daily pay with no monthly equivalent is left as not stated and counted.
function isHourlyOnly(text) {
  return HOURLY_OR_DAILY.test(text) && !/月額|月給|monthly/i.test(text);
}

// Monthly equivalents shown next to hourly pay (e.g. Hello Work's 月額（換算額）) are used ×12.
function salaryText(text) {
  if (HOURLY_OR_DAILY.test(text)) {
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
 * Blocking problems go to `errors`; the rest is summarized in `report` for the upload status.
 */
/**
 * Text of an uploaded file. UTF-8 (with or without BOM) is expected; a file that is not valid
 * UTF-8 is read as Shift_JIS (CP932), the encoding Japanese Excel saves CSV files in.
 */
export function decodeCsvBytes(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(data), encoding: 'utf-8' };
  } catch {
    try {
      return { text: new TextDecoder('shift_jis').decode(data), encoding: 'shift_jis' };
    } catch {
      return { text: new TextDecoder('utf-8').decode(data), encoding: 'utf-8' };
    }
  }
}

export function importSingleCsv(csvText, geography, Papa, { maxRows = MAX_IMPORT_ROWS, mappings = [] } = {}) {
  const errors = [];
  const warnings = [];
  let bestGuessMatches = 0;
  const report = {
    rowsRead: 0,
    excluded: { partTime: 0, freelance: 0, chosen: 0 },
    ignoredColumns: [],
    unparsed: { salary: 0, hourly: 0, workStyle: 0, location: 0 },
    // Rows left out as repeats: the same site and ID, or the same link.
    duplicates: 0,
    // Review values (IMPORT-GUIDE 8.1): values still unreadable, and values filled from saved choices.
    unmapped: [],
    applied: [],
    autoFilled: 0,
  };
  const choices = mappings instanceof Map ? mappings : mappingIndex(mappings);
  const unmapped = new Map();
  const applied = new Map();
  // The posting link of the row being read, so the review can open the postings behind a value.
  let rowLink = null;
  const MAX_LINKS = 5;
  const track = (bucket, column, value, extra = {}) => {
    const k = mappingKey(column, value);
    const entry = bucket.get(k) || { key: k, column, value, count: 0, links: [], ...extra };
    entry.count += 1;
    if (rowLink && entry.links.length < MAX_LINKS && !entry.links.includes(rowLink)) entry.links.push(rowLink);
    bucket.set(k, entry);
    return entry;
  };
  // A saved choice for this exact value, or undefined.
  const choiceFor = (column, raw) => {
    if (!raw) return undefined;
    const choice = choices.get(mappingKey(column, raw));
    if (choice) track(applied, column, raw, { mapped: choice.mapped });
    return choice;
  };
  // Choice columns: saved choice first, then the parser; unreadable values go to the review.
  const choose = (column, raw, parse) => {
    if (!raw) return null;
    const choice = choiceFor(column, raw);
    if (choice) return choice.mapped || null;
    const value = parse(raw);
    if (value == null) track(unmapped, column, raw);
    return value;
  };
  const canonical = (set) => (raw) => {
    const value = normalizeChoice(raw, set);
    return Object.keys(set).includes(value) ? value : null;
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
    errors.push({ file: 'postings', row: 1, message: 'Requires a location column (or prefecture, location_code or location_assumed)' });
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
  const seenIds = new Set();
  const seenUrls = new Map(); // link -> IDs seen with it (null = a row with no ID)
  const postings = [];
  const skills = [];

  parsed.data.forEach((rawRow, idx) => {
    const rowNum = idx + 2;
    const link = get(rawRow, 'url');
    rowLink = safeLink(link);

    const employmentRaw = get(rawRow, 'employment_type') || get(rawRow, 'employment_type_jp');
    const employmentChoice = choiceFor('employment_type', employmentRaw);
    if (employmentChoice?.mapped === EXCLUDE) {
      report.excluded.chosen += 1;
      return;
    }
    const employment = employmentChoice
      ? { value: employmentChoice.mapped || null, excluded: null }
      : parseEmploymentType(employmentRaw);
    if (employment.excluded) {
      report.excluded[employment.excluded] += 1;
      return;
    }
    if (employment.unknown) track(unmapped, 'employment_type', employmentRaw);

    // Repeats are skipped, not fatal: the same site and ID (IDs are only unique within one site),
    // or the same link. A shared link with different IDs is not a repeat: sites without permanent
    // links (Hello Work) give the search page as the link and the job number as the ID.
    // The first row wins; the load report counts the rest.
    const idRaw = get(rawRow, 'id') || get(rawRow, 'key');
    const site = get(rawRow, 'site');
    const urlRaw = get(rawRow, 'url');
    const idKey = idRaw ? `${fold(site || '')}|${idRaw}` : null;
    const urlKey = urlRaw ? urlRaw.trim().replace(/#.*$/, '').replace(/\/+$/, '') : null;
    const urlIds = urlKey ? seenUrls.get(urlKey) : null;
    if ((idKey && seenIds.has(idKey)) || (urlIds && (!idKey || urlIds.has(null)))) {
      report.duplicates += 1;
      return;
    }
    if (idKey) seenIds.add(idKey);
    if (urlKey) seenUrls.set(urlKey, (urlIds || new Set()).add(idKey));
    let key = idRaw || urlRaw || `row-${rowNum}`;
    if (seenKeys.has(key)) key = `${site || 'row'}:${key}`;
    if (seenKeys.has(key)) key = `${key}#${rowNum}`;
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
    // Separate stated / assumed codes: a blank stated code means "workplace not stated", so the
    // posting drops out of "Stated locations only" instead of borrowing location_code.
    for (const key of ['location_actual_code', 'location_assumed_code']) {
      if (fieldLookup.has(key)) locationInput[key] = get(rawRow, key) || null;
    }

    const locationRaw = locationInput.location;
    const locationChoice = choiceFor('location', locationRaw);
    if (locationChoice) {
      locationInput.location = null;
      if (locationChoice.mapped) locationInput.location_code = locationChoice.mapped;
    }
    let resolved = resolvePostingLocations(locationInput, geography);
    const isUnknownPlace = (message) => /^Unknown (?:actual |assumed )?city: /.test(message);
    const isAmbiguous = (r) => r.warnings.some((w) => w.reason === 'ambiguous-ward' && w.field === 'location_actual');
    if ((resolved.errors.some(isUnknownPlace) || isAmbiguous(resolved)) && locationInput.location) {
      const parts = locationInput.location.split(LOCATION_PARTS).map((part) => part.trim()).filter(Boolean);
      for (const part of parts.length > 1 ? parts : []) {
        const attempt = resolvePostingLocations({ ...locationInput, location: part }, geography);
        if (!attempt.errors.length && attempt.posting.location_code && !isAmbiguous(attempt)) {
          resolved = attempt;
          break;
        }
      }
    }
    // Placed only at prefecture level ("【東京本社】 / 東京都渋谷区…", "東京・神奈川のお客様先⏎東京都大田区…"):
    // a later part that names a city or ward adds the detail, preferably in the same prefecture.
    const isPrefLevel = (r) => /000$/.test(r.posting.location_code || '');
    if (isPrefLevel(resolved) && locationInput.location) {
      let same = null;
      let sameStation = null;
      let other = null;
      const prefecture = resolved.posting.prefecture;
      const usable = (r) => !r.errors.length && r.posting.location_code && !isPrefLevel(r) && !isAmbiguous(r);
      for (const part of locationInput.location.split(LOCATION_PARTS).map((x) => x.trim())) {
        if (!part || !/[市区町村郡駅]|-(?:shi|ku)\b|\b(?:city|ward|station)\b/i.test(part)) continue;
        // First read inside the prefecture already found ("新富町駅" is in Tokyo here, not Toyama).
        const inside = resolvePostingLocations({ ...locationInput, location: part, prefecture }, geography);
        if (usable(inside) && inside.posting.prefecture === prefecture) {
          // An address wins over a station (only the nearest stop) in another part.
          if (inside.viaStation) {
            sameStation ??= inside;
            continue;
          }
          same = inside;
          break;
        }
        const attempt = resolvePostingLocations({ ...locationInput, location: part }, geography);
        if (usable(attempt)) other ??= attempt;
      }
      if (same || sameStation || other) resolved = same || sameStation || other;
    }
    // Nationwide, remote-only, region-only or no place at all ("全国どこでも勤務OK!", "九州全域",
    // "フルリモート案件…", "「自社内勤務」です"): workplace not stated, as plain "全国" is.
    if (resolved.errors.some(isUnknownPlace) && NOT_PLACED.test(locationInput.location)) {
      resolved = resolvePostingLocations({ ...locationInput, location: null }, geography);
    }
    const unknownPlaces = resolved.errors.filter(isUnknownPlace);
    if (locationRaw && !locationChoice) {
      const ambiguous = isAmbiguous(resolved);
      if (unknownPlaces.length || ambiguous) track(unmapped, 'location', locationRaw, { ambiguous });
    }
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
    const salaryChoice = choiceFor('salary', salaryRaw);
    const chosenSalary = salaryChoice ? parseMappedSalary(salaryChoice.mapped) : null;
    const salaryParsed = salaryChoice
      ? {
          salary_min_m: chosenSalary?.min ?? null,
          salary_max_m: chosenSalary?.max ?? null,
          salary_band: salaryBandFromAnnualMin(chosenSalary?.min ?? null),
        }
      : parseSalary(salaryText(salaryRaw));
    if (salaryRaw && !salaryChoice && salaryParsed.salary_min_m == null && !isSalaryUndisclosed(salaryRaw)) {
      track(unmapped, 'salary', salaryRaw, { hourly: HOURLY_OR_DAILY.test(salaryRaw) });
      if (isHourlyOnly(salaryRaw)) report.unparsed.hourly += 1;
      else report.unparsed.salary += 1;
    }
    // A single amount is both the minimum and the maximum, unless it is a lower bound ("from 5M", "500万円以上", "500万円〜").
    if (
      !salaryChoice &&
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
    const salary_basis = salaryChoice
      ? salary_min_m != null || salary_max_m != null
        ? 'annual'
        : null
      : salaryBasis(salaryRaw, salaryParsed, salary_min_m != null || salary_max_m != null);

    if (salary_min_m != null && salary_max_m != null && salary_min_m > salary_max_m) {
      errors.push({ file: 'postings', row: rowNum, message: 'Salary minimum exceeds maximum' });
    }

    const experienceRaw = get(rawRow, 'experience');
    const experienceChoice = choiceFor('experience', experienceRaw);
    const exp = experienceChoice
      ? {
          years_min: experienceChoice.mapped === '' ? null : Number(experienceChoice.mapped),
          years_bucket: experienceChoice.mapped === '' ? null : yearsBucketFromMin(Number(experienceChoice.mapped)),
        }
      : parseExperience(experienceRaw);
    const yearsRaw = get(rawRow, 'years_min');
    // Only text that looks like a duration goes to the review; "営業経験" or "あれば尚可 …" states no minimum years.
    if (
      experienceRaw &&
      !experienceChoice &&
      exp.years_min == null &&
      yearsRaw === '' &&
      /\d|[一二三四五六七八九十]年|years?|yrs?|ヶ月|か月|months?/i.test(experienceRaw)
    )
      track(unmapped, 'experience', experienceRaw);
    let years_min = exp.years_min;
    if (yearsRaw !== '') {
      const num = Number(yearsRaw);
      if (!Number.isFinite(num) || num < 0) {
        errors.push({ file: 'postings', row: rowNum, message: 'years_min must be a non-negative number' });
        years_min = null;
      } else years_min = num;
    }
    const years_bucket = get(rawRow, 'years_bucket') || yearsBucketFromMin(years_min) || exp.years_bucket;

    const language = (column, isJapanese) => {
      const raw = get(rawRow, column);
      const parsedLevel = parseLanguageLevel(raw, isJapanese);
      const choice = choiceFor(column, raw);
      if (choice) return { level: choice.mapped || null, cert: parsedLevel.cert };
      if (raw && parsedLevel.level == null && parsedLevel.cert == null) track(unmapped, column, raw);
      return parsedLevel;
    };
    const jp = language('jp_level', true);
    const en = language('en_level', false);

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
    const inHouseNote = isInHouseNote(workStyleRaw) || isHoursNote(workStyleRaw);
    // "100%自社内", "客先常駐なし" say where, not how: read them for work_model below, never send them to the review.
    const work_style = inHouseNote
      ? (choiceFor('work_style', workStyleRaw)?.mapped ?? parseWorkStyle(workStyleRaw)) || null
      : choose('work_style', workStyleRaw, parseWorkStyle);
    if (workStyleRaw && !work_style && !inHouseNote && !choices.has(mappingKey('work_style', workStyleRaw))) report.unparsed.workStyle += 1;
    const workModelRaw = get(rawRow, 'work_model');
    // "100%自社内" in work_style or work_model says the work is In-house.
    const work_model =
      choose('work_model', workModelRaw, (raw) => canonical(CHOICES.work_model)(raw) ?? (isInHouseNote(raw) ? 'In-house' : null)) ??
      (inHouseNote ? 'In-house' : null);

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
      transfer_risk: choose('transfer_risk', get(rawRow, 'transfer_risk'), canonical(CHOICES.transfer_risk)),
      relocation_support: choose('relocation_support', get(rawRow, 'relocation_support'), canonical(CHOICES.relocation_support)),
      employment_type_jp: employment.value,
      employment_type_basis: normalizeChoice(get(rawRow, 'employment_type_basis'), CHOICES.basis),
      employment_source: choose('employment_source', get(rawRow, 'employment_source'), canonical(CHOICES.employment_source)),
      employment_source_basis: normalizeChoice(get(rawRow, 'employment_source_basis'), CHOICES.basis),
      workplace_owner: get(rawRow, 'workplace_owner') || null,
      role_family: get(rawRow, 'role_family') || null,
      company_origin: choose('company_origin', get(rawRow, 'company_origin'), canonical(CHOICES.company_origin)),
      work_model,
      work_model_basis: get(rawRow, 'work_model_basis') || (work_model && !workModelRaw ? 'Stated' : null),
      focus_duty: get(rawRow, 'focus_duty') || get(rawRow, 'pbi_duty') || null,
      focus_direct_duty: normalizeChoice(
        get(rawRow, 'focus_direct_duty') || get(rawRow, 'pbi_direct_duty'),
        CHOICES.focus_direct_duty
      ),
      industry: get(rawRow, 'industry') || null,
      matched_keywords: splitMulti(get(rawRow, 'matched_keywords')),
      required_keywords: splitMulti(get(rawRow, 'required_keywords')),
      data_domain_clean: splitMulti(get(rawRow, 'data_domain') || get(rawRow, 'data_domain_clean')),
      seniority_clean: choose('seniority', get(rawRow, 'seniority') || get(rawRow, 'seniority_clean'), canonical(CHOICES.seniority)),
      years_min,
      years_bucket,
      education: choose('education', get(rawRow, 'education'), parseEducation),
      jp_level: jp.level,
      jlpt_required: get(rawRow, 'jlpt_required') || jp.cert,
      en_level: en.level,
      toeic_required: cleanToeic(get(rawRow, 'toeic_required')) || en.cert,
      other_languages: splitMulti(get(rawRow, 'other_languages')),
      salary_min_m,
      salary_max_m,
      salary_band,
      salary_basis,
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

  // Grouped for the review screen, in REVIEW_COLUMNS order, most frequent first.
  const grouped = (bucket) =>
    REVIEW_COLUMNS.map(({ column }) => ({
      column,
      items: [...bucket.values()].filter((e) => e.column === column).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    })).filter((group) => group.items.length);
  report.unmapped = grouped(unmapped);
  report.applied = grouped(applied);
  report.autoFilled = applied.size;

  return { errors, warnings, bestGuessMatches, postings, skills, ignoredRawColumns, report };
}
