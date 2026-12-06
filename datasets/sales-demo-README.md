# Public sales showcase: synthetic demo data

This is synthetic demo data modeled on the structure of a 2026-11-27 snapshot of public ハローワーク sales (営業) listings. It contains no real vacancies. All company names are fictional and any resemblance to real companies is coincidental. Titles and source labels are synthetic. Names are checked offline against all private employers and a Japanese/English deny-list of major real firms; no external registry was consulted.

**Salary and all other distributions were adjusted for demonstration and do not represent the real market.**

## Reproduction

Seed: 20261127; PRNG: Mulberry32. The generator (scripts/showcase-public.mjs) was retired on 2026-12-01 after the dataset was final; it is in git history. Output is UTF-8 without BOM, CRLF, 400 rows: the 21 import-guide columns of the original release plus seniority, education and work_model (added 2026-12-06, see below).

## 2026-12-06: seniority, education and work model

The area panel now charts these three judgment columns, so they were added to the final demo. They are derived only from the demo's own synthetic fields, with a seeded PRNG (Mulberry32, seed 20261206); no original value changed.

- **seniority:** title words first (マネージャー, 課長, 部長, 店長, リーダー → Manager+; 主任, シニア, Senior → Senior), else the required years (5+ mostly Senior, 3-4 mostly Mid, 1-2 Mid or Junior, none required mostly Junior). Result: Junior 159, Mid 161, Senior 55, Manager+ 6, blank 19.
- **education:** mostly None required or High school for sales; IT, medical, finance, overseas and foreign-affiliated rows ask for a Bachelor more often. Result: None required 143, Bachelor 118, High school 84, Associate / vocational 28, Master 6, blank 21.
- **work_model:** dispatch contracts (派遣社員, 紹介予定派遣) are Dispatch; agency rows are often Client projects; a few IT sales rows serve client projects; the rest In-house. Result: In-house 319, Dispatch 40, Client projects 30, blank 11.

## Construction and privacy

Only the 400 ハローワーク rows supply aggregate prefecture × role cells and generic skill frequencies. Both margins are rebalanced to the requested targets, retaining existing cells where possible. The other ten rows contribute only to privacy deny-lists and leak checks. No public row is paired to a private posting. All titles, employers, salaries, experience text and municipalities are newly generated. Tokyo and Osaka use authored ward/city lists, weighted toward business districts. The one prefecture-free Kyushu skeleton row is anchored to Fukuoka before rebalancing.

Leak checks cover every private ID/URL, private employer names anywhere in public text, exact normalized private titles, private sentences of 12+ characters, and overlapping street-address substrings of at least eight characters. Authored municipality-only strings are allowed. Private title equality is used because a private title is simply 営業, a generic word also required in synthetic titles.

Non-public employer token 非公開 is missing data, not one employer; it is excluded from the named-company cap. There are 180 named fictional employers, each with at most four rows and a consistent company origin. Foreign-affiliated employers use fictional Japan K.K. names.

Role-specific products determine titles and industries together. Energy rows explicitly mention solar power. English and foreign affiliation concentrate in Tokyo / IT / medical / overseas. Remote work is restricted to IT and recruitment/advertising. Salary bands favor experience, specialist roles and metropolitan regions; dispatch has a lower selection weight. High bands (8-10 / 10+) require MR/pharmaceuticals/medical devices, IT/SaaS/cloud, specialist finance, overseas/export, foreign affiliation in metro areas, or senior/manager titles. Care products, welfare equipment, route/food sales, consumer/response sales, education and daily-life services are capped at the 6-8 band even with foreign affiliation or seniority. Generic English healthcare and wholesale export titles without an identifiable product are conservatively capped too. Whole salary values are swapped between eligible rows to preserve every band and format count. Bands refer to the annual minimum. Dispatch always uses Haken / agency, as do all Mock Agent rows. Title tags are checked against experience, work style and transfer risk.

## Target versus actual

Every share below uses all 400 rows as denominator and is asserted within ±3 percentage points. Minimum/maximum bounds are strict. The five salary-band targets sum to 100%, while 5% of salaries must be unstated: unstated rows stay unclassified, and stated band counts are proportionally reduced within the allowed tolerance. Bands use the annual minimum (monthly ×12, no bonus), never the midpoint. 応相談 is the only salary-period exception because it contains no amount. All stated amounts explicitly identify their period. Blank values are intentional.

| Column / check | Target | Actual |
|---|---|---|
| privacy: leaks | 0 private titles, employers, IDs, URLs or street substrings | 0; all checks passed |
| prefecture (from location) | 47; ≥2 each | 47; stated minimum 3; effective minimum 4 |
| prefecture: 東京都 | 20% ±3pp | 80 (20.00%) |
| prefecture: 大阪府 | 8% ±3pp | 32 (8.00%) |
| prefecture: 愛知県 | 6% ±3pp | 24 (6.00%) |
| prefecture: 神奈川県 | 5% ±3pp | 20 (5.00%) |
| prefecture: 福岡県 | 4% ±3pp | 16 (4.00%) |
| prefecture: 埼玉県 | 3% ±3pp | 12 (3.00%) |
| prefecture: 千葉県 | 3% ±3pp | 12 (3.00%) |
| prefecture: 北海道 | 3% ±3pp | 12 (3.00%) |
| prefecture: 兵庫県 | 3% ±3pp | 12 (3.00%) |
| prefecture: 京都府 | 3% ±3pp | 12 (3.00%) |
| role_family: 建設・設備営業 | 14% ±3pp | 56 (14.00%) |
| role_family: ルート・卸営業 | 13% ±3pp | 52 (13.00%) |
| role_family: 不動産・住宅営業 | 12% ±3pp | 48 (12.00%) |
| role_family: 法人・その他営業 | 11% ±3pp | 44 (11.00%) |
| role_family: IT・通信営業 | 10% ±3pp | 40 (10.00%) |
| role_family: 人材・広告営業 | 8% ±3pp | 32 (8.00%) |
| role_family: 個人・反響営業 | 7% ±3pp | 28 (7.00%) |
| role_family: 医療・福祉営業 | 8% ±3pp | 32 (8.00%) |
| role_family: 金融・保険営業 | 6% ±3pp | 24 (6.00%) |
| role_family: 自動車営業 | 5% ±3pp | 20 (5.00%) |
| role_family: 海外・輸出営業 | 6% ±3pp | 24 (6.00%) |
| Tokyo wards | ≥15 of 23 | 23 |
| Osaka City wards | ≥8 | 10 |
| Tokyo Tama cities | 八王子市 / 立川市 / 町田市 present | Validated |
| Osaka other cities | 堺市 / 東大阪市 / 吹田市 / 豊中市 present | Validated |
| Tokyo business districts | Six central wards weighted heavier | Validated |
| Osaka business districts | 北 / 中央 / 西 / 淀川 weighted heavier | Validated |
| title: distinct | ≥150 | 378 |
| title: repeated bracket tag | ≤8% | 6.00% |
| title: repeated suffix | ≤8% | 5.50% |
| title: English | 10% ±3pp | 40 (10.00%) |
| company: distinct named | ~180 (170–190) | 180 |
| company: 非公開 | 6% ±3pp | 24 (6.00%) |
| id / url | DEMO-0001…0400 / blank | 400 sequential / 400 blank |
| location: two municipalities | 8% ±3pp | 32 (8.00%) |
| location: vague | 3% ±3pp | 12 (3.00%) |
| salary: <4 | 15% ±3pp | 57 (14.25%) |
| salary: 4-6 | 40% ±3pp | 152 (38.00%) |
| salary: 6-8 | 25% ±3pp | 95 (23.75%) |
| salary: 8-10 | 12% ±3pp | 46 (11.50%) |
| salary: 10+ | 8% ±3pp | 30 (7.50%) |
| salary: product context | 8-10 / 10+ only in plausible high-pay contexts; capped products ≤6-8 | 0 violations |
| salary format: 年収 | 55% ±3pp | 220 (55.00%) |
| salary format: 月給 | 30% ±3pp | 120 (30.00%) |
| salary format: 年俸 | 5% ±3pp | 20 (5.00%) |
| salary format: English | 5% ±3pp | 20 (5.00%) |
| salary format: 応相談 | 5% ±3pp | 20 (5.00%) |
| salary: explicit period | All stated salaries | Validated |
| experience: None | 45% ±3pp | 180 (45.00%) |
| experience: 1 | 10% ±3pp | 40 (10.00%) |
| experience: 2 | 10% ±3pp | 40 (10.00%) |
| experience: 3 | 15% ±3pp | 60 (15.00%) |
| experience: 5 | 10% ±3pp | 40 (10.00%) |
| experience: 7 | 5% ±3pp | 20 (5.00%) |
| experience: (blank) | 5% ±3pp | 20 (5.00%) |
| experience: required | 50% ±3pp | 200 (50.00%) |
| jp_level: Native | 35% ±3pp | 140 (35.00%) |
| jp_level: Business | 22% ±3pp | 88 (22.00%) |
| jp_level: Fluent | 5% ±3pp | 20 (5.00%) |
| jp_level: Conversational | 4% ±3pp | 16 (4.00%) |
| jp_level: JLPT | 4% ±3pp | 16 (4.00%) |
| jp_level: (blank) | 30% ±3pp | 120 (30.00%) |
| jp_level: filled | 70% ±3pp | 280 (70.00%) |
| en_level: None required | 10% ±3pp | 40 (10.00%) |
| en_level: Basic | 7% ±3pp | 28 (7.00%) |
| en_level: Business | 9% ±3pp | 36 (9.00%) |
| en_level: Fluent | 3% ±3pp | 12 (3.00%) |
| en_level: TOEIC | 6% ±3pp | 24 (6.00%) |
| en_level: (blank) | 65% ±3pp | 260 (65.00%) |
| en_level: filled | 35% ±3pp | 140 (35.00%) |
| company_origin: Japanese | 86% ±3pp | 344 (86.00%) |
| company_origin: Foreign-affiliated | 10% ±3pp | 40 (10.00%) |
| company_origin: (blank) | 4% ±3pp | 16 (4.00%) |
| work_style: On-site | 52% ±3pp | 208 (52.00%) |
| work_style: Hybrid | 26% ±3pp | 104 (26.00%) |
| work_style: Remote | 7% ±3pp | 28 (7.00%) |
| work_style: (blank) | 15% ±3pp | 60 (15.00%) |
| employment_type: 正社員 | 80% ±3pp | 320 (80.00%) |
| employment_type: 契約社員 | 10% ±3pp | 40 (10.00%) |
| employment_type: 派遣社員 | 6% ±3pp | 24 (6.00%) |
| employment_type: 紹介予定派遣 | 4% ±3pp | 16 (4.00%) |
| employment_source: Direct (company) | 80% ±3pp | 320 (80.00%) |
| employment_source: Haken / agency | 20% ±3pp | 80 (20.00%) |
| employment_source_basis: Stated | 70% ±3pp | 280 (70.00%) |
| employment_source_basis: Inferred | 22% ±3pp | 88 (22.00%) |
| employment_source_basis: Assumed worst | 8% ±3pp | 32 (8.00%) |
| transfer_risk: No | 58% ±3pp | 232 (58.00%) |
| transfer_risk: Possible | 30% ±3pp | 120 (30.00%) |
| transfer_risk: High-risk | 6% ±3pp | 24 (6.00%) |
| transfer_risk: (blank) | 6% ±3pp | 24 (6.00%) |
| industry | 12–15 broad groups; max ≤18% | 14; max 16.75% |
| industry: energy | ≤4% | 2.25% |
| company: deny-list / marker | No private employer, major brand or 架空 | Validated |
| company concentration | ≤4 per named employer | 3 |
| skills_must: filled | 85% ±3pp | 340 (85.00%) |
| skills_welcome: filled | 45% ±3pp | 180 (45.00%) |
| skills: vocabulary | Normalized; 1–4 required; role-specific | Validated |
| site: DemoBoard Japan | 45% ±3pp | 180 (45.00%) |
| site: Kyujin Demo | 25% ±3pp | 100 (25.00%) |
| site: Sample Careers | 15% ±3pp | 60 (15.00%) |
| site: Test Jobs JP | 10% ±3pp | 40 (10.00%) |
| site: Mock Agent | 5% ±3pp | 20 (5.00%) |
| location_assumed: filled | 3% ±3pp | 12 (3.00%) |
| correlation: foreign origin | Majority metro; majority IT/medical/overseas | 40/40 metro; 39/40 specialist |
| correlation: English | Majority Tokyo / IT / overseas / foreign | 100/100 |
| skeleton: prefecture × role | 400 Hello Work aggregate cells rebalanced | 119 net cell reallocations |
