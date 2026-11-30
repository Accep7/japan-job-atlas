The round 7 border comes from a hand-drawn screenshot and its ordered red trace in
`prompts/`. Reproduce the registration from the repository root:

```sh
node web/tools/register-pan-border.mjs --write
```

The tool decodes RGB/RGBA PNG scanlines with Node's `zlib`, builds a land mask
(including dark prefecture strokes and blue fills), and rasterises the projected
land with an even-odd scanline fill. It first fits the supplied land bounding box
with one scale and two offsets, then searches those three parameters to maximise
mask intersection over union. There is no rotation or independent axis scaling.
The refinement scores every second pixel; the report scores every pixel.

The land set includes Rishiri, Tsushima, Goto and Yakushima. It excludes Okinawa,
the southern island chain beyond Yakushima, and Tokyo islands south of 34.13 N.
The same Tokyo exclusion applies to the image mask and coastline tests.

Final mask IoU is **92.50%**, up from **79.33%** for the bounding-box fit; Dice is
**96.10%**. Mask differences include antialiasing, labels and the coastline stroke.
The report contains the fitted scale/offset in unit-Mercator coordinates, all 87
registered trace points, and the adjusted 44-point border. The 44 points remove
small pen-stroke bends; a tapered northward adjustment near 139.5 E puts the arc
just north of Miyake-jima. `--write-config` additionally replaces `PAN_BORDER` in
`assets/config.js`; omit it to preserve subsequent hand edits.

Runtime uses a closed centripetal Catmull-Rom curve, densely sampled with the
retained projection. `?debug=border` shows that same polygon as a one-pixel red
line. The free viewport centre is clamped to its nearest point. Below 200%, a
country-fit guard limits panning; at 100% it returns to the neutral camera (or the
nearest border point if overlays would put that camera's visible centre outside).
Only gestures receive resistance. D3's 150 ms wheel idle and mouse/touch release
start a cancellable 250 ms timeout-driven spring; buttons, keyboard, explicit
fits and resizes use the hard constraint.

Round 7b smooths the registered sketch to a 69.6 km minimum ground radius and
adds zoom-adaptive effective limits. The debug view now uses solid red for the
effective curve and faint dashed red for the sketch. See [ROUND7B.md](ROUND7B.md)
for the construction, reproduction commands, all measurements, and the
unattainable low-zoom land-share targets.
