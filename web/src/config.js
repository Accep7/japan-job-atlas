// Application constants and calibrated map parameters.

export const APP_NAME = 'Japan Job Atlas';

// Upper limit on rows in one uploaded CSV (Use your own data).
export const MAX_IMPORT_ROWS = 10_000;

export const DEFAULT_SUBJECT = {
  type: 'occupation',
  label: {
    en: 'Selected role',
    ja: '対象職種',
    ru: 'Выбранная профессия',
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
  Tokyo: { en: 'Tokyo', ja: '東京', ru: 'Токио' },
  Osaka: { en: 'Osaka', ja: '大阪市', ru: 'Осака' },
  'Tokyo-remainder': { direction: [1, 0.55] },
  'Osaka-remainder': {
    wrapAround: { side: 'east', maxTurn: 30, maxGlyphTurn: 8, margin: 0.5 },
  },
};

// Pan limit: the centre of the visible map stays inside a rectangle around the
// mainland, grown on each side by this share of the mainland's width and height.
export const PAN_LIMIT_MARGIN = 0.05;
// After a pan or zoom that leaves only sea in view, glide back until the nearest
// coast sits this share of the visible box's shorter side inside its edge.
export const GLIDE_INSET = 0.2;
// Islands drawn smaller than this share of the visible box's shorter side do not
// count as land for that check (Tsushima counts from ~200%, Izu Oshima from ~900%).
export const GLIDE_MIN_LAND = 0.06;
// Reach from land: the centre of the visible map stays within this share of the visible
// box's shorter side of land, so some coast always stays in view (at 0.35 at least 15% in
// from the edge). Applied from just above 100% on, inside the PAN_LIMIT_MARGIN rectangle.
export const PAN_REACH = 0.35;
export const GLIDE_MS = 450;
