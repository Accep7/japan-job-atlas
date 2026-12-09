// Builds the "copy prompt for my AI agent" text (IMPORT-GUIDE.md section 10). Pure and testable.
// The template stays in English: agents read it, and the CSV column names are English.

export const PROMPT_TEMPLATE = `You are preparing a dataset of job postings in Japan for a map-based visualization tool that charts job openings by area, salary, skills and requirements. I will load your CSV into that tool in my browser.

PURPOSE: {{PURPOSE}}
{{#PRIVATE}}This is for my private analysis only; I will not republish individual postings. Look for jobs the way a person looking for a job would, on the sites' normal public pages.{{/PRIVATE}}
{{#PUBLIC}}I intend to publish or share results based on this data. Before using a site, read its terms of use and use it only if they allow reuse or republication of its job information. Skip sites that restrict reuse, even if the pages are readable, and tell me. For each site you use, report its reuse conditions (attribution, update or removal duties, required disclosures) with a link.{{/PUBLIC}}

HOW TO READ THE SITES
- Start with your quickest way of reading pages, such as a text or fetch tool. If a site blocks it (403, 429, an access-denied or challenge page), returns an empty or unreadable page, or shows no results without JavaScript, switch that site to the next way below. Do not keep retrying a way that failed.
- The next ways, in this order: the site's own search page and links instead of guessed URLs, or another public address of the same site (e.g. its Japan or mobile version); then your browser; then computer use, as a last resort.
- Do not give up on a site until every way you have has failed. The only reasons to stop earlier are a captcha or human check that I did not complete (see BEFORE YOU COLLECT), a login wall, or a hard ban (a notice that you or your connection are banned or blocked, still shown in a real browser).
- If a site shows a language you cannot read well, switch it to Japanese or English with the site's own language setting.

BEFORE YOU COLLECT
- Open each selected site's search page once, in the order listed, reading it as described above, and note every site that shows a captcha, a Cloudflare check or another "verify you are human" page.
- If any site shows such a check, stop and tell me which sites need it: send me a push notification if your tool can, otherwise a message. Then wait until I confirm that I have completed the checks in your browser, and continue with those sites. Never solve or get around these checks yourself.
- If I do not answer within 15 minutes, or nobody can answer (an unattended run), continue with the other sites, skip the ones that still show a check, and say so in your note.

TASK
{{#OCCUPATION}}Collect full-time job postings in Japan for this job role: "{{SUBJECT}}".
- Include postings whose main duties are "{{SUBJECT}}" work or an equivalent role. Search for it under its English and Japanese job titles and common synonyms (e.g. for "Data analyst": データアナリスト, 分析担当, BI analyst), and use the site's own job category where there is one.
- Judge by the duties, not the title: exclude jobs that only mention it, support-only or administrative roles around it, and jobs where it is only a possible future assignment.
- Before collecting, write down what counts as "{{SUBJECT}}" for this survey: a few included job titles or duties, and a few look-alike roles you will exclude (in some fields the same title means different work). Apply them the same way on every site.{{/OCCUPATION}}
{{#KEYWORD}}Collect full-time job postings in Japan that mention any of these keywords: {{KEYWORD_LIST}}.
- Include postings that mention at least one of them anywhere in the title or description, in any role.
- Also match the common Japanese and English spellings of each keyword (e.g. パワーBI for Power BI, エクセル for Excel).{{/KEYWORD}}
{{#EXCLUDE}}- Leave out postings that match any of these, even if they otherwise fit: {{EXCLUDE}}. They do not count toward the limit; say in your note how many you left out.{{/EXCLUDE}}
- Sites: {{SITES}}. Split: {{SITE_SPLIT}}.
- Each site's share is a target, not a quota: aim for it where the site has enough matching postings. If a site has fewer, take all it has and give the rest of its share to the next selected site you can access; an unreachable share is fine, so do not stress over it.
- Some sites block or redirect visitors from outside Japan. If a site shows another country's version or redirects you, use its Japan address (e.g. jp.indeed.com) and set the location to Japan.
- If a selected site is still not available after every way in HOW TO READ THE SITES, skip it and give its share to the next selected site you can access, in the order listed. Never use a VPN or proxy to get around a block.
- {{MAX_POSTINGS}} postings is an upper limit, not a quota you must reach: never exceed it. The settings may allow fewer matching postings (for example a short date range, a small area or a narrow role); then collect all you can find, report the real number, and never pad or loosen the settings to fill the gap. This is a long task: keep going until you reach the limit or have used up every site you can access. Do not stop after a few pages.
- Published: {{PERIOD}}. Work location: {{AREA}}.
{{#DATED}}- A posting is in scope if it was first posted or last updated within this period. Use whichever date the site shows; if it shows neither, rely on the site's own date filter.{{/DATED}}
{{#RELOCATION}}- I am also interested in jobs open to candidates moving to Japan from abroad: record explicit relocation support in relocation_support (see below). Do not limit the search to those jobs.{{/RELOCATION}}
- Take postings in each site's default order of its main search results; do not re-sort or cherry-pick. Skip results outside the role or the settings: they do not count.
- Skip ads, sponsored or promoted cards (labelled e.g. Sponsored, Promoted, スポンサー, 広告, PR, Pick up!, 積極採用中) and "recommended" blocks. If you cannot tell whether a card is an ad, keep it and say so in your note.
- Note the search settings and the date you searched.

RULES
- Browse like a person looking for a job: use each site's normal search with your search terms and filters, page through the results, and open postings one at a time. One page at a time, never in parallel, with a pause of a few seconds between pages.
- Before deciding a site has nothing more, try your other search terms and the next result pages. Move on once two result pages in a row bring nothing new in scope.
- Read public pages only. Do not log in, do not solve captchas yourself, and do not apply, save or message. If a captcha or human check appears later, pause and ask me as in BEFORE YOU COLLECT.
- Full-time only: include permanent, fixed-term contract and dispatch jobs that are full-time. Skip part-time (パート, アルバイト, casual work) and freelance / 業務委託 contracts entirely: leave them out with the site's employment-type filter where there is one, and drop any you still find. They must not appear in the CSV and do not count toward the {{MAX_POSTINGS}} limit.
- One row per posting. Remove duplicates: same link, or same employer and exactly the same title (use a visible corporate number, 法人番号, to recognize the same employer under branch names). Keep the first; if the same job is on two sites, keep it from the site listed earlier in Sites.
- Copy factual fields as written in the posting (Japanese is fine); the tool converts them. Never invent data: if the posting does not say it, leave the cell blank.
{{#FULL}}- Judgment columns follow the definitions below; if the evidence is not on the posting, leave them blank.{{/FULL}}
- Leave out recruiters' or contact persons' names, emails and phone numbers. Company names and business work addresses are fine.

OUTPUT: one UTF-8 CSV named jobs-{{FILE_SUBJECT}}.csv, header row first, with exactly these columns (always include every column, even if all its cells are blank):
title            job title as posted (must not be blank)
location         work location as stated (prefecture/city/ward/address); include the prefecture name if the posting shows it. If several, put all in this cell, main one first. Blank if not stated.
id               the site's job ID if visible
url              direct link to the posting; if the site has no permanent link (e.g. Hello Work), the search page you found it on, with the site's job number in id
site             site name, e.g. ハローワーク, Daijob
company          employer name; 非公開 if hidden
salary           as written, including the period and main offered amount, e.g. 年収500万円〜700万円, 月給22万円〜25万円; if hourly or daily pay also shows a monthly equivalent, include it
experience       REQUIRED experience only, as written (e.g. 営業経験3年以上, 経験不問). Leave out preferred / あれば尚可 experience.
jp_level         Japanese requirement as written, incl. JLPT if given
en_level         English requirement as written, incl. TOEIC if given
employment_type  as written, e.g. 正社員 / 契約社員 / 派遣
work_style       only explicit remote / hybrid / telework / on-site wording, copied as written; blank if not stated (do not infer on-site from an address)
skills_must      required skills or licenses, short names separated by " | ". Use ONE spelling per skill across all rows (e.g. always "Excel", never also エクセル; see AFTER COLLECTING). Keep important levels (普通自動車免許（AT限定可）). Not experience, not duties, not 不問.
skills_welcome   nice-to-have skills, same format
{{#RELOCATION}}
relocation_support Yes = the posting explicitly offers relocation or visa support to candidates moving to Japan (visa sponsorship, relocation package, moving costs, overseas applicants welcome with support); No = it explicitly offers none, or requires applicants to already live in Japan or hold the right to work here; blank if not mentioned
{{/RELOCATION}}
{{#KEYWORD}}
matched_keywords which of the keywords above the posting mentions, separated by " | " and spelled exactly as listed (e.g. {{KEYWORD_EXAMPLE}})
required_keywords which of the matched keywords are MUST requirements (必須, required qualifications), same format; blank if none. Preferred / 歓迎 / nice-to-have mentions do not count.
{{/KEYWORD}}
{{#FULL}}
role_family      a group of similar roles within this survey (set after collecting, see AFTER COLLECTING)
industry         employer's industry (or the client's, if an agency names it), as a broad group of your own (see AFTER COLLECTING)
company_origin   Japanese or Foreign-affiliated, only if ownership/origin is stated (e.g. 外資系); a Japanese name or address is not proof
employment_source  who would employ the worker: Direct = the hiring company itself, including IT services (SES) firms whose own staff work at clients, and staffing companies hiring for their own office; Recruiter = a recruitment agency (人材紹介) posts it for a client company, which would be the employer, named or not; Dispatch = a staffing agency employs the worker and sends them to a client (派遣, 紹介予定派遣)
employment_source_basis  Stated or Inferred
location_assumed only if location is blank or vague (e.g. 全国): an office or HQ address shown on the same posting. Never replace an explicit home-based or regional field job with HQ. Otherwise blank.
                 Exception: if the posting explicitly says the job is in one city while the agency or its office is in another, location is the job city, never the agency's (for its ward, see AFTER COLLECTING).
seniority        Junior / Mid / Senior / Manager+, judged from the title or required experience; blank if unclear
education        minimum required education: High school / Associate / vocational / Bachelor / Master / Doctorate / None required; blank if not stated
work_model       In-house / Client projects / Dispatch: the work is for the employer itself, for its clients, or on-site at a client (dispatch / SES); blank if unclear
transfer_risk    from the posting text only. No = says no transfers (転勤なし, 転勤無) or the job is fully remote; Possible = transfers mentioned as possible (転勤あり, 転勤の可能性あり, 勤務地変更の可能性あり) or several work sites listed; High-risk = relocation expected or required (全国転勤, 転勤必須, 定期的な異動); blank if transfers are not mentioned. Never infer it from a missing or assumed location.
{{#KEYWORD}}
focus_duty        Core / Listed duty / Requirement only / Nice-to-have only: how central the most central matched keyword is
{{/KEYWORD}}
{{/FULL}}

AFTER COLLECTING
- Make each skill's spelling the same across all rows (skills_must, skills_welcome).
{{#FULL}}
- role_family: define up to 12 groups of similar roles within this survey (fewer for a small survey) and label every row consistently.
- industry: use up to 20 broad groups of your own (fewer for a small survey), the same way in every row.
- Ward rule for location_assumed: if a job city with wards (Tokyo's 23 wards or a designated city such as Osaka, Yokohama or Nagoya) was named without a ward, put in location_assumed the ward of that city that appears most often among this survey's postings in the same city (e.g. 大阪市北区). Keep location as stated (e.g. 大阪市).
{{/FULL}}

CSV rules: quote cells that contain commas, quotes or line breaks; no extra columns; no summary rows.

When done, give me the file and a short note:
- postings per site;
- search settings and date;
- the search terms you used (job titles, synonyms, spellings);
{{#OCCUPATION}}- what you counted as the role, and the look-alike roles you excluded;{{/OCCUPATION}}
- how you read each site (text or fetch tool, browser, or computer use), and which ways failed first;
- for each selected site you could not use: why (blocked, region-locked, login wall, captcha, or its rules) and what you did instead (which site took its share, and how many postings it added);
{{#PUBLIC}}- each used site's reuse conditions, with a link;
{{/PUBLIC}}- anything you were unsure about.`;

/** Start addresses given to the agent, so it does not have to guess them. */
export const SITE_ADDRESSES = {
  Indeed: 'jp.indeed.com',
  doda: 'doda.jp',
  'ハローワーク (Hello Work)': 'www.hellowork.mhlw.go.jp',
  LinkedIn: 'www.linkedin.com/jobs',
  Daijob: 'www.daijob.com',
  CareerCross: 'www.careercross.com',
  'マイナビ転職': 'tenshoku.mynavi.jp',
  'リクナビNEXT': 'next.rikunabi.com',
  'エン転職': 'employment.en-japan.com',
  'type転職': 'type.jp',
  'Forkwell Jobs': 'jobs.forkwell.com',
  Wantedly: 'www.wantedly.com',
  'GaijinPot Jobs': 'jobs.gaijinpot.com',
  TokyoDev: 'www.tokyodev.com/jobs',
  'Japan Dev': 'japan-dev.com/jobs',
  'YOLO WORK': 'work.yolo-japan.com',
};

export const PROMPT_SITES = [
  'Indeed',
  'doda',
  'ハローワーク (Hello Work)',
  'LinkedIn',
  'Daijob',
  'CareerCross',
  'マイナビ転職',
  'リクナビNEXT',
  'エン転職',
  'type転職',
  'Forkwell Jobs',
  'Wantedly',
  // English boards aimed at foreigners: Japanese level and visa / relocation are often stated.
  'GaijinPot Jobs',
  'TokyoDev',
  'Japan Dev',
  'YOLO WORK',
];

/** Keep or drop each {{#NAME}}…{{/NAME}} block (innermost first), then fill the placeholders. */
export function fillTemplate(template, flags, values) {
  let text = template;
  let previous;
  do {
    previous = text;
    text = text.replace(/\{\{#([A-Z]+)\}\}(\n?)((?:(?!\{\{#)[\s\S])*?)\{\{\/\1\}\}(\n?)/g, (_, name, open, body, close) => {
      if (!flags[name]) return '';
      // A block on its own lines drops the marker lines; an inline block keeps its line break.
      return open ? body : body + close;
    });
  } while (text !== previous);
  return text.replace(/\{\{([A-Z_]+)\}\}/g, (match, name) => (name in values ? String(values[name]) : match));
}

function describePeriod(period) {
  if (period?.mode === 'days' && Number(period.days) > 0) return `the last ${Number(period.days)} days`;
  if (period?.mode === 'since' && period.since) return `since ${period.since}`;
  return 'no date filter';
}

/** Comma-separated keywords (also 、，), trimmed, without duplicates. */
export function splitKeywords(text) {
  const seen = new Map();
  for (const part of String(text || '').split(/[,、，]/)) {
    const value = part.trim();
    if (value && !seen.has(value.toLowerCase())) seen.set(value.toLowerCase(), value);
  }
  return [...seen.values()];
}

export const MAX_KEYWORDS = 5;
export const MAX_PROMPT_POSTINGS = 10_000;

/**
 * options: { purpose: 'private'|'public', subjectType: 'keyword'|'occupation', subject, sites: string[],
 *            split: '' (evenly) or text, period: {mode:'any'|'days'|'since', days, since}, area: '' (all of Japan)
 *            or text, maxPostings, depth: 'basic'|'full', exclude: free text (optional), relocation: boolean }
 */
export function buildAgentPrompt(options) {
  const isKeyword = options.subjectType === 'keyword';
  const keywords = isKeyword ? splitKeywords(options.subject) : [];
  const subject = isKeyword ? keywords.join(', ') : String(options.subject || '').trim();
  const flags = {
    PRIVATE: options.purpose === 'private',
    PUBLIC: options.purpose === 'public',
    KEYWORD: options.subjectType === 'keyword',
    OCCUPATION: options.subjectType !== 'keyword',
    FULL: options.depth === 'full',
    RELOCATION: Boolean(options.relocation),
    DATED: describePeriod(options.period) !== 'no date filter',
    EXCLUDE: Boolean(excludeText(options.exclude)),
  };
  const values = {
    PURPOSE: options.purpose === 'public' ? 'Publication' : 'Private analysis',
    SUBJECT: subject,
    KEYWORD_LIST: keywords.map((k) => `"${k}"`).join(', '),
    KEYWORD_EXAMPLE: keywords.slice(0, 2).join(' | '),
    FILE_SUBJECT: subject.replace(/[\\/:*?"<>|,\s]+/g, '-').replace(/-+/g, '-') || 'survey',
    SITES: options.sites.map((site) => (SITE_ADDRESSES[site] ? `${site} (${SITE_ADDRESSES[site]})` : site)).join(', '),
    SITE_SPLIT: customSplitText(options) || String(options.split || '').trim() || 'evenly',
    PERIOD: describePeriod(options.period),
    AREA: String(options.area || '').trim() || 'all of Japan',
    MAX_POSTINGS: Number(options.maxPostings) > 0 ? Math.round(Number(options.maxPostings)) : 300,
    EXCLUDE: excludeText(options.exclude),
  };
  return fillTemplate(PROMPT_TEMPLATE, flags, values);
}

/** The user's free-text exclusions on one line, without a closing period; '' when blank. */
export function excludeText(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.。]+$/, '');
}

/** "Indeed 100, doda 200" from a custom per-site split ([[site, count], ...]). */
function customSplitText(options) {
  const pairs = options.splitCounts || [];
  return pairs.length ? pairs.map(([site, n]) => `${site} ${Number(n)}`).join(', ') : '';
}

const isWhole = (value, min, max) => /^\d+$/.test(String(value ?? '').trim()) && Number(value) >= min && Number(value) <= max;

/** A date filter that is chosen must be complete: 1-3650 whole days, or a real date not in the future. */
export function validPeriod(period, today = new Date()) {
  if (period?.mode === 'days') return isWhole(period.days, 1, 3650);
  if (period?.mode === 'since') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(period.since || ''));
    if (!m) return false;
    const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return date.getUTCMonth() === +m[2] - 1 && date.getTime() <= today.getTime();
  }
  return true;
}

/** A custom split gives every site a whole number, at least one above 0, adding up to no more than the limit. */
export function validSplit(options) {
  if (!options.splitCounts) return true;
  const pairs = options.splitCounts;
  if (!pairs.length || pairs.some(([, n]) => !isWhole(n, 0, MAX_PROMPT_POSTINGS))) return false;
  const total = pairs.reduce((s, [, n]) => s + Number(n), 0);
  return total > 0 && (!validMaxPostings(options.maxPostings) || total <= Number(options.maxPostings));
}

/** Is the upper limit a whole number from 1 to MAX_PROMPT_POSTINGS? */
export function validMaxPostings(value) {
  const text = String(value ?? '').trim();
  return /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= MAX_PROMPT_POSTINGS;
}

/**
 * What still blocks the prompt, as keys for the UI: purpose, subject, keywords (more than
 * MAX_KEYWORDS), sites, max, period (an incomplete date filter), split (an invalid custom split).
 */
export function missingPromptFields(options) {
  const missing = [];
  if (options.purpose !== 'private' && options.purpose !== 'public') missing.push('purpose');
  if (!String(options.subject || '').trim()) missing.push('subject');
  else if (options.subjectType === 'keyword' && splitKeywords(options.subject).length > MAX_KEYWORDS) missing.push('keywords');
  if (!options.sites.length) missing.push('sites');
  if (!validMaxPostings(options.maxPostings)) missing.push('max');
  if (!validPeriod(options.period)) missing.push('period');
  if (!validSplit(options)) missing.push('split');
  return missing;
}
