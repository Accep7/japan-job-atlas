# Static Japan job atlas

A buildless, browser-only map application. The product name lives in one constant in `assets/config.js`; the default dataset title and date live in `data/meta.json`. No account, map key, server API, runtime CDN, or remote font is required. Dataset files contain only explicitly allowed public fields.

## Run locally

From the repository root, with Node.js installed:

```sh
npx http-server web -p 8080 -c-1
```

Or use the dependency-free server included here:

```sh
node scripts/serve-web.mjs
```

Open `http://127.0.0.1:8080`. Use HTTP rather than opening `index.html` as a local file, because the app fetches its JSON files. Stop the local server with Ctrl+C.

## Regenerate the dataset

```sh
node scripts/build-web-data.mjs
```

Reads the clean posting and skill tables and reviewed vocabularies without changing them. Writes the git-ignored local posting/skill exports, metadata, schema, templates and match report. Locations resolve through `municipalities.json`; the old `geography.csv` is no longer used or shipped. `build-web-locations.mjs` generates a compact public canonical-name index from the registry, independent of posting data. Uploads load the complete names and aliases on demand.

Locations use an embedded prefecture first, the prefecture column second, and the other location third. Remaining ambiguities use municipality kind and 2020 Census population; upload reports count these guesses. Ambiguous bare wards produce warnings and retain known city/prefecture precision. Optional five-digit `location_code` bypasses names. Every resolved record stores ward, municipality or prefecture precision, with separate actual/assumed codes for the evidence switch. `prefectures[].in_metro` and `.metros` describe coverage explicitly; remainder labels use plain prefecture names and their detail panels explain partial coverage.

Production geography uses the shared MLIT N03 2024 topology, the six 2015 Census metro memberships, and all 16 manifest ward sets. Ward files and national municipality geometry are lazy. Regions stay exactly eight; Metro view uses six metros and 46 prefecture remainders. See [the Part A report](../scripts/web-cache/METROS-REPORT.md) for public inputs and rebuild commands. Routine dataset updates only need `node scripts/build-web-data.mjs`.

Original map sources and attribution are in [geo/SOURCES.md](geo/SOURCES.md). Dependency versions and licenses are in [vendor/LICENSES.md](vendor/LICENSES.md). Do not rerun `setup-web.mjs` for routine data updates; it downloads assets that are already present.

## Verify

```sh
node --test web/tests/*.mjs
node scripts/verify-web.mjs
```

Logic tests independently compare all geographic totals to the input JSONL, exercise global filters and actual-city geography, partition wards and elsewhere, test all skill thresholds, and validate good/broken UTF-8 CSV fixtures. They round-trip the complete public export through the uploader and check translation coverage. Browserless DOM tests exercise desktop and 360 px runtime states, view changes, details, sheets, import rejection and restoration, and HTML-as-text rendering. Their pinned, test-only DOM dependency is retained in `scripts/web-cache/linkedom-worker.mjs` (LinkeDOM 0.18.12, ISC; [upstream](https://github.com/WebReflection/linkedom/tree/v0.18.12), [license](https://github.com/WebReflection/linkedom/blob/v0.18.12/LICENSE)). It is never requested by the app.

`verify-web.mjs` scans every public file for disallowed field identifiers, confirms the export allowlist and referenced resources, checks geometry size budgets, and records the exact first-load resource bytes in `tests/verification.json`. First load is approximately **2.72 MB uncompressed** with the current local dataset; ward files and the full registry are loaded on demand. No network transfer compression is assumed.

Real-browser visual checks were unavailable in this environment: the browser access host was unavailable, and Computer Use denied access to Chrome. DOM checks do not verify actual font metrics, painting, native pinch gestures, or dragging on a physical phone. Those remain release checks.

## Deploy to GitHub Pages

Publish the **contents of `web/`** as the Pages artifact or the root of a dedicated Pages branch. For example, in a repository's GitHub Actions workflow, after checkout and any desired validation, use `actions/configure-pages`, `actions/upload-pages-artifact` with `path: web`, and `actions/deploy-pages`, with `pages: write` and `id-token: write` permissions and the `github-pages` environment. Select GitHub Actions in Settings → Pages. Alternatively, commit the contents to a `gh-pages` branch and select that branch's root in Pages settings.

GitHub's branch-source settings do not directly select an arbitrary `web/` directory. Deploy its contents or use an Actions artifact. Every runtime URL is relative, so project Pages paths work without a base-URL rewrite. No deployment was performed as part of this local build.

## Interaction and implementation

- D3 v7 draws the choropleth and handles mouse, touch, pan and zoom. TopoJSON shared arcs dissolve prefectures into regions and metro groups. Okinawa appears in an inset; modified map geometry is explicitly attributed.
- The Fluent blue ramp uses `log(1 + count)`, scaled to the current maximum after filtering. Higher counts are darker in light theme and brighter in dark theme; the legend uses the same ramp. Grey areas are inactive. Horizontal screen-space labels use interior poles on the largest mainland polygon. Regions and metros have collision priority; constrained metro names place first within their tier. Candidate anchors stay in their own land. Measured text bounds plus 3 px padding avoid the header, footer, zoom controls, Okinawa inset and open panels; occluded anchors hide. Separate 44 px tap targets do not enter text collision. Kyushu-Okinawa labels on Kyushu, and the inset retains its own small caption.
- All 16 split cities use the mixed-case, semibold `cityPreset`; the 11 prefecture remainders use the uppercase, widely spaced, lighter `areaPreset` in `config.js`. Japanese city names keep normal spacing and area names spread. Area baselines use the full mainland axis minus split cities, including Hokkaido; Tokyo's remainder stays TAMA. Gentle arcs, glyph margins, fill-adaptive ink and clipping remain shared.
- Desktop filters occupy the right panel, collapsible to a rail. Area details are a dismissible left popup. At desktop widths below 1280 px, opening details collapses an open filter panel and closing details restores it. On mobile, a header menu exposes About, CSV import, theme and language without page scrolling. Filters use a full-height sheet and details use peek, half and full snaps. The handle supports dragging or keyboard activation. Only one sheet opens at a time. Adjust `--sheet-peek`, `--sheet-half`, `--sheet-full`, `--filter-width` and the 760 px CSS breakpoint to revise the proposal.
- Location mode defaults to assumed. Stated-only mode derives prefecture/region/metro from actual city using the shipped mapping and shows the excluded count. Ward-unassigned, remote and outside-city records stay in the elsewhere chip and are never allocated to a ward.
- Filter choices within one category use OR; different filters use AND. Language and theme preferences are stored with guarded localStorage access. Uploaded files are kept only in tab memory and never sent or persisted. Refresh calls `File.text()` again for the current local files, or revalidates the original JSON files with `cache: no-cache`. If a browser invalidates a file after it changes on disk, choose it again.
- Uploaded skills use the reviewed canonical vocabulary. Location validation uses the national registry, including wards beyond the 16 map explorers. Missing optional fields stay null and display as “not stated”.
- Skill prevalence counts each posting once per skill and kind. Pareto ranks those deduplicated mentions and includes the crossing skill. Salary medians are computed independently for disclosed minimum and maximum annual values in millions of JPY; absent bounds do not become zero.
- Rendering uses text nodes and checked http(s) links; imported content never becomes markup. External original-posting links open a new tab with `noopener noreferrer`. No analytics are included.

## Review 1 interaction changes

- Home fits the main islands at 100%; Okinawa stays in its own bottom inset. The zoom percentage is shown beside the controls; manual zoom reaches 8000% for dense wards. Zoom to data is manual and uses populated area bounds after filters, with padding and a 400% cap on the country map to preserve context. With only Okinawa populated it keeps the country view and its fixed inset.
- Zooming over any of the 16 core cities reveals wards when its on-screen span is readable. Only Tokyo and Osaka retain the large faded parent names. Ward and prefecture labels live outside the transformed map group; lower-count labels hide on collision. The existing drill-down shortcut remains available.
- Salary bands sort by numeric lower bound, highest first, then unknown labels alphabetically, with “not stated” last. Custom salary bands are accepted on upload. Other chart orders are unchanged.
- Kyushu-Okinawa tooltips and details list the populated prefectures and their counts.

Review 1 adds regression coverage for these interactions, numeric/custom salary bands, filtered fit bounds, small-area mapping, label collisions, theme luminance direction and semantic zoom. All 37 tests pass. Real-browser QA was retried on 2026-11-26; the browser host was unavailable and Computer Use denied Chrome access, so actual painting and native touch still need Claude’s browser review.
