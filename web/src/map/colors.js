// Fluent blue choropleth palettes, contrast-safe label ink, and color interpolation.

export const PALETTES = {
  light: {
    background: '#f3f2f1',
    context: '#ebeae6',
    zero: '#e1dfdd',
    border: '#faf9f8',
    ramp: ['#c7e0f4', '#0078d4', '#004578'],
  },
  dark: {
    background: '#1b1a19',
    context: '#252a2d',
    zero: '#3b3a39',
    border: '#252423',
    ramp: ['#536879', '#3e80b7', '#2899f5'],
  },
};

function parseHexRgb(hex) {
  return hex.match(/[\da-f]{2}/gi).map((v) => parseInt(v, 16));
}

function rgbChannels(colour) {
  if (colour.startsWith('#')) return parseHexRgb(colour);
  const scale = colour.includes('%') ? 2.55 : 1;
  return colour
    .match(/[\d.]+/g)
    .slice(0, 3)
    .map((n) => Number(n) * scale);
}

/**
 * Preserve fractional RGB channels along the dark ramp so small count increments
 * do not suffer backwards chroma steps from 8-bit rounding.
 */
export function darkRamp(t) {
  const stops = PALETTES.dark.ramp.map(parseHexRgb);
  const position = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(position));
  const frac = position - idx;
  const channels = stops[idx].map(
    (v, k) => `${Number((((v + (stops[idx + 1][k] - v) * frac) / 255) * 100).toFixed(5))}%`
  );
  return `rgb(${channels.join(', ')})`;
}

export function lightenFill(colour) {
  const hex = rgbChannels(colour)
    .map((n) => Math.round(n + (255 - n) * 0.14).toString(16).padStart(2, '0'))
    .join('');
  return `#${hex}`;
}

export function luminance(colour) {
  const linear = rgbChannels(colour).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

export function labelInk(fill) {
  return luminance(fill) > 0.179
    ? { fill: '#000000', halo: '#ffffff' }
    : { fill: '#ffffff', halo: '#201f1e' };
}

export function ghostInk(fill, isCity = false) {
  const ink = labelInk(fill).fill;
  if (!isCity) return ink;
  return ink === '#000000' ? '#172c36' : '#e9f4ff';
}

export function createColorScale(maxCount, isDark, d3Lib = globalThis.d3) {
  const palette = PALETTES[isDark ? 'dark' : 'light'];
  const interpolator = isDark ? darkRamp : d3Lib.piecewise(d3Lib.interpolateRgb, palette.ramp);
  const ramp = d3Lib.scaleSequentialLog(interpolator).domain([2, Math.max(2.001, maxCount + 1)]);
  return {
    palette,
    colour: (count) => (count > 0 ? ramp(count + 1) : palette.zero),
  };
}
