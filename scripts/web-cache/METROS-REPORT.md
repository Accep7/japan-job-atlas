# Japan Job Atlas — six metropolitan areas, Part A

Built and checked 2026-11-28. Public geography only; no posting/employer data is read or exported. No app assets or existing runtime geography files were changed. No commit was made. The existing geography.csv is retained.

## Authoritative sources and dates

- **Membership:** Statistics Bureau, 2015 Population Census final report, Reference 3, “大都市圏・都市圏を構成する市区町村”, printed pages 434–438: [official appendix](https://www.stat.go.jp/data/kokusei/2015/final/pdf/r03-01.pdf), linked from the [2015 final report](https://www.stat.go.jp/data/kokusei/2015/final.html). Census reference date: **2015-10-01**. Retrieved 2026-11-28. Membership comes exclusively from its printed municipality codes.
- **Independent population check and original names:** [official municipality statistics workbook](https://www.stat.go.jp/data/kokusei/2015/final/excel/01-06.xls), 2015 census; [e-Stat final-report Table 52](https://www.e-stat.go.jp/stat-search/file-download?statInfId=000031784290&fileKind=0), published/updated 2019-01-18. Every membership code was joined to its original name and population, then summed independently.
- **Ranking only:** [2015 Population Census table in the requested Wikipedia article](https://en.wikipedia.org/wiki/List_of_metropolitan_areas_in_Japan). Its ranks 1–6 and populations match the official Table 52 exactly. Wikipedia's abbreviated prefecture column is not used for membership: for example, Greater Tokyo includes Atami, and Fukuoka–Kitakyushu includes Shimonoseki and municipalities in Saga.
- **Geometry:** MLIT [National Land Numerical Information N03 2024](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html), administrative boundaries as of **2024-01-01**; [national archive](https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2024/N03-20240101_GML.zip), **611,446,129 bytes**. Retrieved 2026-11-28. Coordinates: JGD2011 geographic longitude/latitude. The 474,958,495-byte national GeoJSON was extracted locally. The cached 2021 aggregate topology cannot recover municipality boundaries or Hamamatsu's new wards. A single newer national vintage avoids mixing Shizuoka 2024 prefecture borders with 2021 neighboring borders.
- **Current municipality, ward and romanized names:** Digital Agency Address Base Registry [official municipality master](https://data.address-br.digital.go.jp/mt_city/mt_city_all.csv.zip), fetched from its current unversioned endpoint on 2026-11-28. The archive's CSV timestamp is 2024-03-12; Hamamatsu's new records have effective date 2024-01-01. All 16 requested ward sets are checked against this official master. The source's sixth checksum digit is stripped to form five-digit codes.
- Byte counts, response URLs, retrieval timestamps and SHA-256 fingerprints for the used sources are recorded in `metro-source-manifest.json`. Raw downloads, extracted files, PDF renderings, temporary dependencies and partitions stay in git-ignored `metros-raw/` and `metros-work/`. HTTP downloads use sequential Node fetch and a three-second pause after each successful request.

The appendix has a malformed PDF ToUnicode mapping. PDF.js extraction preserves the digit glyphs; `prepare-metro-tables.mjs` maps the ten digit glyphs and one alternate fullwidth 7 after visual comparison with rendered pages. Names are joined by code to the official census workbook. The printed surrounding-municipality counts, unique-code counts, and independent exact population sums all agree. No membership was inferred from commuting thresholds, geography, central cities, or prefecture names.

## Membership and population checks

“Census rows” counts the appendix's municipality units, including central cities and Tokyo's special-ward aggregate 13100. The appendix headings count **surrounding** municipalities only: 187, 131, 84, 62, 15, and 13 respectively. “Boundary leaves” expands those parent cities into their current wards; it is not a different membership definition.

| Metro | Census rows | Boundary leaves | 2015 population | Versus Table 52 / ranking |
|---|---:|---:|---:|---|
| Greater Tokyo | 193 | 254 | 37,273,866 | exact |
| Keihanshin | 135 | 182 | 19,302,746 | exact |
| Chūkyō (Nagoya) | 85 | 100 | 9,363,221 | exact |
| Fukuoka–Kitakyushu | 64 | 76 | 5,538,142 | exact |
| Shizuoka–Hamamatsu | 17 | 21 | 2,842,151 | exact |
| Sapporo | 14 | 23 | 2,636,254 | exact |

Total: **508 census rows**, resolved to **656 distinct boundary leaves**. No Sendai metro is included. The official name 北九州・福岡大都市圏 is preserved as `official_ja`; the requested 福岡・北九州大都市圏 is the display label. Traditional regions remain exactly Hokkaido, Tohoku, Kanto, Chubu, Kinki, Chugoku, Shikoku, and Kyushu-Okinawa (Mie in Kinki).

## 2015 → current reconciliation

| Census code / name | Current code / name | Effective date | Handling |
|---|---|---|---|
| 28221 篠山市 | 28221 丹波篠山市 | 2019-05-01 | Name change; same municipality code and MMA membership. |
| 40305 筑紫郡那珂川町 | 40231 那珂川市 | 2018-10-01 | Town became a city and changed code; resolve the 2015 member explicitly to 40231. |

These are the only name/code differences among the selected census members. Original 2015 names and codes remain in metros.json; current codes, names and boundary_codes are explicit. The registry confirms the current names/codes; Nakagawa's [official city overview](https://www.city.nakagawa.lg.jp/soshiki/49/matigaiyo.html) confirms its change date. Historical Japanese names/codes are also attached to the affected current lookup rows. There are no municipality mergers in these six lists requiring partial successor selection. Designated-city codes resolve to unions of their wards, not to guessed municipality outlines; 13100 resolves to the 23 Tokyo special wards.

### Hamamatsu

The 2015 member remains Hamamatsu City **22130**. Its seven old wards **22131–22137** were replaced on **2024-01-01** by **22138 中央区 / Chuo**, **22139 浜名区 / Hamana**, and **22140 天竜区 / Tenryu**. Old Kita ward was divided between Chuo and Hamana: a simple whole-ward regrouping of 2021 geometry would be incorrect. The actual N03 2024 ward boundaries are used, and all three polygons exactly tile the new Hamamatsu city outline. No old ward code remains in the current lookup or ward layer; the old codes are preserved only in the explicit reorganization metadata.

## Names and lookup contract

`web/data/municipalities.json` contains **1,919 code-keyed records**: 1,898 source leaf areas and 21 city aggregates (20 designated cities plus Tokyo's special-ward aggregate). The national source includes six northern-island municipality records; they are retained consistently with N03, without implying census population coverage. Every lookup code resolves to a polygon in the lazy national municipality geometry: `areas` for leaves and `parents` for city aggregates. Seven source records marked 所属未定地 are explicitly separate in `unassigned`, never presented as municipalities, and remain covered by the appropriate prefecture's remainder.

Each record supplies code, prefecture code, Japanese local and full municipality name, English display name, romanized suffix form, parsing aliases, metro_id or null, and parent_city for wards. Prefecture bilingual names and the eight region assignments are included at the top level. Tokyo's special wards point to synthetic census parent 13100. Ordinary designated-city parents and wards share the same metro assignment. A code is always the key; duplicate ward names such as Chuo and Naka are intentionally retained.

All lexical romanizations come from the official master (`city_roma`, `ward_roma`, `county_roma`); **no names were romanized manually**. Display names mechanically remove suffixes; aliases retain official -shi/-ku/-cho/-machi/-mura/-son forms and space-separated variants, without macrons. Tokyo's aggregate label is derived from the official Tokyo prefecture name and the requested “23 wards” description. All 164 core-ward EN/JA display names are also in metro-names.json and ward feature properties.

| City area | Parent code | Current wards |
|---|---|---:|
| Tokyo | 13100 | 23 |
| Yokohama | 14100 | 18 |
| Kawasaki | 14130 | 7 |
| Sagamihara | 14150 | 3 |
| Chiba | 12100 | 6 |
| Saitama | 11100 | 10 |
| Osaka | 27100 | 24 |
| Sakai | 27140 | 7 |
| Kobe | 28100 | 9 |
| Kyoto | 26100 | 11 |
| Nagoya | 23100 | 16 |
| Fukuoka | 40130 | 7 |
| Kitakyushu | 40100 | 7 |
| Shizuoka | 22100 | 3 |
| Hamamatsu | 22130 | 3 |
| Sapporo | 01100 | 10 |

## Geometry construction and checks

1. Snap source floating-point noise to a common 0.000001-degree grid. Normalize the 2024 source's counterclockwise outer rings to clockwise for D3's spherical polygon convention; holes use the opposite winding.
2. Dissolve municipal source parts before simplification. Construct one national topology containing all municipalities, unassigned land, all prefectures, metro unions, metro parts by prefecture, prefecture remainders, parent cities and core wards. Aggregate by cancellation of shared arcs.
3. Simplify the common topology once (0.8% coarse interior-vertex quantile, 10% core-ward detail quantile). Shared borders receive the finer detail. Restore source vertices where distinct municipal boundaries would cross; also restore coastal rings whose winding would flip. Quantize the whole topology on one 1,000,000-step grid. Only zero-area quantization remnants are removed, consistently across all objects; no real island is selectively omitted from a layer.
4. Browser files are subsets of this topology, with arc references compacted only. Their transform and arc coordinates are byte-identical to the common master. The master `n03-2024-metros.topo.json` is a compact, reproducible public build cache; big raw archives remain ignored.
5. `node scripts/check-metros.mjs` passes: every census and lookup code resolves; metro leaf assignments are disjoint; national municipal boundaries have **zero proper segment crossings**; exact directed boundary chains and planar areas agree for every prefecture partition, metro union, and city/ward tiling. Exact coordinate-equivalent reversed arcs are canonicalized for this check because a sub-grid sliver's two source arcs can quantize to the same segment. Every object also passes a small-land spherical winding check. All 16 ward code sets match the official registry, and Hamamatsu has exactly three wards. Every browser subset is decoded and compared to its master geometry.

There are **26 metro/prefecture parts**, **46 prefecture remainders**, of which **21** are partially covered prefectures. Osaka has no remainder because all its municipalities are in Keihanshin. Unassigned land is outside the defined metro membership. A prefecture spanning more than one selected metro lists both in its remainder label. Every non-metro prefecture remains its own area.

Visual QA: rendered a nationwide metro overview and individual panels for all 16 ward sets using D3 and a local canvas. Shapes, winding and the three Hamamatsu subdivisions were inspected. The PNG stays in ignored metros-work; this is source-geometry QA, not a claim that Part B's app interactions have been tested.

## Files and first-load budget

| Resource | Uncompressed bytes |
|---|---:|
| `web/geo/metro-areas.topo.json` | 866,159 |
| `web/geo/prefectures-2024.topo.json` | 646,435 |
| `web/geo/municipalities-2024.topo.json` | 2,045,551 |
| `web/geo/tokyo-wards-2024.topo.json` | 35,523 |
| `web/geo/yokohama-wards-2024.topo.json` | 28,839 |
| `web/geo/kawasaki-wards-2024.topo.json` | 12,922 |
| `web/geo/sagamihara-wards-2024.topo.json` | 12,158 |
| `web/geo/chiba-wards-2024.topo.json` | 14,216 |
| `web/geo/saitama-wards-2024.topo.json` | 17,066 |
| `web/geo/osaka-wards-2024.topo.json` | 15,655 |
| `web/geo/sakai-wards-2024.topo.json` | 10,946 |
| `web/geo/kobe-wards-2024.topo.json` | 20,506 |
| `web/geo/kyoto-wards-2024.topo.json` | 25,302 |
| `web/geo/nagoya-wards-2024.topo.json` | 18,620 |
| `web/geo/fukuoka-wards-2024.topo.json` | 20,014 |
| `web/geo/kitakyushu-wards-2024.topo.json` | 20,965 |
| `web/geo/shizuoka-wards-2024.topo.json` | 26,489 |
| `web/geo/hamamatsu-wards-2024.topo.json` | 19,634 |
| `web/geo/sapporo-wards-2024.topo.json` | 20,133 |
| `web/data/metros.json` | 80,472 |
| `web/data/municipalities.json` | 428,814 |
| `web/geo/metro-names.json` | 17,940 |
| `web/geo/metro-manifest.json` | 3,216 |
| `scripts/web-cache/n03-2024-metros.topo.json` | 2,207,485 |
| `scripts/web-cache/metro-source-tables.json` | 662,705 |

All 16 lazy ward files together: **318,988 bytes**. The optional `metro-manifest.json` describes resource paths, object names and loading intent.

Current app first load remains **2,747,156 bytes**. A Part B envelope replacing the three old 2021 geography layers with metro-areas.topo.json, metro-names.json and metros.json is **2,756,713 bytes**, below the **3,000,000-byte** budget, with **243,287 bytes** headroom. Ward files and the national municipality topology are lazy. The national parsing lookup is build-time/on-demand; eagerly adding it would exceed this envelope. Do not eagerly fetch both the main topology and its redundant standalone prefecture file. Part B must remeasure once its JavaScript and actual fetch list are final.

### Part B integration contract

- Main topology: `metro-areas.topo.json`; objects `prefectures` (47), `metros` (6), `metroParts` (26), `remainders` (46), and `cities` (16). Metro view is the six metro features plus the remainder features. Region view dissolves the 47 prefectures using the existing eight region assignments.
- Wards: `<city>-wards-2024.topo.json`, object `areas`; feature ID/code is the five-digit ward code and properties include city_code, en, ja.
- Optional municipality geometry: `municipalities-2024.topo.json`, objects `areas`, `parents`, `unassigned`. It is intended for lazy inspection/resolution, not first-load rendering.
- Use these new 2024 layers together. Existing `prefectures.topo.json`, `tokyo-wards.topo.json`, `osaka-wards.topo.json`, `names.json`, app assets and geography.csv remain untouched for backward compatibility; they retain their older semantics until Part B switches over.
- The modified geometry is for visualization, not surveying. Attribute MLIT N03 2024, Statistics Bureau 2015 Population Census, and Digital Agency Address Base Registry in the eventual UI/source notice; identify simplification and aggregation as modifications.

## Reproduce

With the checked-in compact source tables and common topology:

~~~powershell
node scripts/build-metro-data.mjs
node scripts/check-metros.mjs
node scripts/report-metros.mjs
~~~

For a complete geometry rebuild, download the national ZIP with `node scripts/fetch-metro-sources.mjs URL national-2024.zip`, extract only N03-20240101.geojson into `scripts/web-cache/metros-work/national-2024.geojson`, then run:

~~~powershell
node --max-old-space-size=8192 scripts/build-metro-geometry.mjs
node scripts/check-metros.mjs
node scripts/report-metros.mjs
~~~

Source-table regeneration additionally uses the official PDF, the two census Excel files and the ABR ZIP, whose exact URLs/hashes are in the source manifest. Extract ABR to `metros-work/abr/mt_city_all.csv`. `extract-metro-pdf.mjs` uses PDF.js 5.4.449 with its cmaps/standard_fonts, @napi-rs/canvas 0.1.80 and the matching Windows x64 binary under `metros-work/pdfjs/package`; `prepare-metro-tables.mjs` uses SheetJS 0.20.3 at `metros-raw/xlsx.cjs`. These temporary parsing dependencies are ignored, not shipped to the web app. The small canonical `metro-source-tables.json` preserves the extracted official source data, so normal data rebuilds need none of those temporary packages. `report-metros.mjs` refreshes raw hashes when raw inputs exist; otherwise it preserves the checked-in source manifest. Optional `node scripts/preview-metros.mjs` regenerates local visual QA with the canvas package.

The Node runtime may be invoked by its absolute Codex runtime path when node is not on PATH. All checks are confined to public lookup/geometry inputs; the first-load calculation reads only file sizes for existing data files.

Part D adds the official **2020 Census population basic tabulation, table 1-1** as a location tie-breaker (metro membership remains 2015). Source: https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032142402&fileKind=0 (retrieved 2026-11-28). Download as `census2020-population.xlsx` with `fetch-metro-sources.mjs`, then run `node scripts/prepare-location-populations.mjs`. The compact public `census-2020-populations.json` retains 2020 current-boundary city/town/village/ward totals; region identifier 9 (old municipalities) is excluded. `build-metro-data.mjs` joins these by official code. The three new Hamamatsu wards have null historical populations rather than invented crosswalks. `municipalities.json` records the source and date, municipality kind, population, and prefecture metro coverage; the normal compact index includes canonical kinds/populations and ward codes.

## Part F: municipality rings

Reproduce offline: `node scripts/build-metro-rings.mjs`, then `node scripts/build-web-locations.mjs`. Run these after rebuilding Part A data/geometry or regenerating its manifest/report. Membership uses the same-metro shared-arc neighbors of the common N03 2024 topology, with simultaneous breadth-first steps; point contacts and water-separated coastlines cannot create an edge. Core counts are boundary leaves (wards), not parent cities.

| Metro | Core | Ring 1 | Ring 2 | Rest |
|---|---:|---:|---:|---:|
| Greater Tokyo | 67 | 47 | 57 | 83 |
| Keihanshin | 51 | 35 | 42 | 54 |
| Chūkyō (Nagoya) | 16 | 16 | 15 | 53 |
| Fukuoka–Kitakyushu | 14 | 20 | 21 | 21 |
| Shizuoka–Hamamatsu | 6 | 10 | 5 | 0 |
| Sapporo | 10 | 7 | 4 | 2 |

Lazy ring topology: **491,747 bytes**. Objects: rings (both rings), rest1 and rest2 (metro unions minus the enabled rings, including the core). All coordinates/quantization/arcs are copied from the common master; no clipping, resimplification or new coastline. Runtime unions add not-yet-split municipalities back to the selected remainder. In Prefecture view, shared-boundary subtraction clips only the split land from its prefecture. Shared-arc core-neighbour links live in the lazy topology. Each ring fill splits at the earlier of its own size threshold and its earliest bordering core ward threshold; tiny labels wait for their own size threshold. The manifest carries only two maximum Mercator spans for one-step-early loading, and ward preloads start ring loading concurrently. Saitama shares the Tokyo ward threshold so Warabi joins the continuous belt by k=25. Default SPLIT_RINGS=1; 0 and 2 need only the config change. No ring ghosts or drill buttons.

Current uncompressed first load: **2,851,898 bytes**, below 3,000,000 bytes (warning above 2,850,000). Lazy rings are excluded from that load. These are public geometry/lookup artifacts only; no posting inputs are read.

### Greater Tokyo

**Core (67):** 11101 Nishi; 11102 Kita; 11103 Omiya; 11104 Minuma; 11105 Chuo; 11106 Sakura; 11107 Urawa; 11108 Minami; 11109 Midori; 11110 Iwatsuki; 12101 Chuo; 12102 Hanamigawa; 12103 Inage; 12104 Wakaba; 12105 Midori; 12106 Mihama; 13101 Chiyoda; 13102 Chuo; 13103 Minato; 13104 Shinjuku; 13105 Bunkyo; 13106 Taito; 13107 Sumida; 13108 Koto; 13109 Shinagawa; 13110 Meguro; 13111 Ota; 13112 Setagaya; 13113 Shibuya; 13114 Nakano; 13115 Suginami; 13116 Toshima; 13117 Kita; 13118 Arakawa; 13119 Itabashi; 13120 Nerima; 13121 Adachi; 13122 Katsushika; 13123 Edogawa; 14101 Tsurumi; 14102 Kanagawa; 14103 Nishi; 14104 Naka; 14105 Minami; 14106 Hodogaya; 14107 Isogo; 14108 Kanazawa; 14109 Kohoku; 14110 Totsuka; 14111 Konan; 14112 Asahi; 14113 Midori; 14114 Seya; 14115 Sakae; 14116 Izumi; 14117 Aoba; 14118 Tsuzuki; 14131 Kawasaki; 14132 Saiwai; 14133 Nakahara; 14134 Takatsu; 14135 Tama; 14136 Miyamae; 14137 Asao; 14151 Midori; 14152 Chuo; 14153 Minami.

**Ring 1 (47):** 11201 Kawagoe; 11203 Kawaguchi; 11214 Kasukabe; 11219 Ageo; 11221 Soka; 11222 Koshigaya; 11223 Warabi; 11224 Toda; 11227 Asaka; 11228 Shiki; 11229 Wako; 11230 Niiza; 11234 Yashio; 11235 Fujimi; 11237 Misato; 11238 Hasuda; 11246 Shiraoka; 12203 Ichikawa; 12207 Matsudo; 12212 Sakura; 12216 Narashino; 12219 Ichihara; 12221 Yachiyo; 12227 Urayasu; 12228 Yotsukaido; 12230 Yachimata; 13201 Hachioji; 13203 Musashino; 13204 Mitaka; 13208 Chofu; 13209 Machida; 13219 Komae; 13224 Tama; 13225 Inagi; 13229 Nishitokyo; 14201 Yokosuka; 14204 Kamakura; 14205 Fujisawa; 14208 Zushi; 14212 Atsugi; 14213 Yamato; 14216 Zama; 14364 Yamakita; 14401 Aikawa; 14402 Kiyokawa; 19212 Uenohara; 19422 Doshi.

**Ring 2 (57):** 11208 Tokorozawa; 11215 Sayama; 11231 Okegawa; 11232 Kuki; 11239 Sakado; 11241 Tsurugashima; 11242 Hidaka; 11243 Yoshikawa; 11245 Fujimino; 11301 Ina; 11324 Miyoshi; 11346 Kawajima; 11442 Miyashiro; 11464 Sugito; 11465 Matsubushi; 12204 Funabashi; 12206 Kisarazu; 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12224 Kamagaya; 12225 Kimitsu; 12229 Sodegaura; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12237 Sammu; 12322 Shisui; 12403 Kujukuri; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13218 Fussa; 13221 Kiyose; 13222 Higashikurume; 13228 Akiruno; 14203 Hiratsuka; 14207 Chigasaki; 14210 Miura; 14211 Hadano; 14214 Isehara; 14215 Ebina; 14217 Minamiashigara; 14218 Ayase; 14301 Hayama; 14321 Samukawa; 14363 Matsuda; 14366 Kaisei; 19206 Otsuki.

**Rest (83):** 08203 Tsuchiura; 08204 Koga; 08208 Ryugasaki; 08211 Joso; 08217 Toride; 08219 Ushiku; 08220 Tsukuba; 08224 Moriya; 08230 Kasumigaura; 08235 Tsukubamirai; 08442 Miho; 08443 Ami; 08447 Kawachi; 08542 Goka; 08546 Sakai; 08564 Tone; 09208 Oyama; 09216 Shimotsuke; 09364 Nogi; 10207 Tatebayashi; 10521 Itakura; 10522 Meiwa; 11202 Kumagaya; 11206 Gyoda; 11209 Hanno; 11210 Kazo; 11211 Honjo; 11212 Higashimatsuyama; 11216 Hanyu; 11217 Konosu; 11218 Fukaya; 11225 Iruma; 11233 Kitamoto; 11240 Satte; 11326 Moroyama; 11327 Ogose; 11341 Namegawa; 11342 Ranzan; 11343 Ogawa; 11347 Yoshimi; 11348 Hatoyama; 11349 Tokigawa; 11361 Yokoze; 11369 Higashichichibu; 11381 Misato; 11385 Kamisato; 11408 Yorii; 12210 Mobara; 12211 Narita; 12213 Togane; 12218 Katsura; 12222 Abiko; 12226 Futtsu; 12235 Sosa; 12236 Katori; 12238 Isumi; 12239 Oamishirasato; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12443 Onjuku; 12463 Kyonan; 13202 Tachikawa; 13205 Ome; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13220 Higashiyamato; 13223 Musashimurayama; 13227 Hamura; 13303 Mizuho; 13305 Hinode; 14206 Odawara; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14383 Manazuru; 14384 Yugawara; 22205 Atami.

### Keihanshin

**Core (51):** 26101 Kita; 26102 Kamigyo; 26103 Sakyo; 26104 Nakagyo; 26105 Higashiyama; 26106 Shimogyo; 26107 Minami; 26108 Ukyo; 26109 Fushimi; 26110 Yamashina; 26111 Nishikyo; 27102 Miyakojima; 27103 Fukushima; 27104 Konohana; 27106 Nishi; 27107 Minato; 27108 Taisho; 27109 Tennoji; 27111 Naniwa; 27113 Nishiyodogawa; 27114 Higashiyodogawa; 27115 Higashinari; 27116 Ikuno; 27117 Asahi; 27118 Joto; 27119 Abeno; 27120 Sumiyoshi; 27121 Higashisumiyoshi; 27122 Nishinari; 27123 Yodogawa; 27124 Tsurumi; 27125 Suminoe; 27126 Hirano; 27127 Kita; 27128 Chuo; 27141 Sakai; 27142 Naka; 27143 Higashi; 27144 Nishi; 27145 Minami; 27146 Kita; 27147 Mihara; 28101 Higashinada; 28102 Nada; 28105 Hyogo; 28106 Nagata; 28107 Suma; 28108 Tarumi; 28109 Kita; 28110 Chuo; 28111 Nishi.

**Ring 1 (35):** 25201 Otsu; 25212 Takashima; 26204 Uji; 26206 Kameoka; 26208 Muko; 26209 Nagaokakyo; 26210 Yawata; 26213 Nantan; 26303 Oyamazaki; 26322 Kumiyama; 27203 Toyonaka; 27205 Suita; 27207 Takatsuki; 27209 Moriguchi; 27212 Yao; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27227 Higashiosaka; 27231 Osakasayama; 27301 Shimamoto; 28202 Amagasaki; 28203 Akashi; 28204 Nishinomiya; 28206 Ashiya; 28214 Takarazuka; 28215 Miki; 28219 Sanda; 28381 Inami.

**Ring 2 (42):** 25202 Hikone; 25204 Omihachiman; 25206 Kusatsu; 25207 Moriyama; 25208 Ritto; 25209 Koka; 25210 Yasu; 26207 Joyo; 26211 Kyotanabe; 26344 Ujitawara; 26407 Kyotamba; 27202 Kishiwada; 27204 Ikeda; 27206 Izumiotsu; 27210 Hirakata; 27211 Ibaraki; 27215 Neyagawa; 27220 Mino; 27221 Kashiwara; 27226 Fujiidera; 27229 Shijonawate; 27321 Toyono; 27322 Nose; 27341 Tadaoka; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka; 28207 Itami; 28210 Kakogawa; 28217 Kawanishi; 28218 Ono; 28221 Tambasasayama; 28228 Kato; 28301 Inagawa; 28382 Harima; 29207 Gojo; 29209 Ikoma; 29210 Kashiba; 29342 Heguri; 29343 Sango; 30203 Hashimoto; 30341 Katsuragi.

**Rest (54):** 24208 Nabari; 25211 Konan; 25213 Higashiomi; 25383 Hino; 25384 Ryuo; 26214 Kizugawa; 26343 Ide; 26364 Kasagi; 26365 Wazuka; 26366 Seika; 26367 Minamiyamashiro; 27208 Kaizuka; 27213 Izumisano; 27228 Sennan; 27230 Katano; 27232 Hannan; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 28201 Himeji; 28208 Aioi; 28216 Takasago; 28220 Kasai; 28226 Awaji; 28229 Tatsuno; 28443 Fukusaki; 28464 Taishi; 29201 Nara; 29202 Yamatotakada; 29203 Yamatokoriyama; 29204 Tenri; 29205 Kashihara; 29206 Sakurai; 29208 Gose; 29211 Katsuragi; 29212 Uda; 29344 Ikaruga; 29345 Ando; 29361 Kawanishi; 29362 Miyake; 29363 Tawaramoto; 29385 Soni; 29401 Takatori; 29402 Asuka; 29424 Kammaki; 29425 Oji; 29426 Koryo; 29427 Kawai; 29441 Yoshino; 29442 Oyodo; 29443 Shimoichi; 30201 Wakayama; 30209 Iwade; 30343 Kudoyama.

### Chūkyō (Nagoya)

**Core (16):** 23101 Chikusa; 23102 Higashi; 23103 Kita; 23104 Nishi; 23105 Nakamura; 23106 Naka; 23107 Showa; 23108 Mizuho; 23109 Atsuta; 23110 Nakagawa; 23111 Minato; 23112 Minami; 23113 Moriyama; 23114 Midori; 23115 Meito; 23116 Tempaku.

**Ring 1 (16):** 23204 Seto; 23206 Kasugai; 23222 Tokai; 23223 Obu; 23226 Owariasahi; 23229 Toyoake; 23230 Nisshin; 23233 Kiyosu; 23234 Kitanagoya; 23237 Ama; 23238 Nagakute; 23302 Togo; 23342 Toyoyama; 23424 Oharu; 23425 Kanie; 23427 Tobishima.

**Ring 2 (15):** 21204 Tajimi; 21212 Toki; 23203 Ichinomiya; 23208 Tsushima; 23210 Kariya; 23211 Toyota; 23215 Inuyama; 23219 Komaki; 23220 Inazawa; 23224 Chita; 23228 Iwakura; 23232 Aisai; 23235 Yatomi; 23236 Miyoshi; 23442 Higashiura.

**Rest (53):** 21201 Gifu; 21202 Ogaki; 21208 Mizunami; 21209 Hashima; 21210 Ena; 21211 Minokamo; 21213 Kakamigahara; 21214 Kani; 21216 Mizuho; 21218 Motosu; 21221 Kaizu; 21302 Ginan; 21303 Kasamatsu; 21341 Yoro; 21361 Tarui; 21362 Sekigahara; 21381 Godo; 21382 Wanochi; 21383 Ampachi; 21403 Ono; 21404 Ikeda; 21421 Kitagata; 21501 Sakahogi; 21503 Kawabe; 21505 Yaotsu; 21521 Mitake; 23202 Okazaki; 23205 Handa; 23207 Toyokawa; 23209 Hekinan; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23216 Tokoname; 23217 Konan; 23225 Chiryu; 23227 Takahama; 23361 Oguchi; 23362 Fuso; 23441 Agui; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 24202 Yokkaichi; 24205 Kuwana; 24207 Suzuka; 24214 Inabe; 24303 Kisosaki; 24324 Toin; 24341 Komono; 24343 Asahi; 24344 Kawagoe.

### Fukuoka–Kitakyushu

**Core (14):** 40101 Moji; 40103 Wakamatsu; 40105 Tobata; 40106 Kokurakita; 40107 Kokuraminami; 40108 Yahatahigashi; 40109 Yahatanishi; 40131 Higashi; 40132 Hakata; 40133 Chuo; 40134 Minami; 40135 Nishi; 40136 Jonan; 40137 Sawara.

**Ring 1 (20):** 40204 Nogata; 40213 Yukuhashi; 40215 Nakama; 40218 Kasuga; 40219 Onojo; 40230 Itoshima; 40231 Nakagawa; 40341 Umi; 40343 Shime; 40345 Shingu; 40348 Hisayama; 40349 Kasuya; 40381 Ashiya; 40382 Mizumaki; 40402 Kurate; 40601 Kawara; 40610 Fukuchi; 40621 Kanda; 40625 Miyako; 41327 Yoshinogari.

**Ring 2 (21):** 40205 Iizuka; 40206 Tagawa; 40217 Chikushino; 40220 Munakata; 40221 Dazaifu; 40223 Koga; 40226 Miyawaka; 40342 Sasaguri; 40344 Sue; 40383 Okagaki; 40384 Onga; 40401 Kotake; 40602 Soeda; 40604 Itoda; 40608 Oto; 40609 Aka; 40647 Chikujo; 41202 Karatsu; 41203 Tosu; 41345 Kamimine; 41346 Miyaki.

**Rest (21):** 35201 Shimonoseki; 40202 Omuta; 40203 Kurume; 40207 Yanagawa; 40211 Chikugo; 40212 Okawa; 40214 Buzen; 40216 Ogori; 40224 Fukutsu; 40227 Kama; 40228 Asakura; 40229 Miyama; 40421 Keisen; 40447 Chikuzen; 40503 Tachiarai; 40522 Oki; 40544 Hirokawa; 40605 Kawasaki; 40642 Yoshitomi; 40646 Koge; 41341 Kiyama.

### Shizuoka–Hamamatsu

**Core (6):** 22101 Aoi; 22102 Suruga; 22103 Shimizu; 22138 Chuo; 22139 Hamana; 22140 Tenryu.

**Ring 1 (10):** 19366 Nambu; 22207 Fujinomiya; 22209 Shimada; 22210 Fuji; 22211 Iwata; 22212 Yaizu; 22214 Fujieda; 22221 Kosai; 22461 Mori; 23562 Toei.

**Ring 2 (5):** 22213 Kakegawa; 22216 Fukuroi; 22224 Kikugawa; 22226 Makinohara; 22424 Yoshida.

**Rest (0):** .

### Sapporo

**Core (10):** 01101 Chuo; 01102 Kita; 01103 Higashi; 01104 Shiroishi; 01105 Toyohira; 01106 Minami; 01107 Nishi; 01108 Atsubetsu; 01109 Teine; 01110 Kiyota.

**Ring 1 (7):** 01203 Otaru; 01217 Ebetsu; 01224 Chitose; 01231 Eniwa; 01234 Kitahiroshima; 01235 Ishikari; 01303 Tobetsu.

**Ring 2 (4):** 01210 Iwamizawa; 01304 Shinshinotsu; 01423 Namporo; 01428 Naganuma.

**Rest (2):** 01215 Bibai; 01429 Kuriyama.

## Part I: hand-picked gap fills, City labels and quick jumps

Reproduce offline after the Part F build: `node scripts/build-metro-rings.mjs`, `node scripts/build-web-locations.mjs`, `node scripts/report-metro-fills.mjs`. No posting inputs are read by these builds/audits. SPLIT_RINGS remains **1**. Fills are enabled only for settings 1 and 2. Ordinary ring assignments and metro membership are unchanged.

### Verified fill list (48)

| Municipality (registry EN) | Code | 2020 population | Ring | Metro member |
|---|---|---:|---:|---|
| Hayama | 14301 | 31,665 | 2 | greater-tokyo |
| Miura | 14210 | 42,069 | 2 | greater-tokyo |
| Ebina | 14215 | 136,516 | 2 | greater-tokyo |
| Ayase | 14218 | 83,913 | 2 | greater-tokyo |
| Funabashi | 12204 | 642,907 | 2 | greater-tokyo |
| Kamagaya | 12224 | 109,932 | 2 | greater-tokyo |
| Narita | 12211 | 132,906 | null | greater-tokyo |
| Shisui | 12322 | 20,745 | 2 | greater-tokyo |
| Tomisato | 12233 | 49,735 | 2 | greater-tokyo |
| Ichinomiya | 23203 | 380,073 | 2 | chukyo |
| Inazawa | 23220 | 134,751 | 2 | chukyo |
| Tsushima | 23208 | 60,942 | 2 | chukyo |
| Aisai | 23232 | 60,829 | 2 | chukyo |
| Yatomi | 23235 | 43,025 | 2 | chukyo |
| Chita | 23224 | 84,364 | 2 | chukyo |
| Toyono | 27321 | 18,279 | 2 | keihanshin |
| Nose | 27322 | 9,079 | 2 | keihanshin |
| Mino | 27220 | 136,868 | 2 | keihanshin |
| Ibaraki | 27211 | 287,730 | 2 | keihanshin |
| Ikeda | 27204 | 104,993 | 2 | keihanshin |
| Hirakata | 27210 | 397,289 | 2 | keihanshin |
| Neyagawa | 27215 | 229,733 | 2 | keihanshin |
| Katano | 27230 | 75,033 | null | keihanshin |
| Shijonawate | 27229 | 55,177 | 2 | keihanshin |
| Fujiidera | 27226 | 63,688 | 2 | keihanshin |
| Kashiwara | 27221 | 68,775 | 2 | keihanshin |
| Taishi | 27381 | 13,009 | 2 | keihanshin |
| Kanan | 27382 | 15,697 | 2 | keihanshin |
| Chihayaakasaka | 27383 | 4,909 | 2 | keihanshin |
| Joyo | 26207 | 74,607 | 2 | keihanshin |
| Kyotanabe | 26211 | 73,753 | 2 | keihanshin |
| Ujitawara | 26344 | 8,911 | 2 | keihanshin |
| Ide | 26343 | 7,406 | null | keihanshin |
| Kizugawa | 26214 | 77,907 | null | keihanshin |
| Seika | 26366 | 36,198 | null | keihanshin |
| Wazuka | 26365 | 3,478 | null | keihanshin |
| Kasagi | 26364 | 1,144 | null | keihanshin |
| Minamiyamashiro | 26367 | 2,391 | null | keihanshin |
| Itami | 28207 | 198,138 | 2 | keihanshin |
| Kawanishi | 28217 | 152,321 | 2 | keihanshin |
| Inagawa | 28301 | 29,680 | 2 | keihanshin |
| Kawanehon | 22429 | 6,206 | null | no |
| Yoshida | 22424 | 28,919 | 2 | shizuoka-hamamatsu |
| Makinohara | 22226 | 43,502 | 2 | shizuoka-hamamatsu |
| Kikugawa | 22224 | 47,789 | 2 | shizuoka-hamamatsu |
| Omaezaki | 22223 | 31,103 | null | no |
| Kakegawa | 22213 | 114,954 | 2 | shizuoka-hamamatsu |
| Fukuroi | 22216 | 87,864 | 2 | shizuoka-hamamatsu |

### Part J: Osaka code and island verification

All nine requested codes match the local registry and [Osaka Prefecture’s official code table](https://www.pref.osaka.lg.jp/documents/8328/shikuchosoncode.pdf). Before-fill connectivity below restores only these nine to the unsplit Prefecture remainder at Sakai’s split zoom (about 3000%). Largest land polygons seed each component; prefecture boundaries stop connectivity.

| Requested group | Actual connected unsplit component before these fills | Same group? |
|---|---|---|
| 27210 Hirakata; 27215 Neyagawa; 27230 Katano; 27229 Shijonawate | 27210 Hirakata; 27215 Neyagawa; 27229 Shijonawate; 27230 Katano | yes |
| 27226 Fujiidera; 27221 Kashiwara | 27221 Kashiwara; 27226 Fujiidera | yes |
| 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | yes |

The southern trio borders the Sakai belt, whose core splits at 29.5829× here, later than Osaka’s 25×. To satisfy the explicit Osaka-split acceptance case, these nine fills additionally carry a declarative Osaka split deadline. Actual shared-arc core and municipality neighbour lists remain exact; earlier own-size and neighbour thresholds still win. Labels keep their own readability threshold. Only these nine are added; all remaining audit candidates are report only.

Name check: all requested codes resolve to the intended named municipality. The official registry spells **27220 Mino**, corresponding to the requested **Minoh (箕面市)**; the code and polygon are retained, without guessing a different area. Wazuka, Kasagi and Minamiyamashiro are confirmed Keihanshin members south of Uji and are included. Kakegawa is included to avoid the requested adjacent pocket. **22216 Fukuroi** was added in the follow-up: the previous pocket audit found its entire 67.20 km land border enclosed by split Iwata, Kakegawa and Mori. It now splits with that component; the other review candidates are unchanged. “Miura peninsula, 2 wards” refers to **Hayama town and Miura city**, not wards; the supplied municipality codes are used. Screenshot outlines were not supplied, so this verifies code/name identity, not an independent circled-boundary comparison.

Lazy topology: **491,747 bytes**, previously **486,078**, change **+5,669 bytes**. All leaf geometry uses the common master transform/arcs, including non-members Kawanehon and Omaezaki. Metro rest1/rest2 exclude member fills; outside-metro fills are clipped from their prefecture remainder. Each location retains exactly one count destination. Labels may wait until their own threshold while both fill and border split together. Direct shared-arc core/ring-1/fill links propagate the earliest size/core threshold through fill components. The same single lazy file preloads with core geometry or one step before the earliest enabled municipality size threshold.

Measured first load: **2,887,786 bytes** (hard limit 3,000,000; warning 2,850,000).

### Part J: remaining unsplit pockets, report only

Runtime projection: 1280×900, SPLIT_RINGS=1, at **each individual core split zoom**. Connected land polygons are audited independently. Shared-arc spherical border lengths exclude coastlines and point contacts. More than 50% of the land border must touch currently split land. Metro view audits metro and touched non-member prefecture remainders; Prefecture view audits touched prefecture remainders, with connectivity stopped at prefecture boundaries. Unsplit neighbours outside the remainder count against the ratio. No size cutoff or automatic extra fills. Repeated components at different core zooms are retained explicitly.

#### Metro view

| Metro / core | Split zoom | Remaining component (codes / names) | Remainder owner | Split / land border |
|---|---:|---|---|---:|
| Greater Tokyo / Tokyo | 25.0000 | 12210 Mobara | greater-tokyo | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Tokyo | 25.0000 | unassigned-12 unassigned | prefecture remainder 12 | 100.0% (1.24 / 1.24 km) |
| Greater Tokyo / Tokyo | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Tokyo | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Tokyo | 25.0000 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | greater-tokyo | 55.6% (74.01 / 133.04 km) |
| Greater Tokyo / Yokohama | 18.5965 | 12210 Mobara | greater-tokyo | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Yokohama | 18.5965 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Yokohama | 18.5965 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Yokohama | 18.5965 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | greater-tokyo | 55.6% (74.01 / 133.04 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 12210 Mobara | greater-tokyo | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Kawasaki | 16.5462 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Kawasaki | 16.5462 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | greater-tokyo | 63.4% (102.05 / 161.09 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 12210 Mobara | greater-tokyo | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 13225 Inagi | greater-tokyo | 100.0% (0.23 / 0.23 km) |
| Greater Tokyo / Sagamihara | 16.3000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Sagamihara | 16.3000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | greater-tokyo | 63.4% (102.05 / 161.09 km) |
| Greater Tokyo / Chiba | 22.5476 | 12210 Mobara | greater-tokyo | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Chiba | 22.5476 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Chiba | 22.5476 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Chiba | 22.5476 | 12203 Ichikawa | greater-tokyo | 66.4% (0.95 / 1.42 km) |
| Greater Tokyo / Chiba | 22.5476 | unassigned-12 unassigned | prefecture remainder 12 | 61.5% (0.76 / 1.24 km) |
| Greater Tokyo / Chiba | 22.5476 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | greater-tokyo | 55.6% (74.01 / 133.04 km) |
| Greater Tokyo / Saitama | 25.0000 | 12210 Mobara | greater-tokyo | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Saitama | 25.0000 | unassigned-12 unassigned | prefecture remainder 12 | 100.0% (1.24 / 1.24 km) |
| Greater Tokyo / Saitama | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Saitama | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Saitama | 25.0000 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | greater-tokyo | 55.6% (74.01 / 133.04 km) |
| Keihanshin / Osaka | 25.0000 | 27222 Habikino | keihanshin | 100.0% (1.29 / 1.29 km) |
| Keihanshin / Osaka | 25.0000 | 27225 Takaishi | keihanshin | 100.0% (1.91 / 1.91 km) |
| Keihanshin / Osaka | 25.0000 | 28382 Harima | keihanshin | 100.0% (0.79 / 0.79 km) |
| Keihanshin / Osaka | 25.0000 | 28382 Harima | keihanshin | 100.0% (0.28 / 0.28 km) |
| Keihanshin / Sakai | 29.5829 | 27206 Izumiotsu | keihanshin | 100.0% (1.01 / 1.01 km) |
| Keihanshin / Sakai | 29.5829 | 28382 Harima | keihanshin | 100.0% (0.79 / 0.79 km) |
| Keihanshin / Sakai | 29.5829 | 28382 Harima | keihanshin | 100.0% (0.28 / 0.28 km) |
| Keihanshin / Kobe | 16.2229 | 27222 Habikino | keihanshin | 100.0% (1.29 / 1.29 km) |
| Keihanshin / Kobe | 16.2229 | 27224 Settsu | keihanshin | 100.0% (0.40 / 0.40 km) |
| Keihanshin / Kobe | 16.2229 | 27225 Takaishi | keihanshin | 100.0% (1.91 / 1.91 km) |
| Keihanshin / Kobe | 16.2229 | 28382 Harima | keihanshin | 100.0% (0.79 / 0.79 km) |
| Keihanshin / Kobe | 16.2229 | 28382 Harima | keihanshin | 100.0% (0.28 / 0.28 km) |
| Keihanshin / Kyoto | 11.7241 | 27222 Habikino | keihanshin | 100.0% (1.29 / 1.29 km) |
| Keihanshin / Kyoto | 11.7241 | 27224 Settsu | keihanshin | 100.0% (0.40 / 0.40 km) |
| Keihanshin / Kyoto | 11.7241 | 27225 Takaishi | keihanshin | 100.0% (1.91 / 1.91 km) |
| Chūkyō (Nagoya) / Nagoya | 23.1025 | none | — | — |
| Fukuoka–Kitakyushu / Fukuoka | 11.8566 | 40621 Kanda | fukuoka-kitakyushu | 100.0% (0.91 / 0.91 km) |
| Fukuoka–Kitakyushu / Kitakyushu | 17.4845 | 40202 Omuta; 40203 Kurume; 40205 Iizuka; 40206 Tagawa; 40207 Yanagawa; 40211 Chikugo; 40212 Okawa; 40216 Ogori; 40217 Chikushino; 40220 Munakata; 40221 Dazaifu; 40223 Koga; 40224 Fukutsu; 40226 Miyawaka; 40227 Kama; 40228 Asakura; 40229 Miyama; 40342 Sasaguri; 40344 Sue; 40383 Okagaki; 40384 Onga; 40401 Kotake; 40421 Keisen; 40447 Chikuzen; 40503 Tachiarai; 40522 Oki; 40544 Hirokawa; 40602 Soeda; 40604 Itoda; 40605 Kawasaki; 40608 Oto; 40609 Aka; 41203 Tosu; 41341 Kiyama; 41345 Kamimine; 41346 Miyaki | fukuoka-kitakyushu | 52.0% (192.09 / 369.37 km) |
| Shizuoka–Hamamatsu / Shizuoka | 8.0000 | none | — | — |
| Shizuoka–Hamamatsu / Hamamatsu | 8.0000 | none | — | — |
| Sapporo / Sapporo | 11.4491 | 01202 Hakodate; 01204 Asahikawa; 01205 Muroran; 01206 Kushiro; 01207 Obihiro; 01208 Kitami; 01209 Yubari; 01211 Abashiri; 01212 Rumoi; 01213 Tomakomai; 01214 Wakkanai; 01216 Ashibetsu; 01218 Akabira; 01219 Mombetsu; 01220 Shibetsu; 01221 Nayoro; 01222 Mikasa; 01223 Nemuro; 01225 Takikawa; 01226 Sunagawa; 01227 Utashinai; 01228 Fukagawa; 01229 Furano; 01230 Noboribetsu; 01233 Date; 01236 Hokuto; 01331 Matsumae; 01332 Fukushima; 01333 Shiriuchi; 01334 Kikonai; 01337 Nanae; 01343 Shikabe; 01345 Mori; 01346 Yakumo; 01347 Oshamambe; 01361 Esashi; 01362 Kaminokuni; 01363 Assabu; 01364 Otobe; 01370 Imakane; 01371 Setana; 01391 Shimamaki; 01392 Suttsu; 01393 Kuromatsunai; 01394 Rankoshi; 01395 Niseko; 01396 Makkari; 01397 Rusutsu; 01398 Kimobetsu; 01399 Kyogoku; 01400 Kutchan; 01401 Kyowa; 01402 Iwanai; 01403 Tomari; 01404 Kamoenai; 01405 Shakotan; 01406 Furubira; 01407 Niki; 01408 Yoichi; 01409 Akaigawa; 01424 Naie; 01425 Kamisunagawa; 01427 Yuni; 01430 Tsukigata; 01431 Urausu; 01432 Shintotsukawa; 01433 Moseushi; 01434 Chippubetsu; 01436 Uryu; 01437 Hokuryu; 01438 Numata; 01452 Takasu; 01453 Higashikagura; 01454 Toma; 01455 Pippu; 01456 Aibetsu; 01457 Kamikawa; 01458 Higashikawa; 01459 Biei; 01460 Kamifurano; 01461 Nakafurano; 01462 Minamifurano; 01463 Shimukappu; 01464 Wassamu; 01465 Kembuchi; 01468 Shimokawa; 01469 Bifuka; 01470 Otoineppu; 01471 Nakagawa; 01472 Horokanai; 01481 Mashike; 01482 Obira; 01483 Tomamae; 01484 Haboro; 01485 Shosambetsu; 01486 Embetsu; 01487 Teshio; 01511 Sarufutsu; 01512 Hamatombetsu; 01513 Nakatombetsu; 01514 Esashi; 01516 Toyotomi; 01520 Horonobe; 01543 Bihoro; 01544 Tsubetsu; 01545 Shari; 01546 Kiyosato; 01547 Koshimizu; 01549 Kunneppu; 01550 Oketo; 01552 Saroma; 01555 Engaru; 01559 Yubetsu; 01560 Takinoe; 01561 Okoppe; 01562 Nishiokoppe; 01563 Omu; 01564 Ozora; 01571 Toyora; 01575 Sobetsu; 01578 Shiraoi; 01581 Atsuma; 01584 Toyako; 01585 Abira; 01586 Mukawa; 01601 Hidaka; 01602 Biratori; 01604 Niikappu; 01607 Urakawa; 01608 Samani; 01609 Erimo; 01610 Shinhidaka; 01631 Otofuke; 01632 Shihoro; 01633 Kamishihoro; 01634 Shikaoi; 01635 Shintoku; 01636 Shimizu; 01637 Memuro; 01638 Nakasatsunai; 01639 Sarabetsu; 01641 Taiki; 01642 Hiro; 01643 Makubetsu; 01644 Ikeda; 01645 Toyokoro; 01646 Hombetsu; 01647 Ashoro; 01648 Rikubetsu; 01649 Urahoro; 01661 Kushiro; 01662 Akkeshi; 01663 Hamanaka; 01664 Shibecha; 01665 Teshikaga; 01667 Tsurui; 01668 Shiranuka; 01691 Betsukai; 01692 Nakashibetsu; 01693 Shibetsu; 01694 Rausu | prefecture remainder 01 | 56.2% (272.69 / 485.15 km) |

**47 component observations** across the core zooms in this view.

#### Prefecture view

| Metro / core | Split zoom | Remaining component (codes / names) | Remainder owner | Split / land border |
|---|---:|---|---|---:|
| Greater Tokyo / Tokyo | 25.0000 | 12210 Mobara | prefecture remainder 12 | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Tokyo | 25.0000 | unassigned-12 unassigned | prefecture remainder 12 | 100.0% (1.24 / 1.24 km) |
| Greater Tokyo / Tokyo | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Tokyo | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Tokyo | 25.0000 | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | prefecture remainder 12 | 76.6% (205.88 / 268.72 km) |
| Greater Tokyo / Tokyo | 25.0000 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | prefecture remainder 14 | 69.7% (74.01 / 106.14 km) |
| Greater Tokyo / Tokyo | 25.0000 | 11243 Yoshikawa; 11465 Matsubushi | prefecture remainder 11 | 65.1% (24.52 / 37.66 km) |
| Greater Tokyo / Tokyo | 25.0000 | 13202 Tachikawa; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | prefecture remainder 13 | 52.5% (96.26 / 183.32 km) |
| Greater Tokyo / Tokyo | 25.0000 | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato-; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | prefecture remainder 19 | 51.4% (175.57 / 341.77 km) |
| Greater Tokyo / Tokyo | 25.0000 | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | prefecture remainder 12 | 50.7% (86.12 / 169.76 km) |
| Greater Tokyo / Yokohama | 18.5965 | 12210 Mobara | prefecture remainder 12 | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Yokohama | 18.5965 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Yokohama | 18.5965 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Yokohama | 18.5965 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | prefecture remainder 14 | 69.7% (74.01 / 106.14 km) |
| Greater Tokyo / Yokohama | 18.5965 | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | prefecture remainder 12 | 53.2% (199.37 / 374.84 km) |
| Greater Tokyo / Yokohama | 18.5965 | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato-; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | prefecture remainder 19 | 51.4% (175.57 / 341.77 km) |
| Greater Tokyo / Yokohama | 18.5965 | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | prefecture remainder 13 | 50.3% (102.20 / 203.24 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 12210 Mobara | prefecture remainder 12 | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Kawasaki | 16.5462 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Kawasaki | 16.5462 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | prefecture remainder 14 | 76.1% (102.05 / 134.19 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | prefecture remainder 12 | 53.2% (199.37 / 374.84 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato-; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | prefecture remainder 19 | 51.4% (175.57 / 341.77 km) |
| Greater Tokyo / Kawasaki | 16.5462 | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | prefecture remainder 13 | 50.3% (102.20 / 203.24 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 12210 Mobara | prefecture remainder 12 | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 13225 Inagi | prefecture remainder 13 | 100.0% (0.23 / 0.23 km) |
| Greater Tokyo / Sagamihara | 16.3000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Sagamihara | 16.3000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | prefecture remainder 14 | 76.1% (102.05 / 134.19 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | prefecture remainder 12 | 53.2% (199.37 / 374.84 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13208 Chofu; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13219 Komae; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13224 Tama; 13225 Inagi; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | prefecture remainder 13 | 53.0% (113.86 / 214.90 km) |
| Greater Tokyo / Sagamihara | 16.3000 | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato-; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | prefecture remainder 19 | 51.4% (175.57 / 341.77 km) |
| Greater Tokyo / Chiba | 22.5476 | 12203 Ichikawa; unassigned-12 unassigned | prefecture remainder 12 | 100.0% (1.71 / 1.71 km) |
| Greater Tokyo / Chiba | 22.5476 | 12210 Mobara | prefecture remainder 12 | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Chiba | 22.5476 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Chiba | 22.5476 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Chiba | 22.5476 | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | prefecture remainder 12 | 76.6% (205.88 / 268.72 km) |
| Greater Tokyo / Chiba | 22.5476 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | prefecture remainder 14 | 69.7% (74.01 / 106.14 km) |
| Greater Tokyo / Chiba | 22.5476 | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato-; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | prefecture remainder 19 | 51.4% (175.57 / 341.77 km) |
| Greater Tokyo / Chiba | 22.5476 | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | prefecture remainder 13 | 50.3% (102.20 / 203.24 km) |
| Greater Tokyo / Saitama | 25.0000 | 12210 Mobara | prefecture remainder 12 | 100.0% (0.44 / 0.44 km) |
| Greater Tokyo / Saitama | 25.0000 | unassigned-12 unassigned | prefecture remainder 12 | 100.0% (1.24 / 1.24 km) |
| Greater Tokyo / Saitama | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (4.11 / 4.11 km) |
| Greater Tokyo / Saitama | 25.0000 | unassigned-13 unassigned | prefecture remainder 13 | 100.0% (3.78 / 3.78 km) |
| Greater Tokyo / Saitama | 25.0000 | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | prefecture remainder 12 | 76.6% (205.88 / 268.72 km) |
| Greater Tokyo / Saitama | 25.0000 | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | prefecture remainder 14 | 69.7% (74.01 / 106.14 km) |
| Greater Tokyo / Saitama | 25.0000 | 11243 Yoshikawa; 11465 Matsubushi | prefecture remainder 11 | 65.1% (24.52 / 37.66 km) |
| Greater Tokyo / Saitama | 25.0000 | 13202 Tachikawa; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | prefecture remainder 13 | 52.5% (96.26 / 183.32 km) |
| Greater Tokyo / Saitama | 25.0000 | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato-; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | prefecture remainder 19 | 51.4% (175.57 / 341.77 km) |
| Greater Tokyo / Saitama | 25.0000 | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | prefecture remainder 12 | 50.7% (86.12 / 169.76 km) |
| Keihanshin / Osaka | 25.0000 | 27222 Habikino | prefecture remainder 27 | 100.0% (1.29 / 1.29 km) |
| Keihanshin / Osaka | 25.0000 | 27225 Takaishi | prefecture remainder 27 | 100.0% (1.91 / 1.91 km) |
| Keihanshin / Osaka | 25.0000 | 28382 Harima | prefecture remainder 28 | 100.0% (0.79 / 0.79 km) |
| Keihanshin / Osaka | 25.0000 | 28382 Harima | prefecture remainder 28 | 100.0% (0.28 / 0.28 km) |
| Keihanshin / Osaka | 25.0000 | 27202 Kishiwada; 27206 Izumiotsu; 27208 Kaizuka; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27219 Izumi; 27222 Habikino; 27225 Takaishi; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki | prefecture remainder 27 | 54.8% (95.26 / 173.68 km) |
| Keihanshin / Sakai | 29.5829 | 27206 Izumiotsu | prefecture remainder 27 | 100.0% (1.01 / 1.01 km) |
| Keihanshin / Sakai | 29.5829 | 28382 Harima | prefecture remainder 28 | 100.0% (0.79 / 0.79 km) |
| Keihanshin / Sakai | 29.5829 | 28382 Harima | prefecture remainder 28 | 100.0% (0.28 / 0.28 km) |
| Keihanshin / Kobe | 16.2229 | 27222 Habikino | prefecture remainder 27 | 100.0% (1.29 / 1.29 km) |
| Keihanshin / Kobe | 16.2229 | 27224 Settsu | prefecture remainder 27 | 100.0% (0.40 / 0.40 km) |
| Keihanshin / Kobe | 16.2229 | 27225 Takaishi | prefecture remainder 27 | 100.0% (1.91 / 1.91 km) |
| Keihanshin / Kobe | 16.2229 | 28382 Harima | prefecture remainder 28 | 100.0% (0.79 / 0.79 km) |
| Keihanshin / Kobe | 16.2229 | 28382 Harima | prefecture remainder 28 | 100.0% (0.28 / 0.28 km) |
| Keihanshin / Kobe | 16.2229 | 28202 Amagasaki | prefecture remainder 28 | 84.5% (28.29 / 33.48 km) |
| Keihanshin / Kobe | 16.2229 | 27202 Kishiwada; 27203 Toyonaka; 27205 Suita; 27206 Izumiotsu; 27208 Kaizuka; 27209 Moriguchi; 27212 Yao; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27221 Kashiwara; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27226 Fujiidera; 27227 Higashiosaka; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | prefecture remainder 27 | 57.5% (171.57 / 298.13 km) |
| Keihanshin / Kyoto | 11.7241 | 27222 Habikino | prefecture remainder 27 | 100.0% (1.29 / 1.29 km) |
| Keihanshin / Kyoto | 11.7241 | 27224 Settsu | prefecture remainder 27 | 100.0% (0.40 / 0.40 km) |
| Keihanshin / Kyoto | 11.7241 | 27225 Takaishi | prefecture remainder 27 | 100.0% (1.91 / 1.91 km) |
| Keihanshin / Kyoto | 11.7241 | 27202 Kishiwada; 27203 Toyonaka; 27205 Suita; 27206 Izumiotsu; 27208 Kaizuka; 27209 Moriguchi; 27212 Yao; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27221 Kashiwara; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27226 Fujiidera; 27227 Higashiosaka; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | prefecture remainder 27 | 57.5% (171.57 / 298.13 km) |
| Chūkyō (Nagoya) / Nagoya | 23.1025 | 23201 Toyohashi; 23202 Okazaki; 23205 Handa; 23207 Toyokawa; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23216 Tokoname; 23221 Shinshiro; 23225 Chiryu; 23227 Takahama; 23231 Tahara; 23236 Miyoshi; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | prefecture remainder 23 | 67.0% (185.86 / 277.57 km) |
| Chūkyō (Nagoya) / Nagoya | 23.1025 | 23215 Inuyama; 23217 Konan; 23219 Komaki; 23228 Iwakura; 23361 Oguchi; 23362 Fuso | prefecture remainder 23 | 58.4% (45.67 / 78.24 km) |
| Fukuoka–Kitakyushu / Fukuoka | 11.8566 | 40621 Kanda | prefecture remainder 40 | 100.0% (0.91 / 0.91 km) |
| Fukuoka–Kitakyushu / Kitakyushu | 17.4845 | none | — | — |
| Shizuoka–Hamamatsu / Shizuoka | 8.0000 | none | — | — |
| Shizuoka–Hamamatsu / Hamamatsu | 8.0000 | none | — | — |
| Sapporo / Sapporo | 11.4491 | 01202 Hakodate; 01204 Asahikawa; 01205 Muroran; 01206 Kushiro; 01207 Obihiro; 01208 Kitami; 01209 Yubari; 01210 Iwamizawa; 01211 Abashiri; 01212 Rumoi; 01213 Tomakomai; 01214 Wakkanai; 01215 Bibai; 01216 Ashibetsu; 01218 Akabira; 01219 Mombetsu; 01220 Shibetsu; 01221 Nayoro; 01222 Mikasa; 01223 Nemuro; 01225 Takikawa; 01226 Sunagawa; 01227 Utashinai; 01228 Fukagawa; 01229 Furano; 01230 Noboribetsu; 01233 Date; 01236 Hokuto; 01304 Shinshinotsu; 01331 Matsumae; 01332 Fukushima; 01333 Shiriuchi; 01334 Kikonai; 01337 Nanae; 01343 Shikabe; 01345 Mori; 01346 Yakumo; 01347 Oshamambe; 01361 Esashi; 01362 Kaminokuni; 01363 Assabu; 01364 Otobe; 01370 Imakane; 01371 Setana; 01391 Shimamaki; 01392 Suttsu; 01393 Kuromatsunai; 01394 Rankoshi; 01395 Niseko; 01396 Makkari; 01397 Rusutsu; 01398 Kimobetsu; 01399 Kyogoku; 01400 Kutchan; 01401 Kyowa; 01402 Iwanai; 01403 Tomari; 01404 Kamoenai; 01405 Shakotan; 01406 Furubira; 01407 Niki; 01408 Yoichi; 01409 Akaigawa; 01423 Namporo; 01424 Naie; 01425 Kamisunagawa; 01427 Yuni; 01428 Naganuma; 01429 Kuriyama; 01430 Tsukigata; 01431 Urausu; 01432 Shintotsukawa; 01433 Moseushi; 01434 Chippubetsu; 01436 Uryu; 01437 Hokuryu; 01438 Numata; 01452 Takasu; 01453 Higashikagura; 01454 Toma; 01455 Pippu; 01456 Aibetsu; 01457 Kamikawa; 01458 Higashikawa; 01459 Biei; 01460 Kamifurano; 01461 Nakafurano; 01462 Minamifurano; 01463 Shimukappu; 01464 Wassamu; 01465 Kembuchi; 01468 Shimokawa; 01469 Bifuka; 01470 Otoineppu; 01471 Nakagawa; 01472 Horokanai; 01481 Mashike; 01482 Obira; 01483 Tomamae; 01484 Haboro; 01485 Shosambetsu; 01486 Embetsu; 01487 Teshio; 01511 Sarufutsu; 01512 Hamatombetsu; 01513 Nakatombetsu; 01514 Esashi; 01516 Toyotomi; 01520 Horonobe; 01543 Bihoro; 01544 Tsubetsu; 01545 Shari; 01546 Kiyosato; 01547 Koshimizu; 01549 Kunneppu; 01550 Oketo; 01552 Saroma; 01555 Engaru; 01559 Yubetsu; 01560 Takinoe; 01561 Okoppe; 01562 Nishiokoppe; 01563 Omu; 01564 Ozora; 01571 Toyora; 01575 Sobetsu; 01578 Shiraoi; 01581 Atsuma; 01584 Toyako; 01585 Abira; 01586 Mukawa; 01601 Hidaka; 01602 Biratori; 01604 Niikappu; 01607 Urakawa; 01608 Samani; 01609 Erimo; 01610 Shinhidaka; 01631 Otofuke; 01632 Shihoro; 01633 Kamishihoro; 01634 Shikaoi; 01635 Shintoku; 01636 Shimizu; 01637 Memuro; 01638 Nakasatsunai; 01639 Sarabetsu; 01641 Taiki; 01642 Hiro; 01643 Makubetsu; 01644 Ikeda; 01645 Toyokoro; 01646 Hombetsu; 01647 Ashoro; 01648 Rikubetsu; 01649 Urahoro; 01661 Kushiro; 01662 Akkeshi; 01663 Hamanaka; 01664 Shibecha; 01665 Teshikaga; 01667 Tsurui; 01668 Shiranuka; 01691 Betsukai; 01692 Nakashibetsu; 01693 Shibetsu; 01694 Rausu | prefecture remainder 01 | 100.0% (352.25 / 352.25 km) |

**73 component observations** across the core zooms in this view.

### Population-derived quick-jump order

Population sums use 2020 municipality parents once, excluding ward duplicates; all eight regions contribute to region totals, not just the prefectures with ward cores. Metro totals sum their current member parents. Null populations contribute zero.

- **prefecture:** Tokyo (14,047,594); Kanagawa (9,237,337); Saitama (7,344,765); Chiba (6,284,480); Osaka (8,837,685); Hyogo (5,465,002); Kyoto (2,578,087); Aichi (7,542,415); Shizuoka (3,633,202); Fukuoka (5,135,214); Hokkaido (5,224,614).
- **region:** Kanto (43,653,441); Kinki (22,311,695); Chubu (21,147,819); Kyushu-Okinawa (14,246,438); Tohoku (8,611,195); Chugoku (7,254,726); Hokkaido (5,224,614); Shikoku (3,696,171).
- **metro_area:** Greater Tokyo (38,082,354); Keihanshin (19,206,089); Chūkyō (Nagoya) (9,398,058); Fukuoka–Kitakyushu (5,559,716); Shizuoka–Hamamatsu (2,806,650); Sapporo (2,636,630).

The prefecture order matches the requested order. EN City labels are derived by equality with any prefecture EN name: Tokyo, Chiba, Saitama, Osaka, Kyoto, Shizuoka and Fukuoka. Japanese uses 東京23区 or the official 市 name. Ghost names are unchanged. City collision/land-containment boxes include all name/City/count lines, and zero counts remove only the count. Fixed buttons include 0 and use filtered parent totals across split states. The three-column grid uses up to four rows; mobile caps the card at 45% of map height with scrolling content and grid. Occlusions continue to read the real card rectangle.

Validation uses the browserless DOM/runtime and shared-arc geometry harness, including 1280×860, 1440×900, 1024×768 and 390×844 with taller 44px button rows and both header states. Button counts have a non-shrinking span so long names cannot truncate the number. Native browser painting/touch were not inspected: the browser access host was unavailable and the computer-use tool declined access to Chrome. No network download, posting-data change, commit or deployment. Final test totals are recorded in web/BUILD-LOG.md.

At widths up to 1100px, the grid scrolls within one 44px button row to keep the original northern land anchors unobscured; wider maps show the complete grid. The mobile card additionally retains its 45% map-height cap. This keeps the Part D rule that an anchor hidden by a UI obstacle cannot migrate out from behind it.

Follow-up label ownership: decorative city outlines used to enable counted City labels before the city was subtracted from its parent. City labels now require the actual loaded ward partition, using the same visibleCities state as parent geometry and counts. Before that split the parent owns all city postings. After the split, named-ward postings belong only to ward labels; city postings without a named ward have their own exclusive city count, also excluded from the parent. Full city totals remain in perimeter hover/details. Prefecture-only locations retain their parent ownership. Regression sweeps centre all 16 cores from fit through 40× in Prefecture and Metro views, including both sides of the exact split thresholds, and independently match displayed counts to disjoint synthetic posting sets. A separate Osaka fixture puts all 31 prefecture postings inside the city. Some cities have already handed over to their ghost at the ward split and therefore need no small City label.

### Part J: place titles and border rendering

Insights and hover use one bilingual formatter. It reads registry kinds and full_ja retained in the compact index, distinguishes Tokyo special wards from designated-city wards, and keeps the map-label formatter unchanged. The smaller subtitle names the prefecture or parent region; metro subtitles list every member prefecture by summed 2020 member population. Greater Tokyo uses 首都圏 in insights; existing short map labels retain the Part A name. The panel accessible name points only to line 1.

Prefecture boundaries use a single solid 1.2px non-scaling mesh in Prefecture view. Part H metro prefecture context remains solid at its existing theme-aware faint style, above split fills and below the shared municipal border layer. Split-city outlines use non-scaling 4 3 dashes, retaining their colour and weights. All visible ward/municipality divisions use one non-scaling dotted 1 2.5 mesh with round caps, 0.8px weight and 0.65 opacity. Feature fill paths carry no municipal stroke. Prefecture and city perimeter arcs are excluded from the municipal mesh. Four coincident source subsegments have different arc identities; exact decoded coordinate-pair exclusion also removes these, without changing geometry or applying a tolerance. Meshes rebuild on partition changes; ordinary pan/zoom steps reuse their paths. Both light and dark use the existing theme colours. The Osaka 3000% harness benchmark and final test totals are recorded in web/BUILD-LOG.md; it measures runtime/DOM work, not native SVG paint.

## Part K: selectable cities, whole areas, islands, subprefectures and lakes

Reproduce offline: build-metro-rings.mjs, build-k-geography.mjs, build-web-locations.mjs, build-web-lakes.mjs, report-metro-fills.mjs, report-part-k.mjs (all with Node, from the repository root). The single W09 source ZIP and extracted originals remain ignored in scripts/web-cache. No posting inputs are used by these builds or reports.

All 16 city cores become exclusive areas at the first positive opacity of their existing outline (screen span >65px), independently of lazy ward loading. This preserves the existing projection-sensitive outline window. Parent remainders exclude every city posting at that stage. Wards take over at the existing core threshold. Ring/fill thresholds still reference that ward threshold. The existing city-preset ghost handover windows are unchanged. After wards split, the small city label is omitted; the city perimeter count target and designated-ward parent-city title link open inclusive city insights. Named-ward postings belong to wards; city-only postings belong to a panel-only "Ward not stated" bucket and appear as muted notes in each ward panel. Municipality and ward identity, ownership and links use official codes. Designated-city ward titles stack place / linked parent city / linked prefecture; Tokyo special wards omit the parent-city line. Inclusive whole-area panels carry an explicit selection flag and keep all sections and their outline through camera-driven split changes. Camera fitting uses the existing visible-box/fitData and pan constraint, with a cancellable timeout-based animated scale and pan; requestAnimationFrame is unnecessary. Lazy geometry redraws wait for gesture/camera motion to settle; the panel-fit fallback reserves panel widths when browser rectangles are unavailable.

Tokyo islands are nine eager shared-arc leaves, excluded from Tokyo mainland fill counts in both non-region views. Zero islands are grey, interactive, and unlabelled. The small unsplit Tokyo label and prefecture quick jump report the inclusive prefecture total; the fill and tooltip report mainland ownership. Region routing remains pure.

### Hokkaido membership from N03_002

| Subprefecture | JA | Municipality parents | Boundary leaves |
|---|---|---:|---:|
| Ishikari | 石狩振興局 | 8 | 17 |
| Sorachi | 空知振興局 | 24 | 24 |
| Shiribeshi | 後志振興局 | 20 | 20 |
| Iburi | 胆振振興局 | 11 | 11 |
| Hidaka | 日高振興局 | 7 | 7 |
| Oshima | 渡島振興局 | 11 | 11 |
| Hiyama | 檜山振興局 | 7 | 7 |
| Kamikawa | 上川振興局 | 23 | 23 |
| Rumoi | 留萌振興局 | 8 | 8 |
| Soya | 宗谷振興局 | 10 | 10 |
| Okhotsk | オホーツク振興局 | 18 | 18 |
| Tokachi | 十勝振興局 | 19 | 19 |
| Kushiro | 釧路振興局 | 8 | 8 |
| Nemuro | 根室振興局 | 5 | 5 |

The 14 subprefectures contain 179 municipality parents; Sapporo contributes ten ward leaves rather than one parent. The six Northern Territories villages (01695–01700) are separate island areas, excluded from Nemuro geometry/counts and Hokkaido fill colour, grey and unlabelled at zero. Whole-prefecture Hokkaido totals still include them. Fourteen subprefecture polygons plus these six island polygons cancel the same shared arcs and tile Hokkaido exactly. The lazy topology is 100,584 bytes. It preloads from 1.15× and splits when the existing HOKKAIDO name handover first becomes positive. There are no subprefecture ghosts. Prefecture view subtracts visible Sapporo city, wards and belts from the appropriate subprefecture. Metro view starts with subprefectures minus all Sapporo metro members: Ishikari has no non-metro land, so only 13 non-empty remainders draw. Quick jumps are unchanged.

Prefecture-only Hokkaido evidence keeps the existing precision rule: it stays in the Hokkaido parent remainder bucket in Prefecture view, without inventing a subprefecture. In Metro view, partial-prefecture evidence with no municipality is unplaced and shown by the existing city-not-stated note; it is included in inclusive Hokkaido insights, never assigned to Sapporo or a subprefecture.

### Updated fill and exclusion lists

**48 fills:** 14301 Hayama; 14210 Miura; 14215 Ebina; 14218 Ayase; 12204 Funabashi; 12224 Kamagaya; 12211 Narita; 12322 Shisui; 12233 Tomisato; 23203 Ichinomiya; 23220 Inazawa; 23208 Tsushima; 23232 Aisai; 23235 Yatomi; 23224 Chita; 27321 Toyono; 27322 Nose; 27220 Mino; 27211 Ibaraki; 27204 Ikeda; 27210 Hirakata; 27215 Neyagawa; 27230 Katano; 27229 Shijonawate; 27226 Fujiidera; 27221 Kashiwara; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka; 26207 Joyo; 26211 Kyotanabe; 26344 Ujitawara; 26343 Ide; 26214 Kizugawa; 26366 Seika; 26365 Wazuka; 26364 Kasagi; 26367 Minamiyamashiro; 28207 Itami; 28217 Kawanishi; 28301 Inagawa; 22429 Kawanehon; 22424 Yoshida; 22226 Makinohara; 22224 Kikugawa; 22223 Omaezaki; 22213 Kakegawa; 22216 Fukuroi.

**Ring exclusions:** 12210 Mobara; 12213 Togane; 12239 Oamishirasato. Their metro memberships remain unchanged. Narita, Shisui and Tomisato inherit the earliest neighbouring split transitively through Sakura/Yachimata. Kujukuri remains merged. The Part I audit tables above have been regenerated for both views, including every Greater Tokyo core's ward threshold.

### Lakes and alignment

W09 2005, latest national archive on its versioned MLIT listing; source terms and attribution are recorded in web/geo/SOURCES.md. **56 polygon records**: area **at least 5 km²**, plus every explicitly requested lake, including all Fuji Five Lakes. A small Node ZIP/shapefile/dBase reader retains Shift-JIS names. Shared lake topology is simplified at a Visvalingam area of 0.000001 square degrees and quantized on one million steps. Full lakes: **82,528 bytes**, lazy from 3×. Fit-visible Biwa/Kasumigaura: **10,344 bytes** eager. No W05 or rivers downloaded.

Water uses the current palette's sea background and coastline border style. A luminance mask removes lakes from every world fill, border and highlight. A matching screen mask protects ghost glyphs. The water overlay intercepts pointer input; label and expanded hit targets also reject lake points. Label poles, alternative positions and ghost baseline layout subtract lake obstacles. Existing N03 lake holes and overlapping W09 water remain a union of excluded holes for pole calculations.

At 10× and above the W09 shore is the authoritative display/mask edge, with no snapping to N03 water assignments. Independent 2005/JGD2000 W09 and 2024/JGD2011 N03 data do not coincide everywhere. The following measures each simplified W09 shoreline vertex against the nearest N03 municipality boundary segment, in local metre coordinates. It is a numeric alignment audit, not native browser visual inspection; N03 lines within water are administrative assignments, not necessarily shoreline, so these are not survey registration errors.

| Lake | Samples | Median nearest N03 segment (m) | 95th percentile (m) | Maximum (m) |
|---|---:|---:|---:|---:|
| 琵琶湖 | 578 | 2143 | 7039.1 | 8100 |
| 浜名湖 | 233 | 1467.3 | 4285.8 | 5269.3 |

The mask guarantees no administrative line or selection fill paints over the W09 water even where the two vintages disagree. Native SVG painting and touch were not inspected; DOM masks, water input, label land containment, exact geometry coverage and animated camera state are regression-tested. Final first-load bytes and test totals are in web/tests/verification.json and web/BUILD-LOG.md.

## Part O: enclosed slivers and plain map names

Offline rerun on 2026-12-01 at **1280×860 and 2560×1440**, in both Metro and Prefecture views, at every core’s effective ward split. The actual runtime visibility sets include the earlier city stage; the old Part J audit mistakenly looked up visible city names instead of codes, omitting those stages. The Part M floor is retained. Land connectivity stops at the remainder owner (and at prefecture boundaries in Prefecture view); coastline and point contacts do not count as land borders.

Sliver definition: **at least 95% of the land border touches split land, and either land border <5 km or land area ≤0.01 km²**. This includes the Tokyo Bay source islands even though their areas exceed 0.01 km², because their land borders are <5 km. Medium pockets remain outside this definition. Areas and lengths below are spherical measurements on the common display topology, radius 6371 km.

### Effective core split zooms

Both viewport sizes produce the same thresholds (fit-relative stage/floor and size ratios). Metro and Prefecture view also agree. These are ward thresholds; absorption starts earlier when the enclosing neighbour becomes a city stage or a municipality.

| Core | 1280×860 Metro / Prefecture | 2560×1440 Metro / Prefecture |
|---|---:|---:|
| Tokyo | 2500.00% | 2500.00% |
| Yokohama | 1859.65% | 1859.65% |
| Kawasaki | 1654.62% | 1654.62% |
| Sagamihara | 1630.00% | 1630.00% |
| Chiba | 2254.76% | 2254.76% |
| Saitama | 2500.00% | 2500.00% |
| Osaka | 2500.00% | 2500.00% |
| Sakai | 2958.29% | 2958.29% |
| Kobe | 1622.29% | 1622.29% |
| Kyoto | 1600.00% | 1600.00% |
| Nagoya | 2310.25% | 2310.25% |
| Fukuoka | 1600.00% | 1600.00% |
| Kitakyushu | 1748.45% | 1748.45% |
| Shizuoka | 1600.00% | 1600.00% |
| Hamamatsu | 1600.00% | 1600.00% |
| Sapporo | 1600.00% | 1600.00% |

### Every enclosed sliver, before cleanup

All entries are **diagnosis (b), real source land**. The builder checks the interior point against the original, unsimplified local N03 2024 polygon with the same source code. Those polygons predate simplification/quantization and subtraction. No (a) subtraction gaps or mismatched arcs were found among these components; all displayed geometry continues to use exact shared master arcs. This is a source-geometry diagnosis, not a claim about present-day administrative ownership. `o-sliver-diagnosis.json` retains source areas and interior points for reproduction.

Each row applies at **both viewport sizes**. “Audited splits” lists every core threshold where that component is visible before cleanup; percentages are zoom relative to national fit. The Chiba combined row is an alternative state of the unassigned piece, not a second overlapping fill.

| Code / name (source part) | View | Audited effective splits | Land border km / area km² | Enclosure | Diagnosis | Display fix |
|---|---|---|---:|---:|---|---|
| 12210 Mobara (parts 680) | Metro | Tokyo 2500.00%; Yokohama 1859.65%; Kawasaki 1654.62%; Sagamihara 1630.00%; Chiba 2254.76%; Saitama 2500.00% | 0.4407 / 0.008006 | 100.0% | b | Shared-arc union into 12105 Midori while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 12210 Mobara (parts 680) | Prefecture | Tokyo 2500.00%; Yokohama 1859.65%; Kawasaki 1654.62%; Sagamihara 1630.00%; Chiba 2254.76%; Saitama 2500.00% | 0.4407 / 0.008006 | 100.0% | b | Shared-arc union into 12105 Midori while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| unassigned-12 unassigned land / 所属未定地 (parts 2828) | Metro | Tokyo 2500.00%; Saitama 2500.00% | 1.2420 / 0.092978 | 100.0% | b | Shared-arc union into 12204 Funabashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| unassigned-12 unassigned land / 所属未定地 (parts 2828) | Prefecture | Tokyo 2500.00%; Saitama 2500.00% | 1.2420 / 0.092978 | 100.0% | b | Shared-arc union into 12204 Funabashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| unassigned-13 unassigned land / 所属未定地 (parts 2830) | Metro | Tokyo 2500.00%; Yokohama 1859.65%; Kawasaki 1654.62%; Sagamihara 1630.00%; Chiba 2254.76%; Saitama 2500.00% | 4.1087 / 2.376515 | 100.0% | b | Shared-arc union into 13108 Koto while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| unassigned-13 unassigned land / 所属未定地 (parts 2830) | Prefecture | Tokyo 2500.00%; Yokohama 1859.65%; Kawasaki 1654.62%; Sagamihara 1630.00%; Chiba 2254.76%; Saitama 2500.00% | 4.1087 / 2.376515 | 100.0% | b | Shared-arc union into 13108 Koto while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| unassigned-13 unassigned land / 所属未定地 (parts 2831) | Metro | Tokyo 2500.00%; Yokohama 1859.65%; Kawasaki 1654.62%; Sagamihara 1630.00%; Chiba 2254.76%; Saitama 2500.00% | 3.7772 / 1.124590 | 100.0% | b | Shared-arc union into 13123 Edogawa while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| unassigned-13 unassigned land / 所属未定地 (parts 2831) | Prefecture | Tokyo 2500.00%; Yokohama 1859.65%; Kawasaki 1654.62%; Sagamihara 1630.00%; Chiba 2254.76%; Saitama 2500.00% | 3.7772 / 1.124590 | 100.0% | b | Shared-arc union into 13123 Edogawa while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 13225 Inagi (parts 803) | Metro | Sagamihara 1630.00% | 0.2255 / 0.002008 | 100.0% | b | Shared-arc union into 14135 Tama while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 13225 Inagi (parts 803) | Prefecture | Sagamihara 1630.00% | 0.2255 / 0.002008 | 100.0% | b | Shared-arc union into 14135 Tama while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27222 Habikino (parts 1488) | Metro | Osaka 2500.00%; Kobe 1622.29%; Kyoto 1600.00% | 1.2852 / 0.038232 | 100.0% | b | Shared-arc union into 27147 Mihara while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27222 Habikino (parts 1488) | Prefecture | Osaka 2500.00%; Kobe 1622.29%; Kyoto 1600.00% | 1.2852 / 0.038232 | 100.0% | b | Shared-arc union into 27147 Mihara while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27225 Takaishi (parts 1493) | Metro | Osaka 2500.00%; Kobe 1622.29%; Kyoto 1600.00% | 1.9061 / 4.744133 | 100.0% | b | Shared-arc union into 27144 Nishi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27225 Takaishi (parts 1493) | Prefecture | Osaka 2500.00%; Kobe 1622.29%; Kyoto 1600.00% | 1.9061 / 4.744133 | 100.0% | b | Shared-arc union into 27144 Nishi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 28382 Harima (parts 1589) | Metro | Osaka 2500.00%; Sakai 2958.29%; Kobe 1622.29% | 0.7912 / 0.364225 | 100.0% | b | Shared-arc union into 28203 Akashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 28382 Harima (parts 1589) | Prefecture | Osaka 2500.00%; Sakai 2958.29%; Kobe 1622.29% | 0.7912 / 0.364225 | 100.0% | b | Shared-arc union into 28203 Akashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 28382 Harima (parts 1590) | Metro | Osaka 2500.00%; Sakai 2958.29%; Kobe 1622.29% | 0.2783 / 0.064322 | 100.0% | b | Shared-arc union into 28203 Akashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 28382 Harima (parts 1590) | Prefecture | Osaka 2500.00%; Sakai 2958.29%; Kobe 1622.29% | 0.2783 / 0.064322 | 100.0% | b | Shared-arc union into 28203 Akashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27206 Izumiotsu (parts 1468) | Metro | Sakai 2958.29% | 1.0122 / 1.057139 | 100.0% | b | Shared-arc union into 27225 Takaishi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27206 Izumiotsu (parts 1468) | Prefecture | Sakai 2958.29% | 1.0122 / 1.057139 | 100.0% | b | Shared-arc union into 27225 Takaishi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27224 Settsu (parts 1491) | Metro | Kobe 1622.29%; Kyoto 1600.00% | 0.4037 / 0.005114 | 100.0% | b | Shared-arc union into 27114 Higashiyodogawa while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 27224 Settsu (parts 1491) | Prefecture | Kobe 1622.29%; Kyoto 1600.00% | 0.4037 / 0.005114 | 100.0% | b | Shared-arc union into 27114 Higashiyodogawa while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 40621 Kanda (parts 2293) | Metro | Fukuoka 1600.00% | 0.9108 / 1.464825 | 100.0% | b | Shared-arc union into 40107 Kokuraminami while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 40621 Kanda (parts 2293) | Prefecture | Fukuoka 1600.00% | 0.9108 / 1.464825 | 100.0% | b | Shared-arc union into 40107 Kokuraminami while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |
| 12203 Ichikawa; unassigned-12 unassigned land / 所属未定地 (parts 671, 2828) | Prefecture | Chiba 2254.76% | 1.7099 / 0.309489 | 100.0% | b | Shared-arc union into 12204 Funabashi while split; a ward’s city owns it during its city stage. Original source ownership returns when the neighbour is unsplit. |

The active owner is recomputed from currently split land, choosing the longest land border (aggregated to the city during its stage). Source components are mutually exclusive. The union changes the neighbour’s actual SVG fill path, so hover/click and colour use its existing handlers and count; the parent fill/hit clip excludes the absorbed land. Internal absorbed seams cancel through shared arcs. Source municipality codes, metro membership, ring/fill flags, visibility sets used for posting counts, and posting destinations never move. The lazy resource grows from 491,747 to 495,216 bytes.

### Medium pockets: unchanged, report only

The following table includes every relevant core state, including shares ≤50% that the old pocket table omitted. A named area can still be part of a larger connected unsplit component. The component-size column makes that explicit; it is not a proposal to absorb any of that land. Both viewport sizes agree.

| Review area | View | Core / effective split | Component codes | Split / land border km | Share |
|---|---|---|---:|---:|---:|
| Yoshikawa / Matsubushi | Metro | Tokyo 2500.00% | 114 (larger connected remainder) | 543.25 / 1214.67 | 44.7% |
| Kashiwa / Noda | Metro | Tokyo 2500.00% | 114 (larger connected remainder) | 543.25 / 1214.67 | 44.7% |
| Yoshikawa / Matsubushi | Metro | Yokohama 1859.65% | 147 (larger connected remainder) | 443.23 / 1114.66 | 39.8% |
| Kashiwa / Noda | Metro | Yokohama 1859.65% | 147 (larger connected remainder) | 443.23 / 1114.66 | 39.8% |
| Yoshikawa / Matsubushi | Metro | Kawasaki 1654.62% | 147 (larger connected remainder) | 443.23 / 1114.66 | 39.8% |
| Kashiwa / Noda | Metro | Kawasaki 1654.62% | 147 (larger connected remainder) | 443.23 / 1114.66 | 39.8% |
| Yoshikawa / Matsubushi | Metro | Sagamihara 1630.00% | 151 (larger connected remainder) | 454.90 / 1126.32 | 40.4% |
| Kashiwa / Noda | Metro | Sagamihara 1630.00% | 151 (larger connected remainder) | 454.90 / 1126.32 | 40.4% |
| Yoshikawa / Matsubushi | Metro | Chiba 2254.76% | 137 (larger connected remainder) | 560.26 / 1231.69 | 45.5% |
| Kashiwa / Noda | Metro | Chiba 2254.76% | 137 (larger connected remainder) | 560.26 / 1231.69 | 45.5% |
| Yoshikawa / Matsubushi | Metro | Saitama 2500.00% | 114 (larger connected remainder) | 543.25 / 1214.67 | 44.7% |
| Kashiwa / Noda | Metro | Saitama 2500.00% | 114 (larger connected remainder) | 543.25 / 1214.67 | 44.7% |
| Amagasaki | Metro | Kobe 1622.29% | 66 (larger connected remainder) | 263.74 / 657.72 | 40.1% |
| Amagasaki | Metro | Kyoto 1600.00% | 86 (larger connected remainder) | 479.80 / 1098.88 | 43.7% |
| North of Nagoya | Metro | Nagoya 2310.25% | 62 (larger connected remainder) | 183.48 / 706.39 | 26.0% |
| Yoshikawa / Matsubushi | Prefecture | Tokyo 2500.00% | 11243 Yoshikawa; 11465 Matsubushi | 24.52 / 37.66 | 65.1% |
| Kashiwa / Noda | Prefecture | Tokyo 2500.00% | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | 86.12 / 169.76 | 50.7% |
| Yoshikawa / Matsubushi | Prefecture | Yokohama 1859.65% | 62 (larger connected remainder) | 161.46 / 465.66 | 34.7% |
| Kashiwa / Noda | Prefecture | Yokohama 1859.65% | 52 (larger connected remainder) | 199.37 / 374.84 | 53.2% |
| Yoshikawa / Matsubushi | Prefecture | Kawasaki 1654.62% | 62 (larger connected remainder) | 161.46 / 465.66 | 34.7% |
| Kashiwa / Noda | Prefecture | Kawasaki 1654.62% | 52 (larger connected remainder) | 199.37 / 374.84 | 53.2% |
| Yoshikawa / Matsubushi | Prefecture | Sagamihara 1630.00% | 62 (larger connected remainder) | 161.46 / 465.66 | 34.7% |
| Kashiwa / Noda | Prefecture | Sagamihara 1630.00% | 52 (larger connected remainder) | 199.37 / 374.84 | 53.2% |
| Yoshikawa / Matsubushi | Prefecture | Chiba 2254.76% | 62 (larger connected remainder) | 161.46 / 465.66 | 34.7% |
| Kashiwa / Noda | Prefecture | Chiba 2254.76% | 10 (larger connected remainder) | 100.82 / 203.74 | 49.5% |
| Yoshikawa / Matsubushi | Prefecture | Saitama 2500.00% | 11243 Yoshikawa; 11465 Matsubushi | 24.52 / 37.66 | 65.1% |
| Kashiwa / Noda | Prefecture | Saitama 2500.00% | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | 86.12 / 169.76 | 50.7% |
| Amagasaki | Prefecture | Kobe 1622.29% | 28202 Amagasaki | 28.29 / 33.48 | 84.5% |
| Amagasaki | Prefecture | Kyoto 1600.00% | 34 (larger connected remainder) | 206.32 / 516.96 | 39.9% |
| North of Nagoya | Prefecture | Nagoya 2310.25% | 23215 Inuyama; 23217 Konan; 23219 Komaki; 23228 Iwakura; 23361 Oguchi; 23362 Fuso | 45.67 / 78.24 | 58.4% |
| North of Nagoya | Prefecture | Shizuoka 1600.00% | 52 (larger connected remainder) | 247.10 / 446.57 | 55.3% |
| North of Nagoya | Prefecture | Hamamatsu 1600.00% | 52 (larger connected remainder) | 247.10 / 446.57 | 55.3% |

### Rerun of both complete pocket audits

The machine-readable before/after tables retain every >50%-enclosed component at all 64 viewport/view/core combinations. Below are the remaining components after display absorption, including medium and larger pockets.

#### 1280×860, Metro view

| Core / effective split | Remaining component | Split / land border km | Share | Area km² |
|---|---|---:|---:|---:|
| Tokyo 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Yokohama 1859.65% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Kawasaki 1654.62% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 102.05 / 161.09 | 63.4% | 955.5421 |
| Sagamihara 1630.00% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 102.05 / 161.09 | 63.4% | 955.5421 |
| Chiba 2254.76% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Saitama 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Osaka 2500.00% | none | — | — | — |
| Sakai 2958.29% | none | — | — | — |
| Kobe 1622.29% | none | — | — | — |
| Kyoto 1600.00% | none | — | — | — |
| Nagoya 2310.25% | none | — | — | — |
| Fukuoka 1600.00% | none | — | — | — |
| Kitakyushu 1748.45% | 40202 Omuta; 40203 Kurume; 40205 Iizuka; 40206 Tagawa; 40207 Yanagawa; 40211 Chikugo; 40212 Okawa; 40216 Ogori; 40217 Chikushino; 40220 Munakata; 40221 Dazaifu; 40223 Koga; 40224 Fukutsu; 40226 Miyawaka; 40227 Kama; 40228 Asakura; 40229 Miyama; 40342 Sasaguri; 40344 Sue; 40383 Okagaki; 40384 Onga; 40401 Kotake; 40421 Keisen; 40447 Chikuzen; 40503 Tachiarai; 40522 Oki; 40544 Hirokawa; 40602 Soeda; 40604 Itoda; 40605 Kawasaki; 40608 Oto; 40609 Aka; 41203 Tosu; 41341 Kiyama; 41345 Kamimine; 41346 Miyaki | 192.09 / 369.37 | 52.0% | 2416.3335 |
| Shizuoka 1600.00% | none | — | — | — |
| Hamamatsu 1600.00% | none | — | — | — |
| Sapporo 1600.00% | 01202 Hakodate; 01204 Asahikawa; 01205 Muroran; 01206 Kushiro; 01207 Obihiro; 01208 Kitami; 01209 Yubari; 01211 Abashiri; 01212 Rumoi; 01213 Tomakomai; 01214 Wakkanai; 01216 Ashibetsu; 01218 Akabira; 01219 Mombetsu; 01220 Shibetsu; 01221 Nayoro; 01222 Mikasa; 01223 Nemuro; 01225 Takikawa; 01226 Sunagawa; 01227 Utashinai; 01228 Fukagawa; 01229 Furano; 01230 Noboribetsu; 01233 Date; 01236 Hokuto; 01331 Matsumae; 01332 Fukushima; 01333 Shiriuchi; 01334 Kikonai; 01337 Nanae; 01343 Shikabe; 01345 Mori; 01346 Yakumo; 01347 Oshamambe; 01361 Esashi; 01362 Kaminokuni; 01363 Assabu; 01364 Otobe; 01370 Imakane; 01371 Setana; 01391 Shimamaki; 01392 Suttsu; 01393 Kuromatsunai; 01394 Rankoshi; 01395 Niseko; 01396 Makkari; 01397 Rusutsu; 01398 Kimobetsu; 01399 Kyogoku; 01400 Kutchan; 01401 Kyowa; 01402 Iwanai; 01403 Tomari; 01404 Kamoenai; 01405 Shakotan; 01406 Furubira; 01407 Niki; 01408 Yoichi; 01409 Akaigawa; 01424 Naie; 01425 Kamisunagawa; 01427 Yuni; 01430 Tsukigata; 01431 Urausu; 01432 Shintotsukawa; 01433 Moseushi; 01434 Chippubetsu; 01436 Uryu; 01437 Hokuryu; 01438 Numata; 01452 Takasu; 01453 Higashikagura; 01454 Toma; 01455 Pippu; 01456 Aibetsu; 01457 Kamikawa; 01458 Higashikawa; 01459 Biei; 01460 Kamifurano; 01461 Nakafurano; 01462 Minamifurano; 01463 Shimukappu; 01464 Wassamu; 01465 Kembuchi; 01468 Shimokawa; 01469 Bifuka; 01470 Otoineppu; 01471 Nakagawa; 01472 Horokanai; 01481 Mashike; 01482 Obira; 01483 Tomamae; 01484 Haboro; 01485 Shosambetsu; 01486 Embetsu; 01487 Teshio; 01511 Sarufutsu; 01512 Hamatombetsu; 01513 Nakatombetsu; 01514 Esashi; 01516 Toyotomi; 01520 Horonobe; 01543 Bihoro; 01544 Tsubetsu; 01545 Shari; 01546 Kiyosato; 01547 Koshimizu; 01549 Kunneppu; 01550 Oketo; 01552 Saroma; 01555 Engaru; 01559 Yubetsu; 01560 Takinoe; 01561 Okoppe; 01562 Nishiokoppe; 01563 Omu; 01564 Ozora; 01571 Toyora; 01575 Sobetsu; 01578 Shiraoi; 01581 Atsuma; 01584 Toyako; 01585 Abira; 01586 Mukawa; 01601 Hidaka; 01602 Biratori; 01604 Niikappu; 01607 Urakawa; 01608 Samani; 01609 Erimo; 01610 Shinhidaka; 01631 Otofuke; 01632 Shihoro; 01633 Kamishihoro; 01634 Shikaoi; 01635 Shintoku; 01636 Shimizu; 01637 Memuro; 01638 Nakasatsunai; 01639 Sarabetsu; 01641 Taiki; 01642 Hiro; 01643 Makubetsu; 01644 Ikeda; 01645 Toyokoro; 01646 Hombetsu; 01647 Ashoro; 01648 Rikubetsu; 01649 Urahoro; 01661 Kushiro; 01662 Akkeshi; 01663 Hamanaka; 01664 Shibecha; 01665 Teshikaga; 01667 Tsurui; 01668 Shiranuka; 01691 Betsukai; 01692 Nakashibetsu; 01693 Shibetsu; 01694 Rausu | 272.69 / 485.15 | 56.2% | 72851.1217 |

#### 1280×860, Prefecture view

| Core / effective split | Remaining component | Split / land border km | Share | Area km² |
|---|---|---:|---:|---:|
| Tokyo 2500.00% | 11243 Yoshikawa; 11465 Matsubushi | 24.52 / 37.66 | 65.1% | 47.8674 |
| Tokyo 2500.00% | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 205.88 / 268.72 | 76.6% | 3211.9899 |
| Tokyo 2500.00% | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | 86.12 / 169.76 | 50.7% | 488.5088 |
| Tokyo 2500.00% | 13202 Tachikawa; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 96.26 / 183.32 | 52.5% | 791.4683 |
| Tokyo 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Tokyo 2500.00% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Yokohama 1859.65% | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 199.37 / 374.84 | 53.2% | 4515.6968 |
| Yokohama 1859.65% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 102.20 / 203.24 | 50.3% | 834.8629 |
| Yokohama 1859.65% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Yokohama 1859.65% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Kawasaki 1654.62% | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 199.37 / 374.84 | 53.2% | 4515.6968 |
| Kawasaki 1654.62% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 102.20 / 203.24 | 50.3% | 834.8629 |
| Kawasaki 1654.62% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 102.05 / 134.19 | 76.1% | 987.2778 |
| Kawasaki 1654.62% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Sagamihara 1630.00% | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 199.37 / 374.84 | 53.2% | 4515.6968 |
| Sagamihara 1630.00% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13208 Chofu; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13219 Komae; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13224 Tama; 13225 Inagi; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 113.86 / 214.90 | 53.0% | 901.4586 |
| Sagamihara 1630.00% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 102.05 / 134.19 | 76.1% | 987.2778 |
| Sagamihara 1630.00% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Chiba 2254.76% | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 205.88 / 268.72 | 76.6% | 3211.9899 |
| Chiba 2254.76% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 102.20 / 203.24 | 50.3% | 834.8629 |
| Chiba 2254.76% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Chiba 2254.76% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Saitama 2500.00% | 11243 Yoshikawa; 11465 Matsubushi | 24.52 / 37.66 | 65.1% | 47.8674 |
| Saitama 2500.00% | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 205.88 / 268.72 | 76.6% | 3211.9899 |
| Saitama 2500.00% | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | 86.12 / 169.76 | 50.7% | 488.5088 |
| Saitama 2500.00% | 13202 Tachikawa; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 96.26 / 183.32 | 52.5% | 791.4683 |
| Saitama 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Saitama 2500.00% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Osaka 2500.00% | 27202 Kishiwada; 27206 Izumiotsu; 27208 Kaizuka; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27219 Izumi; 27222 Habikino; 27225 Takaishi; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki | 95.26 / 173.68 | 54.8% | 613.8714 |
| Sakai 2958.29% | none | — | — | — |
| Kobe 1622.29% | 27202 Kishiwada; 27203 Toyonaka; 27205 Suita; 27206 Izumiotsu; 27208 Kaizuka; 27209 Moriguchi; 27212 Yao; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27221 Kashiwara; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27226 Fujiidera; 27227 Higashiosaka; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | 171.57 / 298.13 | 57.5% | 975.8280 |
| Kobe 1622.29% | 28202 Amagasaki | 28.29 / 33.48 | 84.5% | 50.9592 |
| Kyoto 1600.00% | 27202 Kishiwada; 27203 Toyonaka; 27205 Suita; 27206 Izumiotsu; 27208 Kaizuka; 27209 Moriguchi; 27212 Yao; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27221 Kashiwara; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27226 Fujiidera; 27227 Higashiosaka; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | 171.57 / 298.13 | 57.5% | 975.8280 |
| Nagoya 2310.25% | 23201 Toyohashi; 23202 Okazaki; 23205 Handa; 23207 Toyokawa; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23216 Tokoname; 23221 Shinshiro; 23225 Chiryu; 23227 Takahama; 23231 Tahara; 23236 Miyoshi; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | 185.86 / 277.57 | 67.0% | 3614.5914 |
| Nagoya 2310.25% | 23215 Inuyama; 23217 Konan; 23219 Komaki; 23228 Iwakura; 23361 Oguchi; 23362 Fuso | 45.67 / 78.24 | 58.4% | 202.8082 |
| Fukuoka 1600.00% | none | — | — | — |
| Kitakyushu 1748.45% | none | — | — | — |
| Shizuoka 1600.00% | 23201 Toyohashi; 23202 Okazaki; 23203 Ichinomiya; 23204 Seto; 23205 Handa; 23206 Kasugai; 23207 Toyokawa; 23208 Tsushima; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23215 Inuyama; 23216 Tokoname; 23217 Konan; 23219 Komaki; 23220 Inazawa; 23221 Shinshiro; 23222 Tokai; 23223 Obu; 23224 Chita; 23225 Chiryu; 23226 Owariasahi; 23227 Takahama; 23228 Iwakura; 23229 Toyoake; 23230 Nisshin; 23231 Tahara; 23232 Aisai; 23233 Kiyosu; 23234 Kitanagoya; 23235 Yatomi; 23236 Miyoshi; 23237 Ama; 23238 Nagakute; 23302 Togo; 23342 Toyoyama; 23361 Oguchi; 23362 Fuso; 23424 Oharu; 23425 Kanie; 23427 Tobishima; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | 247.10 / 446.57 | 55.3% | 4701.0079 |
| Hamamatsu 1600.00% | 23201 Toyohashi; 23202 Okazaki; 23203 Ichinomiya; 23204 Seto; 23205 Handa; 23206 Kasugai; 23207 Toyokawa; 23208 Tsushima; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23215 Inuyama; 23216 Tokoname; 23217 Konan; 23219 Komaki; 23220 Inazawa; 23221 Shinshiro; 23222 Tokai; 23223 Obu; 23224 Chita; 23225 Chiryu; 23226 Owariasahi; 23227 Takahama; 23228 Iwakura; 23229 Toyoake; 23230 Nisshin; 23231 Tahara; 23232 Aisai; 23233 Kiyosu; 23234 Kitanagoya; 23235 Yatomi; 23236 Miyoshi; 23237 Ama; 23238 Nagakute; 23302 Togo; 23342 Toyoyama; 23361 Oguchi; 23362 Fuso; 23424 Oharu; 23425 Kanie; 23427 Tobishima; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | 247.10 / 446.57 | 55.3% | 4701.0079 |
| Sapporo 1600.00% | 01202 Hakodate; 01204 Asahikawa; 01205 Muroran; 01206 Kushiro; 01207 Obihiro; 01208 Kitami; 01209 Yubari; 01210 Iwamizawa; 01211 Abashiri; 01212 Rumoi; 01213 Tomakomai; 01214 Wakkanai; 01215 Bibai; 01216 Ashibetsu; 01218 Akabira; 01219 Mombetsu; 01220 Shibetsu; 01221 Nayoro; 01222 Mikasa; 01223 Nemuro; 01225 Takikawa; 01226 Sunagawa; 01227 Utashinai; 01228 Fukagawa; 01229 Furano; 01230 Noboribetsu; 01233 Date; 01236 Hokuto; 01304 Shinshinotsu; 01331 Matsumae; 01332 Fukushima; 01333 Shiriuchi; 01334 Kikonai; 01337 Nanae; 01343 Shikabe; 01345 Mori; 01346 Yakumo; 01347 Oshamambe; 01361 Esashi; 01362 Kaminokuni; 01363 Assabu; 01364 Otobe; 01370 Imakane; 01371 Setana; 01391 Shimamaki; 01392 Suttsu; 01393 Kuromatsunai; 01394 Rankoshi; 01395 Niseko; 01396 Makkari; 01397 Rusutsu; 01398 Kimobetsu; 01399 Kyogoku; 01400 Kutchan; 01401 Kyowa; 01402 Iwanai; 01403 Tomari; 01404 Kamoenai; 01405 Shakotan; 01406 Furubira; 01407 Niki; 01408 Yoichi; 01409 Akaigawa; 01423 Namporo; 01424 Naie; 01425 Kamisunagawa; 01427 Yuni; 01428 Naganuma; 01429 Kuriyama; 01430 Tsukigata; 01431 Urausu; 01432 Shintotsukawa; 01433 Moseushi; 01434 Chippubetsu; 01436 Uryu; 01437 Hokuryu; 01438 Numata; 01452 Takasu; 01453 Higashikagura; 01454 Toma; 01455 Pippu; 01456 Aibetsu; 01457 Kamikawa; 01458 Higashikawa; 01459 Biei; 01460 Kamifurano; 01461 Nakafurano; 01462 Minamifurano; 01463 Shimukappu; 01464 Wassamu; 01465 Kembuchi; 01468 Shimokawa; 01469 Bifuka; 01470 Otoineppu; 01471 Nakagawa; 01472 Horokanai; 01481 Mashike; 01482 Obira; 01483 Tomamae; 01484 Haboro; 01485 Shosambetsu; 01486 Embetsu; 01487 Teshio; 01511 Sarufutsu; 01512 Hamatombetsu; 01513 Nakatombetsu; 01514 Esashi; 01516 Toyotomi; 01520 Horonobe; 01543 Bihoro; 01544 Tsubetsu; 01545 Shari; 01546 Kiyosato; 01547 Koshimizu; 01549 Kunneppu; 01550 Oketo; 01552 Saroma; 01555 Engaru; 01559 Yubetsu; 01560 Takinoe; 01561 Okoppe; 01562 Nishiokoppe; 01563 Omu; 01564 Ozora; 01571 Toyora; 01575 Sobetsu; 01578 Shiraoi; 01581 Atsuma; 01584 Toyako; 01585 Abira; 01586 Mukawa; 01601 Hidaka; 01602 Biratori; 01604 Niikappu; 01607 Urakawa; 01608 Samani; 01609 Erimo; 01610 Shinhidaka; 01631 Otofuke; 01632 Shihoro; 01633 Kamishihoro; 01634 Shikaoi; 01635 Shintoku; 01636 Shimizu; 01637 Memuro; 01638 Nakasatsunai; 01639 Sarabetsu; 01641 Taiki; 01642 Hiro; 01643 Makubetsu; 01644 Ikeda; 01645 Toyokoro; 01646 Hombetsu; 01647 Ashoro; 01648 Rikubetsu; 01649 Urahoro; 01661 Kushiro; 01662 Akkeshi; 01663 Hamanaka; 01664 Shibecha; 01665 Teshikaga; 01667 Tsurui; 01668 Shiranuka; 01691 Betsukai; 01692 Nakashibetsu; 01693 Shibetsu; 01694 Rausu | 352.25 / 352.25 | 100.0% | 74139.1542 |

#### 2560×1440, Metro view

| Core / effective split | Remaining component | Split / land border km | Share | Area km² |
|---|---|---:|---:|---:|
| Tokyo 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Yokohama 1859.65% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Kawasaki 1654.62% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 102.05 / 161.09 | 63.4% | 955.5421 |
| Sagamihara 1630.00% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 102.05 / 161.09 | 63.4% | 955.5421 |
| Chiba 2254.76% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Saitama 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14383 Manazuru; 14384 Yugawara; 22205 Atami | 74.01 / 133.04 | 55.6% | 681.0209 |
| Osaka 2500.00% | none | — | — | — |
| Sakai 2958.29% | none | — | — | — |
| Kobe 1622.29% | none | — | — | — |
| Kyoto 1600.00% | none | — | — | — |
| Nagoya 2310.25% | none | — | — | — |
| Fukuoka 1600.00% | none | — | — | — |
| Kitakyushu 1748.45% | 40202 Omuta; 40203 Kurume; 40205 Iizuka; 40206 Tagawa; 40207 Yanagawa; 40211 Chikugo; 40212 Okawa; 40216 Ogori; 40217 Chikushino; 40220 Munakata; 40221 Dazaifu; 40223 Koga; 40224 Fukutsu; 40226 Miyawaka; 40227 Kama; 40228 Asakura; 40229 Miyama; 40342 Sasaguri; 40344 Sue; 40383 Okagaki; 40384 Onga; 40401 Kotake; 40421 Keisen; 40447 Chikuzen; 40503 Tachiarai; 40522 Oki; 40544 Hirokawa; 40602 Soeda; 40604 Itoda; 40605 Kawasaki; 40608 Oto; 40609 Aka; 41203 Tosu; 41341 Kiyama; 41345 Kamimine; 41346 Miyaki | 192.09 / 369.37 | 52.0% | 2416.3335 |
| Shizuoka 1600.00% | none | — | — | — |
| Hamamatsu 1600.00% | none | — | — | — |
| Sapporo 1600.00% | 01202 Hakodate; 01204 Asahikawa; 01205 Muroran; 01206 Kushiro; 01207 Obihiro; 01208 Kitami; 01209 Yubari; 01211 Abashiri; 01212 Rumoi; 01213 Tomakomai; 01214 Wakkanai; 01216 Ashibetsu; 01218 Akabira; 01219 Mombetsu; 01220 Shibetsu; 01221 Nayoro; 01222 Mikasa; 01223 Nemuro; 01225 Takikawa; 01226 Sunagawa; 01227 Utashinai; 01228 Fukagawa; 01229 Furano; 01230 Noboribetsu; 01233 Date; 01236 Hokuto; 01331 Matsumae; 01332 Fukushima; 01333 Shiriuchi; 01334 Kikonai; 01337 Nanae; 01343 Shikabe; 01345 Mori; 01346 Yakumo; 01347 Oshamambe; 01361 Esashi; 01362 Kaminokuni; 01363 Assabu; 01364 Otobe; 01370 Imakane; 01371 Setana; 01391 Shimamaki; 01392 Suttsu; 01393 Kuromatsunai; 01394 Rankoshi; 01395 Niseko; 01396 Makkari; 01397 Rusutsu; 01398 Kimobetsu; 01399 Kyogoku; 01400 Kutchan; 01401 Kyowa; 01402 Iwanai; 01403 Tomari; 01404 Kamoenai; 01405 Shakotan; 01406 Furubira; 01407 Niki; 01408 Yoichi; 01409 Akaigawa; 01424 Naie; 01425 Kamisunagawa; 01427 Yuni; 01430 Tsukigata; 01431 Urausu; 01432 Shintotsukawa; 01433 Moseushi; 01434 Chippubetsu; 01436 Uryu; 01437 Hokuryu; 01438 Numata; 01452 Takasu; 01453 Higashikagura; 01454 Toma; 01455 Pippu; 01456 Aibetsu; 01457 Kamikawa; 01458 Higashikawa; 01459 Biei; 01460 Kamifurano; 01461 Nakafurano; 01462 Minamifurano; 01463 Shimukappu; 01464 Wassamu; 01465 Kembuchi; 01468 Shimokawa; 01469 Bifuka; 01470 Otoineppu; 01471 Nakagawa; 01472 Horokanai; 01481 Mashike; 01482 Obira; 01483 Tomamae; 01484 Haboro; 01485 Shosambetsu; 01486 Embetsu; 01487 Teshio; 01511 Sarufutsu; 01512 Hamatombetsu; 01513 Nakatombetsu; 01514 Esashi; 01516 Toyotomi; 01520 Horonobe; 01543 Bihoro; 01544 Tsubetsu; 01545 Shari; 01546 Kiyosato; 01547 Koshimizu; 01549 Kunneppu; 01550 Oketo; 01552 Saroma; 01555 Engaru; 01559 Yubetsu; 01560 Takinoe; 01561 Okoppe; 01562 Nishiokoppe; 01563 Omu; 01564 Ozora; 01571 Toyora; 01575 Sobetsu; 01578 Shiraoi; 01581 Atsuma; 01584 Toyako; 01585 Abira; 01586 Mukawa; 01601 Hidaka; 01602 Biratori; 01604 Niikappu; 01607 Urakawa; 01608 Samani; 01609 Erimo; 01610 Shinhidaka; 01631 Otofuke; 01632 Shihoro; 01633 Kamishihoro; 01634 Shikaoi; 01635 Shintoku; 01636 Shimizu; 01637 Memuro; 01638 Nakasatsunai; 01639 Sarabetsu; 01641 Taiki; 01642 Hiro; 01643 Makubetsu; 01644 Ikeda; 01645 Toyokoro; 01646 Hombetsu; 01647 Ashoro; 01648 Rikubetsu; 01649 Urahoro; 01661 Kushiro; 01662 Akkeshi; 01663 Hamanaka; 01664 Shibecha; 01665 Teshikaga; 01667 Tsurui; 01668 Shiranuka; 01691 Betsukai; 01692 Nakashibetsu; 01693 Shibetsu; 01694 Rausu | 272.69 / 485.15 | 56.2% | 72851.1217 |

#### 2560×1440, Prefecture view

| Core / effective split | Remaining component | Split / land border km | Share | Area km² |
|---|---|---:|---:|---:|
| Tokyo 2500.00% | 11243 Yoshikawa; 11465 Matsubushi | 24.52 / 37.66 | 65.1% | 47.8674 |
| Tokyo 2500.00% | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 205.88 / 268.72 | 76.6% | 3211.9899 |
| Tokyo 2500.00% | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | 86.12 / 169.76 | 50.7% | 488.5088 |
| Tokyo 2500.00% | 13202 Tachikawa; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 96.26 / 183.32 | 52.5% | 791.4683 |
| Tokyo 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Tokyo 2500.00% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Yokohama 1859.65% | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 199.37 / 374.84 | 53.2% | 4515.6968 |
| Yokohama 1859.65% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 102.20 / 203.24 | 50.3% | 834.8629 |
| Yokohama 1859.65% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Yokohama 1859.65% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Kawasaki 1654.62% | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 199.37 / 374.84 | 53.2% | 4515.6968 |
| Kawasaki 1654.62% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 102.20 / 203.24 | 50.3% | 834.8629 |
| Kawasaki 1654.62% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 102.05 / 134.19 | 76.1% | 987.2778 |
| Kawasaki 1654.62% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Sagamihara 1630.00% | 12202 Choshi; 12203 Ichikawa; 12204 Funabashi; 12205 Tateyama; 12206 Kisarazu; 12207 Matsudo; 12208 Noda; 12210 Mobara; 12211 Narita; 12212 Sakura; 12213 Togane; 12215 Asahi; 12216 Narashino; 12217 Kashiwa; 12218 Katsura; 12220 Nagareyama; 12221 Yachiyo; 12222 Abiko; 12223 Kamogawa; 12224 Kamagaya; 12225 Kimitsu; 12226 Futtsu; 12227 Urayasu; 12228 Yotsukaido; 12229 Sodegaura; 12230 Yachimata; 12231 Inzai; 12232 Shiroi; 12233 Tomisato; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12322 Shisui; 12329 Sakae; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 199.37 / 374.84 | 53.2% | 4515.6968 |
| Sagamihara 1630.00% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13208 Chofu; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13219 Komae; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13224 Tama; 13225 Inagi; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 113.86 / 214.90 | 53.0% | 901.4586 |
| Sagamihara 1630.00% | 14201 Yokosuka; 14203 Hiratsuka; 14204 Kamakura; 14205 Fujisawa; 14206 Odawara; 14207 Chigasaki; 14208 Zushi; 14210 Miura; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14301 Hayama; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 102.05 / 134.19 | 76.1% | 987.2778 |
| Sagamihara 1630.00% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Chiba 2254.76% | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 205.88 / 268.72 | 76.6% | 3211.9899 |
| Chiba 2254.76% | 13202 Tachikawa; 13203 Musashino; 13204 Mitaka; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13229 Nishitokyo; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 102.20 / 203.24 | 50.3% | 834.8629 |
| Chiba 2254.76% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Chiba 2254.76% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Saitama 2500.00% | 11243 Yoshikawa; 11465 Matsubushi | 24.52 / 37.66 | 65.1% | 47.8674 |
| Saitama 2500.00% | 12202 Choshi; 12205 Tateyama; 12206 Kisarazu; 12210 Mobara; 12213 Togane; 12215 Asahi; 12218 Katsura; 12223 Kamogawa; 12225 Kimitsu; 12226 Futtsu; 12229 Sodegaura; 12234 Minamiboso; 12235 Sosa; 12236 Katori; 12237 Sammu; 12238 Isumi; 12239 Oamishirasato; 12342 Kozaki; 12347 Tako; 12349 Tonosho; 12403 Kujukuri; 12409 Shibayama; 12410 Yokoshibahikari; 12421 Ichinomiya; 12422 Mutsuzawa; 12423 Chosei; 12424 Shirako; 12426 Nagara; 12427 Chonan; 12441 Otaki; 12443 Onjuku; 12463 Kyonan | 205.88 / 268.72 | 76.6% | 3211.9899 |
| Saitama 2500.00% | 12208 Noda; 12217 Kashiwa; 12220 Nagareyama; 12222 Abiko; 12231 Inzai; 12232 Shiroi; 12329 Sakae | 86.12 / 169.76 | 50.7% | 488.5088 |
| Saitama 2500.00% | 13202 Tachikawa; 13205 Ome; 13206 Fuchu; 13207 Akishima; 13210 Koganei; 13211 Kodaira; 13212 Hino; 13213 Higashimurayama; 13214 Kokubunji; 13215 Kunitachi; 13218 Fussa; 13220 Higashiyamato; 13221 Kiyose; 13222 Higashikurume; 13223 Musashimurayama; 13227 Hamura; 13228 Akiruno; 13303 Mizuho; 13305 Hinode; 13307 Hinohara; 13308 Okutama | 96.26 / 183.32 | 52.5% | 791.4683 |
| Saitama 2500.00% | 14203 Hiratsuka; 14206 Odawara; 14207 Chigasaki; 14211 Hadano; 14214 Isehara; 14217 Minamiashigara; 14321 Samukawa; 14341 Oiso; 14342 Ninomiya; 14361 Nakai; 14362 Oi; 14363 Matsuda; 14366 Kaisei; 14382 Hakone; 14383 Manazuru; 14384 Yugawara | 74.01 / 106.14 | 69.7% | 712.7566 |
| Saitama 2500.00% | 19201 Kofu; 19202 Fujiyoshida; 19204 Tsuru; 19205 Yamanashi; 19206 Otsuki; 19207 Nirasaki; 19208 Minamiarupusu; 19209 Hokuto; 19210 Kai; 19211 Fuefuki; 19213 Koshu; 19214 Chuo; 19346 Ichikawamisato; 19364 Hayakawa; 19365 Minobu; 19368 Fujikawa; 19384 Showa; 19423 Nishikatsura; 19424 Oshino; 19425 Yamanakako; 19429 Narusawa; 19430 Fujikawaguchiko; 19442 Kosuge; 19443 Tabayama | 175.57 / 341.77 | 51.4% | 4018.6954 |
| Osaka 2500.00% | 27202 Kishiwada; 27206 Izumiotsu; 27208 Kaizuka; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27219 Izumi; 27222 Habikino; 27225 Takaishi; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki | 95.26 / 173.68 | 54.8% | 613.8714 |
| Sakai 2958.29% | none | — | — | — |
| Kobe 1622.29% | 27202 Kishiwada; 27203 Toyonaka; 27205 Suita; 27206 Izumiotsu; 27208 Kaizuka; 27209 Moriguchi; 27212 Yao; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27221 Kashiwara; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27226 Fujiidera; 27227 Higashiosaka; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | 171.57 / 298.13 | 57.5% | 975.8280 |
| Kobe 1622.29% | 28202 Amagasaki | 28.29 / 33.48 | 84.5% | 50.9592 |
| Kyoto 1600.00% | 27202 Kishiwada; 27203 Toyonaka; 27205 Suita; 27206 Izumiotsu; 27208 Kaizuka; 27209 Moriguchi; 27212 Yao; 27213 Izumisano; 27214 Tondabayashi; 27216 Kawachinagano; 27217 Matsubara; 27218 Daito; 27219 Izumi; 27221 Kashiwara; 27222 Habikino; 27223 Kadoma; 27224 Settsu; 27225 Takaishi; 27226 Fujiidera; 27227 Higashiosaka; 27228 Sennan; 27231 Osakasayama; 27232 Hannan; 27341 Tadaoka; 27361 Kumatori; 27362 Tajiri; 27366 Misaki; 27381 Taishi; 27382 Kanan; 27383 Chihayaakasaka | 171.57 / 298.13 | 57.5% | 975.8280 |
| Nagoya 2310.25% | 23201 Toyohashi; 23202 Okazaki; 23205 Handa; 23207 Toyokawa; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23216 Tokoname; 23221 Shinshiro; 23225 Chiryu; 23227 Takahama; 23231 Tahara; 23236 Miyoshi; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | 185.86 / 277.57 | 67.0% | 3614.5914 |
| Nagoya 2310.25% | 23215 Inuyama; 23217 Konan; 23219 Komaki; 23228 Iwakura; 23361 Oguchi; 23362 Fuso | 45.67 / 78.24 | 58.4% | 202.8082 |
| Fukuoka 1600.00% | none | — | — | — |
| Kitakyushu 1748.45% | none | — | — | — |
| Shizuoka 1600.00% | 23201 Toyohashi; 23202 Okazaki; 23203 Ichinomiya; 23204 Seto; 23205 Handa; 23206 Kasugai; 23207 Toyokawa; 23208 Tsushima; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23215 Inuyama; 23216 Tokoname; 23217 Konan; 23219 Komaki; 23220 Inazawa; 23221 Shinshiro; 23222 Tokai; 23223 Obu; 23224 Chita; 23225 Chiryu; 23226 Owariasahi; 23227 Takahama; 23228 Iwakura; 23229 Toyoake; 23230 Nisshin; 23231 Tahara; 23232 Aisai; 23233 Kiyosu; 23234 Kitanagoya; 23235 Yatomi; 23236 Miyoshi; 23237 Ama; 23238 Nagakute; 23302 Togo; 23342 Toyoyama; 23361 Oguchi; 23362 Fuso; 23424 Oharu; 23425 Kanie; 23427 Tobishima; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | 247.10 / 446.57 | 55.3% | 4701.0079 |
| Hamamatsu 1600.00% | 23201 Toyohashi; 23202 Okazaki; 23203 Ichinomiya; 23204 Seto; 23205 Handa; 23206 Kasugai; 23207 Toyokawa; 23208 Tsushima; 23209 Hekinan; 23210 Kariya; 23211 Toyota; 23212 Anjo; 23213 Nishio; 23214 Gamagori; 23215 Inuyama; 23216 Tokoname; 23217 Konan; 23219 Komaki; 23220 Inazawa; 23221 Shinshiro; 23222 Tokai; 23223 Obu; 23224 Chita; 23225 Chiryu; 23226 Owariasahi; 23227 Takahama; 23228 Iwakura; 23229 Toyoake; 23230 Nisshin; 23231 Tahara; 23232 Aisai; 23233 Kiyosu; 23234 Kitanagoya; 23235 Yatomi; 23236 Miyoshi; 23237 Ama; 23238 Nagakute; 23302 Togo; 23342 Toyoyama; 23361 Oguchi; 23362 Fuso; 23424 Oharu; 23425 Kanie; 23427 Tobishima; 23441 Agui; 23442 Higashiura; 23445 Minamichita; 23446 Mihama; 23447 Taketoyo; 23501 Kota; 23561 Shitara; 23563 Toyone | 247.10 / 446.57 | 55.3% | 4701.0079 |
| Sapporo 1600.00% | 01202 Hakodate; 01204 Asahikawa; 01205 Muroran; 01206 Kushiro; 01207 Obihiro; 01208 Kitami; 01209 Yubari; 01210 Iwamizawa; 01211 Abashiri; 01212 Rumoi; 01213 Tomakomai; 01214 Wakkanai; 01215 Bibai; 01216 Ashibetsu; 01218 Akabira; 01219 Mombetsu; 01220 Shibetsu; 01221 Nayoro; 01222 Mikasa; 01223 Nemuro; 01225 Takikawa; 01226 Sunagawa; 01227 Utashinai; 01228 Fukagawa; 01229 Furano; 01230 Noboribetsu; 01233 Date; 01236 Hokuto; 01304 Shinshinotsu; 01331 Matsumae; 01332 Fukushima; 01333 Shiriuchi; 01334 Kikonai; 01337 Nanae; 01343 Shikabe; 01345 Mori; 01346 Yakumo; 01347 Oshamambe; 01361 Esashi; 01362 Kaminokuni; 01363 Assabu; 01364 Otobe; 01370 Imakane; 01371 Setana; 01391 Shimamaki; 01392 Suttsu; 01393 Kuromatsunai; 01394 Rankoshi; 01395 Niseko; 01396 Makkari; 01397 Rusutsu; 01398 Kimobetsu; 01399 Kyogoku; 01400 Kutchan; 01401 Kyowa; 01402 Iwanai; 01403 Tomari; 01404 Kamoenai; 01405 Shakotan; 01406 Furubira; 01407 Niki; 01408 Yoichi; 01409 Akaigawa; 01423 Namporo; 01424 Naie; 01425 Kamisunagawa; 01427 Yuni; 01428 Naganuma; 01429 Kuriyama; 01430 Tsukigata; 01431 Urausu; 01432 Shintotsukawa; 01433 Moseushi; 01434 Chippubetsu; 01436 Uryu; 01437 Hokuryu; 01438 Numata; 01452 Takasu; 01453 Higashikagura; 01454 Toma; 01455 Pippu; 01456 Aibetsu; 01457 Kamikawa; 01458 Higashikawa; 01459 Biei; 01460 Kamifurano; 01461 Nakafurano; 01462 Minamifurano; 01463 Shimukappu; 01464 Wassamu; 01465 Kembuchi; 01468 Shimokawa; 01469 Bifuka; 01470 Otoineppu; 01471 Nakagawa; 01472 Horokanai; 01481 Mashike; 01482 Obira; 01483 Tomamae; 01484 Haboro; 01485 Shosambetsu; 01486 Embetsu; 01487 Teshio; 01511 Sarufutsu; 01512 Hamatombetsu; 01513 Nakatombetsu; 01514 Esashi; 01516 Toyotomi; 01520 Horonobe; 01543 Bihoro; 01544 Tsubetsu; 01545 Shari; 01546 Kiyosato; 01547 Koshimizu; 01549 Kunneppu; 01550 Oketo; 01552 Saroma; 01555 Engaru; 01559 Yubetsu; 01560 Takinoe; 01561 Okoppe; 01562 Nishiokoppe; 01563 Omu; 01564 Ozora; 01571 Toyora; 01575 Sobetsu; 01578 Shiraoi; 01581 Atsuma; 01584 Toyako; 01585 Abira; 01586 Mukawa; 01601 Hidaka; 01602 Biratori; 01604 Niikappu; 01607 Urakawa; 01608 Samani; 01609 Erimo; 01610 Shinhidaka; 01631 Otofuke; 01632 Shihoro; 01633 Kamishihoro; 01634 Shikaoi; 01635 Shintoku; 01636 Shimizu; 01637 Memuro; 01638 Nakasatsunai; 01639 Sarabetsu; 01641 Taiki; 01642 Hiro; 01643 Makubetsu; 01644 Ikeda; 01645 Toyokoro; 01646 Hombetsu; 01647 Ashoro; 01648 Rikubetsu; 01649 Urahoro; 01661 Kushiro; 01662 Akkeshi; 01663 Hamanaka; 01664 Shibecha; 01665 Teshikaga; 01667 Tsurui; 01668 Shiranuka; 01691 Betsukai; 01692 Nakashibetsu; 01693 Shibetsu; 01694 Rausu | 352.25 / 352.25 | 100.0% | 74139.1542 |

### Naming and validation

Map-label text, watermarks and quick jumps use plain EN/JA names. Hover, path/label aria labels, panel title line 1, remainder notes and whole-prefecture totals continue to use `isShownAsRemainder`. Counts are unchanged. Updated the three **Part N: visible-child naming sweep** tests (1280×860, 2560×1440, 375×812): map-name assertions now expect plain text, quick-jump assertions use the plain formatter, and watermark assertions reject remainder prefixes. The **Part H: whole metros and split remainders** test now expects a plain visible remainder label, retaining its remainder tooltip/aria/panel assertions. Older Part C watermark, Part E Hokkaido watermark, Part I quick-jump and theme/zoom watermark expectations also use the plain formatter. The exact Part L city-outline oracle includes active absorbed land; all coast, mesh-priority and restoration assertions remain. Part O adds the explicit bilingual Tokyo/Kanagawa 1200% case, all-core geometry audits at both sizes/views, mutually exclusive component states, below-split restoration, and geometry/count/hover/click checks. Existing no-double-count regressions remain in the full suite.

Reproduce offline: `node scripts/sliver-audit.mjs scripts/web-cache/o-pocket-before.json` on the pre-cleanup revision; `node scripts/build-metro-rings.mjs` (which includes `build-display-slivers.mjs`); `node scripts/sliver-audit.mjs scripts/web-cache/o-pocket-after.json`; `node scripts/report-slivers.mjs`; `node --test web/tests/*.mjs`; `node scripts/verify-web.mjs`. No posting inputs are read by the audit/build scripts. The first-load measurement and final test count are recorded in `web/BUILD-LOG.md`. No network, posting-data change, commit or deployment.
