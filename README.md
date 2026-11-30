# Japan Job Atlas

An interactive, buildless static choropleth atlas of job postings in Japan across **Prefecture**, **Region**, **Metro area**, **Municipality**, **Hokkaido subprefecture**, and **Ward** (16 designated cities + Tokyo 23 special wards) levels, with English and Japanese UI.

## Quick Start

Requires Node.js ≥ 20 (zero npm dependencies).

```sh
npm run dev
```

Open `http://127.0.0.1:8080`. The built-in synthetic sales demo dataset (`web/data/demo-sales.csv`, 400 fictional postings across all 47 prefectures) loads automatically.

You can load your own data directly in the browser via **Use your own data** (memory-only, nothing leaves your tab):
- **Single CSV (recommended):** one CSV with `title` and `location`, plus optional free-text `salary`, `experience`, `jp_level`, `en_level`, `work_style`, pipe-separated `skills_must` / `skills_welcome`, etc.
- **Two-file template CSVs:** the strict `postings_template.csv` + `posting_skills_template.csv` pair in `web/templates/`.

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
- `web/src/config.js`, `state.js`, `i18n.js` — Configuration, state store, bilingual EN/JA dictionary
- `web/src/data/` — Japanese JIS geography resolver (`geography.js`), filtering/aggregations (`analytics.js`), single & dual CSV importers (`importer.js`)
- `web/src/geo/` — Pole of inaccessibility with binary max-heap & curved watermark baselines (`polygon.js`), Catmull-Rom pan constraints (`pan-border.js`), TopoJSON arc-mesh & polygon subtraction (`topology.js`)
- `web/src/map/` — Color palettes (`colors.js`), label collision engine (`layout.js`), D3 map controller (`map-controller.js`)
- `web/src/ui/` — Safe DOM helpers (`dom.js`), filter sidebar (`filters.js`), area insights (`details.js`), modals (`dialogs.js`)
- `web/geo/` — MLIT N03 2024 + 2015 Census shared-arc TopoJSON layers (lazy-loaded wards, rings, lakes, subprefectures)
- `scripts/serve.mjs` — Dependency-free static preview server (`node scripts/serve.mjs [root=web] [port=8080]`)
- `scripts/` — Geography build pipeline (N03 boundaries, metro areas, rings, lakes, Hokkaido subprefectures) and reports; see `web/geo/SOURCES.md` and `scripts/web-cache/METROS-REPORT.md`
- `web/tools/` — One-off tools that derived the offshore pan border
- `tests/` — Modular unit and integration tests
