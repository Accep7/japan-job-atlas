// Interactive D3 + TopoJSON choropleth map controller.
// Handles projection, overscanned GPU-composited pan/zoom, viewport culling,
// semantic zoom splits, shared-arc borders, lake masks, curved area watermarks,
// collision-free labels, pan limits, camera flights, and fast-path data updates.

import {
  AREA_GHOST_PRESET,
  CITY_GHOST_PRESET,
  GHOST_LAYOUT,
  GLIDE_INSET,
  GLIDE_MIN_LAND,
  PAN_REACH,
  GLIDE_MS,
  MAX_ZOOM,
  PAN_LIMIT_MARGIN,
  SETTLE_AFTER_WHEEL_MS,
  SPLIT_FLOOR_ZOOM,
  SPLIT_RINGS,
  WARD_SPLIT_ZOOM,
} from '../config.js';
import {
  areaRows,
  groupCounts,
  visibleAreaCounts,
} from '../data/analytics.js';
import { localName } from '../i18n.js';
import {
  cityHasPrefectureName,
  displayCityName,
  displaySliverOwners,
  fillSplitThresholds,
  locate,
  locationByCode,
  municipalityName,
  placeTitle,
} from '../data/geography.js';
import {
  animateCamera,
  glideToLand,
  landIndex,
  panLimit,
  panRect,
  rubberBand,
  springBack,
} from './camera.js';
import {
  ghostGlyphLayout,
  insideRings,
  labelAnchor,
  prefectureBaseline,
} from '../geo/polygon.js';
import {
  arcIds,
  arcMesh,
  buildBorderTopology,
  layerFeatures,
  fitGeometry,
  mainLand,
  partitionTopology,
  primaryPolygon,
  subtractAreas,
} from '../geo/topology.js';
import { createColorScale, ghostInk, labelInk, lightenFill } from './colors.js';
import {
  areaNameVisibility,
  areaTarget,
  cityStageZoom,
  countryLayout,
  dataBounds,
  fitData,
  placeLabels,
  semanticOpacity,
  visibleBox,
} from './layout.js';

function isReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isDarkTheme(theme) {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

function ringBox(ring) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return [[minX, minY], [maxX, maxY]];
}

function featurePolys(feature, proj) {
  const raw = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  return raw.map((poly) => poly.map((r) => r.map(proj)));
}

/**
 * Attach accessible keyboard button activation (Enter on keydown, Space on keyup).
 */
function bindKeyboardButton(selection, onActivate) {
  selection
    .on('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        onActivate(event);
      } else if (event.key === ' ') {
        event.preventDefault();
      }
    })
    .on('keyup', (event) => {
      if (event.key === ' ') {
        event.preventDefault();
        onActivate(event);
      }
    });
}

export function createMapController({
  state,
  topologies,
  loadJson,
  t,
  isMobile,
  onSelectArea,
  onCloseDetails,
  onDetailsRefresh,
  onQuickAreasUpdate,
  regionBreakdownNote,
}) {
  const borderTopoCache = new Map();
  const cityLoads = new Map();
  const labelMetricsCache = new Map();

  let ringLoad = null;
  let subprefectureLoad = null;
  let lakeLoad = null;
  // While the background preload runs, arriving files do not each trigger a redraw;
  // one redraw follows when everything is in (and the map is still).
  let quietLoads = false;
  let preloadPromise = null;
  // Idle-time label warm-up for the current scene (cancelled when the scene is rebuilt).
  let warmHandle = null;
  const idle =
    typeof requestIdleCallback === 'function'
      ? (fn) => requestIdleCallback(fn, { timeout: 1000 })
      : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 16);
  const cancelIdle = (handle) =>
    typeof cancelIdleCallback === 'function' ? cancelIdleCallback(handle) : clearTimeout(handle);

  let mapFrame = null;
  let zoomState = d3.zoomIdentity;
  let zoomBehavior = null;
  let stopSpring = () => {};
  let stopCamera = () => {};
  let cameraApplying = false;
  let cameraFlying = false;
  let mapGestureActive = false;
  let lastMapMotion = 0;

  let geometryRenderTimer = null;
  let geometryRenderPending = false;
  let settleLabelTimer = null;
  let renderedLabelZoom = d3.zoomIdentity;

  // Live partition state (shared with details panel & naming rules).
  let visibleMunicipalities = new Set();
  let visibleCities = new Set();
  let subprefecturesVisible = false;
  let splitMetros = new Set();
  let separateIslands = new Set();

  // Bound per-render helpers & fast-path scene handle.
  let activeScene = null;
  let drawLabelsImpl = () => {};
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let zoomToDataImpl = () => {};
  let fitSelectionImpl = () => {};
  let updateQuickChipsImpl = () => {};
  let invalidateStageRectImpl = () => {};

  function setSeparateIslands(codes) {
    separateIslands = new Set(codes);
  }

  function getPartitionState() {
    return {
      municipalities: visibleMunicipalities,
      cities: visibleCities,
      subprefectures: subprefecturesVisible,
    };
  }

  function coreCode(city) {
    return state.names.cities.find((c) => c.code === city || c.en === city)?.code || null;
  }

  function selectionCode(name, city, selectionView, code) {
    if (code) return code;
    if (city) {
      return state.names.wards.find((w) => w.parent_city === coreCode(city) && w.en === name)?.code || null;
    }
    if (selectionView === 'city') return coreCode(name);
    if (selectionView === 'prefecture') {
      return state.names.prefectures.find((p) => p.en === name)?.code || null;
    }
    return null;
  }

  function isShownAsRemainder(area, areaView = state.view) {
    if (area.whole || !['prefecture', 'metro_area', 'subprefecture'].includes(areaView)) {
      return false;
    }
    const metro = areaView === 'metro_area' && state.names.metros.find((m) => m.en === area.name);
    const rest = state.names.remainders?.find((r) => r.en === area.name);
    const pref = state.names.prefectures.find((p) => p.code === area.code || p.en === area.name);
    if (!metro && !pref && areaView !== 'subprefecture') return false;
    if (areaView === 'metro_area' && !metro && (rest?.metro_ids?.length || pref?.in_metro === 'partial')) {
      return true;
    }
    if (areaView !== 'subprefecture' && pref?.code === '01' && subprefecturesVisible && state.view !== 'region' && !state.drill) {
      return true;
    }
    return state.geography.some((g) => {
      const code = g.municipality_code;
      if (!code || separateIslands.has(code)) return false;
      const isMember =
        areaView === 'subprefecture'
          ? g.subprefecture?.code === area.code
          : metro
            ? g.metro_area === metro.en
            : g.prefecture_code === pref.code;
      if (!isMember) return false;
      return (
        visibleMunicipalities.has(code) ||
        visibleCities.has(code) ||
        visibleCities.wards?.has(code) ||
        (areaView === 'subprefecture' && state.view === 'metro_area' && g.metro_area === 'Sapporo')
      );
    });
  }

  function insightTitle(name, city = null, selectionView = state.view, code = null, whole = false) {
    const resolvedCode = selectionCode(name, city, selectionView, code);
    const rest = state.names.remainders?.find((r) => r.en === name);
    const effectiveView = city ? 'ward' : selectionView;
    return placeTitle(
      {
        name,
        city,
        view: effectiveView,
        code: resolvedCode,
        remainder: !whole && isShownAsRemainder({ name, code: resolvedCode }, effectiveView),
        prefecture: rest?.prefecture,
      },
      state.lang,
      state.names,
      state.geography
    );
  }

  function areaName(name, city = null, code = null, whole = false) {
    if (code) {
      const sub = state.geography.find((g) => g.subprefecture?.code === code)?.subprefecture;
      if (sub) return insightTitle(name, null, 'subprefecture', code, whole).line1;
      const muni = locationByCode(code, state.geography);
      if (muni) {
        if (!muni.ward_code) return municipalityName(muni, state.lang);
        const ward = muni.wards.find((w) => w.code === code);
        return ward ? localName(ward, state.lang) || muni.ward : muni.ward;
      }
    }
    const pool = city
      ? state.names[city]
      : [...state.names.prefectures, ...state.names.regions, ...state.names.metros, ...(state.names.remainders || [])];
    const entry = pool?.find((n) => n.en === name);
    const label = entry ? localName(entry, state.lang) : name;
    if (!city && isShownAsRemainder({ name, code, whole }, state.view)) {
      return { ja: `${label}（その他）`, ru: `${label} (остальная часть)` }[state.lang] || `Rest of ${label}`;
    }
    return label;
  }

  const mapName = (name, city = null, code = null) => areaName(name, city, code, true);

  function flushGeometryRender() {
    clearTimeout(geometryRenderTimer);
    geometryRenderPending = false;
    if (!mapFrame) return;
    mapFrame.labelAnchors = new Map();
    mapFrame.ghostAreas = {};
    mapFrame.ghostLayouts = new Map();
    mapFrame.ghostBaselines = {};
    render();
  }

  function scheduleGeometryReady(immediate) {
    geometryRenderPending = true;
    if (immediate && !cameraFlying) {
      flushGeometryRender();
      return;
    }
    clearTimeout(geometryRenderTimer);
    const wait = (delay) => {
      geometryRenderTimer = setTimeout(finish, delay);
    };
    const finish = () => {
      const remaining = 400 - (Date.now() - lastMapMotion);
      if (cameraFlying || mapGestureActive || remaining > 0) {
        wait(Math.max(50, remaining));
        return;
      }
      flushGeometryRender();
    };
    wait(400);
  }

  async function ensureRings() {
    if (topologies.rings) return topologies.rings;
    if (!ringLoad) {
      ringLoad = loadJson(`geo/${state.manifest.rings.url}`)
        .then((topo) => {
          topologies.rings = topo;
          if (!quietLoads && !state.drill && state.view !== 'region') drawLabelsImpl();
          return topo;
        })
        .catch((err) => {
          ringLoad = null;
          console.error(err);
          return null;
        });
    }
    return ringLoad;
  }

  async function ensureSubprefectures(immediate = true) {
    if (topologies.subprefectures) {
      if (immediate && geometryRenderPending && !cameraFlying) flushGeometryRender();
      return topologies.subprefectures;
    }
    if (!subprefectureLoad) {
      subprefectureLoad = loadJson('geo/hokkaido-subprefectures.topo.json')
        .then((topo) => {
          topologies.subprefectures = topo;
          if (!quietLoads) scheduleGeometryReady(immediate);
          return topo;
        })
        .catch((err) => {
          subprefectureLoad = null;
          console.error(err);
          return null;
        });
    }
    return subprefectureLoad;
  }

  async function ensureLakes(immediate = true) {
    if (topologies.allLakes) {
      if (immediate && geometryRenderPending && !cameraFlying) flushGeometryRender();
      return topologies.lakes;
    }
    if (!lakeLoad) {
      lakeLoad = loadJson('geo/lakes.topo.json')
        .then((topo) => {
          topologies.lakes = topo;
          topologies.allLakes = true;
          if (!quietLoads) scheduleGeometryReady(immediate);
          return topo;
        })
        .catch((err) => {
          lakeLoad = null;
          console.error(err);
          return null;
        });
    }
    return lakeLoad;
  }

  async function ensureCity(city) {
    const ringsReady = SPLIT_RINGS > 0 ? ensureRings() : Promise.resolve();
    if (topologies[city]) {
      await ringsReady;
      return topologies[city];
    }
    if (!cityLoads.has(city)) {
      const entry = state.manifest.wards.find((c) => c.en === city);
      cityLoads.set(
        city,
        Promise.all([ringsReady, loadJson(`geo/${entry.url}`)])
          .then(([, topo]) => {
            topologies[city] = topo;
            if (!quietLoads && state.view !== 'region') drawLabelsImpl();
            return topo;
          })
          .catch((err) => {
            cityLoads.delete(city);
            console.error(err);
            return null;
          })
      );
    }
    return cityLoads.get(city);
  }

  /**
   * Background preload of every map file the atlas otherwise fetches on first zoom or
   * drill-in: municipality outlines, Hokkaido subprefectures, lakes and the 16 cities'
   * wards. Files arrive without redrawing one by one; a single redraw follows once the
   * map is still, so the first zoom finds everything parsed and drawn.
   */
  function preloadAll() {
    if (preloadPromise || !state.manifest) return preloadPromise;
    quietLoads = true;
    const cities = state.manifest.wards.map((entry) => entry.en);
    preloadPromise = Promise.all([
      ensureRings(),
      ensureSubprefectures(false),
      ensureLakes(false),
      ...cities.map((city) => ensureCity(city)),
    ]).finally(() => {
      quietLoads = false;
      performance.mark?.('atlas-preload-files');
      scheduleGeometryReady(false);
    });
    return preloadPromise;
  }

  function selectionGeometry(area) {
    const base = topologies.prefectures;
    if (area.view === 'prefecture') {
      return layerFeatures(base, 'areas').find((f) => f.properties.code === area.code) || null;
    }
    if (area.view === 'city') {
      return layerFeatures(base, 'cities').find((f) => f.properties.code === area.code) || null;
    }
    if (area.view === 'region') {
      const geoms = base.objects.areas.geometries.filter((g) => g.properties.region === area.name);
      return { type: 'Feature', geometry: topojson.merge(base, geoms) };
    }
    if (area.view === 'metro_area') {
      return ['metros', 'remainders']
        .flatMap((k) => layerFeatures(base, k))
        .find((f) => f.properties.en === area.name) || null;
    }
    if (area.view === 'subprefecture' && topologies.subprefectures) {
      return layerFeatures(topologies.subprefectures, 'areas').find((f) => f.id === area.code) || null;
    }
    return null;
  }

  // Geometry the camera fits for a selection (quick jumps and title links); see fitGeometry.
  function selectionFitGeometry(area) {
    const feature = selectionGeometry(area);
    return feature ? fitGeometry(topologies.prefectures, area, feature) : null;
  }

  function getCoreRefMinSpan() {
    if (mapFrame.coreRefMinSpan != null) return mapFrame.coreRefMinSpan;
    const path = d3.geoPath(mapFrame.projection);
    const refSpans = layerFeatures(topologies.prefectures, 'cities')
      .filter((f) => f.properties.en === 'Tokyo' || f.properties.en === 'Osaka')
      .map((f) => {
        const b = path.bounds(f);
        return Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]);
      });
    mapFrame.coreRefMinSpan = Math.min(...refSpans);
    return mapFrame.coreRefMinSpan;
  }

  function citySplitThreshold(city, span) {
    const afterStage = 1.6 * cityStageZoom(span);
    if (city === 'Tokyo' || city === 'Osaka' || city === 'Saitama') {
      return Math.max(WARD_SPLIT_ZOOM, afterStage);
    }
    return Math.max(afterStage, 8, Math.min(72, (WARD_SPLIT_ZOOM * getCoreRefMinSpan()) / span));
  }

  function municipalitySplitThreshold(span, coreCities = []) {
    const own = Math.max(SPLIT_FLOOR_ZOOM, 8, (WARD_SPLIT_ZOOM * getCoreRefMinSpan()) / span);
    if (!coreCities.length) return own;
    const path = d3.geoPath(mapFrame.projection);
    mapFrame.citySpans ??= new Map();
    const coreMin = coreCities.map((city) => {
      let cSpan = mapFrame.citySpans.get(city);
      if (cSpan == null) {
        const f = layerFeatures(topologies.prefectures, 'cities').find((item) => item.properties.en === city);
        const b = path.bounds(f);
        cSpan = Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]);
        mapFrame.citySpans.set(city, cSpan);
      }
      return citySplitThreshold(city, cSpan);
    });
    return Math.min(own, ...coreMin);
  }

  function getMapFeatures() {
    if (state.drill) return layerFeatures(topologies[state.drill], 'areas');
    const topo = topologies.prefectures;
    if (state.view === 'metro_area') {
      return ['metros', 'remainders'].flatMap((k) => layerFeatures(topo, k));
    }
    if (state.view === 'prefecture') return layerFeatures(topo, 'areas');
    const grouped = d3.group(topo.objects.areas.geometries, (g) => g.properties[state.view]);
    return [...grouped].map(([name, geoms]) => ({
      type: 'Feature',
      properties: { en: name },
      geometry: topojson.merge(topo, geoms),
    }));
  }

  function getLakeFeatures() {
    return topologies.lakes ? layerFeatures(topologies.lakes, 'lakes') : [];
  }

  function refreshOverlays() {
    invalidateStageRectImpl();
    if (!activeScene || activeScene.view !== state.view || activeScene.drill !== state.drill) return;
    if (!cameraFlying) drawLabelsImpl();
  }

  function isAtCountryFit() {
    return zoomState.k <= 1.001;
  }

  function resetProjection() {
    mapFrame = null;
    zoomState = d3.zoomIdentity;
    render();
  }

  function resetCamera() {
    state.drill = null;
    if (isMobile()) onCloseDetails(false);
    mapFrame = null;
    zoomState = d3.zoomIdentity;
    render();
  }

  function zoomBy(factor) {
    if (zoomBehavior) {
      d3.select('#map').call(zoomBehavior.scaleBy, factor);
    }
  }

  function syncSelectionHighlight() {
    const sel = state.selection;
    d3.selectAll('.area,.region-inset,.ward-area,.municipality-area,.merged-city,.city-stage').classed(
      'selected',
      function (d) {
        if (!sel || !d) return false;
        const codeMatch = sel.code ? d.properties.code === sel.code : d.properties.en === sel.name;
        if (!codeMatch) return false;
        if (sel.city) {
          return this.classList.contains('ward-area')
            ? this.parentNode.getAttribute('data-city') === sel.city
            : Boolean(state.drill);
        }
        return !this.classList.contains('ward-area');
      }
    );
  }

  function updateData() {
    const viewportNode = document.querySelector('#map');
    const W = viewportNode?.clientWidth || 0;
    const H = viewportNode?.clientHeight || 0;
    if (
      !activeScene ||
      !mapFrame ||
      activeScene.view !== state.view ||
      activeScene.drill !== state.drill ||
      activeScene.W !== W ||
      activeScene.H !== H
    ) {
      render();
      return;
    }
    activeScene.updateData();
  }

  function render() {
    stopCamera();
    if (geometryRenderPending) {
      clearTimeout(geometryRenderTimer);
      geometryRenderPending = false;
      if (mapFrame) {
        mapFrame.labelAnchors = new Map();
        mapFrame.ghostAreas = {};
        mapFrame.ghostLayouts = new Map();
        mapFrame.ghostBaselines = {};
      }
    }
    clearTimeout(settleLabelTimer);
    mapGestureActive = false;
    stopSpring();
    activeScene = null;

    const viewportSel = d3.select('#map');
    const viewportNode = viewportSel.node();
    const mapSvg = d3.select('#map-svg');
    const mapSvgNode = mapSvg.node();
    const watermarksSvg = d3.select('#map-watermarks');
    const watermarksNode = watermarksSvg.node();
    const insetSvg = d3.select('#map-inset');
    const labelsSvg = d3.select('#map-labels');
    const labelsNode = labelsSvg.node();

    const W = viewportNode?.clientWidth || 0;
    const H = viewportNode?.clientHeight || 0;
    if (!W || !H || !mapSvgNode) return;

    viewportNode.classList.remove('is-moving');
    viewportSel.attr('tabindex', 0).attr('data-view', state.view).attr('data-drill', String(Boolean(state.drill)));

    mapSvg.selectAll('*').remove();
    watermarksSvg.selectAll('*').remove();
    insetSvg.selectAll('*').remove();
    labelsSvg.selectAll('*').remove();

    const mobile = isMobile();
    const topMargin = mobile ? (H < 500 ? (state.drill ? 115 : 110) : state.drill ? 270 : 215) : 215;

    let cachedStageRect = viewportNode.getBoundingClientRect?.() || { left: 0, top: 0, width: W, height: H };
    let cachedVisibleRect = null;
    const getStageRect = () => cachedStageRect;
    invalidateStageRectImpl = () => {
      cachedStageRect = viewportNode.getBoundingClientRect?.() || cachedStageRect;
      cachedVisibleRect = null;
    };
    viewportSel.on('pointerenter.stageRect', invalidateStageRectImpl);
    const zoomOutEl = document.querySelector('#zoom-percent');
    const tooltipEl = document.querySelector('#map-tooltip');
    let lastZoomPct = '';

    const footerEl = document.querySelector('.map-footer');
    const footerRect = footerEl?.getBoundingClientRect?.();
    const overlays =
      cachedStageRect && footerRect
        ? [
            {
              x: footerRect.left - cachedStageRect.left,
              y: footerRect.top - cachedStageRect.top,
              w: footerRect.width,
              h: footerRect.height,
            },
          ]
        : [];

    const panelWidth = (selector, fallback) => document.querySelector(selector)?.getBoundingClientRect?.().width || fallback;
    const rightPanel = mobile
      ? 0
      : document.body.classList.contains('filters-collapsed')
        ? 44
        : panelWidth('#filters', 310);
    const detailsEl = document.querySelector('#details');
    const leftPanel = mobile || detailsEl?.hidden ? 0 : panelWidth('#details', 430) + 18;

    const layout = countryLayout(W, H, { mobile, top: topMargin, overlays, leftPanel, rightPanel });
    const viewport = layout.viewport;
    const bottomReserve = Math.max(0, H - viewport[1][1]);
    viewportNode.style.setProperty('--bottom-reserve', `${bottomReserve}px`);

    // Configure overscanned main SVG and aligned screen-space overlay SVGs.
    const padX = Math.min(320, Math.round(W * 0.25));
    const padY = Math.min(240, Math.round(H * 0.25));
    mapSvg
      .attr('viewBox', `${-padX} ${-padY} ${W + 2 * padX} ${H + 2 * padY}`)
      .style('left', `${-padX}px`)
      .style('top', `${-padY}px`)
      .style('width', `${W + 2 * padX}px`)
      .style('height', `${H + 2 * padY}px`)
      .style('transform-origin', `${padX}px ${padY}px`)
      .style('transform', null);

    watermarksSvg
      .attr('viewBox', `0 0 ${W} ${H}`)
      .style('left', '0px')
      .style('top', '0px')
      .style('width', `${W}px`)
      .style('height', `${H}px`)
      .style('transform', null)
      .style('opacity', null);
    labelsSvg.attr('viewBox', `0 0 ${W} ${H}`).style('transform', null).style('opacity', null);

    // Single-pass ward + city count aggregation.
    const computePostingTotals = () => {
      const wTotals = new Map();
      const cTotals = new Map();
      for (const p of state.filtered) {
        const loc = locate(p, state.filters.location, state.geography);
        if (!loc?.municipality_code) continue;
        cTotals.set(loc.municipality_code, (cTotals.get(loc.municipality_code) || 0) + 1);
        if (!loc.ward_code) continue;
        let byWard = wTotals.get(loc.municipality_code);
        if (!byWard) {
          byWard = new Map();
          wTotals.set(loc.municipality_code, byWard);
        }
        byWard.set(loc.ward_code, (byWard.get(loc.ward_code) || 0) + 1);
      }
      return { wardTotals: wTotals, cityTotals: cTotals };
    };

    let { wardTotals, cityTotals } = computePostingTotals();
    const wardCountsFor = (city) =>
      Object.fromEntries(
        state.names[city].map((w) => [w.code, wardTotals.get(coreCode(city))?.get(w.code) || 0])
      );

    let counts = state.drill
      ? wardCountsFor(state.drill)
      : groupCounts(state.filtered, state.view, state.filters.location, state.geography);
    let parentTotals = { ...counts };
    let dataVersion = 0;

    let maxCount = Math.max(1, ...Object.values(parentTotals));
    let dark = isDarkTheme(state.theme);
    let { palette, colour } = createColorScale(maxCount, dark);

    const syncLegendAndDrillUi = () => {
      const legendRangeEl = document.querySelector('#legend-range');
      if (legendRangeEl) legendRangeEl.textContent = `1 — ${maxCount}`;
      const legendRampEl = document.querySelector('.legend-ramp');
      if (legendRampEl) legendRampEl.style.background = `linear-gradient(90deg, ${palette.ramp.join(', ')})`;

      const drillToolbar = document.querySelector('#drill-toolbar');
      if (drillToolbar) drillToolbar.hidden = !state.drill;
      if (state.drill) {
        const drillTitle = document.querySelector('#drill-title');
        if (drillTitle) drillTitle.textContent = t('wardTitle', { city: displayCityName(state.drill, state.lang, state.names) });
        const elsewhereBtn = document.querySelector('#elsewhere');
        const elsewhereCount = areaRows(
          state.filtered,
          { view: 'elsewhere', city: state.drill, code: coreCode(state.drill) },
          state.filters.location,
          state.geography
        ).length;
        if (elsewhereBtn) {
          elsewhereBtn.textContent = `${t('elsewhere')} · ${elsewhereCount}`;
          elsewhereBtn.disabled = elsewhereCount === 0;
          elsewhereBtn.title = t('elsewhereHelp');
        }
      }
    };
    syncLegendAndDrillUi();

    // Build SVG layer hierarchy across split SVGs.
    const content = mapSvg.append('g').attr('class', 'map-world');
    const hits = content.append('g').attr('class', 'area-hits');
    const shapes = content.append('g').attr('class', 'area-shapes');
    const extras = content.append('g').attr('class', 'geographic-subdivisions');
    const ringGroup = content.append('g').attr('class', 'semantic-municipalities');
    const contextLines = content
      .append('g')
      .attr('class', 'metro-prefecture-context')
      .attr('pointer-events', 'none')
      .attr('aria-hidden', 'true');
    const wardsLayer = content.append('g').attr('class', 'semantic-wards');
    const cityBoundaries = content
      .append('g')
      .attr('class', 'city-boundaries')
      .attr('pointer-events', 'none')
      .attr('aria-hidden', 'true');
    const selectedOutline = content
      .append('path')
      .attr('class', 'selection-outline')
      .attr('fill', 'none')
      .attr('pointer-events', 'none');
    const borderLayer = content
      .append('g')
      .attr('class', 'shared-borders')
      .attr('pointer-events', 'none')
      .attr('aria-hidden', 'true');

    const watermarkDefs = watermarksSvg.append('defs');
    const parentLabels = watermarksSvg.append('g').attr('class', 'parent-labels').attr('pointer-events', 'none');
    const labelsLayer = labelsSvg.append('g').attr('class', 'labels');

    // Prepare static Okinawa inset in its own <svg id="map-inset"> and main-island features.
    const rawFeatures = getMapFeatures();
    let mainFeatures = rawFeatures;
    let insetItems = [];
    let insetCaption = null;
    let insetRectCoords = null;

    if (!state.drill) {
      const allPrefs = layerFeatures(topologies.prefectures, 'areas');
      mainFeatures = rawFeatures.map(mainLand).filter((f) => f.geometry.coordinates.length);
      const oki = allPrefs.find((f) => f.properties.en === 'Okinawa');
      const insetName = state.view === 'region' ? oki.properties.region : 'Okinawa';
      const { x: ix, y: iy, w: iw, h: ih } = layout.inset;
      insetRectCoords = { ix, iy, iw, ih };
      insetSvg
        .attr('hidden', null)
        .attr('viewBox', `${ix} ${iy} ${iw} ${ih}`)
        .style('left', `${ix}px`)
        .style('top', `${iy}px`)
        .style('width', `${iw}px`)
        .style('height', `${ih}px`);

      const okiPolys = (oki.geometry.type === 'Polygon' ? [oki.geometry.coordinates] : oki.geometry.coordinates).filter(
        (poly) => poly[0].some((p) => p[0] > 122 && p[0] < 130 && p[1] > 24 && p[1] < 29)
      );
      const island = {
        ...oki,
        properties: { ...oki.properties, en: insetName },
        geometry: { type: 'MultiPolygon', coordinates: okiPolys },
      };
      const insetPath = d3.geoPath(d3.geoMercator().fitExtent([[ix + 9, iy + 38], [ix + iw - 9, iy + ih - 9]], island));
      insetSvg.append('rect').attr('class', 'inset-box').attr('x', ix).attr('y', iy).attr('width', iw).attr('height', ih).attr('rx', 6);

      insetCaption = insetSvg
        .append('text')
        .attr('class', 'inset-caption')
        .attr('data-area', 'Okinawa')
        .attr('x', ix + iw / 2)
        .attr('y', iy + 13)
        .attr('text-anchor', 'middle');

      insetItems = [
        {
          f: island,
          code: state.view === 'prefecture' ? oki.properties.code : null,
          name: insetName,
          path: insetPath,
          point: insetPath.centroid(island),
          bounds: insetPath.bounds(island),
          inset: true,
        },
      ];
    } else {
      insetSvg.attr('hidden', '');
    }

    const syncInsetCaption = () => {
      if (!insetCaption || !insetRectCoords) return;
      const { ix, iw } = insetRectCoords;
      const insetCount = groupCounts(state.filtered, 'prefecture', state.filters.location, state.geography).Okinawa || 0;
      insetCaption.selectAll('*').remove();
      insetCaption.attr('opacity', insetCount ? 1 : 0.5);
      insetCaption.append('tspan').attr('x', ix + iw / 2).text(areaName('Okinawa'));
      if (insetCount) {
        insetCaption.append('tspan').attr('class', 'label-count').attr('x', ix + iw / 2).attr('dy', 14).text(insetCount);
      }
    };
    syncInsetCaption();

    // Create or preserve retained projection across resizes.
    let layoutChanged = false;
    let frameCreated = false;
    if (!mapFrame) {
      frameCreated = true;
      const country = layerFeatures(topologies.prefectures, 'areas')
        .map(mainLand)
        .filter((f) => f.geometry.coordinates.length);
      const projection = d3.geoMercator().fitExtent(viewport, { type: 'FeatureCollection', features: country });
      const bounds = d3.geoPath(projection).bounds({ type: 'FeatureCollection', features: country });
      mapFrame = {
        projection,
        width: W,
        height: H,
        initialWidth: W,
        initialHeight: H,
        bounds,
        panRect: panRect(bounds, PAN_LIMIT_MARGIN),
        // Outer coastline of every mainland polygon, for the glide back to land.
        land: landIndex(country.flatMap((f) => f.geometry.coordinates.map((poly) => poly[0].map(projection)))),
        labelAnchors: new Map(),
        ghostAreas: {},
        ghostBaselines: {},
        ghostLayouts: new Map(),
        ghostWidths: new Map(),
        ghostView: state.view,
      };
    } else if (W !== mapFrame.width || H !== mapFrame.height) {
      layoutChanged = true;
      zoomState = d3.zoomIdentity
        .translate(zoomState.x + (W - mapFrame.width) / 2, zoomState.y + (H - mapFrame.height) / 2)
        .scale(zoomState.k);
      mapFrame.width = W;
      mapFrame.height = H;
    }

    const proj = mapFrame.projection;
    const path = d3.geoPath(proj);
    // Projected bounds per feature object. The projection is fixed for this map frame, so a feature's
    // bounds never change; recomputing them for every area on each redraw cost ~60 ms after zooming.
    mapFrame.boundsCache ??= new WeakMap();
    const boundsOf = (feature) => {
      let bounds = mapFrame.boundsCache.get(feature);
      if (!bounds) {
        bounds = path.bounds(feature);
        mapFrame.boundsCache.set(feature, bounds);
      }
      return bounds;
    };

    // Individual viewport-cullable lakes + fast 2D AABB index (replaces per-pointermove d3.geoContains).
    const lakes = getLakeFeatures();
    const lakeLayer = mapSvg
      .append('g')
      .attr('class', 'lake-layer')
      .on('click', (event) => {
        event.stopPropagation();
        onCloseDetails(false);
      })
      .on('pointermove', () => {
        const tip = document.querySelector('#map-tooltip');
        if (tip) tip.hidden = true;
      });

    const lakeItems = [];
    const lakeRingBoxes = [];
    const lakePolyBoxes = [];
    let lakeAllMinX = Infinity;
    let lakeAllMinY = Infinity;
    let lakeAllMaxX = -Infinity;
    let lakeAllMaxY = -Infinity;

    for (const f of lakes) {
      const dStr = path(f);
      if (!dStr) continue;
      const bounds = path.bounds(f);
      const lNode = lakeLayer
        .append('path')
        .attr('class', 'lake-water')
        .attr('d', dStr)
        .attr('fill', palette.background)
        .attr('stroke', palette.border);
      lakeItems.push({ f, bounds, node: lNode });

      const polys = featurePolys(f, proj);
      for (const polyRings of polys) {
        const outer = polyRings[0];
        if (!outer?.length) continue;
        const box = ringBox(outer);
        lakeRingBoxes.push({ ring: outer, box });
        lakePolyBoxes.push({
          rings: polyRings,
          minX: box[0][0],
          minY: box[0][1],
          maxX: box[1][0],
          maxY: box[1][1],
        });
        if (box[0][0] < lakeAllMinX) lakeAllMinX = box[0][0];
        if (box[0][1] < lakeAllMinY) lakeAllMinY = box[0][1];
        if (box[1][0] > lakeAllMaxX) lakeAllMaxX = box[1][0];
        if (box[1][1] > lakeAllMaxY) lakeAllMaxY = box[1][1];
      }
    }

    const isWorldPointInLake = (world) => {
      const [wx, wy] = world;
      if (
        !lakePolyBoxes.length ||
        wx < lakeAllMinX ||
        wx > lakeAllMaxX ||
        wy < lakeAllMinY ||
        wy > lakeAllMaxY
      ) {
        return false;
      }
      for (const lb of lakePolyBoxes) {
        if (wx >= lb.minX && wx <= lb.maxX && wy >= lb.minY && wy <= lb.maxY) {
          if (insideRings(world, lb.rings)) return true;
        }
      }
      return false;
    };

    const isEventOverLake = (event) => {
      if (!Number.isFinite(event.clientX)) return false;
      const rect = getStageRect();
      return isWorldPointInLake(zoomState.invert([event.clientX - rect.left, event.clientY - rect.top]));
    };

    // Precomputed projected border segments for fast viewport culling.
    const buildBorderSegments = (mesh) => {
      const segments = [];
      for (const line of mesh.coordinates) {
        if (line.length < 2) continue;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let d = '';
        for (let i = 0; i < line.length; i++) {
          const pt = proj(line[i]);
          if (!pt) continue;
          const x = pt[0];
          const y = pt[1];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          d += (d ? 'L' : 'M') + x.toFixed(3) + ',' + y.toFixed(3);
        }
        if (d) segments.push({ d, minX, maxX, minY, maxY });
      }
      return segments;
    };

    const cullBorderPath = (segments, vBox) => {
      if (!segments || !segments.length) return '';
      if (!vBox) {
        let all = '';
        for (const s of segments) all += s.d;
        return all;
      }
      const [vx0, vy0, vx1, vy1] = vBox;
      let out = '';
      for (const s of segments) {
        if (s.maxX >= vx0 && s.minX <= vx1 && s.maxY >= vy0 && s.minY <= vy1) {
          out += s.d;
        }
      }
      return out;
    };

    // Shared prefecture / shore arc classification.
    const prefOwners = new Map();
    for (const g of topologies.prefectures.objects.areas.geometries) {
      for (const a of arcIds(g)) prefOwners.set(a, (prefOwners.get(a) || 0) + 1);
    }
    const prefectureIds = new Set([...prefOwners].filter(([, n]) => n > 1).map(([a]) => a));
    const exteriorIds = new Set([...prefOwners].filter(([, n]) => n === 1).map(([a]) => a));
    const cityBorderIds = (g) => new Set([...arcIds(g)].filter((a) => !exteriorIds.has(a)));

    const prefectureBorder =
      state.view === 'prefecture' && !state.drill
        ? borderLayer.append('path').attr('class', 'prefecture-border').attr('fill', 'none')
        : null;
    const municipalBorder = borderLayer.append('path').attr('class', 'municipal-border').attr('fill', 'none');

    let prefBorderSegments = [];
    let muniBorderSegments = [];
    const contextLineRecords = [];

    if (state.drill) {
      const cityGeom = topologies.prefectures.objects.cities.geometries.find((g) => g.properties.en === state.drill);
      if (cityGeom) {
        borderLayer
          .append('path')
          .datum(arcMesh(topologies.prefectures, cityBorderIds(cityGeom), exteriorIds))
          .attr('class', 'city-boundary')
          .attr('d', path)
          .attr('fill', 'none');
      }
    }

    const landRingsWithLakes = (rings) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const ring of rings) {
        for (const [x, y] of ring) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      const touchingLakes = [];
      for (const { ring, box } of lakeRingBoxes) {
        if (box[0][0] <= maxX && box[1][0] >= minX && box[0][1] <= maxY && box[1][1] >= minY) {
          touchingLakes.push(ring);
        }
      }
      return touchingLakes.length ? [...rings, ...touchingLakes] : rings;
    };

    mapFrame.labelAnchors ??= new Map();
    const getLabelShape = (f) => {
      const key = `${state.view}|${state.drill || ''}|${f.properties.code || f.properties.id || f.id || f.properties.en}|${f.properties.splitState || ''}`;
      let shape = mapFrame.labelAnchors.get(key);
      if (!shape) {
        const rings = landRingsWithLakes(primaryPolygon(f).coordinates.map((r) => r.map(proj)));
        shape = { rings, point: labelAnchor(rings), area: Math.abs(d3.polygonArea(rings[0])) };
        mapFrame.labelAnchors.set(key, shape);
      }
      return shape;
    };
    const anchorOf = (f) => getLabelShape(f).point;
    const ensurePoint = (item) => {
      if (!item.point) {
        const feat = item.labelFeature || item.f;
        item.point = feat.geometry?.coordinates?.length ? anchorOf(feat) : [NaN, NaN];
      }
      return item.point;
    };

    const items = [
      ...mainFeatures.map((f) => ({
        f,
        code: state.drill || state.view === 'prefecture' ? f.properties.code : null,
        name: f.properties.en,
        path,
        point: anchorOf(f),
        bounds: path.bounds(f),
        targetBounds: path.bounds(primaryPolygon(f)),
        inset: false,
      })),
      ...insetItems,
    ];

    const activateItem = (event, item) => {
      event.stopPropagation();
      if (!item.inset && isEventOverLake(event)) {
        onCloseDetails(false);
        return;
      }
      onSelectArea(item.name, item.city || state.drill, item.selectionView || state.view, item.code);
    };

    const highlightItem = (item, active) => {
      d3.selectAll('.area,.region-inset,.ward-area,.municipality-area,.merged-city,.city-stage')
        .filter(function (d) {
          return (
            (item.code ? d.properties.code === item.code : d.properties.en === item.name) &&
            (!item.city || this.parentNode.getAttribute('data-city') === item.city)
          );
        })
        .classed('highlighted', active);
    };

    const bindArea = (sel, item, count) => {
      const title = insightTitle(
        item.name,
        item.city || state.drill,
        item.labelCity ? 'city' : item.selectionView || state.view,
        item.code
      );
      const displayName = title.oneLine || title.line1;
      const baseFill = sel.attr('fill');
      const hasFill = Boolean(baseFill && baseFill !== 'none' && baseFill !== 'transparent');
      const bindSig = `${state.lang}|${displayName}|${count}|${baseFill}|${item.parentTotal || 0}`;
      if (sel.node().__bindSig === bindSig) return;
      sel.node().__bindSig = bindSig;

      sel.classed('hoverable', hasFill);
      if (hasFill) {
        sel.style('--area-fill', baseFill).style('--area-highlight', lightenFill(baseFill));
      }

      sel
        .on('pointermove', (event) => {
          if (event.pointerType === 'touch') return;
          const tip = document.querySelector('#map-tooltip');
          if (!tip) return;
          // Land polygons sit underneath lakeLayer, so lakes already intercept pointermove above them.
          const rect = getStageRect();
          tip.hidden = false;
          tip.textContent = `${displayName} · ${count}${item.name === 'Kyushu-Okinawa' ? regionBreakdownNote() : ''}`;
          tip.style.left = `${Math.max(8, Math.min(W - 180, event.clientX - rect.left + 12))}px`;
          tip.style.top = `${Math.max(8, event.clientY - rect.top - 35)}px`;
        })
        .on('pointerleave', () => {
          const tip = document.querySelector('#map-tooltip');
          if (tip) tip.hidden = true;
        });

      const nonInteractive =
        !count &&
        (item.city || state.drill || !item.code || item.code.length === 2) &&
        !item.labelCity &&
        !item.parentTotal &&
        (state.view !== 'metro_area' || state.drill || item.city);

      if (nonInteractive) {
        sel
          .attr('tabindex', null)
          .attr('pointer-events', null)
          .attr('role', 'img')
          .attr('aria-label', `${displayName}: 0`)
          .on('click', null)
          .on('keydown', null)
          .on('keyup', null);
        return;
      }

      sel
        .attr('pointer-events', null)
        .attr('tabindex', 0)
        .attr('role', 'button')
        .attr('aria-label', `${displayName}: ${count} ${t('postings')}`)
        .on('click', (event) => activateItem(event, item));
      bindKeyboardButton(sel, (event) => activateItem(event, item));
    };

    const hideArea = (sel) => {
      sel.node().__bindSig = null;
      sel
        .attr('tabindex', -1)
        .attr('aria-hidden', 'true')
        .attr('aria-label', null)
        .attr('pointer-events', 'none')
        .classed('hoverable', false)
        .on('pointermove', null)
        .on('pointerleave', null)
        .on('click', null)
        .on('keydown', null)
        .on('keyup', null);
    };

    const hitCircles = [];
    const parentPaths = [];
    let insetRecord = null;

    for (const item of items) {
      const count = counts[state.drill ? item.code : item.name] || 0;
      const target = areaTarget(item, item.point, item.targetBounds || item.bounds);
      if (target.radius && !item.inset) {
        const hitNode = hits
          .append('circle')
          .attr('class', 'area-hit')
          .attr('data-area', item.name)
          .attr('cx', item.point[0])
          .attr('cy', item.point[1])
          .attr('r', 22)
          .attr('fill', 'transparent')
          .attr('display', count ? null : 'none')
          .on('click', (event) => activateItem(event, item))
          .on('pointerenter', () => highlightItem(item, true))
          .on('pointerleave', () => highlightItem(item, false));
        hitCircles.push({ item, node: hitNode });
      }

      const isSelected =
        state.selection?.view === (state.drill ? 'ward' : state.view) &&
        (item.code ? state.selection.code === item.code : state.selection.name === item.name);

      const areaNode = (item.inset ? insetSvg : shapes)
        .append('path')
        .datum(item.f)
        .attr('d', item.path)
        .attr('class', `${item.inset && state.view === 'region' ? 'region-inset' : 'area'}${count ? ' active' : ''}${isSelected ? ' selected' : ''}`)
        .attr('fill', colour(count));
      bindArea(areaNode, item, count);

      if (item.inset) {
        insetRecord = { item, node: areaNode };
      } else {
        item.parentTotal = parentTotals[state.drill ? item.code : item.name] || 0;
        parentPaths.push({ item, node: areaNode });
      }
    }

    if (!state.drill && state.view === 'metro_area') {
      const topo = topologies.prefectures;
      for (const m of state.names.metros) {
        const parts = topo.objects.metroParts.geometries.filter((g) => g.properties.metro_id === m.id);
        const mesh = topojson.meshArcs(
          topo,
          { type: 'GeometryCollection', geometries: parts },
          (a, b) => a !== b && a.properties.prefecture !== b.properties.prefecture
        );
        const ids = arcIds(mesh);
        const lineNode = contextLines.append('path').datum(ids).attr('data-metro', m.en).attr('fill', 'none');
        contextLineRecords.push({ node: lineNode, borderIds: ids, segments: [] });
      }
    }

    // Separate islands & Hokkaido subprefectures (anchors computed lazily on first visibility).
    const extraItems = [];
    if (!state.drill && state.view !== 'region') {
      for (const f of layerFeatures(topologies.prefectures, 'islands')) {
        const item = {
          f,
          code: f.id,
          name: f.properties.en,
          selectionView: 'municipality',
          path,
          point: null,
          bounds: path.bounds(f),
          island: true,
        };
        item.node = extras
          .append('path')
          .datum(f)
          .attr('class', `municipality-area ${item.code.startsWith('13') ? 'tokyo-island' : 'northern-island'}`)
          .attr('data-code', item.code)
          .attr('d', path);
        extraItems.push(item);
      }

      if (topologies.subprefectures) {
        const subKey = state.view === 'metro_area' ? 'metroRest' : 'areas';
        for (const f of layerFeatures(topologies.subprefectures, subKey)) {
          const item = {
            f,
            code: f.id,
            name: f.properties.en,
            selectionView: 'subprefecture',
            path,
            point: null,
            bounds: path.bounds(f),
          };
          item.node = extras
            .append('path')
            .datum(f)
            .attr('class', 'municipality-area subprefecture-area')
            .attr('data-subprefecture', item.code)
            .attr('d', path);
          extraItems.push(item);
        }
      }
    }

    // Municipality rings (populated lazily once metro-rings-2024 loads; anchors computed lazily when visible).
    const ringItems = [];
    const ringThresholds = new Map();
    const ringsEnabled = !state.drill && state.view !== 'region' && SPLIT_RINGS > 0;

    const ringAt = (world) => {
      const [wx, wy] = world;
      for (const m of ringItems) {
        if (
          !visibleMunicipalities.has(m.code) ||
          wx < m.bounds[0][0] - 1 ||
          wx > m.bounds[1][0] + 1 ||
          wy < m.bounds[0][1] - 1 ||
          wy > m.bounds[1][1] + 1
        ) {
          continue;
        }
        m.projectedPolys ??= featurePolys(m.f, proj);
        if (m.projectedPolys.some((rings) => insideRings(world, rings))) return m;
      }
      return undefined;
    };

    const populateRings = () => {
      if (ringItems.length || !topologies.rings || !ringsEnabled) return;
      const ringFeatures = layerFeatures(topologies.rings, 'rings').filter(
        (f) => f.properties.fill || (f.properties.ring != null && f.properties.ring <= SPLIT_RINGS)
      );
      for (const f of ringFeatures) {
        const bounds = path.bounds(f);
        const span = Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]);
        const item = {
          f,
          code: f.properties.code,
          name: f.properties.en,
          selectionView: 'municipality',
          path,
          point: null,
          bounds,
          count: 0,
          labelAt: municipalitySplitThreshold(span),
        };
        const cores = [...f.properties.core_cities, ...(f.properties.fill_split_core ? [f.properties.fill_split_core] : [])];
        ringThresholds.set(item.code, municipalitySplitThreshold(span, cores));
        item.node = ringGroup
          .append('path')
          .datum(f)
          .attr('class', 'municipality-area')
          .attr('data-code', item.code)
          .attr('d', path)
          .attr('display', 'none');
        ringItems.push(item);
      }
      fillSplitThresholds(
        ringItems.map((m) => m.f.properties),
        ringThresholds
      );
    };

    // Semantic core cities & curved background watermarks.
    const semantic = [];
    const ghosts = [];
    if (mapFrame.ghostView !== state.view) {
      mapFrame.ghostAreas = {};
      mapFrame.ghostLayouts = new Map();
      mapFrame.ghostBaselines = {};
      mapFrame.ghostView = state.view;
    }

    const addGhost = (id, computeGeometry, related, city = null) => {
      const options = GHOST_LAYOUT[id] || {};
      const area = (mapFrame.ghostAreas[id] ??= computeGeometry());
      const clip = watermarkDefs
        .append('clipPath')
        .attr('id', `ghost-clip-${id}`)
        .attr('clipPathUnits', 'userSpaceOnUse')
        .append('path')
        .attr('clip-rule', 'evenodd');
      const ghostParentClip = area.parentRings
        ? watermarkDefs
            .append('clipPath')
            .attr('id', `ghost-parent-${id}`)
            .attr('clipPathUnits', 'userSpaceOnUse')
            .append('path')
            .attr('clip-rule', 'evenodd')
        : null;
      if (ghostParentClip) clip.attr('clip-path', `url(#ghost-parent-${id})`);

      const watermark = parentLabels
        .append('g')
        .attr('class', 'parent-watermark')
        .attr('data-ghost-area', id)
        .attr('data-city', city)
        .attr('aria-hidden', 'true')
        .attr('clip-path', `url(#ghost-clip-${id})`);
      const baselinePath = watermarkDefs.append('path').attr('id', `ghost-path-${id}`);

      const preset = city ? CITY_GHOST_PRESET : AREA_GHOST_PRESET;
      const rawName = city
        ? localName(state.names.cities.find((c) => c.en === city) || { en: city }, state.lang)
        : mapName(id.replace(/-remainder$/, ''));
      const rawText = options[state.lang] || rawName;
      const text = state.lang !== 'ja' && preset.case === 'upper' ? rawText.toUpperCase() : rawText;

      watermark
        .attr('data-name', text)
        .attr('data-preset', city ? 'city' : 'area')
        .style('font-weight', preset.weight);

      ghosts.push({
        id,
        city,
        preset,
        options,
        ...area,
        related,
        clip,
        parentClip: ghostParentClip,
        watermark,
        baselinePath,
        text,
        lastSig: '',
      });
    };

    if (!state.drill && state.view !== 'region') {
      const allCities = layerFeatures(topologies.prefectures, 'cities');
      const allPrefs = layerFeatures(topologies.prefectures, 'areas');

      for (const entry of state.manifest.wards) {
        const city = entry.en;
        const union = allCities.find((f) => f.properties.code === entry.city_code);
        if (!union) continue;
        const bounds = path.bounds(union);
        const span = Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]);
        const splitAt = citySplitThreshold(city, span);

        const cityGeom = topologies.prefectures.objects.cities.geometries.find((g) => g.id === entry.city_code);
        const borderIds = cityBorderIds(cityGeom);
        const borderMesh = arcMesh(topologies.prefectures, borderIds, exteriorIds);
        const boundary = cityBoundaries
          .append('path')
          .datum(borderMesh)
          .attr('class', 'city-boundary')
          .attr('data-city-boundary', city)
          .attr('d', path)
          .attr('fill', 'none')
          .attr('pointer-events', 'none')
          .attr('display', 'none');

        const cityFill = wardsLayer
          .append('path')
          .datum(union)
          .attr('class', 'city-stage')
          .attr('data-city-stage', city)
          .attr('d', path)
          .attr('display', 'none');

        const outline = wardsLayer
          .append('g')
          .attr('class', 'city-outline')
          .attr('data-city-outline', city)
          .attr('display', 'none');
        outline
          .append('path')
          .datum(union)
          .attr('class', 'merged-city')
          .attr('d', boundary.attr('d'))
          .attr('fill', 'none')
          .attr('pointer-events', 'none')
          .attr('aria-hidden', 'true');

        const prefecture = allPrefs.find((f) => f.properties.code === entry.city_code.slice(0, 2));
        const group = wardsLayer.append('g').attr('data-city', city).attr('display', 'none');
        const countTarget = wardsLayer
          .append('path')
          .datum(union)
          .attr('class', 'city-count-target')
          .attr('data-city-count', city)
          .attr('d', path)
          .attr('display', 'none');

        const list = [];
        const populate = () => {
          if (list.length || !topologies[city]) return;
          const liveWardCounts = wardCountsFor(city);
          for (const f of layerFeatures(topologies[city], entry.object)) {
            const wCount = liveWardCounts[f.properties.code] || 0;
            const p = group
              .append('path')
              .datum(f)
              .attr('class', `ward-area${wCount ? ' active' : ''}`)
              .attr('d', path)
              .attr('fill', colour(wCount));
            hideArea(p);
            list.push({
              f,
              code: f.properties.code,
              name: f.properties.en,
              city,
              path,
              point: null,
              bounds: path.bounds(f),
              count: wCount,
              node: p,
            });
          }
          record.lastWardSplit = null;
        };

        const cityItem = {
          f: union,
          code: entry.city_code,
          name: city,
          labelCity: true,
          selectionView: 'city',
          point: null,
          bounds,
          count: cityTotals.get(entry.city_code) || 0,
        };

        const record = {
          city,
          code: entry.city_code,
          cityItem,
          cityFill,
          countTarget,
          borderIds,
          displayBorderIds: borderIds,
          prefecture,
          union,
          bounds,
          parentName:
            state.view === 'prefecture'
              ? prefecture.properties.en
              : state.geography.find((g) => g.municipality_code === entry.city_code)?.metro_area,
          group,
          outline,
          boundary,
          list,
          populate,
          span,
          splitAt,
        };
        semantic.push(record);

        addGhost(
          city,
          () => {
            const unionRings = (union.geometry.type === 'Polygon' ? [union.geometry.coordinates] : union.geometry.coordinates).flatMap(
              (poly) => poly.map((r) => r.map(proj))
            );
            return {
              rings: landRingsWithLakes(primaryPolygon(union).coordinates.map((r) => r.map(proj))),
              clipRings: landRingsWithLakes(unionRings),
              parentRings: unionRings,
              bounds,
            };
          },
          [record],
          city
        );
      }

      for (const [prefName, related] of d3.group(semantic, (s) => s.prefecture.properties.en).entries()) {
        if (state.view === 'metro_area' && !items.some((item) => item.name === prefName)) continue;
        addGhost(
          `${prefName}-remainder`,
          () => {
            const parent =
              state.view === 'metro_area'
                ? items.find((item) => item.name === prefName)?.f
                : related[0].prefecture;
            const parentRings = primaryPolygon(mainLand(parent)).coordinates.map((r) => r.map(proj));
            const obstacles =
              state.view === 'metro_area'
                ? []
                : related.flatMap((s) =>
                    (s.union.geometry.type === 'Polygon' ? [s.union.geometry.coordinates] : s.union.geometry.coordinates).flatMap(
                      (poly) => poly.map((r) => r.map(proj))
                    )
                  );
            const rings = landRingsWithLakes([...parentRings, ...obstacles]);
            const outer = parentRings[0];
            return {
              rings,
              clipRings: rings,
              obstacles,
              parentRings,
              bounds: [
                [Math.min(...outer.map((p) => p[0])), Math.min(...outer.map((p) => p[1]))],
                [Math.max(...outer.map((p) => p[0])), Math.max(...outer.map((p) => p[1]))],
              ],
            };
          },
          related
        );
      }
    }

    // Collect screen-space UI occlusion boxes.
    const getOcclusions = () => {
      const stage = getStageRect();
      const selectors = ['.map-card', '.map-footer', '.map-zoom'];
      if (!document.querySelector('#details')?.hidden) selectors.push('#details');
      const filtersOpen = isMobile()
        ? document.body.classList.contains('mobile-filters')
        : !document.body.classList.contains('filters-collapsed');
      if (filtersOpen) selectors.push('#filters');

      const boxes = stage
        ? selectors
            .map((s) => document.querySelector(s))
            .filter((el) => el && !el.hidden && el.getBoundingClientRect)
            .map((el) => {
              const r = el.getBoundingClientRect();
              return { x: r.left - stage.left, y: r.top - stage.top, w: r.width, h: r.height };
            })
        : [];

      // The clipped map ends at a full-width bottom shelf beside the inset/legend;
      // reserve the entire band so main-map labels never float below the clip edge.
      const footer = stage && document.querySelector('.map-footer')?.getBoundingClientRect?.();
      const shelfTop = Math.min(H - bottomReserve, footer?.height > 0 ? footer.top - stage.top : H);
      boxes.push({ x: 0, y: shelfTop, w: W, h: H - shelfTop });
      if (!state.drill) boxes.push(layout.inset);
      return boxes;
    };

    const syncQuickAreas = () => {
      const quickTotals = state.drill
        ? parentTotals
        : groupCounts(state.filtered, state.view, state.filters.location, state.geography);
      onQuickAreasUpdate(quickTotals, parentTotals);
    };
    syncQuickAreas();

    // Stroke width/dash CSS variable updater (replaces vector-effect: non-scaling-stroke).
    let committedZoom = d3.zoomIdentity;
    let lastStrokeK = -1;
    const updateStrokeVars = (k) => {
      if (Math.abs(k - lastStrokeK) < 1e-6) return;
      lastStrokeK = k;
      const inv = 1 / k;
      const style = mapSvgNode.style;
      style.setProperty('--inv-k', String(inv));
      style.setProperty('--sw-1', (1 * inv).toFixed(5));
      style.setProperty('--sw-12', (1.2 * inv).toFixed(5));
      style.setProperty('--sw-14', (1.4 * inv).toFixed(5));
      style.setProperty('--sw-2', (2 * inv).toFixed(5));
      style.setProperty('--sw-22', (2.2 * inv).toFixed(5));
      style.setProperty('--sw-8', (8 * inv).toFixed(5));
      style.setProperty('--city-dash', `${(8 * inv).toFixed(4)} ${(6 * inv).toFixed(4)}`);
      style.setProperty('--muni-dash', `${(2 * inv).toFixed(4)} ${(3 * inv).toFixed(4)}`);
    };

    // Overscanned world-space bounding box for viewport culling.
    const getCullBox = (tr) => {
      if (tr.k <= 1.2) return null;
      const margin = 48;
      return [
        (-padX - margin - tr.x) / tr.k,
        (-padY - margin - tr.y) / tr.k,
        (W + padX + margin - tr.x) / tr.k,
        (H + padY + margin - tr.y) / tr.k,
      ];
    };

    const boundsInBox = (b, vBox) =>
      !vBox || (b[1][0] >= vBox[0] && b[0][0] <= vBox[2] && b[1][1] >= vBox[1] && b[0][1] <= vBox[3]);

    const applyViewportCulling = (tr) => {
      const vBox = getCullBox(tr);

      for (const { item, node: p } of parentPaths) {
        const hiddenBySub = subprefecturesVisible && item.name === 'Hokkaido';
        const visible = !hiddenBySub && boundsInBox(item.bounds, vBox);
        p.attr('display', visible ? null : 'none');
      }

      for (const { item, node: c } of hitCircles) {
        const n = counts[state.drill ? item.code : item.name] || 0;
        c.attr('display', n > 0 && boundsInBox(item.bounds, vBox) ? null : 'none');
      }

      for (const lake of lakeItems) {
        lake.node.attr('display', boundsInBox(lake.bounds, vBox) ? null : 'none');
      }

      for (const item of extraItems) {
        const active = item.island || subprefecturesVisible;
        item.node.attr('display', active && boundsInBox(item.bounds, vBox) ? null : 'none');
      }

      for (const item of ringItems) {
        const split = visibleMunicipalities.has(item.code);
        item.node.attr('display', split && boundsInBox(item.bounds, vBox) ? null : 'none');
      }

      for (const s of semantic) {
        const inView = boundsInBox(s.bounds, vBox);
        const cityStage = visibleCities.has(s.code);
        const split = Boolean(visibleCities.wards?.has(s.code));

        s.cityFill.attr('display', cityStage && !split && inView ? null : 'none');
        s.outline.attr('display', cityStage && !split && inView ? null : 'none');
        s.boundary.attr('display', split && inView ? null : 'none');
        s.countTarget.attr('display', cityStage && inView ? null : 'none');
        s.group.attr('display', split && inView ? null : 'none');

        if (split && inView) {
          for (const wardItem of s.list) {
            wardItem.node.attr('display', boundsInBox(wardItem.bounds, vBox) ? null : 'none');
          }
        }
      }

      if (prefectureBorder) {
        prefectureBorder.attr('d', cullBorderPath(prefBorderSegments, vBox));
      }
      municipalBorder.attr('d', cullBorderPath(muniBorderSegments, vBox));
      for (const rec of contextLineRecords) {
        rec.node.attr('d', cullBorderPath(rec.segments, vBox));
      }
    };

    const labelNodes = new Map();
    // Label id -> offset of the placed label from its anchor, so the next placement can keep it there.
    const labelOffsets = new Map();
    // Labels fading out; removed once their fade ends.
    const leavingLabels = new Set();
    const LABEL_FADE_MS = 350;
    // Background names: fade-out length (matches .map-watermarks in main.css) and when the current fade began.
    const GHOST_FADE_MS = 350;
    let ghostsHiddenAt = 0;
    let ghostSettleTimer;
    let labelsFollowing = false;

    // Background area names fade in and out like the labels (CSS transition on opacity).
    const showGhost = (s, opacity) => {
      clearTimeout(s.hideTimer);
      if (!s.shown) s.watermark.attr('display', null).classed('is-entering', !reducedMotion());
      s.shown = true;
      s.watermark.style('opacity', opacity);
    };
    const hideGhost = (s) => {
      clearTimeout(s.hideTimer);
      s.watermark.classed('is-entering', false).style('opacity', 0);
      if (!s.shown || reducedMotion()) {
        s.watermark.attr('display', 'none');
      } else {
        s.hideTimer = setTimeout(() => {
          if (!s.shown) s.watermark.attr('display', 'none');
        }, LABEL_FADE_MS);
      }
      s.shown = false;
    };
    let partitionKey = null;

    // Measure text bounds once per (lang, lines) pair to avoid synchronous getBBox thrashing.
    const measureLines = (lines, hasCount, probeGroup) => {
      const key = `${state.lang}|${hasCount ? 1 : 0}|${lines.join('\n')}`;
      const cached = labelMetricsCache.get(key);
      if (cached) return cached;

      const metrics = lines.map((line, i) => {
        const yOff = (i - (lines.length - 1) / 2) * 16;
        const el = probeGroup
          .append('text')
          .attr('class', 'map-label')
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .attr('x', 0)
          .attr('y', yOff)
          .text(line);
        if (hasCount && i === lines.length - 1) el.style('font-weight', 750);
        const box = el.node().getBBox?.();
        const estW = Array.from(line).reduce((sum, ch) => sum + (/\s/.test(ch) ? 3.5 : ch.charCodeAt(0) > 255 ? 12 : 7), 0);
        return box?.width > 0
          ? { x: box.x, y: box.y, w: box.width, h: box.height }
          : { x: -estW / 2, y: yOff - 8, w: estW, h: 16 };
      });

      const x0 = Math.min(...metrics.map((m) => m.x));
      const y0 = Math.min(...metrics.map((m) => m.y));
      const result = {
        x: x0,
        y: y0,
        w: Math.max(...metrics.map((m) => m.x + m.w)) - x0,
        h: Math.max(...metrics.map((m) => m.y + m.h)) - y0,
      };
      if (labelMetricsCache.size > 500) labelMetricsCache.clear();
      labelMetricsCache.set(key, result);
      return result;
    };

    const hokkaidoFeature = layerFeatures(topologies.prefectures, 'areas').find((f) => f.properties.code === '01');
    const hokkaidoBounds = path.bounds(mainLand(hokkaidoFeature));

    // Once the zoom-only files are in, work out every municipality's and ward's label position
    // in idle slices of a few milliseconds, so the first zoom into any area finds them ready.
    if (warmHandle) cancelIdle(warmHandle);
    warmHandle = null;
    if (preloadPromise && !quietLoads && topologies.rings) {
      populateRings();
      // Each job is small (one label position or one watermark curve), so a slice stays short.
      const queue = ringItems.map((item) => () => item.point || ensurePoint(item));
      for (const sc of semantic) {
        sc.populate();
        queue.push(...sc.list.map((item) => () => item.point || ensurePoint(item)));
      }
      for (const g of ghosts) {
        if (!g.options.wrapAround) {
          queue.push(() => (mapFrame.ghostBaselines[g.id] ??= prefectureBaseline(g.rings, g.options)));
        }
      }
      let next = 0;
      const step = (deadline) => {
        const until = performance.now() + 8;
        while (next < queue.length && (deadline.timeRemaining() > 1 || performance.now() < until)) {
          queue[next++]();
        }
        warmHandle = next < queue.length ? idle(step) : null;
        if (!warmHandle) performance.mark?.('atlas-labels-warm');
      };
      warmHandle = idle(step);
    }

    drawLabelsImpl = () => {
      if (cameraFlying) return;
      clearTimeout(settleLabelTimer);
      // The background names are re-laid out only once they have fully faded out, so the change never shows;
      // until then the labels keep following the map.
      clearTimeout(ghostSettleTimer);
      ghostSettleTimer = null;
      const fadeLeft = watermarksNode.style.opacity === '0' && !reducedMotion() ? GHOST_FADE_MS - (performance.now() - ghostsHiddenAt) : 0;
      if (fadeLeft > 16) {
        ghostSettleTimer = setTimeout(() => {
          ghostSettleTimer = null;
          if (!viewportNode.classList.contains('is-moving')) drawLabelsImpl();
        }, fadeLeft);
        return;
      }
      labelsNode.style.transform = '';
      labelsNode.style.opacity = '';
      watermarksNode.style.transform = '';
      watermarksNode.style.opacity = '';
      renderedLabelZoom = zoomState;

      const candidates = [];
      const handovers = new Map();

      // World-space box for label candidates (generous 256px screen margin so leader-repositioned labels stay smooth).
      const labelMargin = 256;
      const labelWorldBox = [
        (-labelMargin - zoomState.x) / zoomState.k,
        (-labelMargin - zoomState.y) / zoomState.k,
        (W + labelMargin - zoomState.x) / zoomState.k,
        (H + labelMargin - zoomState.y) / zoomState.k,
      ];
      const inLabelView = (b) =>
        b[1][0] >= labelWorldBox[0] &&
        b[0][0] <= labelWorldBox[2] &&
        b[1][1] >= labelWorldBox[1] &&
        b[0][1] <= labelWorldBox[3];

      const ringPreload = ringsEnabled
        ? Math.min(
            municipalitySplitThreshold(state.manifest.rings.preload_span[SPLIT_RINGS] * proj.scale()),
            ...semantic.map((s) => s.splitAt)
          ) / 1.5
        : Infinity;

      if (zoomState.k >= ringPreload && !topologies.rings) ensureRings();
      populateRings();

      visibleMunicipalities = new Set(
        ringItems.filter((m) => zoomState.k >= ringThresholds.get(m.code)).map((m) => m.code)
      );
      visibleCities = new Set(
        semantic.filter((s) => semanticOpacity(zoomState.k, s.span).borders > 0).map((s) => s.code)
      );
      visibleCities.wards = new Set(
        semantic.filter((s) => zoomState.k >= s.splitAt && Boolean(topologies[s.city])).map((s) => s.code)
      );
      if (state.view !== 'region' && !state.drill) {
        for (const code of separateIslands) visibleMunicipalities.add(code);
      }

      const blocked = getOcclusions();
      const nameViewport = visibleBox([[0, 0], [W, H]], blocked);
      const hokkaidoHandover = areaNameVisibility(hokkaidoBounds, nameViewport, zoomState.k).handover;

      if (!state.drill && state.view !== 'region' && zoomState.k >= 1.15 && !topologies.subprefectures) {
        ensureSubprefectures(false);
      }
      subprefecturesVisible =
        !state.drill &&
        state.view !== 'region' &&
        zoomState.k >= SPLIT_FLOOR_ZOOM &&
        hokkaidoHandover > 0 &&
        extraItems.some((item) => !item.island);
      visibleCities.subprefectures = subprefecturesVisible;

      if (zoomState.k >= 3 && !topologies.allLakes) ensureLakes(false);

      splitMetros = new Set(
        state.view === 'metro_area'
          ? state.names.metros.filter((m) => isShownAsRemainder({ name: m.en }, state.view)).map((m) => m.en)
          : []
      );

      contextLines
        .attr('display', zoomState.k <= 2 ? 'none' : null)
        .attr('opacity', Math.max(0, Math.min(1, (zoomState.k - 2) / 2)));

      const nextPartition = [
        [...visibleMunicipalities].join(','),
        [...visibleCities].join(','),
        [...visibleCities.wards].join(','),
        subprefecturesVisible ? '1' : '0',
        topologies.rings ? '1' : '0',
      ].join('|');

      if (nextPartition !== partitionKey) {
        partitionKey = nextPartition;
        const tip = document.querySelector('#map-tooltip');
        if (tip) tip.hidden = true;
        updateQuickChipsImpl();

        // Update display-sliver absorption and shared-arc border meshes.
        const bt = buildBorderTopology(topologies, state.names, borderTopoCache);
        const slivers = ringsEnabled ? bt.objects.displaySlivers.geometries : [];
        const sliverOwners = displaySliverOwners(slivers, visibleMunicipalities, visibleCities, state.names.cities);
        const expanded = new Map();
        const expandedCities = new Map();
        const cityOfWard = new Map(state.names.cities.flatMap((c) => c.ward_codes.map((code) => [code, c.code])));
        const mergeSlivers = (g, extraGeoms) => ({ ...g, ...topojson.mergeArcs(bt, [g, ...extraGeoms]) });

        for (const target of new Set(sliverOwners.values())) {
          const orig = [...bt.objects.leaves.geometries, ...bt.objects.wards.geometries].find((g) => g.id === target);
          if (orig) {
            expanded.set(target, mergeSlivers(orig, slivers.filter((g) => sliverOwners.get(g.id) === target)));
          }
        }
        for (const s of semantic) {
          const extrasForCity = slivers.filter((g) => {
            const owner = sliverOwners.get(g.id);
            return owner === s.code || cityOfWard.get(owner) === s.code;
          });
          const baseCity = bt.objects.cities.geometries.find((g) => g.id === s.code);
          expandedCities.set(s.code, extrasForCity.length ? mergeSlivers(baseCity, extrasForCity) : baseCity);
        }

        const displayFeature = (f) =>
          expanded.has(f.properties.code)
            ? { ...f, geometry: topojson.feature(bt, expanded.get(f.properties.code)).geometry }
            : f;

        for (const item of ringItems) {
          const hasSlivers = expanded.has(item.code);
          if (hasSlivers || item.hadDisplaySlivers) {
            item.node.datum(displayFeature(item.f)).attr('d', path);
          }
          item.hadDisplaySlivers = hasSlivers;
        }

        for (const s of semantic) {
          const hasSlivers = slivers.some((g) => {
            const owner = sliverOwners.get(g.id);
            return owner === s.code || cityOfWard.get(owner) === s.code;
          });
          s.displayBorderIds = hasSlivers ? cityBorderIds(expandedCities.get(s.code)) : s.borderIds;
          if (hasSlivers || s.hadDisplaySlivers) {
            s.populate();
            const cityFeature = { ...s.union, geometry: topojson.feature(bt, expandedCities.get(s.code)).geometry };
            s.cityFill.datum(cityFeature).attr('d', path);
            s.countTarget.datum(cityFeature).attr('d', path);
            for (const wardItem of s.list) {
              wardItem.node.datum(displayFeature(wardItem.f)).attr('d', path);
            }
            const mesh = arcMesh(bt, s.displayBorderIds, exteriorIds);
            const meshD = path(mesh);
            s.boundary.datum(mesh).attr('d', meshD);
            s.outline.select('path').datum(s.union).attr('d', meshD);
          }
          s.hadDisplaySlivers = hasSlivers;
        }
        mapFrame.displaySliverOwners = sliverOwners;

        const visibleCityIds = new Set(
          semantic.filter((s) => visibleCities.has(s.code)).flatMap((s) => [...s.displayBorderIds])
        );
        // Excluded arcs as parts: the fixed coastline stays cached in arcMesh; only city outlines change.
        const prefExcluded = [exteriorIds, visibleCityIds];

        if (prefectureBorder) {
          const prefMesh = arcMesh(bt, new Set([...prefectureIds].filter((a) => !visibleCityIds.has(a))), prefExcluded);
          prefBorderSegments = buildBorderSegments(prefMesh);
          prefectureBorder.datum(prefMesh);
        }

        for (const rec of contextLineRecords) {
          const mesh = arcMesh(bt, new Set([...rec.borderIds].filter((a) => !visibleCityIds.has(a))), prefExcluded);
          rec.segments = buildBorderSegments(mesh);
          rec.node.datum(mesh);
        }

        const municipalExcluded = new Set([...prefectureIds, ...exteriorIds, ...visibleCityIds]);
        const wardCityArcs = new Set();
        const selectedGeoms = [];
        for (const c of state.names.cities) {
          if (visibleCities.wards.has(c.code) || state.drill === c.en) {
            const cityGeom = expandedCities.get(c.code) || bt.objects.cities.geometries.find((g) => g.id === c.code);
            for (const a of arcIds(cityGeom)) {
              municipalExcluded.add(a);
              wardCityArcs.add(a);
            }
            selectedGeoms.push(
              ...bt.objects.wards.geometries
                .filter((g) => c.ward_codes.includes(g.id))
                .map((g) => expanded.get(g.id) || g)
            );
          }
        }
        selectedGeoms.push(
          ...bt.objects.leaves.geometries
            .filter((g) => visibleMunicipalities.has(g.id))
            .map((g) => expanded.get(g.id) || g)
        );

        const municipalIds = new Set(
          selectedGeoms.flatMap((g) => [...arcIds(g)]).filter((a) => !municipalExcluded.has(a))
        );
        if (subprefecturesVisible) {
          const subTopo = partitionTopology(topologies.prefectures, topologies.rings, topologies.subprefectures);
          const subSource = subTopo.objects[`sub-${state.view === 'metro_area' ? 'metroRest' : 'areas'}`];
          const owners = new Map();
          for (const g of subSource.geometries) {
            for (const a of arcIds(g)) owners.set(a, (owners.get(a) || 0) + 1);
          }
          for (const [a, count] of owners) {
            if (count > 1 && !municipalExcluded.has(a)) municipalIds.add(a);
          }
        }
        const muniMesh = arcMesh(bt, municipalIds, [prefectureIds, exteriorIds, visibleCityIds, wardCityArcs]);
        muniBorderSegments = buildBorderSegments(muniMesh);
        municipalBorder.datum(muniMesh).attr('data-arc-count', municipalIds.size);

        contextLines.raise();
        borderLayer.raise();
        if (state.selection?.whole) selectedOutline.raise();

        if (!state.drill) {
          counts = visibleAreaCounts(
            state.filtered,
            state.view,
            state.filters.location,
            state.geography,
            visibleMunicipalities,
            visibleCities
          );
        }

        for (const { item, node: p } of parentPaths) {
          if (state.view === 'metro_area' && topologies.rings && state.names.metros.some((m) => m.id === item.f.id)) {
            const rt = topologies.rings;
            const rest = rt.objects[`rest${SPLIT_RINGS}`]?.geometries.find((g) => g.id === item.f.id);
            if (rest) {
              const unsplit = rt.objects.rings.geometries.filter(
                (g) =>
                  g.properties.metro_id === rest.id &&
                  (g.properties.fill || (g.properties.ring != null && g.properties.ring <= SPLIT_RINGS)) &&
                  !visibleMunicipalities.has(g.id)
              );
              item.f = mainLand({ ...item.f, geometry: topojson.merge(rt, [rest, ...unsplit]) });
              p.datum(item.f).attr('d', path(item.f));
            }
          }

          if (state.view === 'metro_area' && splitMetros.has(item.name)) {
            mapFrame.remainders ??= new Map();
            const members = [
              ...ringItems.filter(
                (m) =>
                  visibleMunicipalities.has(m.code) &&
                  state.names.metros.find((n) => n.id === m.f.properties.metro_id)?.en === item.name
              ),
              ...semantic
                .filter((s) => visibleCities.has(s.code) && s.parentName === item.name)
                .map((s) => ({ f: s.union })),
            ];
            const remKey = `${item.name}|${members.map((m) => m.f.id).join(',')}`;
            let remFeature = mapFrame.remainders.get(remKey);
            if (!remFeature) {
              const topo = partitionTopology(topologies.prefectures, topologies.rings, topologies.subprefectures);
              const parentGeom = topo.objects.metros.geometries.find((g) => g.id === item.f.id);
              const cutGeoms = members.map((m) => topo.objects.leaves.geometries.find((g) => g.id === m.f.id));
              remFeature = {
                ...item.f,
                properties: { ...item.f.properties, splitState: remKey },
                geometry: subtractAreas(topo, parentGeom, cutGeoms, proj),
              };
              mapFrame.remainders.set(remKey, remFeature);
            }
            item.labelFeature = remFeature;
            item.point = null;
            item.bounds = boundsOf(remFeature);
          } else {
            delete item.labelFeature;
            item.point = null;
            item.bounds = boundsOf(item.f);
          }

          const n = counts[state.drill ? item.code : item.name] || 0;
          const hidden = subprefecturesVisible && item.name === 'Hokkaido';
          p.attr('fill', colour(n)).classed('active', Boolean(n || item.parentTotal));
          if (hidden) hideArea(p);
          else {
            p.attr('aria-hidden', null);
            bindArea(p, item, n);
          }
        }

        // Refresh Hokkaido subprefecture remainder geometries only on partition change.
        if (subprefecturesVisible) {
          const topo = partitionTopology(topologies.prefectures, topologies.rings, topologies.subprefectures);
          mapFrame.subRemainders ??= new Map();
          for (const item of extraItems) {
            if (item.island) continue;
            const parentGeom = topo.objects[`sub-${state.view === 'metro_area' ? 'metroRest' : 'areas'}`].geometries.find(
              (g) => g.id === item.code
            );
            const cutGeoms = topo.objects.leaves.geometries.filter((g) => {
              const isVisible =
                visibleMunicipalities.has(g.id) ||
                state.names.cities.some((c) => c.code === g.id && visibleCities.has(c.code));
              if (!isVisible) return false;
              const loc = state.geography.find((l) => l.municipality_code === g.id);
              return (
                loc?.subprefecture?.code === item.code &&
                (state.view !== 'metro_area' || loc?.metro_area !== 'Sapporo')
              );
            });
            const subKey = `${item.code}|${state.view}|${cutGeoms.map((g) => g.id).join(',')}`;
            if (!mapFrame.subRemainders.has(subKey)) {
              mapFrame.subRemainders.set(subKey, {
                ...item.f,
                properties: { ...item.f.properties, splitState: subKey },
                geometry: cutGeoms.length ? subtractAreas(topo, parentGeom, cutGeoms, proj) : item.f.geometry,
              });
            }
            const subFeature = mapFrame.subRemainders.get(subKey);
            item.point = null;
            item.bounds = boundsOf(subFeature);
            item.labelFeature = subFeature;
          }
        }

        if (state.selection && !state.drill) onDetailsRefresh();
      }

      // Sync islands & subprefectures visibility and lazy label anchors.
      for (const item of extraItems) {
        const active = item.island || subprefecturesVisible;
        item.count = counts[`${item.island ? 'municipality:' : 'subprefecture:'}${item.code}`] || 0;
        item.node
          .attr('fill', colour(item.count))
          .classed('active', Boolean(item.count))
          .classed('selected', state.selection?.code === item.code);
        if (active) {
          item.node.attr('aria-hidden', null);
          bindArea(item.node, item, item.count);
          if ((!item.island || item.count) && inLabelView(item.bounds)) {
            candidates.push({
              ...item,
              point: zoomState.apply(ensurePoint(item)),
              priority: 0,
              opacity: item.count ? 1 : 0.5,
              fill: colour(item.count),
            });
          }
        } else {
          hideArea(item.node);
        }
      }

      // Sync municipality rings (lazy labelAnchor only for visible in-viewport rings).
      for (const item of ringItems) {
        const split = visibleMunicipalities.has(item.code);
        item.count = counts[`municipality:${item.code}`] || 0;
        item.node
          .attr('fill', colour(item.count))
          .classed('active', Boolean(item.count))
          .classed('selected', state.selection?.code === item.code);
        if (split) {
          item.node.attr('aria-hidden', null);
          bindArea(item.node, item, item.count);
          if (zoomState.k >= item.labelAt && inLabelView(item.bounds)) {
            candidates.push({
              ...item,
              priority: 0,
              point: zoomState.apply(ensurePoint(item)),
              opacity: item.count ? 1 : 0.5,
              fill: colour(item.count),
            });
          }
        } else {
          hideArea(item.node);
        }
      }

      // Sync semantic core cities & ward layers (lazy city preload & lazy ward anchors).
      for (const s of semantic) {
        const inView = inLabelView(s.bounds);
        if (zoomState.k >= s.splitAt / 1.5 && !topologies[s.city] && inView) {
          ensureCity(s.city);
        }
        s.populate();
        const op = semanticOpacity(zoomState.k, s.span);
        const split = zoomState.k >= s.splitAt && Boolean(topologies[s.city]);
        const cityStage = visibleCities.has(s.code);

        s.cityFill
          .attr('fill', colour(s.cityItem.count))
          .classed('active', Boolean(s.cityItem.count))
          .classed('selected', state.selection?.view === 'city' && state.selection.code === s.code);
        if (cityStage && !split) {
          s.cityFill.attr('aria-hidden', null);
          bindArea(s.cityFill, s.cityItem, s.cityItem.count);
        } else {
          hideArea(s.cityFill);
        }

        s.group
          .attr('opacity', split ? 1 : 0)
          .attr('pointer-events', split ? 'auto' : 'none')
          .attr('aria-hidden', split ? null : 'true');

        if (s.lastWardSplit !== split) {
          s.lastWardSplit = split;
          for (const wardItem of s.list) {
            const p = wardItem.node;
            if (split) {
              p.attr('aria-hidden', null);
              bindArea(p, wardItem, wardItem.count);
              p.attr('pointer-events', 'auto');
              if (!wardItem.count) p.on('click', (e) => e.stopPropagation());
            } else {
              hideArea(p);
            }
          }
        }

        s.outline.attr('opacity', split ? 0 : op.borders).attr('pointer-events', 'none');

        if (split && inView) {
          for (const wardItem of s.list) {
            if (!inLabelView(wardItem.bounds)) continue;
            candidates.push({
              ...wardItem,
              point: zoomState.apply(ensurePoint(wardItem)),
              opacity: wardItem.count ? 1 : 0.5,
              fill: colour(wardItem.count),
            });
          }
        }
      }

      // Apply viewport culling across all map SVG layers & border meshes.
      applyViewportCulling(zoomState);

      // Sync curved area/city watermarks (2 zoom buckets per octave instead of 8, cached world-scale wrap candidates).
      for (const s of ghosts) {
        const displayName = s.city
          ? s.options[state.lang] ||
            localName(state.names.cities.find((c) => c.en === s.city) || { en: s.city }, state.lang)
          : mapName(s.id.replace(/-remainder$/, ''));
        s.text = state.lang !== 'ja' && s.preset.case === 'upper' ? displayName.toUpperCase() : displayName;
        s.watermark.attr('data-name', s.text);

        const a = zoomState.apply(s.bounds[0]);
        const b = zoomState.apply(s.bounds[1]);
        const win = areaNameVisibility(s.bounds, nameViewport, zoomState.k);
        const winOpacity = win.handover * win.retirement;
        handovers.set(s.id, win.handover);
        s.watermark.attr('data-handover', win.handover).attr('data-visibility', 0);

        const visible =
          !(s.id === 'Hokkaido-remainder' && (subprefecturesVisible || visibleCities.wards.has('01100'))) &&
          winOpacity > 0 &&
          a[0] < W &&
          b[0] > 0 &&
          a[1] < H - bottomReserve &&
          b[1] > 0;

        if (!visible) {
          hideGhost(s);
          s.lastSig = '';
          continue;
        }

        const bucket = 2 ** (Math.floor(Math.log2(zoomState.k) * 2) / 2);
        const ratio = zoomState.k / bucket;
        const widthKey = `${state.lang}|${s.text}`;
        let widths = mapFrame.ghostWidths.get(widthKey);
        if (!widths) {
          const probe = s.watermark.append('text').attr('font-size', 100);
          widths = Array.from(s.text).map((ch) => {
            probe.text(ch);
            const measured =
              probe.node().getComputedTextLength?.() ||
              probe.node().getBBox?.().width ||
              (/[^\x00-\xff]/.test(ch) ? 100 : /\s/.test(ch) ? 40 : 70);
            return measured / 100;
          });
          probe.remove();
          mapFrame.ghostWidths.set(widthKey, widths);
        }

        const layoutKey = `${s.id}|${bucket}|${widthKey}`;
        let cached = mapFrame.ghostLayouts.get(layoutKey);
        if (!cached) {
          const baseline = s.options.wrapAround ? [] : (mapFrame.ghostBaselines[s.id] ??= prefectureBaseline(s.rings, s.options));
          const scalePt = (p) => [p[0] * bucket, p[1] * bucket];
          const glyphLayout = ghostGlyphLayout(
            baseline.map(scalePt),
            s.options.wrapAround ? s.rings : s.rings.map((r) => r.map(scalePt)),
            s.text,
            Math.min(70, 32 + bucket * 2) * s.preset.size,
            state.lang === 'ja',
            widths,
            {
              ...s.options,
              preset: s.preset,
              wrapRings: s.parentRings,
              obstacles: s.obstacles || [],
              scale: s.options.wrapAround ? bucket : 1,
            }
          );
          cached = {
            layout: glyphLayout,
            points: glyphLayout.path
              ? glyphLayout.path
                  .slice(1)
                  .split('L')
                  .map((p) => p.split(',').map(Number))
              : [],
            samples: new Map(),
          };
          mapFrame.ghostLayouts.set(layoutKey, cached);
        }

        const glyphLayout = cached.layout;
        const toScreen = (p) => [p[0] * ratio + zoomState.x, p[1] * ratio + zoomState.y];

        // Compute fractional glyph visibility for continuous readability fade.
        const radius = glyphLayout.fontSize * ratio * 0.5;
        const readable = glyphLayout.glyphs
          .filter((g) => g.char.trim())
          .reduce((sum, g) => {
            const [gx, gy] = toScreen(g.point);
            const side = Math.max(1, 2 * radius);
            const share =
              (Math.max(0, Math.min(W, gx + radius) - Math.max(0, gx - radius)) *
                Math.max(0, Math.min(H - bottomReserve, gy + radius) - Math.max(0, gy - radius))) /
              (side * side);
            const occluded = blocked.some((o) => gx >= o.x && gx <= o.x + o.w && gy >= o.y && gy <= o.y + o.h);
            return sum + (occluded ? 0 : share);
          }, 0);

        const letterCount = Array.from(s.text).filter((ch) => ch.trim()).length;
        const lo = Math.min(4, letterCount - 1);
        const hi = Math.min(5, letterCount);
        const frac = hi > lo ? Math.max(0, Math.min(1, (readable - lo) / (hi - lo))) : 1;
        const readOpacity = frac * frac * (3 - 2 * frac);
        const entry = win.handover * readOpacity;
        const handoverVal = win.extent >= 1 ? win.handover : entry;
        const visibility = entry * win.retirement;
        // All or nothing: a name is either at its normal brightness or hidden (switching halfway through its
        // zoom ramp), so it looks the same at every zoom level; the time fade covers the switch. Area and city
        // labels hand over at the same point.
        const shownName = visibility >= 0.5;
        handovers.set(s.id, shownName ? 1 : 0);

        const finalOpacity = shownName ? s.preset.opacity : 0;
        s.watermark.attr('data-handover', handoverVal).attr('data-visibility', visibility);

        if (finalOpacity <= 0) {
          hideGhost(s);
          s.lastSig = '';
          continue;
        }
        showGhost(s, finalOpacity);

        const sampleKey = `${state.view}|${partitionKey}`;
        const shelfSig = blocked
          .filter((o) => o.x === 0 && o.w === W)
          .map((o) => `${Math.round(o.y)}:${Math.round(o.h)}`)
          .join(',');
        const sig = `${layoutKey}|${zoomState.x.toFixed(1)}|${zoomState.y.toFixed(1)}|${zoomState.k.toFixed(4)}|${sampleKey}|${dataVersion}|${shelfSig}`;
        if (s.lastSig === sig) continue;
        s.lastSig = sig;

        s.clip.attr('d', s.clipRings.map((r) => `M${r.map((p) => zoomState.apply(p).join(',')).join('L')}Z`).join(''));
        s.parentClip?.attr('d', s.parentRings.map((r) => `M${r.map((p) => zoomState.apply(p).join(',')).join('L')}Z`).join(''));
        s.baselinePath.attr('d', cached.points.map((p, i) => `${i ? 'L' : 'M'}${toScreen(p).join(',')}`).join(''));

        if (!cached.samples.has(sampleKey)) {
          cached.samples.set(
            sampleKey,
            glyphLayout.glyphs.map((glyph) => {
              const world = [glyph.point[0] / bucket, glyph.point[1] / bucket];
              const lonLat = proj.invert(world);
              const ward =
                s.city &&
                visibleCities.wards.has(s.code || coreCode(s.city)) &&
                s.related[0].list.find(
                  (w) =>
                    world[0] >= w.bounds[0][0] &&
                    world[0] <= w.bounds[1][0] &&
                    world[1] >= w.bounds[0][1] &&
                    world[1] <= w.bounds[1][1] &&
                    d3.geoContains(w.f, lonLat)
                );
              if (ward) return `ward:${ward.f.properties.code}`;
              const muni = ringAt(world);
              if (muni) return `municipality:${muni.code}`;
              const city = semantic.find(
                (c) =>
                  visibleCities.has(c.code) &&
                  !visibleCities.wards.has(c.code) &&
                  world[0] >= c.bounds[0][0] &&
                  world[0] <= c.bounds[1][0] &&
                  world[1] >= c.bounds[0][1] &&
                  world[1] <= c.bounds[1][1] &&
                  d3.geoContains(c.union, lonLat)
              );
              if (city) return `city:${city.code}`;
              const sub =
                subprefecturesVisible &&
                extraItems.find(
                  (item) =>
                    !item.island &&
                    world[0] >= item.bounds[0][0] &&
                    world[0] <= item.bounds[1][0] &&
                    world[1] >= item.bounds[0][1] &&
                    world[1] <= item.bounds[1][1] &&
                    d3.geoContains(item.f, lonLat)
                );
              if (sub) return `subprefecture:${sub.code}`;
              const parent = items.find(
                (item) =>
                  !item.inset &&
                  world[0] >= item.bounds[0][0] &&
                  world[0] <= item.bounds[1][0] &&
                  world[1] >= item.bounds[0][1] &&
                  world[1] <= item.bounds[1][1] &&
                  d3.geoContains(item.f, lonLat)
              );
              return parent?.name;
            })
          );
        }

        const samples = cached.samples.get(sampleKey);
        const glyphJoin = s.watermark.selectAll('text').data(glyphLayout.glyphs);
        glyphJoin.exit().remove();
        const glyphEnter = glyphJoin
          .enter()
          .append('text')
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'central');
        glyphEnter.append('textPath');

        const merged = glyphEnter.merge(glyphJoin);
        merged.each(function (glyph, i) {
          const fill = colour(counts[samples[i]] || 0);
          const centre = toScreen(glyph.point);
          const r = glyphLayout.fontSize * ratio * 0.8;
          const inShelf = blocked.some(
            (o) => o.x === 0 && o.w === W && centre[0] + r > o.x && centre[0] - r < o.x + o.w && centre[1] + r > o.y && centre[1] - r < o.y + o.h
          );
          const textSel = d3
            .select(this)
            .attr('display', inShelf ? 'none' : null)
            .attr('font-size', glyphLayout.fontSize * ratio)
            .attr('data-centre', centre.join(','))
            .attr('data-fill', fill)
            .style('fill', ghostInk(fill, s.preset.tint));
          textSel
            .select('textPath')
            .attr('href', `#ghost-path-${s.id}`)
            .attr('startOffset', glyph.offset * ratio)
            .text(glyph.char);
        });
      }

      // City-stage labels & perimeter targets.
      for (const s of semantic) {
        const item = s.cityItem;
        const opacity = semanticOpacity(zoomState.k, s.span).borders * (1 - (handovers.get(s.city) || 0));
        const cityCount = counts[`city:${s.code}`] || 0;
        if (visibleCities.has(s.code) && !visibleCities.wards.has(s.code) && opacity > 0 && inLabelView(item.bounds)) {
          candidates.push({
            ...item,
            count: cityCount,
            priority: -1,
            point: zoomState.apply(ensurePoint(item)),
            opacity: opacity * (cityCount ? 1 : 0.5),
            fill: colour(cityCount),
          });
        }
        const active = visibleCities.has(s.code);
        if (active) {
          bindArea(s.countTarget, item, item.count);
          s.countTarget.attr('pointer-events', 'stroke').attr('tabindex', 0).attr('aria-hidden', null);
        } else {
          hideArea(s.countTarget);
        }
      }

      // Top-level prefecture / region / metro labels.
      for (const item of items) {
        if (item.inset || (subprefecturesVisible && item.name === 'Hokkaido')) continue;
        if (!inLabelView(item.bounds)) continue;
        const count =
          item.name === 'Tokyo' && state.view === 'prefecture' && !visibleCities.has('13100')
            ? parentTotals.Tokyo || 0
            : counts[state.drill ? item.code : item.name] || 0;
        const opacity = (count ? 1 : 0.5) * (1 - (handovers.get(`${item.name}-remainder`) || 0));
        const pt = ensurePoint(item);
        if (!pt.every(Number.isFinite) || opacity === 0 || (!count && !state.drill && zoomState.k < 2.4)) {
          continue;
        }
        candidates.push({
          ...item,
          priority:
            state.view === 'region'
              ? 3
              : state.view === 'metro_area' && state.names.metros.some((m) => m.en === item.name)
                ? 2
                : 1,
          point: zoomState.apply(pt),
          count,
          opacity,
          fill: colour(count),
        });
      }

      // Size in-viewport label candidates using cached metrics.
      const probeGroup = labelsLayer.append('g').attr('visibility', 'hidden').attr('pointer-events', 'none');
      const sized = candidates.map((c) => {
        const text = c.labelCity
          ? displayCityName(c.name, state.lang, state.names)
          : mapName(c.name, c.city || state.drill, c.code);
        const lines =
          c.labelCity && state.lang === 'en' && cityHasPrefectureName(c.name, state.names)
            ? [c.name, 'City']
            : [text];
        if (c.count) lines.push(String(c.count));

        const textBounds = measureLines(lines, Boolean(c.count), probeGroup);
        const shape = getLabelShape(c.labelFeature || c.f);
        const rings = shape.rings;
        if (!shape.alternatives) {
          shape.alternatives = [];
          for (let row = 1; row < 12; row++) {
            for (let col = 1; col < 12; col++) {
              const pt = [
                c.bounds[0][0] + ((c.bounds[1][0] - c.bounds[0][0]) * col) / 12,
                c.bounds[0][1] + ((c.bounds[1][1] - c.bounds[0][1]) * row) / 12,
              ];
              if (insideRings(pt, rings)) shape.alternatives.push(pt);
            }
          }
        }

        const constraint =
          c.priority >= 2
            ? textBounds.w / Math.max(1, (c.bounds[1][0] - c.bounds[0][0]) * zoomState.k)
            : (c.city || state.drill) && c.count
              ? (textBounds.w * textBounds.h) / Math.max(1, shape.area * zoomState.k ** 2)
              : 0;

        return {
          ...c,
          count: Number(c.count) || 0,
          text,
          lines,
          textBounds,
          reposition: true,
          keepInside: Boolean(c.labelFeature) || (c.priority || 0) < 2,
          boxInside: Boolean(c.labelCity),
          alternativePoints: shape.alternatives.map((p) => zoomState.apply(p)),
          constraint,
          containsPoint: (pt) => {
            const world = zoomState.invert(pt);
            return (
              insideRings(world, rings) &&
              (Boolean(c.code || c.city || c.labelCity || state.drill) || !ringAt(world))
            );
          },
        };
      });
      probeGroup.remove();

      const labelKey = (c) => `${c.code || c.city || (c.labelCity ? 'city' : null) || state.drill || 'main'}:${c.name}`;
      for (const c of sized) {
        const id = labelKey(c);
        if (labelNodes.has(id)) {
          c.preferOffset = labelOffsets.get(id) || null;
        }
      }
      const placed = placeLabels(sized, [[6, 6], [W - 6, H - 6]], blocked);
      const visibleIds = new Set(placed.map(labelKey));
      labelOffsets.clear();
      for (const c of placed) labelOffsets.set(labelKey(c), [c.point[0] - c.anchor[0], c.point[1] - c.anchor[1]]);

      // Labels that no longer fit fade out, then leave the DOM.
      const fade = !reducedMotion();
      for (const [id, g] of labelNodes) {
        if (!visibleIds.has(id)) {
          labelNodes.delete(id);
          if (!fade) {
            g.remove();
            continue;
          }
          const node = g.node();
          leavingLabels.add(node);
          g.classed('is-leaving', true).classed('is-entering', false).attr('pointer-events', 'none').attr('tabindex', null);
          setTimeout(() => {
            leavingLabels.delete(node);
            node.remove();
          }, LABEL_FADE_MS);
        }
      }
      labelsFollowing = false;

      // Render/update visible labels.
      for (const c of placed) {
        const [x, y] = c.point;
        const ink = labelInk(c.fill);
        const id = labelKey(c);
        let g = labelNodes.get(id);
        const entering = !g;
        if (!g) {
          g = labelsLayer.append('g');
          labelNodes.set(id, g);
        }

        g.selectAll('*').remove();
        // Where this label sits on screen at the zoom it was placed for (moved from there during a zoom).
        g.node().__labelPoint = [x, y];
        g.attr('transform', null);
        g.attr('class', `map-label-item${c.count ? ' label-button' : ''}${entering && fade ? ' is-entering' : ''}`)
          .attr('opacity', c.opacity)
          .attr('pointer-events', null)
          .attr('role', null)
          .attr('tabindex', null)
          .attr('aria-hidden', null);

        if (c.leader) {
          g.append('line')
            .attr('class', 'label-link')
            .attr('x1', c.leader[0][0])
            .attr('y1', c.leader[0][1])
            .attr('x2', c.leader[1][0])
            .attr('y2', c.leader[1][1])
            .attr('pointer-events', 'none');
        }

        if (c.count) {
          const title = insightTitle(
            c.name,
            c.city || state.drill,
            c.labelCity ? 'city' : c.selectionView || state.view,
            c.code
          );
          g.append('rect')
            .attr('x', c.hitBox.x)
            .attr('y', c.hitBox.y)
            .attr('width', c.hitBox.w)
            .attr('height', c.hitBox.h)
            .attr('fill', 'transparent');
          g.attr('role', 'button')
            .attr('tabindex', 0)
            .attr('aria-label', `${title.oneLine || title.line1}: ${c.count}`)
            .on('click', (e) => activateItem(e, c))
            .on('pointerenter', (e) => highlightItem(c, !isEventOverLake(e)))
            .on('pointermove', (e) => highlightItem(c, !isEventOverLake(e)))
            .on('pointerleave', () => highlightItem(c, false))
            .on('focus', () => highlightItem(c, true))
            .on('blur', () => highlightItem(c, false));
          bindKeyboardButton(g, (e) => activateItem(e, c));
        } else {
          g.attr('pointer-events', 'none')
            .attr('aria-label', null)
            .on('click', null)
            .on('keydown', null)
            .on('keyup', null)
            .on('pointerenter', null)
            .on('pointermove', null)
            .on('pointerleave', null)
            .on('focus', null)
            .on('blur', null);
        }

        const textEl = g
          .append('text')
          .attr('class', 'map-label')
          .attr('data-area', c.name)
          .attr('data-label-kind', c.labelCity ? 'city' : c.city || state.drill ? 'ward' : 'area')
          .attr('data-city', c.city || null)
          .attr('data-code', c.code || null)
          .attr('data-anchor', zoomState.apply(anchorOf(c.labelFeature || c.f)).join(','))
          .attr(
            'data-box',
            JSON.stringify({ x: x + c.textBounds.x, y: y + c.textBounds.y, w: c.textBounds.w, h: c.textBounds.h })
          )
          .attr('x', x)
          .attr('y', y)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .style('fill', ink.fill)
          .style('stroke', ink.halo);

        c.lines.forEach((line, i) => {
          textEl
            .append('tspan')
            .attr('class', c.count && i === c.lines.length - 1 ? 'label-count' : 'label-name')
            .attr('x', x)
            .attr('y', y + (i - (c.lines.length - 1) / 2) * 16)
            .text(line);
        });
      }

      hits.selectAll('circle').attr('r', 22 / zoomState.k);
      const wholeGeom = state.selection?.whole ? selectionGeometry(state.selection) : null;
      selectedOutline.attr('d', wholeGeom ? path(wholeGeom) : null);
      if (state.selection?.whole) selectedOutline.raise();
      else borderLayer.raise();

      const pct = `${Math.round(zoomState.k * 100)}%`;
      if (zoomOutEl && pct !== lastZoomPct) {
        lastZoomPct = pct;
        zoomOutEl.textContent = pct;
      }
      labelsDirty = false;
    };

    // Fast-path data/theme/language update without rebuilding SVG geometry.
    activeScene = {
      view: state.view,
      drill: state.drill,
      W,
      H,
      updateData() {
        dataVersion += 1;
        const totals = computePostingTotals();
        wardTotals = totals.wardTotals;
        cityTotals = totals.cityTotals;

        parentTotals = state.drill
          ? wardCountsFor(state.drill)
          : groupCounts(state.filtered, state.view, state.filters.location, state.geography);
        counts = state.drill
          ? { ...parentTotals }
          : visibleAreaCounts(
              state.filtered,
              state.view,
              state.filters.location,
              state.geography,
              visibleMunicipalities,
              visibleCities
            );

        maxCount = Math.max(1, ...Object.values(parentTotals));
        dark = isDarkTheme(state.theme);
        ({ palette, colour } = createColorScale(maxCount, dark));

        syncLegendAndDrillUi();
        syncInsetCaption();
        syncQuickAreas();

        lakeLayer.selectAll('.lake-water').attr('fill', palette.background).attr('stroke', palette.border);

        if (insetRecord) {
          const { item, node: areaNode } = insetRecord;
          const n = counts[item.name] || 0;
          areaNode.attr('fill', colour(n)).classed('active', Boolean(n));
          bindArea(areaNode, item, n);
        }

        for (const { item, node: p } of parentPaths) {
          item.parentTotal = parentTotals[state.drill ? item.code : item.name] || 0;
          const n = counts[state.drill ? item.code : item.name] || 0;
          const hidden = subprefecturesVisible && item.name === 'Hokkaido';
          p.attr('fill', colour(n)).classed('active', Boolean(n || item.parentTotal));
          if (!hidden) bindArea(p, item, n);
        }

        for (const s of semantic) {
          s.cityItem.count = cityTotals.get(s.code) || 0;
          if (s.list.length) {
            const liveWardCounts = wardCountsFor(s.city);
            for (const wardItem of s.list) {
              wardItem.count = liveWardCounts[wardItem.code] || 0;
              wardItem.node.attr('fill', colour(wardItem.count)).classed('active', Boolean(wardItem.count));
            }
            s.lastWardSplit = null;
          }
        }

        syncSelectionHighlight();
        drawLabelsImpl();
      },
    };

    // Commit crisp SVG transform, stroke scale, and viewport culling.
    let labelsDirty = false;
    const commitMapTransform = (tr, { redrawLabels = false } = {}) => {
      committedZoom = tr;
      mapSvgNode.style.transform = '';
      content.attr('transform', tr);
      lakeLayer.attr('transform', tr);
      updateStrokeVars(tr.k);
      applyViewportCulling(tr);
      if (redrawLabels) {
        viewportNode.classList.remove('is-moving');
        labelsNode.style.transform = '';
        labelsNode.style.opacity = '';
        drawLabelsImpl();
      } else {
        labelsDirty = true;
      }
    };

    const needsSettleCommit = () =>
      labelsDirty ||
      viewportNode.classList.contains('is-moving') ||
      committedZoom !== zoomState ||
      renderedLabelZoom !== zoomState ||
      labelsNode.style.opacity === '0' ||
      watermarksNode.style.opacity === '0';

    // GPU-composited overscan transform during active drag / wheel / spring / camera flight.
    const applyGpuTransform = (tr, { hideLabels = false } = {}) => {
      labelsDirty = true;
      const ds = tr.k / committedZoom.k;
      const tx = tr.x - committedZoom.x * ds;
      const ty = tr.y - committedZoom.y * ds;

      const leftEdge = -padX * ds + tx;
      const rightEdge = (W + padX) * ds + tx;
      const topEdge = -padY * ds + ty;
      const bottomEdge = (H + padY) * ds + ty;
      const needRecommit =
        leftEdge > -8 ||
        rightEdge < W + 8 ||
        topEdge > -8 ||
        bottomEdge < H + 8 ||
        ds > 1.85 ||
        ds < 0.55;

      if (needRecommit) {
        commitMapTransform(tr, { redrawLabels: false });
      } else {
        mapSvgNode.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${ds})`;
      }

      const lds = tr.k / renderedLabelZoom.k;
      const ltx = tr.x - renderedLabelZoom.x * lds;
      const lty = tr.y - renderedLabelZoom.y * lds;
      watermarksNode.style.transform = `translate3d(${ltx}px, ${lty}px, 0) scale(${lds})`;
      // Background area names fade out as soon as the zoom changes and come back, re-laid out, once it settles
      // (a pan keeps them on screen).
      const hideNames = hideLabels || Math.abs(lds - 1) >= 1e-4;
      if (hideNames && watermarksNode.style.opacity !== '0') ghostsHiddenAt = performance.now();
      if (hideNames) watermarksNode.style.opacity = '0';
      else if (!ghostSettleTimer) watermarksNode.style.opacity = '';

      if (hideLabels) {
        labelsNode.style.opacity = '0';
      } else if (Math.abs(lds - 1) >= 1e-4) {
        // Zooming: move every label to where its point now is (same text size); placement waits for the settle.
        labelsNode.style.opacity = '';
        labelsNode.style.transform = '';
        labelsFollowing = true;
        for (const node of labelsLayer.node().children) {
          const p = node.__labelPoint;
          if (!p) continue;
          node.setAttribute('transform', `translate(${p[0] * (lds - 1) + ltx},${p[1] * (lds - 1) + lty})`);
        }
      } else {
        if (labelsFollowing) {
          for (const node of labelsLayer.node().children) node.removeAttribute('transform');
          labelsFollowing = false;
        }
        labelsNode.style.opacity = '';
        labelsNode.style.transform = `translate3d(${tr.x - renderedLabelZoom.x}px, ${tr.y - renderedLabelZoom.y}px, 0)`;
      }
    };

    // Pan limit (a rectangle around the mainland) and D3 zoom setup.
    const panViewport = countryLayout(W, H, { mobile, top: mobile ? (H < 500 ? 110 : 215) : 215, overlays }).viewport;
    const computeVisibleRect = () => {
      const stage = getStageRect();
      if (!stage) return panViewport;
      const selectors = ['.map-card', '.map-footer', '.map-zoom'];
      if (!document.querySelector('#details')?.hidden) selectors.push('#details');
      const filtersOpen = isMobile()
        ? document.body.classList.contains('mobile-filters')
        : !document.body.classList.contains('filters-collapsed');
      if (filtersOpen) selectors.push('#filters');

      const boxes = selectors
        .map((s) => document.querySelector(s))
        .filter((el) => el && !el.hidden && el.getBoundingClientRect)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left - stage.left, y: r.top - stage.top, w: r.width, h: r.height };
        });
      return visibleBox([[0, 0], [W, H]], boxes);
    };
    const getVisibleRect = () => (cachedVisibleRect ??= computeVisibleRect());

    const getFitBox = () => {
      cachedVisibleRect = null;
      const rect = getStageRect();
      if (rect?.width > 0 && rect?.height > 0) return getVisibleRect();
      return countryLayout(W, H, { mobile, top: topMargin, overlays, leftPanel, rightPanel }).viewport;
    };

    const neutral = { x: (W - mapFrame.initialWidth) / 2, y: (H - mapFrame.initialHeight) / 2 };
    const constrain = panLimit(mapFrame.panRect, panViewport, neutral, getVisibleRect, {
      land: mapFrame.land,
      reach: PAN_REACH,
      minLand: GLIDE_MIN_LAND,
    });
    // Explicit area fits may need less than 100% in the narrow space between a mobile
    // header and sheet: keep the pan limit, without the country-fit pin.
    const constrainSelection = panLimit(mapFrame.panRect, panViewport, { x: 0, y: 0 }, getVisibleRect, {
      countryFit: false,
    });

    let restoring = false;
    let gesture = false;
    let pointerDragging = false;
    let springing = false;
    let gestureTarget = null;

    const hardClamp = (transform) => constrain(transform, [[0, 0], [W, H]], mapFrame.bounds);

    const settleSpring = () => {
      gesture = false;
      pointerDragging = false;
      mapGestureActive = false;
      stopSpring();
      let target = gestureTarget || hardClamp(zoomState);
      gestureTarget = null;
      // Only sea in view: glide back until the nearest coast is well inside the visible box.
      const glide = glideToLand(mapFrame.land, target, getVisibleRect(), { inset: GLIDE_INSET, minLand: GLIDE_MIN_LAND });
      if (glide) target = hardClamp(glide);
      if (Math.hypot(target.x - zoomState.x, target.y - zoomState.y) < 1e-6) return false;

      const applySpring = (tr) => {
        springing = true;
        viewportSel.call(zoomBehavior.transform, tr);
        springing = false;
      };
      if (isReducedMotion()) {
        applySpring(target);
        commitMapTransform(zoomState, { redrawLabels: true });
        return false;
      }
      viewportNode.classList.add('is-moving');
      stopSpring = springBack(zoomState, target, applySpring, {
        duration: glide ? GLIDE_MS : undefined,
        onEnd: () => {
          stopSpring = () => {};
          if (!cameraFlying && !mapGestureActive) {
            commitMapTransform(zoomState, { redrawLabels: true });
          }
        },
      });
      return true;
    };

    zoomBehavior = d3
      .zoom()
      .extent([[0, 0], [W, H]])
      .scaleExtent([1, MAX_ZOOM])
      .translateExtent(mapFrame.bounds)
      .constrain((tr, extent, bounds) => (gesture ? tr : constrain(tr, extent, bounds)))
      .on('start', (event) => {
        if (springing || restoring) return;
        if (event.sourceEvent) {
          mapGestureActive = true;
          pointerDragging = event.sourceEvent.type !== 'wheel';
          cachedVisibleRect = null;
          stopCamera();
        }
        stopSpring();
        gesture = Boolean(event.sourceEvent);
        gestureTarget = null;
      })
      .on('zoom', (event) => {
        lastMapMotion = Date.now();
        if (gesture && event.sourceEvent) {
          gestureTarget = hardClamp(event.transform);
        }
        const bounded =
          restoring || springing || cameraApplying
            ? event.transform
            : gesture && event.sourceEvent
              ? rubberBand(event.transform, gestureTarget, [[0, 0], [W, H]])
              : hardClamp(event.transform);

        viewportNode.__zoom = bounded;
        zoomState = bounded;

        const pct = `${Math.round(zoomState.k * 100)}%`;
        if (zoomOutEl && pct !== lastZoomPct) {
          lastZoomPct = pct;
          zoomOutEl.textContent = pct;
        }

        if (tooltipEl && !tooltipEl.hidden) tooltipEl.hidden = true;

        if (cameraFlying) {
          viewportNode.classList.add('is-moving');
          applyGpuTransform(zoomState, { hideLabels: true });
          return;
        }

        if (springing) {
          viewportNode.classList.add('is-moving');
          applyGpuTransform(zoomState, { hideLabels: false });
          return;
        }

        if (gesture && event.sourceEvent) {
          viewportNode.classList.add('is-moving');
          applyGpuTransform(zoomState, { hideLabels: false });
          if (event.sourceEvent.type === 'wheel') {
            clearTimeout(settleLabelTimer);
            settleLabelTimer = setTimeout(() => {
              if (!cameraFlying && !springing && !pointerDragging && needsSettleCommit()) {
                commitMapTransform(zoomState, { redrawLabels: true });
              }
              // Wait until the wheel has really paused: notches during a fast zoom come ~100–150 ms apart,
              // and a redraw between them made zooming stutter.
            }, SETTLE_AFTER_WHEEL_MS);
          }
        } else {
          commitMapTransform(zoomState, { redrawLabels: true });
        }
      })
      .on('end', (event) => {
        if (event.sourceEvent) {
          mapGestureActive = false;
          pointerDragging = false;
          clearTimeout(settleLabelTimer);
        }
        let startedSpring = false;
        if (!restoring && !springing && gesture && event.sourceEvent) {
          startedSpring = settleSpring();
        }
        if (event.sourceEvent && !startedSpring && !cameraFlying && needsSettleCommit()) {
          commitMapTransform(zoomState, { redrawLabels: true });
        }
      });

    const origTransform = zoomBehavior.transform;
    zoomBehavior.transform = function (...args) {
      if (!restoring && !springing) {
        if (!cameraApplying) stopCamera();
        mapGestureActive = false;
        pointerDragging = false;
        gesture = false;
        gestureTarget = null;
        stopSpring();
      }
      return origTransform.apply(this, args);
    };

    viewportSel.on('pointerup.spring pointercancel.spring', (event) => {
      if (gesture && event.pointerType !== 'touch') {
        clearTimeout(settleLabelTimer);
        const startedSpring = settleSpring();
        if (!startedSpring && !cameraFlying && needsSettleCommit()) {
          commitMapTransform(zoomState, { redrawLabels: true });
        }
      }
    });

    viewportSel.on('keydown.pan', (event) => {
      if (event.target !== viewportNode) return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const step = (event.shiftKey ? 120 : 48) / zoomState.k;
      const dx = event.key === 'ArrowLeft' ? step : event.key === 'ArrowRight' ? -step : 0;
      const dy = event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0;
      viewportSel.call(zoomBehavior.translateBy, dx, dy);
    });

    if (layoutChanged || frameCreated) zoomState = hardClamp(zoomState);

    viewportSel
      .call(zoomBehavior)
      .on('dblclick.zoom', null)
      .on('click.close', () => onCloseDetails(false));

    restoring = true;
    viewportSel.call(zoomBehavior.transform, zoomState);
    restoring = false;

    zoomToDataImpl = (refit = true) => {
      if (refit) {
        mapFrame = null;
        zoomState = d3.zoomIdentity;
        render();
        zoomToDataImpl(false);
        return;
      }
      const populatedBounds =
        dataBounds(
          items.map((item) => ({ ...item, name: state.drill ? item.code : item.name })),
          counts
        ) || (state.drill ? dataBounds(items, Object.fromEntries(items.map((item) => [item.name, 1]))) : null);
      const fit = fitData(populatedBounds, getFitBox(), { maxZoom: state.drill ? MAX_ZOOM : 4 });
      viewportSel.call(zoomBehavior.transform, d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k));
    };

    fitSelectionImpl = (area) => {
      const targetFeature = selectionFitGeometry(area);
      if (!targetFeature) return;
      const fit = fitData(path.bounds(targetFeature), getFitBox(), { minZoom: 0.01, maxZoom: MAX_ZOOM });
      stopCamera();

      const target = constrainSelection(
        d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k),
        [[0, 0], [W, H]],
        mapFrame.bounds
      );
      const applyFrame = (v) => {
        cameraApplying = true;
        try {
          viewportSel.call(zoomBehavior.transform, d3.zoomIdentity.translate(v.x, v.y).scale(v.k));
        } finally {
          cameraApplying = false;
        }
      };

      if (isReducedMotion()) {
        applyFrame(target);
        return;
      }

      cameraFlying = true;
      viewportNode.classList.add('is-moving');
      const finish = () => {
        cameraFlying = false;
        stopCamera = () => {};
        if (geometryRenderPending) flushGeometryRender();
        else commitMapTransform(zoomState, { redrawLabels: true });
      };
      const cancel = animateCamera(zoomState, target, applyFrame, { centre: [W / 2, H / 2], onEnd: finish });
      stopCamera = () => {
        cancel();
        cameraFlying = false;
        stopCamera = () => {};
        viewportNode.classList.remove('is-moving');
        if (!mapGestureActive) commitMapTransform(zoomState, { redrawLabels: true });
        else labelsDirty = true;
      };
    };
  }

  return {
    render,
    updateData,
    refreshOverlays,
    resetCamera,
    resetProjection,
    isAtCountryFit,
    zoomBy,
    zoomToData: (refit = true) => zoomToDataImpl(refit),
    fitSelection: (area) => fitSelectionImpl(area),
    stopCamera: () => stopCamera(),
    syncSelectionHighlight,
    setSeparateIslands,
    setQuickChipsUpdater: (fn) => {
      updateQuickChipsImpl = fn;
    },
    getPartitionState,
    getMapFrame: () => mapFrame,
    isShownAsRemainder,
    insightTitle,
    areaName,
    mapName,
    coreCode,
    selectionCode,
    ensureCity,
    ensureRings,
    ensureSubprefectures,
    ensureLakes,
    preloadAll,
  };
}
