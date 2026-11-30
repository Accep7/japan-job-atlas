# Japan Job Atlas

An interactive map of job postings in Japan, with breakdowns by prefecture, region and metro area down to the ward level. The map shows postings, salaries, language requirements and skills, and lets you filter them. It runs as a static web app in `web/`, built with D3 and TopoJSON, with English and Japanese UI.

## Data

- **Geography:** MLIT National Land Numerical Information N03 (2024 administrative boundaries) and the 2015 Census metropolitan-area definitions. The derived topologies live in `web/geo/`, and the build scripts in `scripts/`.
- **Postings:** **not included.** The survey that drove the map was compiled from public job boards, and that data stays private. To fill the map with postings, either:
  - load your own CSV in the app ("Use your own data"; templates in `web/templates/`);
  - or build `web/data/postings.json` / `skills.json` locally.
- **Demo dataset:** `data/showcase/jobs-sales-public.csv` is a fully synthetic dataset (fictional companies) for demos.

## Run locally

```
node scripts/serve-web.mjs
```

Tests: `node --test web/tests/*.mjs`. See `web/README.md` for details.
