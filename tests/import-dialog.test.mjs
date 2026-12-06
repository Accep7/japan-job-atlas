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
  split: '',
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
  assert.match(privateBasic, /Sites: Indeed, doda\. Split: evenly\./);
  assert.match(privateBasic, /Published: no date filter\. Work location: all of Japan\./);
  assert.match(privateBasic, /jobs-Power-BI\.csv/);
  assert.doesNotMatch(privateBasic, /reuse conditions, with a link/);

  const publicFull = buildAgentPrompt({
    ...base,
    purpose: 'public',
    subjectType: 'occupation',
    subject: 'Truck driver',
    split: 'Indeed 100, doda 50',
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
  assert.match(publicFull, /\nrole_family {6}after collecting/);
  assert.doesNotMatch(publicFull, /focus_duty/, 'keyword-only columns are left out of occupation surveys');
  assert.match(publicFull, /Split: Indeed 100, doda 50\./);
  assert.match(publicFull, /Published: the last 30 days\. Work location: Hokkaido\./);
  assert.match(publicFull, /Aim to reach 150 postings in total using the sites you can access; never exceed it\./);
  // Unavailable sites: Japan address first, then the next selected site; no VPN; a report per site.
  assert.match(publicFull, /use its Japan address \(e\.g\. jp\.indeed\.com\)/);
  assert.match(publicFull, /give its share to the next selected site you can access, in the order listed/);
  assert.match(publicFull, /Never use a VPN or proxy/);
  assert.match(publicFull, /This is a long task: keep going until you reach the limit/);
  assert.match(publicFull, /for each selected site you could not use: why .* and what you did instead/);
  assert.match(publicFull, /in up to 20 broad groups of your own \(fewer for a small survey\)/);
  // Private analysis: unverified rules are not a reason to skip a site; publication stays strict.
  assert.match(privateBasic, /You do not need written permission: if you cannot find or check a site's rules, use it politely/);
  assert.doesNotMatch(publicFull, /You do not need written permission/);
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
