# Production geography (2024)

The app uses `metro-areas.topo.json` (including its byte-identical 2024 prefectures) and the 16 lazily loaded `*-wards-2024.topo.json` files. `prefectures-2024.topo.json` is the standalone equivalent and is not redundantly downloaded. Membership is the six 2015 Census MMAs; names and aliases use the Digital Agency Address Base Registry. Municipality lookup is build-time/on-demand; the national municipality topology is lazy and is not required to render the map. All layers are simplified and aggregated modifications of MLIT N03 2024, on one shared topology. Full sources, dates, reconciliation and exact topology checks: [Part A report](../../scripts/web-cache/METROS-REPORT.md).

Location-name ambiguity uses [2020 Census population basic tabulation, table 1-1](https://www.e-stat.go.jp/stat-search/files?stat_infid=000032142402), retrieved 2026-11-28. `municipalities.json` stores `population_2020` and its source separately from the 2015 metro membership populations. Current-2020 municipality rows are used, excluding old-municipality breakdowns; newly reorganized 2024 Hamamatsu wards have null historical populations. Municipality kind comes from the official registry. Prefecture `in_metro`/`metros` fields derive from code membership, independently of display labels.

The following describes the retained historical test fixtures; the app no longer loads them.

# Map sources and processing

All 47 prefectures and the 23 Tokyo / 24 Osaka City wards now derive from the same [MLIT National Land Numerical Information, Administrative Areas N03 (2021)](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2021.html) national archive. Source date: 2021-01-01; checked/downloaded 2026-11-27. Coordinates: JGD2011 geographic longitude/latitude.

[National ZIP](https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2021/N03-20210101_GML.zip): 500,055,996 bytes. The extracted GeoJSON is 688,544,253 bytes. ZIPs, extracted originals and temporary per-prefecture partitions are git-ignored. Only the compact derived national topology and pinned build dependencies/licenses are retained as build inputs. SmartNews caches and round 3 Tokyo/Osaka detail caches remain historical comparison inputs, not production geometry inputs.

## Processing and topology

1. Stream the national GeoJSON into prefecture partitions (the source occasionally interleaves disputed areas). Snap floating-point noise to one national 0.000001-degree grid before detecting shared arcs.
2. Dissolve every prefecture's municipalities, including unassigned land, **before simplification**. This ordering fixes round 3's hundreds of tiny artificial interior rings: simplifying almost-identical municipal boundaries separately had expanded microscopic source discrepancies into visible closed outlines. Dissolve each ward's parts in the same way.
3. Build one topology with topojson-server 3.0.1 for all prefectures and wards. Omit only tiny offshore context polygons below 0.00001 square degrees that have no shared arc; keep every ward polygon and every shared boundary, including enclaves.
4. Simplify shared arcs with topojson-simplify 3.0.3. Tokyo/Osaka prefectures and wards retain at least 10% of nonessential vertices, with a threshold no coarser than round 3's original municipal-source threshold. Other arcs retain approximately 0.5%. A shared border uses the finer detail on **both** sides. Quantize the whole topology together to 1,000,000 steps. Check all prefecture segments for crossings using a spatial index; restore original vertices on affected arcs and repeat until planar. This catches overlaps near junctions that shared-arc simplification alone does not prevent. Remove zero-area rings/polygons and zero-length arcs collapsed by quantization.
5. Compact each browser resource by remapping arc references only. Coordinates, arc orientation and the common quantization transform do not change. Consequently Tokyo?Kanagawa, Tokyo?Saitama, Osaka?Hyogo and all other land borders use literally identical arcs. Ward/prefecture coastlines also use the same arcs. No mixing or visual snapping of different boundary sources occurs.

Tokyo retains one small Kanagawa enclave near Machida; Osaka has no interior prefecture holes. Genuine single-prefecture water holes remain. Regressions verify the enclave's arcs belong to the other prefecture, all known land-neighbour pairs share arcs, shared nonzero arcs have opposite orientation, national dissolve has no inter-prefecture sliver wider than a quantization step, and ward/prefecture common arcs are byte-identical across resources.

Below 2500% zoom the browser draws only the merged Tokyo special-ward / Osaka City perimeter over the continuous prefecture fill. Individual wards have display:none, so neither fills nor strokes can leak during a transition. At WARD_SPLIT_ZOOM = 25 real ward shapes/borders and labels appear. The faded city-name decoration also begins at this threshold; its centre and width follow the whole mainland prefecture (including Tokyo's Tama), with offshore islands excluded from label placement. It stays behind the ward labels. Prefecture labels and bilingual names are unchanged.

All three compact map resources still load eagerly within the **3,000,000-byte uncompressed first-load budget**, including data, scripts, styles and vendors. Run scripts/verify-web.mjs for exact current sizes. There is no ward-fetch delay at the threshold.

Regions and metro groups dissolve the same prefecture arcs in the browser. Mie belongs to Kinki; Kyushu includes Okinawa. Greater Tokyo and Keihanshin use whole prefectures. Main-island framing excludes distant islands outside 128?146? E / 30?45.7? N. Okinawa is a fixed, labelled screen-space inset with a reserved bottom shelf. Largest mainland polygons anchor labels/targets. These modified boundaries are for visualization, not surveying or territorial determinations.

## Reuse terms

Source: ?????????????????????2021????????????????????????????

N03 2021 is open data under the applicable MLIT terms. The [current MLIT terms](https://nlftp.mlit.go.jp/ksj/other/agreement.html), effective 2026-03-23, apply [Public Data License 1.0](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0), requiring source attribution and identification of modifications. Original Government of Japan Standard Terms 2.0 / N03 open-data terms are compatible with CC BY 4.0. Source and modification notices appear in the bilingual About dialog; no endorsement is implied. The older [SmartNews](https://github.com/smartnews-smri/japan-topography) comparison caches require original MLIT attribution and are not labelled MIT.

## Reproduce

From the repository root, use the supplied Node executable if system Node is unavailable:

~~~powershell
node scripts/http.mjs https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2021/N03-20210101_GML.zip scripts/web-cache/N03-20210101_GML.zip
# Expand-Archive is sufficient; only the GeoJSON is needed by the build.
Expand-Archive -LiteralPath scripts/web-cache/N03-20210101_GML.zip -DestinationPath scripts/web-cache/n03-national -Force
node --max-old-space-size=8192 scripts/prepare-web-geo-national.mjs scripts/web-cache/n03-national/N03-20210101_GML/N03-21_210101.geojson
node scripts/build-web-geo.mjs
node scripts/build-web-data.mjs
node --test web/tests/*.mjs
node scripts/verify-web.mjs
~~~

An existing compact cache only requires the last four commands (omit preparation). The helper scripts/geo-topology.mjs checks for inter-prefecture segment crossings and compacts topology objects without changing arc coordinates. The older prepare-web-geo-detail.mjs is retained for reproducing round 3 only.

names.json retains all JIS and bilingual names. build-web-data.mjs augments it with reviewed other-city ward names and regenerates match-report.json; run it after the geography build. Null, unspecified and remote ward categories stay outside ward shapes. Other-city wards remain outside the two ward explorers.

## Part K — W09 lakes (terms checked 2026-11-29)

The unversioned requested listing currently returns the generic site page. The [versioned national listing](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html) lists **W09-05_GML.zip (2005)**, national, JGD2000 longitude/latitude, as its latest/only national file. Dataset licence: **商用可**. The listing links [the old National Land Information agreement](https://nlftp.mlit.go.jp/ksj/other/agreement_02.html); the current general agreement explicitly routes 商用可 datasets to those terms. Commercial and non-commercial redistribution of original and processed data is permitted with source and processor identification. Preserve licence and limitations when redistributing; no warranty or endorsement. This permits this public non-commercial portfolio. Cached listing and terms remain with the raw build inputs.

Attribution: 「国土数値情報（湖沼データ、2005年）」（国土交通省） https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html （2026年11月29日取得）を加工して作成。加工：Japan Job Atlas（湖沼の選別、簡略化、TopoJSON化）。

English: Derived from MLIT National Land Numerical Information, Lakes W09 (2005), retrieved 2026-11-29. Selected, simplified and converted to TopoJSON by Japan Job Atlas. This is a visualization, not a survey product. Source has spatial and temporal limitations; see the linked agreement. The source listing records GSI approval 平27情使、第585号 for its source numerical maps.
