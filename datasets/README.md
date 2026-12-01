# Datasets

All datasets the atlas uses are stored here, in the app's single-CSV import format (see `web/templates/IMPORT-GUIDE.md`).

| File | What it is | Rows | In git |
|---|---|---:|---|
| `sales-demo.csv` | Synthetic 営業 (sales) demo: fictional companies, adjusted distributions. See `sales-demo-README.md`. | 400 | yes |
| `powerbi.csv` | Power BI job postings survey, Nov 2026, converted by `scripts/convert-powerbi-to-import.mjs` (report: `powerbi-conversion-report.md`) | 310 | no, local only |
| `sales.csv` | 営業 (sales) job postings survey, Nov 2026, the source the demo was modelled on | 410 | no, local only |

Real survey data never goes into git: `.gitignore` keeps everything here local except the demo and the READMEs.

## Which dataset the app opens with

The app can only read files under `web/`, so it uses copies:
- `web/data/demo-sales.csv` is the demo for every clone (a test checks it matches `sales-demo.csv`).
- On this computer, `node scripts/use-dataset.mjs powerbi|sales|demo` picks the default: it copies the CSV into the git-ignored `web/data/local/` with a `meta.json`, or removes that folder for `demo`.

Anyone can also load any of these files in the app with **Use your own data**.
