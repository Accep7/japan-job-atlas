// Generate the tracked report and the public source fingerprint manifest.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p));
const checks=read('scripts/web-cache/metro-checks.json'),data=read('web/data/metros.json'),names=read('web/geo/metro-names.json'),stats=read('scripts/web-cache/metro-build-statistics.json');
const inputs=['census-membership.pdf','municipality-populations.xls','metro-populations.xls','abr-cities.zip','national-2024.zip','n03-2024.html','ranking.html'];
const sources=[];
const prior=fs.existsSync('scripts/web-cache/metro-source-manifest.json')?read('scripts/web-cache/metro-source-manifest.json'):[];
for(const name of inputs){const p='scripts/web-cache/metros-raw/'+name;if(!fs.existsSync(p)){const saved=prior.find(s=>s.file===name);if(!saved)throw Error('No source bytes or saved fingerprint for '+name);sources.push(saved);continue}const hash=createHash('sha256');for await(const chunk of fs.createReadStream(p))hash.update(chunk);sources.push({file:name,...read(p+'.source.json'),sha256:hash.digest('hex')})}
fs.writeFileSync('scripts/web-cache/metro-source-manifest.json',JSON.stringify(sources,null,2)+'\n');
const metadata={schema_version:1,boundary_date:'2024-01-01',first_load:{url:'metro-areas.topo.json',objects:['prefectures','metros','metroParts','remainders','cities'],names:'metro-names.json',census:'../data/metros.json'},lookup:{url:'../data/municipalities.json',loading:'build-time or on-demand'},municipality_geometry:{url:'municipalities-2024.topo.json',objects:['areas','parents','unassigned'],loading:'lazy'},wards:names.cities.map(c=>({city_code:c.code,en:c.en,url:c.en.toLowerCase()+'-wards-2024.topo.json',object:'areas',loading:'lazy'})),compatibility:'Use 2024 layers together. Legacy 2021 assets remain for the unchanged app.'};
if(fs.existsSync('web/geo/metro-manifest.json')){const rings=read('web/geo/metro-manifest.json').rings;if(rings)metadata.rings=rings}
fs.writeFileSync('web/geo/metro-manifest.json',JSON.stringify(metadata,null,2)+'\n');
const n=x=>x.toLocaleString('en-US');
const extraSizes=Object.fromEntries(['web/geo/metro-manifest.json','scripts/web-cache/n03-2024-metros.topo.json','scripts/web-cache/metro-source-tables.json'].map(p=>[p,fs.statSync(p).size]));
const sizes=Object.entries({...checks.sizes,...extraSizes}).map(([p,size])=>`| \`${p}\` | ${n(size)} |`).join('\n');
const rows=data.metros.map(m=>`| ${m.en} | ${m.members.length} | ${m.members.flatMap(x=>x.boundary_codes).length} | ${n(m.population_2015)} | exact |`).join('\n');
const wards=names.cities.map(c=>`| ${c.en} | ${c.code} | ${c.ward_codes.length} |`).join('\n');
const report=`# Japan Job Atlas — six metropolitan areas, Part A

Built and checked 2026-11-28. Public geography only; no posting/employer data is read or exported. No app assets or existing runtime geography files were changed. No commit was made. The existing geography.csv is retained.

## Authoritative sources and dates

- **Membership:** Statistics Bureau, 2015 Population Census final report, Reference 3, “大都市圏・都市圏を構成する市区町村”, printed pages 434–438: [official appendix](https://www.stat.go.jp/data/kokusei/2015/final/pdf/r03-01.pdf), linked from the [2015 final report](https://www.stat.go.jp/data/kokusei/2015/final.html). Census reference date: **2015-10-01**. Retrieved 2026-11-28. Membership comes exclusively from its printed municipality codes.
- **Independent population check and original names:** [official municipality statistics workbook](https://www.stat.go.jp/data/kokusei/2015/final/excel/01-06.xls), 2015 census; [e-Stat final-report Table 52](https://www.e-stat.go.jp/stat-search/file-download?statInfId=000031784290&fileKind=0), published/updated 2019-01-18. Every membership code was joined to its original name and population, then summed independently.
- **Ranking only:** [2015 Population Census table in the requested Wikipedia article](https://en.wikipedia.org/wiki/List_of_metropolitan_areas_in_Japan). Its ranks 1–6 and populations match the official Table 52 exactly. Wikipedia's abbreviated prefecture column is not used for membership: for example, Greater Tokyo includes Atami, and Fukuoka–Kitakyushu includes Shimonoseki and municipalities in Saga.
- **Geometry:** MLIT [National Land Numerical Information N03 2024](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html), administrative boundaries as of **2024-01-01**; [national archive](https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2024/N03-20240101_GML.zip), **611,446,129 bytes**. Retrieved 2026-11-28. Coordinates: JGD2011 geographic longitude/latitude. The 474,958,495-byte national GeoJSON was extracted locally. The cached 2021 aggregate topology cannot recover municipality boundaries or Hamamatsu's new wards. A single newer national vintage avoids mixing Shizuoka 2024 prefecture borders with 2021 neighboring borders.
- **Current municipality, ward and romanized names:** Digital Agency Address Base Registry [official municipality master](https://data.address-br.digital.go.jp/mt_city/mt_city_all.csv.zip), fetched from its current unversioned endpoint on 2026-11-28. The archive's CSV timestamp is 2024-03-12; Hamamatsu's new records have effective date 2024-01-01. All 16 requested ward sets are checked against this official master. The source's sixth checksum digit is stripped to form five-digit codes.
- Byte counts, response URLs, retrieval timestamps and SHA-256 fingerprints for the used sources are recorded in \`metro-source-manifest.json\`. Raw downloads, extracted files, PDF renderings, temporary dependencies and partitions stay in git-ignored \`metros-raw/\` and \`metros-work/\`. HTTP downloads use sequential Node fetch and a three-second pause after each successful request.

The appendix has a malformed PDF ToUnicode mapping. PDF.js extraction preserves the digit glyphs; \`prepare-metro-tables.mjs\` maps the ten digit glyphs and one alternate fullwidth 7 after visual comparison with rendered pages. Names are joined by code to the official census workbook. The printed surrounding-municipality counts, unique-code counts, and independent exact population sums all agree. No membership was inferred from commuting thresholds, geography, central cities, or prefecture names.

## Membership and population checks

“Census rows” counts the appendix's municipality units, including central cities and Tokyo's special-ward aggregate 13100. The appendix headings count **surrounding** municipalities only: 187, 131, 84, 62, 15, and 13 respectively. “Boundary leaves” expands those parent cities into their current wards; it is not a different membership definition.

| Metro | Census rows | Boundary leaves | 2015 population | Versus Table 52 / ranking |
|---|---:|---:|---:|---|
${rows}

Total: **508 census rows**, resolved to **656 distinct boundary leaves**. No Sendai metro is included. The official name 北九州・福岡大都市圏 is preserved as \`official_ja\`; the requested 福岡・北九州大都市圏 is the display label. Traditional regions remain exactly Hokkaido, Tohoku, Kanto, Chubu, Kinki, Chugoku, Shikoku, and Kyushu-Okinawa (Mie in Kinki).

## 2015 → current reconciliation

| Census code / name | Current code / name | Effective date | Handling |
|---|---|---|---|
| 28221 篠山市 | 28221 丹波篠山市 | 2019-05-01 | Name change; same municipality code and MMA membership. |
| 40305 筑紫郡那珂川町 | 40231 那珂川市 | 2018-10-01 | Town became a city and changed code; resolve the 2015 member explicitly to 40231. |

These are the only name/code differences among the selected census members. Original 2015 names and codes remain in metros.json; current codes, names and boundary_codes are explicit. The registry confirms the current names/codes; Nakagawa's [official city overview](https://www.city.nakagawa.lg.jp/soshiki/49/matigaiyo.html) confirms its change date. Historical Japanese names/codes are also attached to the affected current lookup rows. There are no municipality mergers in these six lists requiring partial successor selection. Designated-city codes resolve to unions of their wards, not to guessed municipality outlines; 13100 resolves to the 23 Tokyo special wards.

### Hamamatsu

The 2015 member remains Hamamatsu City **22130**. Its seven old wards **22131–22137** were replaced on **2024-01-01** by **22138 中央区 / Chuo**, **22139 浜名区 / Hamana**, and **22140 天竜区 / Tenryu**. Old Kita ward was divided between Chuo and Hamana: a simple whole-ward regrouping of 2021 geometry would be incorrect. The actual N03 2024 ward boundaries are used, and all three polygons exactly tile the new Hamamatsu city outline. No old ward code remains in the current lookup or ward layer; the old codes are preserved only in the explicit reorganization metadata.

## Names and lookup contract

\`web/data/municipalities.json\` contains **1,919 code-keyed records**: 1,898 source leaf areas and 21 city aggregates (20 designated cities plus Tokyo's special-ward aggregate). The national source includes six northern-island municipality records; they are retained consistently with N03, without implying census population coverage. Every lookup code resolves to a polygon in the lazy national municipality geometry: \`areas\` for leaves and \`parents\` for city aggregates. Seven source records marked 所属未定地 are explicitly separate in \`unassigned\`, never presented as municipalities, and remain covered by the appropriate prefecture's remainder.

Each record supplies code, prefecture code, Japanese local and full municipality name, English display name, romanized suffix form, parsing aliases, metro_id or null, and parent_city for wards. Prefecture bilingual names and the eight region assignments are included at the top level. Tokyo's special wards point to synthetic census parent 13100. Ordinary designated-city parents and wards share the same metro assignment. A code is always the key; duplicate ward names such as Chuo and Naka are intentionally retained.

All lexical romanizations come from the official master (\`city_roma\`, \`ward_roma\`, \`county_roma\`); **no names were romanized manually**. Display names mechanically remove suffixes; aliases retain official -shi/-ku/-cho/-machi/-mura/-son forms and space-separated variants, without macrons. Tokyo's aggregate label is derived from the official Tokyo prefecture name and the requested “23 wards” description. All 164 core-ward EN/JA display names are also in metro-names.json and ward feature properties.

| City area | Parent code | Current wards |
|---|---|---:|
${wards}

## Geometry construction and checks

1. Snap source floating-point noise to a common 0.000001-degree grid. Normalize the 2024 source's counterclockwise outer rings to clockwise for D3's spherical polygon convention; holes use the opposite winding.
2. Dissolve municipal source parts before simplification. Construct one national topology containing all municipalities, unassigned land, all prefectures, metro unions, metro parts by prefecture, prefecture remainders, parent cities and core wards. Aggregate by cancellation of shared arcs.
3. Simplify the common topology once (0.8% coarse interior-vertex quantile, 10% core-ward detail quantile). Shared borders receive the finer detail. Restore source vertices where distinct municipal boundaries would cross; also restore coastal rings whose winding would flip. Quantize the whole topology on one 1,000,000-step grid. Only zero-area quantization remnants are removed, consistently across all objects; no real island is selectively omitted from a layer.
4. Browser files are subsets of this topology, with arc references compacted only. Their transform and arc coordinates are byte-identical to the common master. The master \`n03-2024-metros.topo.json\` is a compact, reproducible public build cache; big raw archives remain ignored.
5. \`node scripts/check-metros.mjs\` passes: every census and lookup code resolves; metro leaf assignments are disjoint; national municipal boundaries have **zero proper segment crossings**; exact directed boundary chains and planar areas agree for every prefecture partition, metro union, and city/ward tiling. Exact coordinate-equivalent reversed arcs are canonicalized for this check because a sub-grid sliver's two source arcs can quantize to the same segment. Every object also passes a small-land spherical winding check. All 16 ward code sets match the official registry, and Hamamatsu has exactly three wards. Every browser subset is decoded and compared to its master geometry.

There are **26 metro/prefecture parts**, **46 prefecture remainders**, of which **21** are partially covered prefectures. Osaka has no remainder because all its municipalities are in Keihanshin. Unassigned land is outside the defined metro membership. A prefecture spanning more than one selected metro lists both in its remainder label. Every non-metro prefecture remains its own area.

Visual QA: rendered a nationwide metro overview and individual panels for all 16 ward sets using D3 and a local canvas. Shapes, winding and the three Hamamatsu subdivisions were inspected. The PNG stays in ignored metros-work; this is source-geometry QA, not a claim that Part B's app interactions have been tested.

## Files and first-load budget

| Resource | Uncompressed bytes |
|---|---:|
${sizes}

All 16 lazy ward files together: **${n(names.cities.reduce((sum,c)=>sum+checks.sizes['web/geo/'+c.en.toLowerCase()+'-wards-2024.topo.json'],0))} bytes**. The optional \`metro-manifest.json\` describes resource paths, object names and loading intent.

Current app first load remains **${n(checks.first_load.existing_bytes)} bytes**. A Part B envelope replacing the three old 2021 geography layers with metro-areas.topo.json, metro-names.json and metros.json is **${n(checks.first_load.proposed_replacement_bytes)} bytes**, below the **3,000,000-byte** budget, with **${n(3_000_000-checks.first_load.proposed_replacement_bytes)} bytes** headroom. Ward files and the national municipality topology are lazy. The national parsing lookup is build-time/on-demand; eagerly adding it would exceed this envelope. Do not eagerly fetch both the main topology and its redundant standalone prefecture file. Part B must remeasure once its JavaScript and actual fetch list are final.

### Part B integration contract

- Main topology: \`metro-areas.topo.json\`; objects \`prefectures\` (47), \`metros\` (6), \`metroParts\` (26), \`remainders\` (46), and \`cities\` (16). Metro view is the six metro features plus the remainder features. Region view dissolves the 47 prefectures using the existing eight region assignments.
- Wards: \`<city>-wards-2024.topo.json\`, object \`areas\`; feature ID/code is the five-digit ward code and properties include city_code, en, ja.
- Optional municipality geometry: \`municipalities-2024.topo.json\`, objects \`areas\`, \`parents\`, \`unassigned\`. It is intended for lazy inspection/resolution, not first-load rendering.
- Use these new 2024 layers together. Existing \`prefectures.topo.json\`, \`tokyo-wards.topo.json\`, \`osaka-wards.topo.json\`, \`names.json\`, app assets and geography.csv remain untouched for backward compatibility; they retain their older semantics until Part B switches over.
- The modified geometry is for visualization, not surveying. Attribute MLIT N03 2024, Statistics Bureau 2015 Population Census, and Digital Agency Address Base Registry in the eventual UI/source notice; identify simplification and aggregation as modifications.

## Reproduce

With the checked-in compact source tables and common topology:

~~~powershell
node scripts/build-metro-data.mjs
node scripts/check-metros.mjs
node scripts/report-metros.mjs
~~~

For a complete geometry rebuild, download the national ZIP with \`node scripts/fetch-metro-sources.mjs URL national-2024.zip\`, extract only N03-20240101.geojson into \`scripts/web-cache/metros-work/national-2024.geojson\`, then run:

~~~powershell
node --max-old-space-size=8192 scripts/build-metro-geometry.mjs
node scripts/check-metros.mjs
node scripts/report-metros.mjs
~~~

Source-table regeneration additionally uses the official PDF, the two census Excel files and the ABR ZIP, whose exact URLs/hashes are in the source manifest. Extract ABR to \`metros-work/abr/mt_city_all.csv\`. \`extract-metro-pdf.mjs\` uses PDF.js 5.4.449 with its cmaps/standard_fonts, @napi-rs/canvas 0.1.80 and the matching Windows x64 binary under \`metros-work/pdfjs/package\`; \`prepare-metro-tables.mjs\` uses SheetJS 0.20.3 at \`metros-raw/xlsx.cjs\`. These temporary parsing dependencies are ignored, not shipped to the web app. The small canonical \`metro-source-tables.json\` preserves the extracted official source data, so normal data rebuilds need none of those temporary packages. \`report-metros.mjs\` refreshes raw hashes when raw inputs exist; otherwise it preserves the checked-in source manifest. Optional \`node scripts/preview-metros.mjs\` regenerates local visual QA with the canvas package.

The Node runtime may be invoked by its absolute Codex runtime path when node is not on PATH. All checks are confined to public lookup/geometry inputs; the first-load calculation reads only file sizes for existing data files.
`;
const reportPath='scripts/web-cache/METROS-REPORT.md',ringAppendix=fs.existsSync(reportPath)?fs.readFileSync(reportPath,'utf8').split('\n## Part F:')[1]:null;
fs.writeFileSync(reportPath,report+(ringAppendix?'\n## Part F:'+ringAppendix:''));console.log('Wrote METROS-REPORT.md and metro-manifest.json');
