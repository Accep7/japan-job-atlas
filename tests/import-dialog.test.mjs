import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAgentPrompt, fillTemplate, missingPromptFields, PROMPT_TEMPLATE } from '../web/src/data/agent-prompt.js';
import { PROMPT_TEXT } from '../web/src/ui/agent-prompt-form.js';
import { GUIDE } from '../web/src/ui/import-guide.js';

const base = {
  purpose: 'private',
  subjectType: 'keyword',
  subject: 'Power BI',
  sites: ['Indeed', 'doda'],
  period: { mode: 'any' },
  area: '',
  maxPostings: 300,
  depth: 'basic',
};

test('agent prompt: markers follow purpose, survey type and depth; placeholders are filled', () => {
  const privateBasic = buildAgentPrompt(base);
  assert.ok(!/\{\{/.test(privateBasic), 'no markers or placeholders left');
  assert.ok(!/\n\n\n/.test(privateBasic), 'removed blocks leave no blank runs');
  assert.match(privateBasic, /PURPOSE: Private analysis\nThis is for my private analysis only/);
  assert.doesNotMatch(privateBasic, /I intend to publish/);
  assert.match(privateBasic, /mention any of these keywords: "Power BI"\./);
  assert.match(privateBasic, /at least one of them anywhere in the title or description/);
  assert.match(privateBasic, /\nmatched_keywords which of the keywords/, 'keyword surveys record the matches even at basic depth');
  assert.doesNotMatch(privateBasic, /Japan Job Atlas|atlas/i, 'the prompt describes the tool instead of naming it');
  assert.doesNotMatch(privateBasic, /main duties are/);
  assert.doesNotMatch(privateBasic, /role_family/);
  assert.match(privateBasic, /Sites: Indeed \(jp\.indeed\.com\), doda \(doda\.jp\)\.\n/);
  assert.match(privateBasic, /Published: no date filter\. Work location: all of Japan\./);
  assert.match(privateBasic, /jobs-Power-BI\.csv/);
  assert.doesNotMatch(privateBasic, /reuse conditions, with a link/);

  const publicFull = buildAgentPrompt({
    ...base,
    purpose: 'public',
    subjectType: 'occupation',
    subject: 'Truck driver',
    period: { mode: 'days', days: 30 },
    area: 'Hokkaido',
    maxPostings: 150,
    depth: 'full',
  });
  assert.match(publicFull, /PURPOSE: Publication\nI intend to publish/);
  assert.match(publicFull, /job role: "Truck driver"/);
  assert.match(publicFull, /main duties are "Truck driver" work or an equivalent role/);
  assert.match(publicFull, /English and Japanese job titles and common synonyms/);
  assert.doesNotMatch(publicFull, /matched_keywords/);
  assert.match(publicFull, /\nrole_family {6}a group of similar roles/);
  assert.doesNotMatch(publicFull, /focus_duty/, 'keyword-only columns are left out of occupation surveys');
  assert.doesNotMatch(publicFull, /Split:|its share/, 'no per-site split or shares');
  assert.match(publicFull, /Published: the last 30 days\. Work location: Hokkaido\./);
  assert.match(publicFull, /150 postings is an upper limit, not a quota you must reach: never exceed it\./);
  assert.match(publicFull, /collect all you can find, report the real number, and never pad or loosen the settings/);
  // Balance is a soft aim: about the same from each site first, then fill up to the limit; an empty site is fine.
  assert.match(publicFull, /Keep the dataset roughly balanced between the sites: collect a few postings at a time from each site you can read, in turn/);
  assert.match(publicFull, /Reaching the limit matters more than balance: never delete rows afterwards to balance\./);
  assert.match(publicFull, /If a site runs out of matching postings or cannot be used, just move on to the others; that is fine/);
  // Unavailable sites: Japan address first, then the other sites; no VPN; a report per site.
  assert.match(publicFull, /use the site's Japan address \(e\.g\. jp\.indeed\.com\) and set the location to Japan/);
  assert.match(publicFull, /Never use a VPN or proxy/);
  assert.match(publicFull, /This is a long task: keep going until you reach the limit/);
  assert.match(publicFull, /for each selected site you could not use: why .* and what you did instead/);
  assert.match(publicFull, /use up to 20 broad groups of your own \(fewer for a small survey\)/);
  // Private analysis: browse like a person looking for a job. Publication stays strict.
  assert.match(privateBasic, /Look for jobs the way a person looking for a job would/);
  assert.doesNotMatch(privateBasic, /terms explicitly forbid automated access/);
  // Every site is tried first; human checks pause the run for the user, who completes them.
  assert.match(privateBasic, /HUMAN CHECKS\n- Before collecting, open each selected site's search page once/);
  assert.match(privateBasic, /wait about 10 seconds and read the page again: a plain "Just a moment\.\.\." often clears by itself\. If the check is still there, tell me which sites need it: send me a push notification if your tool can, otherwise a message\. Then wait until I confirm/);
  assert.match(privateBasic, /Never solve or get around these checks yourself/);
  assert.doesNotMatch(privateBasic, /robots/i);
  assert.doesNotMatch(publicFull, /Look for jobs the way a person looking for a job would/);
  assert.match(privateBasic, /One page at a time, never in parallel/);
  assert.match(privateBasic, /try your other search terms and the next result pages/);
  assert.match(publicFull, /- each used site's reuse conditions, with a link;\n- anything you were unsure about\./);

  const keywordFull = buildAgentPrompt({ ...base, depth: 'full', period: { mode: 'since', since: '2026-11-01' } });
  assert.match(keywordFull, /\nfocus_duty {8}Core/);
  assert.match(keywordFull, /most central matched keyword/);

  // Several keywords: listed once each, in the file name and the matched_keywords example.
  const multi = buildAgentPrompt({ ...base, subject: 'Power BI, Tableau、 power bi' });
  assert.match(multi, /keywords: "Power BI", "Tableau"\./);
  assert.match(multi, /jobs-Power-BI-Tableau\.csv/);
  assert.match(multi, /\(e\.g\. Power BI \| Tableau\)/);
  assert.match(keywordFull, /Published: since 2026-11-01\./);
});

test('agent prompt: template blocks nest, and copying needs purpose, subject and a site', () => {
  assert.equal(fillTemplate('a\n{{#X}}\nb\n{{#Y}}\nc\n{{/Y}}\n{{/X}}\nd', { X: true, Y: false }, {}), 'a\nb\nd');
  assert.equal(fillTemplate('a\n{{#X}}\nb\n{{#Y}}\nc\n{{/Y}}\n{{/X}}\nd', { X: true, Y: true }, {}), 'a\nb\nc\nd');
  assert.equal(fillTemplate('a {{#X}}in{{/X}}\nb', { X: false }, {}), 'a b');
  assert.ok(PROMPT_TEMPLATE.includes('{{#FULL}}'));
  // Part-time and freelance postings are skipped by the agent, never collected.
  assert.match(PROMPT_TEMPLATE, /Skip part-time .* entirely/);
  assert.match(PROMPT_TEMPLATE, /must not appear in the CSV and do not count toward the {{MAX_POSTINGS}} limit/);
  assert.deepEqual(missingPromptFields({ purpose: null, subject: ' ', sites: [], maxPostings: '' }), ['purpose', 'subject', 'sites', 'max']);
  // The upper limit is a whole number from 1 to 10,000; more than five keywords block the prompt.
  for (const bad of ['', '0', '1.5', '1,000', '-3', '10001', 'abc']) {
    assert.deepEqual(missingPromptFields({ ...base, maxPostings: bad }), ['max'], bad);
  }
  assert.deepEqual(missingPromptFields({ ...base, maxPostings: '10000' }), []);
  assert.deepEqual(missingPromptFields({ ...base, subject: 'a, b, c, d, e, f' }), ['keywords']);
  assert.deepEqual(missingPromptFields({ ...base, subjectType: 'occupation', subject: 'a, b, c, d, e, f' }), []);
  assert.deepEqual(missingPromptFields(base), []);
});

test('column guide and prompt form have matching EN/JA content', () => {
  const shape = (g) => ({
    rules: g.fileRules.length,
    head: g.head.length,
    groups: g.groups.map(([, rows]) => rows.map(([column, ...cells]) => [column, cells.length])),
    levels: g.levels.length,
  });
  assert.deepEqual(shape(GUIDE.ja), shape(GUIDE.en));
  for (const lang of ['en', 'ja']) {
    for (const [, rows] of GUIDE[lang].groups) {
      for (const cells of rows) assert.ok(cells.every((c) => typeof c === 'string' && c.trim()), `${lang}: ${cells[0]}`);
    }
  }
  const keys = (o) =>
    Object.entries(o)
      .map(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? `${k}{${keys(v)}}` : k))
      .sort()
      .join(',');
  assert.equal(keys(PROMPT_TEXT.ja), keys(PROMPT_TEXT.en));
  assert.equal(PROMPT_TEXT.ja.privateText.length, PROMPT_TEXT.en.privateText.length);
  assert.equal(PROMPT_TEXT.ja.publicText.length, PROMPT_TEXT.en.publicText.length);
});

test('agent prompt: date filters must be complete; relocation is optional', async () => {
  const { validPeriod } = await import('../web/src/data/agent-prompt.js');
  const today = new Date(Date.UTC(2026, 11, 6));
  assert.equal(validPeriod({ mode: 'any' }, today), true);
  assert.equal(validPeriod({ mode: 'days', days: '30' }, today), true);
  for (const days of ['0', '17.5', '3651', '', 'abc']) assert.equal(validPeriod({ mode: 'days', days }, today), false, days);
  assert.equal(validPeriod({ mode: 'since', since: '2026-11-01' }, today), true);
  for (const since of ['', '2026-02-30', '2027-01-01']) assert.equal(validPeriod({ mode: 'since', since }, today), false, since);

  const opts = { ...base, sites: ['Indeed', 'doda'], maxPostings: '300' };
  assert.deepEqual(missingPromptFields(opts), []);

  const withRelocation = buildAgentPrompt({ ...opts, relocation: true });
  assert.match(withRelocation, /\nrelocation_support Yes = the posting explicitly offers relocation or visa support/);
  assert.match(withRelocation, /record explicit relocation support in relocation_support \(see below\)\. Do not limit the search/);
  assert.doesNotMatch(buildAgentPrompt(opts), /relocation_support/);
});

test('site chips include the foreigner-friendly boards, and their names display consistently', async () => {
  const { PROMPT_SITES } = await import('../web/src/data/agent-prompt.js');
  const { sourceName } = await import('../web/src/data/analytics.js');
  for (const site of ['type転職', 'Forkwell Jobs', 'GaijinPot Jobs', 'TokyoDev', 'Japan Dev', 'YOLO WORK']) {
    assert.ok(PROMPT_SITES.includes(site), site);
    assert.equal(sourceName(site), site, 'the chip name is its own display name');
  }
  assert.equal(new Set(PROMPT_SITES).size, PROMPT_SITES.length, 'no duplicate chips');
  assert.equal(sourceName('gaijinpot'), 'GaijinPot Jobs');
  assert.equal(sourceName('japan-dev'), 'Japan Dev');
  assert.equal(sourceName('tokyodev'), 'TokyoDev');
});

test('agent prompt: reading escalates from fetch tools to the browser; posted or updated dates count', () => {
  const dated = buildAgentPrompt({ ...base, period: { mode: 'days', days: 30 } });
  assert.match(dated, /HOW TO READ THE SITES\n- Start with your quickest way of reading pages, such as a text or fetch tool\./);
  assert.match(dated, /then your browser \(if you have more than one, try each\); then computer use, as a last resort\./);
  assert.match(dated, /Check that the results match your search terms: some sites ignore the search words in a link/);
  assert.match(dated, /A block page with nothing to complete \(Access Denied, 403 Forbidden, "Request blocked"\) that still shows in a real browser is not a human check/);
  assert.match(dated, /If your tool refuses a click or typing on a site, do not work around it: note it and move on\./);
  assert.match(dated, /Do not give up on a site until every way you have has failed\./);
  assert.match(dated, /switch it to Japanese or English with the site's own language setting/);
  assert.doesNotMatch(dated, /stop using it and tell me/);
  assert.match(dated, /how you read each site \(text or fetch tool, browser, or computer use\)/);
  assert.match(dated, /Published: the last 30 days\. Work location: all of Japan\.\n- A posting is in scope if it was first posted or last updated within this period\./);
  assert.doesNotMatch(buildAgentPrompt(base), /first posted or last updated/, 'no date filter, no date rule');
});

test('agent prompt: start addresses, role scope, ads, duplicates, stop rule and AFTER COLLECTING', async () => {
  const { SITE_ADDRESSES, PROMPT_SITES } = await import('../web/src/data/agent-prompt.js');
  for (const site of PROMPT_SITES) assert.ok(SITE_ADDRESSES[site], 'every chip has a start address: ' + site);
  assert.ok(!PROMPT_SITES.includes('Green'), 'Green hides requirements behind a login');
  const occ = buildAgentPrompt({ ...base, subjectType: 'occupation', subject: 'System engineer', sites: ['YOLO WORK', 'Other board'], depth: 'full' });
  assert.match(occ, /Sites: YOLO WORK \(work\.yolo-japan\.com\), Other board\./, 'typed-in sites stay as written');
  assert.match(occ, /Before collecting, write down what counts as "System engineer" for this survey/);
  assert.match(occ, /- what you counted as the role, and the look-alike roles you excluded;/);
  assert.match(occ, /If I do not answer within 15 minutes, or nobody can answer \(an unattended run\)/);
  assert.match(occ, /labelled e\.g\. Sponsored, Promoted, スポンサー, 広告, PR, Pick up!, 積極採用中/);
  assert.match(occ, /or the same job, meaning the same employer \(a visible corporate number, 法人番号, recognizes it under branch names\), work location and duties/);
  assert.match(occ, /meanwhile, carry on with the other sites\. Never solve or get around these checks yourself\./);
  assert.match(occ, /that still shows in a real browser is not a human check/);
  assert.match(occ, /times out, or shows no results without JavaScript/);
  assert.match(occ, /if it gives only preferred experience, leave this blank/);
  assert.match(occ, /If one copy hides the employer, count it as the same job only if the duties text is essentially the same\./);
  assert.match(occ, /Do one last duplicate check over the finished table\./);
  assert.match(occ, /Keep the copy you read in full, preferring the site listed earlier in Sites, and fill its blank cells from the other copy\./);
  assert.match(occ, /Move on once two result pages in a row bring no new in-scope posting \(repeats and out-of-scope results do not count\)/);
  assert.match(occ, /with a pause of 3–5 seconds between pages\./);
  assert.match(occ, /a login wall \(never log in or register: list the site as login-only\)/);
  assert.match(occ, /- Do not apply, save or message\. If a site shows you as already signed in, only read pages\./);
  // Each rule is stated once (trim pass).
  assert.match(occ, /If a site shows such a check, now or later in the run, wait about 10 seconds/);
  for (const once of [/Never use a VPN or proxy/g, /Never solve or get around these checks/g, /set the location to Japan/g, /log in or register/g])
    assert.equal((occ.match(once) || []).length, 1, String(once));
  assert.doesNotMatch(occ, /BEFORE YOU COLLECT|Note the search settings and the date you searched|pause and ask me/);
  assert.match(occ, /exclude data entry, データ入力/);
  assert.match(occ, /employment_source_basis {2}Stated = the posting says it/);
  assert.match(occ, /If it gives more than one figure, copy both;/);
  assert.match(occ, /not language certificates \(they go in jp_level \/ en_level\)/);
  assert.match(occ, /direct link to the posting, without tracking parameters;/);
  assert.match(occ, /東京都 or Tokyo alone is a prefecture, not a city/);
  assert.match(occ, /Junior = up to 2 years required, Mid = 3–5, Senior = 6 or more or a Senior \/ Lead title, Manager\+ = manages people/);
  assert.match(buildAgentPrompt({ ...base, relocation: true }), /Moving support within Japan \(e\.g\. U・Iターン引越し支援\) does not count\./);
  assert.match(occ, /Skip results outside the role or the settings: they do not count/);
  assert.match(occ, /the search page you found it on, with the site's job number in id/);
  assert.match(occ, /\nAFTER COLLECTING\n- Make each skill's spelling the same across all rows/);
  assert.match(occ, /- role_family: define up to 12 groups/);
  assert.match(occ, /- Ward rule for location_assumed:/);
  assert.match(occ, /Recruiter = a recruitment agency \(人材紹介\) posts it for a client company/);
  assert.equal((occ.match(/upper limit/g) || []).length, 1, 'the limit is explained once');
  assert.equal((occ.match(/never in parallel/g) || []).length, 1);
  const kwBasic = buildAgentPrompt(base);
  assert.doesNotMatch(kwBasic, /look-alike roles/, 'keyword surveys have no role scope');
  assert.doesNotMatch(kwBasic, /role_family: define/, 'basic depth has no judgment steps');
});

test('agent prompt: the optional exclusions add one line only when filled', async () => {
  const { excludeText } = await import('../web/src/data/agent-prompt.js');
  assert.equal(buildAgentPrompt({ ...base, exclude: '' }), buildAgentPrompt(base), 'blank changes nothing');
  assert.equal(buildAgentPrompt({ ...base, exclude: '  \n ' }), buildAgentPrompt(base), 'whitespace changes nothing');
  const filled = buildAgentPrompt({ ...base, subjectType: 'occupation', subject: 'System engineer', exclude: 'system engineers in robotics\nor hardware, pachinko industry.' });
  assert.match(filled, /- Leave out postings that match any of these, even if they otherwise fit: system engineers in robotics or hardware, pachinko industry\. They do not count toward the limit; say in your note how many you left out\.\n- Sites:/);
  assert.match(buildAgentPrompt({ ...base, exclude: 'SES' }), /otherwise fit: SES\./, 'keyword surveys get it too');
  assert.equal(excludeText(' a。 '), 'a');
  assert.ok(PROMPT_TEXT.ru.exclude && PROMPT_TEXT.ru.usageBase.includes('1 ч 20 мин'), 'Russian texts present');
});

test('prompt form: model recommendations exist in every language, one list each', () => {
  const lengths = ['en', 'ja', 'ru'].map((lang) => PROMPT_TEXT[lang].models?.length);
  assert.deepEqual(lengths, [5, 5, 5]);
  assert.match(PROMPT_TEXT.en.models[0], /Claude Sonnet at medium effort/);
});

test('agent prompt: site notes only for the selected sites; rows come from posting pages', async () => {
  const { SITE_NOTES, PROMPT_SITES } = await import('../web/src/data/agent-prompt.js');
  for (const site of Object.keys(SITE_NOTES)) assert.ok(PROMPT_SITES.includes(site), `${site} is a known site`);
  const withNotes = buildAgentPrompt({ ...base, sites: ['Indeed', 'doda', 'Forkwell Jobs'] });
  assert.match(withNotes, /\n\nSITE NOTES \(from earlier runs, for the sites you use\)\n- doda: Open each posting/);
  assert.match(withNotes, /\n- Forkwell Jobs: Posting pages are built with JavaScript/);
  assert.doesNotMatch(withNotes, /- LinkedIn: Read it without signing in/, 'unselected sites add no notes');
  assert.match(withNotes, /Forkwell Jobs: [^\n]*q\[freeword\]\.\n\nRULES\n/);
  const without = buildAgentPrompt({ ...base, sites: ['Indeed'] });
  assert.doesNotMatch(without, /SITE NOTES/);
  assert.match(without, /say so in your note\.\n\nRULES\n/);
  for (const prompt of [withNotes, without]) {
    assert.match(prompt, /Fill each row from the posting's own page, not from the search-result card/);
    assert.match(prompt, /list those rows in your note as card-only/);
    assert.match(prompt, /\nid {15}the site's job number or code if visible; blank if the link only carries the job's name/);
    assert.match(prompt, /- postings per site, and any card-only rows;/);
  }
});

test('agent prompt: posting-page clarifications from the full QA run', () => {
  const p = buildAgentPrompt({ ...base, subjectType: 'occupation', subject: 'QA engineer', sites: ['doda', 'LinkedIn', 'CareerCross', 'Forkwell Jobs'], depth: 'full', relocation: true });
  assert.match(p, /\ntitle {12}job title as posted, not a catch-copy headline above it \(must not be blank\)/);
  assert.match(p, /flextime and working hours are not work style/);
  assert.match(p, /\ncompany {10}employer name; for a recruiter's posting, the client employer, never the agency; 非公開 if hidden/);
  assert.match(p, /or accepts applicants without the right to work in Japan \(e\.g\. "No permission to work in Japan required"\)/);
  assert.match(p, /merge wording variants of one skill \(e\.g\. Excel, MS Excel and エクセル become Excel\)/);
  assert.match(p, /a site's own level field only breaks ties/);
  assert.match(p, /- doda: [^\n]*対象となる方 holds required experience, preferred skills and education together/);
  assert.match(p, /- LinkedIn: [^\n]*Labels follow the browser language; the job text does not\./);
  assert.match(p, /- CareerCross: [^\n]*General Requirements block [^\n]*read the page text down to that block/);
  assert.match(p, /- Forkwell Jobs: [^\n]*Requirement headings vary/);
});

test('agent prompt: employer cap, used-up search terms, agency offices and the newest site notes', async () => {
  const { employerCap } = await import('../web/src/data/agent-prompt.js');
  assert.equal(employerCap(300), 15);
  assert.equal(employerCap(1000), 50);
  assert.equal(employerCap(20), 3, 'never below 3');
  assert.equal(employerCap(''), 15, 'unset limit counts as 300');
  const p = buildAgentPrompt({ ...base, subjectType: 'occupation', subject: 'QA engineer', sites: ['ハローワーク (Hello Work)', 'LinkedIn'], maxPostings: 300, depth: 'full' });
  assert.match(p, /Take at most about 15 postings from one employer, and skip near-identical variants of a job you already have/);
  assert.match(p, /If a next page shows the same cards as before, that search term is used up: try other terms\./);
  assert.match(p, /an office or HQ address of the employer shown on the same posting \(never a recruiter's or agency's own office\)/);
  assert.match(p, /- ハローワーク \(Hello Work\): [^\n]*Tick only フルタイム under 求人区分[^\n]*page with 次へ＞\./);
  assert.match(p, /- LinkedIn: [^\n]*Guest search shows only about 60 cards per search: use other search terms rather than a page parameter\./);
});

test('agent prompt form: the time and usage note is one 300-posting reference in every language', async () => {
  const { PROMPT_TEXT } = await import('../web/src/ui/agent-prompt-form.js');
  assert.match(PROMPT_TEXT.en.usageBase, /300 postings took about 1 h 20 min of agent time, about 70% of one 5-hour usage limit and about 8% of the weekly limit/);
  assert.match(PROMPT_TEXT.ja.usageBase, /300件に[^。]*約1時間20分[^。]*約70%[^。]*約8%/);
  assert.match(PROMPT_TEXT.ru.usageBase, /300 вакансий заняли около 1 ч 20 мин[^.]*70%[^.]*8%/);
  for (const lang of ['en', 'ja', 'ru']) assert.equal(PROMPT_TEXT[lang].usageFor, undefined, lang + ': no per-limit forecast');
});
