# Production geography (2024)

The app uses `metro-areas.topo.json` (including its byte-identical 2024 prefectures) and the 16 lazily loaded `*-wards-2024.topo.json` files. `scripts/web-cache/prefectures-2024.topo.json` is the standalone build-time equivalent. Membership is the six 2015 Census MMAs; names and aliases use the Digital Agency Address Base Registry. Municipality lookup is build-time/on-demand; the national municipality topology is lazy and is not required to render the map. All layers are simplified and aggregated modifications of MLIT N03 2024, on one shared topology. Full sources, dates, reconciliation and exact topology checks: [Part A report](../../scripts/web-cache/METROS-REPORT.md).

Location-name ambiguity uses [2020 Census population basic tabulation, table 1-1](https://www.e-stat.go.jp/stat-search/files?stat_infid=000032142402), retrieved 2026-11-28. `municipalities.json` stores `population_2020` and its source separately from the 2015 metro membership populations. Current-2020 municipality rows are used, excluding old-municipality breakdowns; newly reorganized 2024 Hamamatsu wards have null historical populations. Municipality kind comes from the official registry. Prefecture `in_metro`/`metros` fields derive from code membership, independently of display labels.

The build-only 2024 national subsets (`prefectures-2024.topo.json`, `municipalities-2024.topo.json`), `names.json` and `location-index.json` live in `scripts/web-cache/`; the browser never loads them. The first-generation 2021 layers and their build scripts were removed on 2026-12-01 (they remain in git history).

## Part K — W09 lakes (terms checked 2026-11-29)

The unversioned requested listing currently returns the generic site page. The [versioned national listing](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html) lists **W09-05_GML.zip (2005)**, national, JGD2000 longitude/latitude, as its latest/only national file. Dataset licence: **商用可**. The listing links [the old National Land Information agreement](https://nlftp.mlit.go.jp/ksj/other/agreement_02.html); the current general agreement explicitly routes 商用可 datasets to those terms. Commercial and non-commercial redistribution of original and processed data is permitted with source and processor identification. Preserve licence and limitations when redistributing; no warranty or endorsement. This permits this public non-commercial portfolio. Cached listing and terms remain with the raw build inputs.

Attribution: 「国土数値情報（湖沼データ、2005年）」（国土交通省） https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html （2026年11月29日取得）を加工して作成。加工：Japan Job Atlas（湖沼の選別、簡略化、TopoJSON化）。

English: Derived from MLIT National Land Numerical Information, Lakes W09 (2005), retrieved 2026-11-29. Selected, simplified and converted to TopoJSON by Japan Job Atlas. This is a visualization, not a survey product. Source has spatial and temporal limitations; see the linked agreement. The source listing records GSI approval 平27情使、第585号 for its source numerical maps.

## Stations — N02 railways (retrieved 2026-12-10)

`web/data/stations.json` is built by `scripts/build-stations.mjs` from the station layer of [国土数値情報 鉄道データ N02, 2025 edition](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html) (N02-25_GML.zip, data as of 2025-12-31). Licence: **CC BY 4.0** (オープンデータ, 2020 and later editions). Each station is a short line along its platform, one per operator and line; its midpoint is placed in the 2024 ward/municipality polygons (`scripts/web-cache/municipalities-2024.topo.json`). 3 of 10,234 midpoints fall just outside a simplified coastline and take the nearest area. The file keeps only station name, area code and the number of lines stopping there; it is fetched only when a file is imported, to place postings that name a station but no city or ward.

Attribution: 「国土数値情報（鉄道データ、2025年）」（国土交通省） https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html （2026年12月10日取得）を加工して作成（CC BY 4.0）。加工：Japan Job Atlas（駅と区市町村の対応表）。

English: Derived from MLIT National Land Numerical Information, Railways N02 (2025), retrieved 2026-12-10, licensed CC BY 4.0. Turned into a station-to-ward table by Japan Job Atlas. Station positions are the source's; ward assignment uses simplified boundaries.
