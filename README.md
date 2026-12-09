# Japan Job Atlas

**Live site: https://accep7.github.io/japan-job-atlas/** (synthetic sales demo; load your own CSV with **Use your own data**).

A research and analytics tool for Japan's job market: an interactive, buildless static atlas of job postings in Japan across **Prefecture**, **Region**, **Metro area**, **Municipality**, **Hokkaido subprefecture**, and **Ward** (16 designated cities + Tokyo 23 special wards) levels, with an English, Japanese and Russian interface. Explore the built-in demo, or load job postings you collected yourself or with an AI agent: the app builds a ready-made collection prompt for you.

## Quick Start

Requires Node.js ≥ 20 (zero npm dependencies).

```sh
npm run dev
```

Open `http://127.0.0.1:8080`. The built-in synthetic sales demo dataset (`web/data/demo-sales.csv`, 400 fictional postings across all 47 prefectures) loads automatically.

You can load your own data in the browser via **Use your own data**. Nothing is uploaded: the file is read in the browser and kept in its storage (IndexedDB) until you choose **Clear my data**. The dialog has three tabs:
- **Column guide:** every column, its format and examples, what it powers and what is hidden without it (EN/JA/RU). Full version: `web/templates/IMPORT-GUIDE.md`; header-only template: `web/templates/import_template.csv`.
- **Agent prompt:** a short form (purpose, sites, period, area, limit, depth) that builds a prompt for an AI agent to collect postings into this CSV format.
- **Upload:** one CSV or TSV, up to 10,000 rows, with `title` and `location` plus optional free-text `salary`, `experience`, `jp_level`, `en_level`, `employment_type`, `work_style`, pipe-separated `skills_must` / `skills_welcome` and judgment columns. Part-time and freelance rows are left out; the load report lists them, ignored columns and unreadable values.

### Hosting

The public repo deploys `web/` to GitHub Pages on every push to `main` (`.github/workflows/pages.yml`). The site is static: nothing is uploaded, and your own data stays in your browser.

### Your own default dataset

To open the atlas on your own dataset instead of the demo, put two files in `web/data/local/` (git-ignored, never committed):
- `meta.json`: like `web/data/meta.json`, without `"demo": true`, with `dataset_url` pointing at your CSV, e.g. `"data/local/postings.csv"`;
- the single-format CSV it names.

When `web/data/local/meta.json` is missing, the app loads the demo.

## Tests

```sh
npm test
node scripts/verify-web.mjs
```

All tests run on a clean clone with zero external dependencies and no private datasets required. `verify-web.mjs` checks the release rules: no private columns in shipped files, relative resources only, the 3 MB first-load budget and lazy geometry budgets. It writes `tests/verification.json`.

## Project Structure

- `web/index.html` — Semantic HTML5 shell with native modal `<dialog closedby="any">` and FOUC-free `color-scheme` sync
- `web/styles/main.css` — Layered modern CSS (`@layer`, `light-dark()`, responsive desktop/mobile sheets)
- `web/src/config.js`, `state.js`, `i18n.js`, `i18n-ru.js` — Configuration, state store, EN/JA/RU interface text and place names (Russian in the Polivanov system)
- `web/src/data/` — Japanese JIS geography resolver (`geography.js`), filtering/aggregations (`analytics.js`), single & dual CSV importers (`importer.js`)
- `web/src/geo/` — Pole of inaccessibility with binary max-heap & curved watermark baselines (`polygon.js`), TopoJSON arc-mesh & polygon subtraction (`topology.js`)
- `web/src/map/` — Color palettes (`colors.js`), label collision engine (`layout.js`), camera limits and motion (`camera.js`), D3 map controller (`map-controller.js`)
- `web/src/ui/` — Safe DOM helpers (`dom.js`), filter sidebar (`filters.js`), area insights (`details.js`), modals (`dialogs.js`)
- `web/geo/` — MLIT N03 2024 + 2015 Census shared-arc TopoJSON layers (lazy-loaded wards, rings, lakes, subprefectures)
- `scripts/serve.mjs` — Dependency-free static preview server (`node scripts/serve.mjs [root=web] [port=8080]`)
- `scripts/` — Geography build pipeline (N03 boundaries, metro areas, rings, lakes, Hokkaido subprefectures) and reports; see `web/geo/SOURCES.md` and `scripts/web-cache/METROS-REPORT.md`
- `tests/` — Modular unit and integration tests
