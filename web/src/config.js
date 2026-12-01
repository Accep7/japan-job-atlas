// Application constants and calibrated map parameters.

export const APP_NAME = 'Japan Job Atlas';

// Upper limit on rows in one uploaded CSV (Use your own data).
export const MAX_IMPORT_ROWS = 10_000;

export const DEFAULT_SUBJECT = {
  type: 'occupation',
  label: {
    en: 'Selected role',
    ja: '対象職種',
  },
};

export const MAX_ZOOM = 80;
export const WARD_SPLIT_ZOOM = 25;
// Relative to the retained fit projection, matching the zoom readout (10 = 1000%).
export const SPLIT_FLOOR_ZOOM = 10;

// After the last wheel tick, wait this long before the full map redraw (labels, borders).
export const SETTLE_AFTER_WHEEL_MS = 200;
// Municipality belts around core cities: 0 = merged, 1 = immediate neighbours, 2 = both rings.
export const SPLIT_RINGS = 1;
// Maximum posting cards rendered per page in the Area Insights panel.
export const POSTINGS_PAGE_SIZE = 30;

export const AREA_GHOST_PRESET = {
  case: 'upper',
  letterSpacing: 0.65,
  weight: 350,
  size: 1,
  opacity: 0.18,
  tint: false,
  spread: true,
};

export const CITY_GHOST_PRESET = {
  case: 'title',
  letterSpacing: 0.08,
  weight: 600,
  size: 0.72,
  opacity: 0.29,
  tint: true,
  spread: false,
};

// Placement overrides for curved background watermarks.
// Unlisted areas use their mainland's principal axis. Directions are screen-space.
export const GHOST_LAYOUT = {
  Tokyo: { en: 'Tokyo', ja: '東京' },
  Osaka: { en: 'Osaka', ja: '大阪市' },
  'Tokyo-remainder': { direction: [1, 0.55] },
  'Osaka-remainder': {
    wrapAround: { side: 'east', maxTurn: 30, maxGlyphTurn: 8, margin: 0.5 },
  },
};

// Curvature-smoothed offshore pan boundary (60 controls, >= 60 km ground curvature radius).
// Evaluated via closed centripetal Catmull-Rom in projected map coordinates.
export const PAN_BORDER = [
  [141.3397294, 45.7594523],
  [140.6111632, 45.5701899],
  [139.8423055, 45.1516376],
  [139.2454451, 44.6199062],
  [138.8868932, 44.0115306],
  [138.7719792, 43.315994],
  [138.8210465, 42.4434299],
  [138.8954718, 41.5215546],
  [138.8590071, 40.7037082],
  [138.6368862, 39.9381033],
  [138.2213556, 39.2499796],
  [137.616247, 38.6776995],
  [136.7418353, 38.1249766],
  [135.8586881, 37.5438932],
  [134.9523007, 37.1049345],
  [133.8855885, 36.7200415],
  [132.812164, 36.4309538],
  [131.638728, 36.2133062],
  [130.5559051, 35.9581844],
  [129.650147, 35.6071405],
  [129.075784, 35.1621146],
  [128.6888181, 34.4926259],
  [128.4704169, 33.6405361],
  [128.3948304, 32.719052],
  [128.5242217, 31.9195591],
  [128.887512, 31.2208492],
  [129.4599139, 30.6950263],
  [130.2256478, 30.3541684],
  [131.0701289, 30.2482812],
  [131.8513248, 30.3875791],
  [132.5058208, 30.7891641],
  [133.2314209, 31.5228058],
  [133.9599355, 32.1780567],
  [134.8145994, 32.6880917],
  [135.803236, 33.0924795],
  [136.9083921, 33.4039595],
  [137.886796, 33.7183558],
  [138.8795088, 34.1922159],
  [139.9065261, 34.5905085],
  [140.6098783, 34.9991898],
  [141.2215298, 35.6435346],
  [141.7194583, 36.4241488],
  [142.1691685, 37.331946],
  [142.4283216, 38.1045569],
  [142.4902684, 38.9772088],
  [142.524594, 39.9041266],
  [142.6924197, 40.6528785],
  [143.08643, 41.2490114],
  [143.7917193, 41.8375727],
  [144.6491452, 42.4192905],
  [145.5575492, 42.8691997],
  [146.474514, 43.3089133],
  [146.9830441, 43.7235071],
  [147.0891546, 44.1168158],
  [146.8726206, 44.5292255],
  [146.3515446, 44.8381335],
  [145.4329387, 45.0644734],
  [144.29047, 45.2462235],
  [143.2210189, 45.5089539],
  [142.2095669, 45.7233785],
];
