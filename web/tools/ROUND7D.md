Round 7d — 2026-11-28

The previous round 7c curve is preserved byte-for-byte as `PAN_BORDER_SKETCH`.
`ADAPTIVE_PAN_LIMIT` remains false. The new `PAN_BORDER` has 60 controls.
Debug mode draws the actual new constraint in solid red and the old border
as a faint dashed red comparison, independently of the adaptive flag.

Niijima's centroid, calculated from its polygon in the shipped prefecture
topology, is **139.2667465 E, 34.3768504 N**. Minimising great-circle distance
on the dense old spline gives **N = 39.0607058 km**, with the nearest old point
at **139.4282093 E, 34.0519333 N**. The new border passes **3.5924 km south of
the centroid** (the centroid is inside), within the requested 5 km tolerance.

The builder samples the old spline at 3,000 positions, calculates inward
bearings from its Mercator tangents (Mercator is conformal), and travels the
requested kilometres along those bearings using spherical destination
equations. South/west offsets are N; north offsets are N/2 = 19.53035 km.
The west transition crosses the original border at 38.05 N / 136.11849 E;
the Pacific transition crosses at 37.4 N / 142.56949 E. Each uses smoothstep
over +/-70 km of original ground arc length. A periodic Gaussian smoothing
pass (nominal sigma 45 km), followed by curvature-weighted resampling, fits
60 controls to the offset. The application retains its original dense
centripetal Catmull–Rom evaluation. Its minimum local ground radius is
**65.085 km**, near 146.98251 E / 43.72273 N. The actual dense production
ring passes the segment-intersection audit. Rounding controls to seven
decimal places is included in all final measurements.

The following measurements start at the nearest old-border point to each
listed coastal anchor, then measure to the new dense curve. They all meet
the requested +/-20% tolerance.

| Anchor (lon, lat) | Measured inward offset | Target |
| --- | ---: | ---: |
| Kii (135.8, 33.45) | 37.38 km | 39.06 km |
| West Kyushu (129.55, 32.6) | 41.94 km | 39.06 km |
| South Shikoku (133.1, 32.8) | 35.47 km | 39.06 km |
| Sanriku (141.9, 39.3) | 18.67 km | 19.53 km |
| East Hokkaido (145.6, 43.3) | 21.50 km | 19.53 km |

Containment uses the four largest merged polygons for Hokkaido, Honshu,
Shikoku and Kyushu, and retains all other coast polygons within 10 km of
them. Okinawa, Miyake-jima and southern Tokyo islands are excluded as before.
**No main-island or near-shore coastline vertices fall outside**; no local
outward correction or additional 5 km recovery margin was necessary. Exact
dense production-curve containment and coast access at k=8/32/80 are covered
by `tests/round7.mjs`. The reporting audit uses 4,000 arc-length samples;
its offshore distances are approximate to a few hundredths of a kilometre.

These distant offshore polygons are partly or wholly outside. Positions are
polygon centroids; distances are the maximum outside distance of the shipped
coastline vertices, not distance from the centroid. All are over 10 km from
the four main islands. Niijima's southern edge being slightly outside is
consistent with its centre being approximately on the border.

| Approximate place | Centroid (lon, lat) | Maximum outside |
| --- | --- | ---: |
| Yakushima, southern coast | 130.52209, 30.33916 | 7.32 km |
| Niijima, southern edge | 139.26675, 34.37685 | 1.28 km |
| Kozushima | 139.14792, 34.21450 | 11.20 km |
| Shikinejima, southeast edge | 139.21135, 34.32541 | 0.71 km |
| Islet south of Niijima | 139.27757, 34.32584 | 2.22 km |
| Offshore island southwest of Goto | 128.39948, 32.04531 | 9.58 km |
| Offshore island southwest of Goto | 128.35170, 31.99998 | 14.15 km |
| Offshore islet southwest of Goto | 128.36201, 32.01152 | 12.51 km |
| Offshore islet southwest of Goto | 128.37259, 32.02718 | 11.31 km |

Reproduction from the repository root:

```sh
node web/tools/offset-pan-border.mjs          # Recalculate and print the audit
node web/tools/offset-pan-border.mjs --write  # Regenerate controls and JSON report
node --test web/tests/*.mjs
node scripts/verify-web.mjs
```

The complete numeric report is in `round7d-offset.json`. The offset tool is
build/test-only and does no work during application input. Existing visible
box, rubber band, spring-back, hard programmatic clamp and all zoom behavior
remain unchanged. Native browser painting/touch QA was not performed.
