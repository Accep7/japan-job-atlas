Round 7b uses a ladder at k = 1, 2, 4, 8, 16, 32, 64, 80. The first two
levels retain the smoothed sketch. Later levels use a 65% box-coverage contour
from the actual land raster, with a connected inland route across the four main
islands supported by a 35 km morphological closing. Southern Tokyo islands and
Okinawa do not enter this calculation. Periodic Gaussian smoothing uses 18% of
the visible width at each level. Equal-arc samples, aligned at the northern end,
blend with smoothstep in log zoom. Every polygon stays within the sketch.

The family is prepared on layout, with debounced ResizeObserver updates for the
measured header and panels. Preparing it updates the debug path without moving
the camera. Pointer input does no raster work. A four-entry cache bounds retained
layout data. Hard programmatic projection is idempotent; gestures track a local
boundary arc to avoid the discontinuous nearest-point switches possible outside
any non-convex polygon. Release springs to that same tracked target.

The implementation uses screen-relative smoothing plus arc tracking instead of
requiring every adaptive connector to have a geometric radius of half the screen
width. Thin connectors can have smaller radii. The explicit 60 km geometric
minimum applies to the sketch and is tested over its entire sampled spline.

Measurements use a 1440 × 900 stage and the unobscured box (200,160)–(1200,810),
1000 × 650 px. Land area is measured independently by clipping the actual vector
land polygons to each visible rectangle, subtracting holes. All 96 uniformly
spaced positions enter every median: **no strait or island-end exclusions**.
Every sample's coordinates and land fraction are in
[round7b-measurements.json](round7b-measurements.json).

| Zoom k | Median land share | Result |
| --- | ---: | --- |
| 1 | 5.11% | Country-fit / preserved-sketch exception |
| 4 | 25.34% | Visible box too large for 55% coverage |
| 16 | 63.86% | Within 55–75% |
| 32 | 64.94% | Within 55–75% |
| 80 | 64.86% | Within 55–75% |

The low-zoom targets conflict with the requested retained projection and sketch:
at k=1, even putting **all** retained land into the box would cover only 6.30%.
At k=4, the raster maximum over every candidate box centre is 46.40% (the exact
maximum is recorded in the JSON). Tests explicitly assert these geometric
exceptions rather than pretending they meet 55–75%. The k=1 country-fit guard
also means its sketch limit cannot be reached by ordinary panning.

The 60 diagonal paths at k=8/32/80 near Ibaraki and the Pacific Tohoku/Hokkaido
bend have a maximum heading change of 18.71° per 100 px of input and a maximum
step of 2.00 px for 2 px input. Wheel tests cover both directions in 0.25 steps,
plus ±0.000001 around every ladder junction; maximum adaptive correction in the
quarter-step tests is 11.78 px. Connectivity is checked at 32/80 along both the
Kyushu–Hokkaido route and the Shikoku connection. Additional coverage checks use
1440×900, 680×650 and 375×520 visible boxes. Small-prefecture fits include Kagawa,
Tokyo and Osaka at the zoom required to frame each primary polygon, up to 80.

The original sketch's minimum ground radius was 15.82 km near its northern
closure. The final spline's minimum is **69.60 km**. The Pacific Tohoku/Hokkaido
bend improves from 109.32 to 139.53 km; the west Kyushu/Kanmon region from 133.74
to 163.85 km; south Honshu/Kii from 161.15 to 241.29 km. No retained coastline
vertices fall outside. Locations and exact values are in
[round7b-curvature.json](round7b-curvature.json).

Reproduce from the repository root:

```sh
node web/tools/smooth-pan-border.mjs --report
# Add --write to regenerate PAN_BORDER from the registered sketch.
BORDER_REPORT=1 node --test web/tests/round7b.mjs
node --test web/tests/*.mjs
node scripts/verify-web.mjs
```

In PowerShell, set `$env:BORDER_REPORT='1'` before the test command instead.
`?debug=border` shows the effective curve in solid red and the sketch in faint
dashed red. Both use screen-space strokes and cannot intercept input.
