# Use your own data: import guide

> The **Column guide** tab behind **Use your own data** is a condensed EN/JA/RU version of this document.

Load your own job postings and the atlas rebuilds the map, filters and charts from them. Your file is read **in your browser only**. Nothing is uploaded or stored on a server.

## 1. The file

- **One CSV file**, UTF-8 (with or without BOM), first row = column names. A tab-separated (`.tsv`) file is also fine.
- **Column names** are case-insensitive, and their order does not matter.
- **Unknown columns** are ignored, and the upload report lists them.
- **One row = one job posting.**
- **List cells** (skills, data domain) separate items with a pipe `|`. Example: `Power BI | SQL | Excel, advanced`. Commas inside an item are fine.
- **Placeholders mean "not stated".** These are read as not stated: `-`, `n/a`, `none`, `unknown`, `undisclosed`, `negotiable`, `not stated`, `not mentioned`, `非公開`, `不明`, `応相談`, `記載なし`, `—`.
- **Hidden employer names count as anonymous:** `非公開`, `Confidential`, `事業所の意向により公開していません`.
- **Full-width characters** (`Ｅｘｃｅｌ`, `２年以上`, `Ｎ２`) are converted to normal width before anything is read. So `Ｅｘｃｅｌ` and `Excel` are the same value.
- **Template:** download `import_template.csv` from the Column guide tab for a ready-made header row.
- **Size:** up to 10,000 rows per file.
- **Your data stays in your browser.** It is kept in this browser's storage (IndexedDB) so it survives reloads, and never sent anywhere. Once your file is loaded, **Clear my data** removes it: the link next to "Your CSV" in the map's title card, or the button at the bottom of the **Upload** tab.

Before loading, choose what your survey is about:
- **Keyword:** postings that mention a tool or skill, e.g. "Power BI". This enables the tool-duty columns (section 6).
- **Occupation:** postings for a job type, e.g. "Truck driver". This hides the tool-duty columns.

The name you type appears in the page title.

## 2. Required columns

| Column | What to put in it | Examples | Used for |
|---|---|---|---|
| `title` | Job title as posted | `Data Analyst (Power BI)`, `大型ドライバー` | Posting list in the area panel |
| `location` | Work location as stated in the posting, any precision, English or Japanese. If several, the first recognized one places the posting; a station name (`新宿`, `新宿駅`) places it when no city or ward is named | `東京都港区`, `Minato-ku, Tokyo`, `Osaka`, `Kawasaki`, `神奈川県横浜市西区` | The map: prefecture, region, metro area; and the ward level for the 16 core cities |

**How location is read:**
- **Several work locations in one cell** (`帯広店 又は 西帯広支店`, `Tokyo / Osaka`): the **first** one places the posting on the map. The posting is counted once, not once per location.
- **Location context:** first use a prefecture in the location text (`山形県山形市`, `東京都港区`, `Minato-ku, Tokyo`), then the row's optional `prefecture` column, then the other actual/assumed location. Match municipalities and wards within that prefecture. Kanji and romaji, including `-ku` / `-shi` / `区` / `市`, are accepted.
- **Ambiguous place names:** if context still leaves several matches, prefer a city over a town over a village, then the larger 2020 Census population. For example, bare `Yamagata` resolves to `06201`, bare `Fuchu` to Tokyo's `13206`, and `Fuchu` with prefecture `Hiroshima` to `34208`. The report counts rows resolved with a best guess. Populations come from [2020 Census table 1-1](https://www.e-stat.go.jp/stat-search/files?stat_infid=000032142402).
- **Optional `location_code`:** a valid official five-digit 全国地方公共団体コード overrides names. It is never required. The site stores the finest known code (ward, municipality, or e.g. `06000` for Yamagata prefecture only), and uses codes for counts, metros, wards and filters. Separate actual/assumed codes preserve the evidence switch.
- **Bare ward names:** `Chuo-ku`, `Kita-ku`, `Naka-ku`, etc. need city/prefecture context. `Chuo-ku` with Sapporo resolves to `01101`. If still ambiguous, the current upload reports a warning and keeps the row at its known city/prefecture level; with no context it stays unmapped. This does not reject the row. The future mapping picker will let you refine it.
- **Sixteen core cities** can be drilled down to wards: Tokyo (23 special wards), Yokohama, Kawasaki, Sagamihara, Chiba, Saitama, Osaka, Sakai, Kobe, Kyoto, Nagoya, Fukuoka, Kitakyushu, Shizuoka, Hamamatsu (3 current wards), and Sapporo. Other cities keep municipality matching and metro membership without ward drill-down.
- **Prefecture only:** counted in Prefecture and Region views. In Metro view, a wholly included prefecture goes to its metro; otherwise it stays in a per-prefecture “city not stated” bucket, included in the global total and shown in area details. Tokyo as a city means its 23 special wards; Tama municipalities use their own names.
- **Remote / unstated locations:** `Remote`, `Japan`, `全国` and other non-specific values have no place on the map. Those postings stay in the file total ("284 of 310") but are left out of the map, the area counts and the charts. Open them with the **Insights: postings not on the map** button under **Location evidence**; in **Stated locations only**, that button also covers postings whose workplace is undisclosed.
- **Unrecognized locations** don't stop loading: if a cell lists several places, the first one the atlas recognizes is used; otherwise the posting is kept without a place on the map and the load report lists it. The mapping picker and saved mappings described below are planned for the raw-text importer.

## 3. Recommended basic columns

| Column | What to put in it | If missing |
|---|---|---|
| `id` | Your own unique ID per posting | Made from `url`, otherwise from the row number. Duplicate IDs are rejected. |
| `url` | Link to the original posting (`http(s)://` only) | Postings show without a link. Without an `id` column, a repeated URL is rejected as a duplicate. |
| `site` | Where the posting came from: `LinkedIn`, `Indeed`, `doda`, … | The "sources" line under the title is hidden. |
| `company` | Employer name. `非公開`, `Confidential` and `Undisclosed` count as anonymous. | The **Top companies** list is hidden, and posting cards show no company. |

## 4. Columns the site parses for you (free text)

Paste these as they appear in the posting. The site converts them into the categories shown on the map. Values it can't read go to the "map unmapped values" step, where you can fix them or leave them as not stated.

| Column | Accepted examples | Becomes | Powers | If missing |
|---|---|---|---|---|
| `salary` | `400万円〜600万円`, `年収500万円`, `4,000,000-6,000,000 JPY`, `5M–7M`, `月給30万円` (×12), `from 5M` | Annual min/max in **million JPY**, plus a band: `<4`, `4-6`, `6-8`, `8-10`, `10+` | Salary medians, the salary-band chart and the **Salary band** filter | Salary section and filter hidden |
| `experience` | **Required** experience only: `3年以上`, `3+ years`, `Over 3 years`, `必須 営業経験3年以上`, `未経験可` / `経験不問` / `No experience` (= 0). Preferred experience (`あれば尚可`, `歓迎`, `preferred`) does not count as a minimum. | Minimum years and a bucket: `<1`, `1-2`, `3-4`, `5+` | **Experience** filter and chart | Filter and chart hidden |
| `jp_level` | `ネイティブ`, `ビジネスレベル`, `日常会話`, `JLPT N2`, `不問` | `None required` / `Basic` / `Conversational` / `Business` / `Fluent` / `Native`; JLPT `N1`–`N5` picked up from the same text | **Japanese level** and **JLPT** filters and charts | Filters and charts hidden |
| `en_level` | `Business level`, `TOEIC 800`, `ビジネス英語`, `Native` | Same levels as Japanese; a TOEIC score becomes a bucket on the official TOEIC L&R levels: `<470` (D–E), `470-725` (C), `730-855` (B), `860+` (A) | **English level** and **TOEIC** filters and charts | Filters and charts hidden |
| `employment_type` | `正社員`, `Permanent`, `契約社員`, `有期雇用`, `Contract`, `派遣`, `紹介予定派遣` | 正社員 / 契約社員 / 派遣社員 | **Employment type** filter and chart | Filter and chart hidden |
| `work_style` | `Remote`, `フルリモート`, `Hybrid`, `一部在宅`, `On-site`, `出社` | `Remote` / `Hybrid` / `On-site` | **Work style** filter and chart | Filter and chart hidden |

**Full-time only:** the atlas covers full-time jobs. Part-time and freelance postings do not belong in the file at all: the agent prompt tells the agent to skip them without collecting them.
- As a safety net for files made by hand or by other tools, rows whose `employment_type` is part-time (`パート`, `アルバイト`, `Part-time`, `バイト`) or a freelance contract (`業務委託`, `Freelance`) are still **left out** on loading. Freelance contracts are not employment.
- The load report counts them separately, so they never reach the map.

**Salary rules:**
- Monthly amounts are ×12.
- A single amount counts as both min and max.
- `from X` sets the minimum only.
- **Hourly or daily pay is not converted on its own:** it is flagged and left as not stated. If the same cell also gives a monthly equivalent (e.g. Hello Work's `月額（換算額）`), that monthly figure is used ×12.
- **Monthly pay ×12 leaves out bonuses,** so it can understate yearly pay compared with postings that quote 年収. The salary chart notes this when a dataset mixes both.
- If a value already contains an annual figure, it is never converted twice.

**Already have numbers?** Instead of `salary`, you can give `salary_min` / `salary_max`:
- in yen, e.g. `5000000`;
- or in millions, e.g. `5`. Any value under 1,000 is read as millions.

## 5. Skills (optional)

| Column | What to put in it | Powers |
|---|---|---|
| `skills_must` | Required skills, separated by `\|` | **Skills** section in the area panel: Top N / share % / Pareto, "Must" list |
| `skills_welcome` | Nice-to-have skills, separated by `\|` | Same section, "Welcome" list |

- **Skills are shown exactly as you write them.** Spellings that differ only in upper/lower case or character width are merged, e.g. `power bi` = `Power BI` and `Ｅｘｃｅｌ` = `Excel`.
- **Different names for the same skill are not merged.** `エクセル` and `Excel` stay separate, so use one name per skill.
- **Skills are skills or licenses,** not experience. `営業経験` belongs in `experience`.
- **Repeats are counted once:** a skill listed twice in one posting counts once.
- **There's no automatic tagging from description text.** To see skills, supply these columns.
- **With only one list,** use `skills_must`.
- **If neither column is present,** the Skills section is hidden.

## 6. Judgment columns (optional, used as-is)

These need a person (or your own research) to decide: the site can't derive them from the posting text.
- If a column is present, its filter or chart appears.
- If it's absent, they are **hidden**, not shown as "100% not stated".
- Blank cells in a present column count as "not stated".

### Your own categories (any values)
Whatever values you use become the filter options and chart bars. The 12 most common are shown, and the rest are grouped as "Other" in charts.

| Column | Meaning | Examples | Powers |
|---|---|---|---|
| `role_family` | Group of similar roles within your survey | `Data analyst`, `BI developer` · `Long-haul`, `Local delivery` | **Role family** filter and chart |
| `industry` | Employer's (or client's) industry. Use **broad groups (10–20)**, not detailed official codes. | `Retail & e-commerce`, `物流`, `不動産` | **Industry** filter and chart |
| `data_domain` | Business area the job works on; a list separated by `\|` | `Sales \| Marketing` | **Data domain** filter and chart |

### Fixed categories (values must match; Japanese equivalents accepted)

| Column | Allowed values | Powers |
|---|---|---|
| `company_origin` | `Japanese` (日系), `Foreign-affiliated` (外資系) | **Company origin** filter and chart |
| `employment_source` | `Direct (company)` (直接雇用), `Recruiter` (人材紹介: an agency posts for a client, who hires you), `Dispatch (haken)` (派遣); the old `Haken / agency` reads as `Dispatch (haken)` | **Employment source** filter and chart |
| `transfer_risk` | Risk of relocation (転勤), from the posting text only:<br>• `No` = the posting says no transfers (転勤なし, 転勤無), or the job is fully remote.<br>• `Possible` = transfers are mentioned as possible (転勤あり, 転勤の可能性あり, 勤務地変更の可能性あり), or several work sites are listed.<br>• `High-risk` = relocation is expected or required, often nationwide or overseas (全国転勤, 転勤必須, 定期的な異動).<br>Blank = not stated: the posting does not mention transfers. A missing statement is **not** "No", and an unknown or assumed workplace is not a reason for "High-risk". The filter always lists all four options, each with a one-line legend. | **Transfer risk** filter and chart |
| `relocation_support` | Optional (Agent prompt: **Also look for explicit relocation support**). `Yes` = relocation or visa support for moving to Japan explicitly offered; `No` = explicitly not offered, or the job requires living in Japan or the right to work here already. Blank = not mentioned. | **Relocation support** filter (Yes / No / Not stated, each with a legend), chart, and a **View analytics on postings with relocation support** button |
| `employment_type_basis`, `employment_source_basis` | `Stated`, `Inferred`, `Assumed worst` | **Include assumed-worst employment** switch; hidden unless at least one of these is present |
| `seniority` | `Junior`, `Mid`, `Senior`, `Manager+` (ジュニア or 若手, ミドル or 中堅, シニア, 管理職): the level the posting hires for, judged from its title or required experience | **Seniority** filter and chart |
| `education` | Minimum required education: `High school` (高卒), `Associate / vocational` (短大・専門卒), `Bachelor` (大卒), `Master` (修士), `Doctorate` (博士), `None required` (学歴不問). Blank = not stated. | Education chart |
| `work_model` | Where and for whom the work is done: `In-house` (自社内), `Client projects` (客先・クライアント案件), `Dispatch` (派遣・SES常駐) | **Work model** filter and chart |
| `location_assumed` | Best-guess work location when the posting doesn't state one, e.g. the company HQ. Same formats as `location`. Also used for the agency-city exception in section 10.3: a city stated without a ward gets that city's most frequent ward in the survey here, while `location` keeps the city as stated. | **Location evidence** switch (Stated only / Assumed). Without it, the map uses `location` only and the switch is hidden. |

### Keyword surveys only

| Column | Allowed values | Powers |
|---|---|---|
| `matched_keywords` | Which of your keywords the posting mentions, separated by `|` and spelled as you listed them: `Power BI | Tableau` | **Matched keyword** filter and chart |
| `required_keywords` | Which of the matched keywords are **MUST** requirements (`必須`, required qualifications), same format. Preferred mentions (`歓迎`, nice-to-have) do not count. | **Required keywords** filter (one keyword: a checkbox; several: at least one / all required) and chart |
| `focus_duty` | Full depth only. `Core`, `Listed duty`, `Requirement only`, `Nice-to-have only`: how central the most central matched keyword is to the job | Keyword-duty chart |

These charts and the filter appear whenever the file has the column, whatever survey type it came from. Older files with `focus_direct_duty` still load; that column is no longer used.

Occupation surveys ignore these two columns.

## 7. What you see with each level of data

| You provide | You get |
|---|---|
| `title` + `location` only | Map with counts by prefecture, region, metro area and wards of the 16 core cities; posting list per area |
| + `url`, `site`, `company` | Links to originals, sources line, Top companies |
| + parsed columns (section 4) | Salary, language, experience, employment-type and work-style filters and charts |
| + skills | Skills ranking per area |
| + judgment columns | Role family, industry, company origin, employment source, transfer risk, seniority, education, work model, assumed-location and worst-case switches |

## 8. After upload: the load report

- **Problems that stop loading** are listed with their row numbers: a missing `title` or location column, a broken CSV, more than 10,000 rows, a non-http(s) link, an unknown `location_code`, salary minimum above maximum. Fix them and load again.
- **After loading**, the report shows:
  - postings loaded, and location best guesses / warnings;
  - rows left out because they are not full-time (part-time, freelance);
  - repeated rows skipped: the same site and ID (IDs only need to be unique within one site), or the same link;
  - ignored (unknown) columns;
  - values read as not stated (salaries the atlas could not read, hourly or daily pay, work-style wording).
- Filters and charts for columns you did not provide are hidden.
- **Clear my data** asks first, with three choices: **Yes** (remove your file and show the original dataset again), **Cancel**, or **Upload another dataset** (opens this dialog on the Column guide tab).
- The **review values** step below.

### 8.1 Review values (built 2026-12-01)

**When it opens**
- Only when a file has values the atlas could not read: the review opens before the map switches. **Load anyway** skips it, leaving those values as not stated.
- Files with nothing unreadable load straight away.
- **Review values** in the Upload tab reopens it for the loaded dataset. Every choice is editable there, including auto-applied ones, and saving re-applies them to the map.

**What it covers** (one section per column, most frequent values first, 20 shown with **Show all**, a search box, and **Set the rest to not stated** per section)
- **Fixed categories:** `work_style`, `employment_type`, `jp_level` / `en_level`, `company_origin`, `employment_source`, `transfer_risk`, `seniority`, `education`, `work_model`. A dropdown of the allowed values, or *not stated*.
- **Location:** unrecognized places, plus ambiguous ones such as bare `Kita-ku`, which list their candidate places. Pick a prefecture, then optionally a municipality, or a ward for the 16 core cities, with type-to-search in EN/JA, or choose *no place on the map*.
- **Salary:** min/max boxes with a per-value unit switch: yearly (million yen) or monthly (10,000 yen ×12).
  - **Hourly or daily pay:** an opt-in conversion with editable assumptions shown on screen (8 h/day, 20 days/month, ×12). The default stays *not stated*.
- **Experience:** a minimum-years box.
- Your own categories (`role_family`, `industry`) and skills are not part of the review. They are used as written.

**How choices work**
- Each choice maps one exact value, after width and case folding. There are no "contains" rules.
- **Remembered:** choices are saved in this browser and apply to every future upload, whatever the survey. The load report says how many values were filled from saved choices, with a link to review or undo them.
- **Save mapping / Load mapping:** a CSV with `column, original value, mapped value` (locations as code + name), editable in Excel, to move choices between computers or share them.
- **Clear my data** gets an unticked *Also forget my saved value choices* box.

**Fewer values to review**
- Generic wording from the atlas's own cleaning dictionaries becomes built-in parser rules, with tests. Examples: 在宅勤務可, ビジネス会話レベル, 正社員（試用期間あり）.
- Nothing tied to specific postings or employers is copied.

## 9. Atlas's own clean columns (advanced)

The separate two-file format (postings + skills files) was dropped on 2026-11-29. The single CSV also accepts the atlas's own clean columns if you already have classified data: `salary_min` / `salary_max`, `years_min` / `years_bucket`, `jlpt_required`, `toeic_required`, `location_code`, `location_actual_code`, `location_assumed_code`, `prefecture`.

## 10. Let your AI agent prepare the file (optional)

**Copy prompt for my AI agent** opens a small form and then copies a ready-made prompt. Paste it into any agent that can browse the web, e.g. Claude, ChatGPT or Codex. The agent collects postings and returns a CSV in exactly this format.

### 10.1 What the data is for (asked first, no default)

The form asks this before anything else and shows both choices side by side. The answer changes which sources the agent may use.

| | **Private analysis** | **Publication** |
|---|---|---|
| You plan to | Explore the data yourself, in this atlas, on your own device | Share or publish the result: a public map, report, article, portfolio or anything others can see |
| Sources the agent may use | Public job pages, browsed like a person looking for a job | Only sources whose terms **explicitly allow reuse or republication**. Sources that restrict reuse are skipped, even if they are readable. |
| The agent also reports | Which sources blocked it | Each source's reuse conditions, e.g. attribution, keeping listings current, removing withdrawn postings, showing your contact details |
| Your responsibility | Keep the file private | Meet those conditions. Publishing **aggregates** (counts, salary ranges, skill shares) instead of individual postings (titles, companies, links) is usually the safer choice. |

**Our stance (shown under the choice).** Japan Job Atlas never collects job data itself. It only reads the file you load, and that file stays in your browser. The prompt below tells your agent to:
- read public pages only, like a normal visitor;
- browse like a person looking for a job: the site's normal search, one page at a time;
- try every selected site first, and pause and ask you when a site shows a captcha or a "verify you are human" check (you complete it; the agent never does);
- pause between requests;
- never log in, bypass captchas or blocks, or apply or message on your behalf;
- leave out recruiters' personal details.

We ask you to state the purpose so that the sources chosen match how the data will be used. If you are a job board or recruiter and have concerns about how your listings appear here, please contact us (link).

### 10.2 Form fields

These become the prompt's placeholders.

| Placeholder | Field | Default |
|---|---|---|
| `{{PURPOSE}}` | Private analysis / Publication (10.1) | none, required |
| `{{SUBJECT}}` | **Job role:** one role, no commas or periods; the agent also searches its English and Japanese titles and synonyms. **Keywords:** up to 5, comma-separated; the agent includes postings that mention any of them and records which in `matched_keywords`. | none, required |
| (not in the prompt) | **Map title**, optional: the heading once the returned file is loaded. Blank: the job role or keywords. | blank |
| `{{SITES}}` | Job sites to search: chips for common sites, plus free text | none, required (at least one) |
| `{{PERIOD}}` | No date filter, the last N days, or since a date | no date filter |
| `{{AREA}}` | All of Japan, or selected prefectures | All of Japan |
| `{{SITE_NOTES}}` | Reading tips for each selected site that has one (posting pages, search quirks, rate limits); the SITE NOTES section is left out when none of the selected sites has a tip | from the selected sites |
| `{{EMPLOYER_CAP}}` | Most postings from one employer: about 5% of the limit, at least 3 | 15 (for 300) |
| `{{MAX_POSTINGS}}` | Upper limit on postings: a whole number from 1 to 10,000 | 300, required |
| `{{DEPTH}}` | **Basic:** sections 2–5. **Full:** also judgment columns, which takes the agent more reading. | Basic |
| `{{EXCLUDE}}` | **Leave out**, optional free text: roles, specializations or industries to skip (e.g. system engineers in robotics, pachinko industry). Blank: no line is added to the prompt. | blank |

Required fields are marked with *. The prompt and the copy button appear only once all of them are filled.

**Use an agent that can browse.** The tab says so above the form: run the prompt in a mode that opens live pages and keeps working for a long time (ChatGPT Agent mode, Claude with web browsing such as Claude in Chrome or Claude Code, or Codex). A normal chat with web search reads only a few cached pages; a test run that way stopped at 12 of 300 postings. The note is highlighted and gives one reference from our tests: with Claude Sonnet on a Pro plan, opening every posting, 300 postings took about 1 h 20 min of agent time, about 70% of one 5-hour usage limit and about 8% of the weekly limit; larger runs grow roughly in proportion and pause whenever a limit runs out. It also recommends models by tier: Claude Sonnet at medium effort for most surveys (or ChatGPT Agent mode, Codex at medium reasoning, Gemini Pro with auto browse); Claude Opus or the strongest ChatGPT/Codex/Gemini option for judgment-heavy Full-depth surveys; Claude Haiku or Gemini Flash only for large, simple Basic-depth keyword surveys after checking a 20–30 posting sample. Higher effort rarely helps the browsing; big runs go better as a small pilot, then 2–3 parallel sessions.

### 10.3 Prompt template

The filled-in text is what gets copied.

```text
You are preparing a dataset of job postings in Japan for a map-based visualization tool that charts job openings by area, salary, skills and requirements. I will load your CSV into that tool in my browser.

PURPOSE: {{PURPOSE}}
{{#PRIVATE}}This is for my private analysis only; I will not republish individual postings. Look for jobs the way a person looking for a job would, on the sites' normal public pages.{{/PRIVATE}}
{{#PUBLIC}}I intend to publish or share results based on this data. Before using a site, read its terms of use and use it only if they allow reuse or republication of its job information. Skip sites that restrict reuse, even if the pages are readable, and tell me. For each site you use, report its reuse conditions (attribution, update or removal duties, required disclosures) with a link.{{/PUBLIC}}

HOW TO READ THE SITES
- Start with your quickest way of reading pages, such as a text or fetch tool. If a site blocks it (403, 429, an access-denied or challenge page), returns an empty or unreadable page, times out, or shows no results without JavaScript, switch that site to the next way below. Do not keep retrying a way that failed.
- Check that the results match your search terms: some sites ignore the search words in a link and return an unfiltered list that looks normal. Then use the site's own search box or job category, or scan its list for matching titles, keeping the site's order.
- The next ways, in this order: the site's own search page and links instead of guessed URLs, or another public address of the same site (e.g. its Japan or mobile version); then your browser (if you have more than one, try each); then computer use, as a last resort.
- Some sites block or redirect visitors from outside Japan: then use the site's Japan address (e.g. jp.indeed.com) and set the location to Japan. Never use a VPN or proxy to get around a block.
- Do not give up on a site until every way you have has failed. The only reasons to stop earlier are a human check that I did not complete (see HUMAN CHECKS), a login wall (never log in or register: list the site as login-only), or a hard ban (a notice that you or your connection are banned or blocked, still shown in a real browser).
- A block page with nothing to complete (Access Denied, 403 Forbidden, "Request blocked") that still shows in a real browser is not a human check: list the site as blocked and move on.
- If your tool refuses a click or typing on a site, do not work around it: note it and move on.
- If a site shows a language you cannot read well, switch it to Japanese or English with the site's own language setting.

HUMAN CHECKS
- Before collecting, open each selected site's search page once, in the order listed, reading it as described above, and note every site that shows a captcha, a Cloudflare check or another "verify you are human" page.
- If a site shows such a check, now or later in the run, wait about 10 seconds and read the page again: a plain "Just a moment..." often clears by itself. If the check is still there, tell me which sites need it: send me a push notification if your tool can, otherwise a message. Then wait until I confirm that I have completed the checks in your browser, and continue with those sites; meanwhile, carry on with the other sites. Never solve or get around these checks yourself.
- If I do not answer within 15 minutes, or nobody can answer (an unattended run), skip the sites that still show a check and say so in your note.

TASK
{{#OCCUPATION}}Collect full-time job postings in Japan for this job role: "{{SUBJECT}}".
- Include postings whose main duties are "{{SUBJECT}}" work or an equivalent role. Search for it under its English and Japanese job titles and common synonyms (e.g. for "Data analyst": データアナリスト, 分析担当, BI analyst), and use the site's own job category where there is one.
- Judge by the duties, not the title: exclude jobs that only mention it, support-only or administrative roles around it, and jobs where it is only a possible future assignment.
- Before collecting, write down what counts as "{{SUBJECT}}" for this survey: a few included job titles or duties, and a few look-alike roles you will exclude (e.g. for "Data analyst", exclude data entry, データ入力; in some fields the same title means different work). Apply them the same way on every site.{{/OCCUPATION}}
{{#KEYWORD}}Collect full-time job postings in Japan that mention any of these keywords: {{KEYWORD_LIST}}.
- Include postings that mention at least one of them anywhere in the title or description, in any role.
- Also match the common Japanese and English spellings of each keyword (e.g. パワーBI for Power BI, エクセル for Excel).{{/KEYWORD}}
{{#EXCLUDE}}- Leave out postings that match any of these, even if they otherwise fit: {{EXCLUDE}}. They do not count toward the limit; say in your note how many you left out.{{/EXCLUDE}}
- Sites: {{SITES}}.
- Keep the dataset roughly balanced between the sites: collect a few postings at a time from each site you can read, in turn, aiming at about the limit divided by the number of those sites; then go back to the sites that still have matching postings until you reach the limit. Reaching the limit matters more than balance: never delete rows afterwards to balance. If a site runs out of matching postings or cannot be used, just move on to the others; that is fine, do not fret over it.
- Take at most about {{EMPLOYER_CAP}} postings from one employer, and skip near-identical variants of a job you already have (same duties, only the office or level differs).
- {{MAX_POSTINGS}} postings is an upper limit, not a quota you must reach: never exceed it. The settings may allow fewer matching postings (for example a short date range, a small area or a narrow role); then collect all you can find, report the real number, and never pad or loosen the settings to fill the gap. This is a long task: keep going until you reach the limit or have used up every site you can access. Do not stop after a few pages.
- Published: {{PERIOD}}. Work location: {{AREA}}.
{{#DATED}}- A posting is in scope if it was first posted or last updated within this period. Use whichever date the site shows; if it shows neither, rely on the site's own date filter.{{/DATED}}
{{#RELOCATION}}- I am also interested in jobs open to candidates moving to Japan from abroad: record explicit relocation support in relocation_support (see below). Do not limit the search to those jobs.{{/RELOCATION}}
- Take postings in each site's default order of its main search results; do not re-sort or cherry-pick. Skip results outside the role or the settings: they do not count.
- Skip ads, sponsored or promoted cards (labelled e.g. Sponsored, Promoted, スポンサー, 広告, PR, Pick up!, 積極採用中) and "recommended" blocks. If you cannot tell whether a card is an ad, keep it and say so in your note.

{{#SITENOTES}}
SITE NOTES (from earlier runs, for the sites you use)
{{SITE_NOTES}}

{{/SITENOTES}}
RULES
- Browse like a person looking for a job, on the sites' normal public pages: use each site's normal search with your search terms and filters, page through the results, and open postings one at a time. One page at a time, never in parallel, with a pause of 3–5 seconds between pages.
- Fill each row from the posting's own page, not from the search-result card: cards rarely show requirements, language levels or work style. Open every posting you keep. Only if a posting page cannot be opened, fill the row from the card and list those rows in your note as card-only.
- Before deciding a site has nothing more, try your other search terms and the next result pages. Move on once two result pages in a row bring no new in-scope posting (repeats and out-of-scope results do not count). If a next page shows the same cards as before, that search term is used up: try other terms.
- Do not apply, save or message. If a site shows you as already signed in, only read pages.
- Full-time only: include permanent, fixed-term contract and dispatch jobs that are full-time. Skip part-time (パート, アルバイト, casual work) and freelance / 業務委託 contracts entirely: leave them out with the site's employment-type filter where there is one, and drop any you still find. They must not appear in the CSV and do not count toward the {{MAX_POSTINGS}} limit.
- One row per posting. Remove duplicates: same link, or the same job, meaning the same employer (a visible corporate number, 法人番号, recognizes it under branch names), work location and duties, even if the sites word the title differently. If one copy hides the employer, count it as the same job only if the duties text is essentially the same. Do one last duplicate check over the finished table. Keep the copy you read in full, preferring the site listed earlier in Sites, and fill its blank cells from the other copy.
- Copy factual fields as written in the posting (Japanese is fine); the tool converts them. Never invent data: if the posting does not say it, leave the cell blank.
{{#FULL}}- Judgment columns follow the definitions below; if the evidence is not on the posting, leave them blank.{{/FULL}}
- Leave out recruiters' or contact persons' names, emails and phone numbers. Company names and business work addresses are fine.

OUTPUT: one UTF-8 CSV named jobs-{{FILE_SUBJECT}}.csv, header row first, with exactly these columns (always include every column, even if all its cells are blank):
title            job title as posted, not a catch-copy headline above it (must not be blank)
location         work location as stated (prefecture/city/ward/address); include the prefecture name if the posting shows it. If several, put all in this cell, main one first. Blank if not stated.
id               the site's job number or code if visible; blank if the link only carries the job's name (e.g. /jobs/qa-engineer)
url              direct link to the posting, without tracking parameters; if the site has no permanent link (e.g. Hello Work), the search page you found it on, with the site's job number in id
site             site name, e.g. ハローワーク, Daijob
company          employer name; for a recruiter's posting, the client employer, never the agency; 非公開 if hidden
salary           as written, including the period and main offered amount, e.g. 年収500万円〜700万円, 月給22万円〜25万円; if hourly or daily pay also shows a monthly equivalent, include it
experience       REQUIRED experience only, as written (e.g. 営業経験3年以上, 経験不問). Leave out preferred / あれば尚可 experience. If it gives more than one figure, copy both; if it gives only preferred experience, leave this blank.
jp_level         Japanese requirement as written, incl. JLPT if given
en_level         English requirement as written, incl. TOEIC if given
employment_type  as written, e.g. 正社員 / 契約社員 / 派遣
work_style       only explicit remote / hybrid / telework / on-site wording, copied as written; blank if not stated (do not infer on-site from an address; flextime and working hours are not work style)
skills_must      required skills or licenses, short names separated by " | ". Use ONE spelling per skill across all rows (e.g. always "Excel", never also エクセル; see AFTER COLLECTING). Keep important levels (普通自動車免許（AT限定可）). Not experience, not duties, not 不問, not language certificates (they go in jp_level / en_level).
skills_welcome   nice-to-have skills, same format
{{#RELOCATION}}
relocation_support Yes = the posting explicitly offers relocation or visa support to candidates moving to Japan (visa sponsorship, relocation package, moving costs, overseas applicants welcome with support), or accepts applicants without the right to work in Japan (e.g. "No permission to work in Japan required"); No = it explicitly offers none, or requires applicants to already live in Japan or hold the right to work here; blank if not mentioned. Moving support within Japan (e.g. U・Iターン引越し支援) does not count.
{{/RELOCATION}}
{{#KEYWORD}}
matched_keywords which of the keywords above the posting mentions, separated by " | " and spelled exactly as listed (e.g. {{KEYWORD_EXAMPLE}})
required_keywords which of the matched keywords are MUST requirements (必須, required qualifications), same format; blank if none. Preferred / 歓迎 / nice-to-have mentions do not count.
{{/KEYWORD}}
{{#FULL}}
role_family      a group of similar roles within this survey (set after collecting, see AFTER COLLECTING)
industry         employer's industry (or the client's, if an agency names or describes it), as a broad group of your own (see AFTER COLLECTING)
company_origin   Japanese or Foreign-affiliated, only if ownership/origin is stated (e.g. 外資系); a Japanese name or address is not proof
employment_source  who would employ the worker: Direct = the hiring company itself, including IT services (SES) firms whose own staff work at clients, and staffing companies hiring for their own office; Recruiter = a recruitment agency (人材紹介) posts it for a client company, which would be the employer, named or not; Dispatch = a staffing agency employs the worker and sends them to a client (派遣, 紹介予定派遣)
employment_source_basis  Stated = the posting says it (e.g. 派遣, 人材紹介, 自社採用); Inferred = your judgment from other clues
location_assumed only if location is blank or vague (e.g. 全国): an office or HQ address of the employer shown on the same posting (never a recruiter's or agency's own office). Never replace an explicit home-based or regional field job with HQ. Otherwise blank.
                 Exception: if the posting explicitly says the job is in one city while the agency or its office is in another, location is the job city, never the agency's (for its ward, see AFTER COLLECTING).
seniority        Junior / Mid / Senior / Manager+, judged from the title or required experience: Junior = up to 2 years required, Mid = 3–5, Senior = 6 or more or a Senior / Lead title, Manager+ = manages people; a site's own level field only breaks ties; blank if unclear
education        minimum required education: High school / Associate / vocational / Bachelor / Master / Doctorate / None required; blank if not stated
work_model       In-house / Client projects / Dispatch: the work is for the employer itself, for its clients, or on-site at a client (dispatch / SES); blank if unclear
transfer_risk    from the posting text only. No = says no transfers (転勤なし, 転勤無) or the job is fully remote; Possible = transfers mentioned as possible (転勤あり, 転勤の可能性あり, 勤務地変更の可能性あり) or several work sites listed; High-risk = relocation expected or required (全国転勤, 転勤必須, 定期的な異動); blank if transfers are not mentioned. Never infer it from a missing or assumed location.
{{#KEYWORD}}
focus_duty        Core / Listed duty / Requirement only / Nice-to-have only: how central the most central matched keyword is
{{/KEYWORD}}
{{/FULL}}

AFTER COLLECTING
- Make each skill's spelling the same across all rows (skills_must, skills_welcome), and merge wording variants of one skill (e.g. Excel, MS Excel and エクセル become Excel).
{{#FULL}}
- role_family: define up to 12 groups of similar roles within this survey (fewer for a small survey) and label every row consistently.
- industry: use up to 20 broad groups of your own (fewer for a small survey), the same way in every row.
- Ward rule for location_assumed: if a job city with wards (Tokyo's 23 wards or a designated city such as Osaka, Yokohama or Nagoya) was named without a ward (東京都 or Tokyo alone is a prefecture, not a city: the rule applies to 東京23区 / Tokyo 23 wards or a named city), put in location_assumed the ward of that city that appears most often among this survey's postings in the same city (e.g. 大阪市北区). Keep location as stated (e.g. 大阪市).
{{/FULL}}

CSV rules: quote cells that contain commas, quotes or line breaks; no extra columns; no summary rows.

When done, give me the file and a short note:
- postings per site, and any card-only rows;
- search settings and date;
- the search terms you used (job titles, synonyms, spellings);
{{#OCCUPATION}}- what you counted as the role, and the look-alike roles you excluded;{{/OCCUPATION}}
- how you read each site (text or fetch tool, browser, or computer use), and which ways failed first;
- for each selected site you could not use: why (blocked, region-locked, login wall, captcha, or its rules) and what you did instead (which sites you collected more from);
{{#PUBLIC}}- each used site's reuse conditions, with a link;
{{/PUBLIC}}- anything you were unsure about.
```

### 10.4 Template markers

- `{{#PRIVATE}}` / `{{#PUBLIC}}`: included according to the purpose.
- `{{#KEYWORD}}` / `{{#OCCUPATION}}`: included according to the survey type.
- `{{#FULL}}`: included only at Full depth.

The atlas removes the markers when copying.
