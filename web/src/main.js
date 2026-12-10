// Application entrypoint: initializes state, loads geography + built-in demo dataset,
// and coordinates the map controller, filter sidebar, details panel, and modal dialogs.

import { APP_NAME, DEFAULT_SUBJECT, POSTINGS_PAGE_SIZE } from './config.js';
import { filterPostings, groupCounts, requiredKeywordSet, sourceStats } from './data/analytics.js';
import { attachStations, createGeography, quickAreaNames } from './data/geography.js';
import { MAX_KEYWORDS, splitKeywords } from './data/agent-prompt.js';
import { decodeCsvBytes, importSingleCsv } from './data/importer.js';
import { clearMappings, clearUpload, loadMappings, loadUpload, saveMappings, saveUpload } from './data/upload-store.js';
import { csvToMappings, mappingIndex, mappingKey, mappingsToCsv, mergeMappings, placeLabel } from './data/value-review.js';
import { createTranslator, formatUploadError, LANGUAGES, localName, translateCategory } from './i18n.js';
import { createLanguageMenu, flagIcon } from './ui/language-menu.js';
import { createMapController } from './map/map-controller.js';
import { createAppState, createDefaultFilters, storage } from './state.js';
import { renderDetailsPanel } from './ui/details.js';
import { createAgentPromptForm } from './ui/agent-prompt-form.js';
import { buildAboutDialog, syncUploadFileNames, wireDialogLightDismiss, wireUploadTabs } from './ui/dialogs.js';
import { el, qs, qsa } from './ui/dom.js';
import { buildFilterControls, updateFilterSummary } from './ui/filters.js';
import { renderImportGuide } from './ui/import-guide.js';
import { openReviewDialog } from './ui/review-dialog.js';

const state = createAppState();
const topologies = {};
let t = createTranslator(state.lang);
let cachedFullGeography = null;
let geoNameEntries = null;
let languageMenu = null;
let demoMetaSnapshot = null;
let selectUploadTab = () => {};
let promptForm = null;
let dialogLang = null;
let savedMappings = [];

const isMobile = () => matchMedia('(max-width: 760px)').matches;

async function loadJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

async function loadOptionalJson(url) {
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

async function loadText(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

function getSubject() {
  return state.meta?.subject || DEFAULT_SUBJECT;
}

function getSubjectLabel() {
  const subj = getSubject();
  return subj.label?.[state.lang] || subj.label?.en || DEFAULT_SUBJECT.label[state.lang];
}

function translateCat(value) {
  // Prefecture, region and metro names used as category values follow the interface language.
  if (state.lang !== 'en' && geoNameEntries?.has(value)) {
    return localName(geoNameEntries.get(value), state.lang);
  }
  return translateCategory(value, state.lang);
}

function getSystemScheme() {
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getRenderedScheme() {
  return state.theme === 'system' ? getSystemScheme() : state.theme;
}

function applyTheme() {
  const metaEl = qs('meta[name="color-scheme"]');
  if (metaEl) {
    metaEl.content = state.theme === 'system' ? 'light dark' : state.theme;
  }
  const rendered = getRenderedScheme();
  document.documentElement.dataset.theme = rendered;
  const label = t(rendered === 'dark' ? 'switchToLight' : 'switchToDark');
  const btn = qs('#theme');
  if (btn) {
    btn.title = label;
    btn.setAttribute('aria-label', label);
    const labelSpan = btn.querySelector('.theme-label');
    if (labelSpan) labelSpan.textContent = label;
  }
}

function toggleTheme() {
  const target = getRenderedScheme() === 'dark' ? 'light' : 'dark';
  if (target === getSystemScheme()) {
    state.theme = 'system';
    storage.remove('atlas-color-scheme');
  } else {
    state.theme = target;
    storage.set('atlas-color-scheme', target);
  }
  applyTheme();
  map.updateData();
}

function closeSources(restoreFocus = false) {
  const pop = qs('#source-popover');
  const btn = qs('#sources-more');
  if (!pop) return;
  pop.hidden = true;
  btn?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) btn?.focus();
}

function renderSources() {
  const root = qs('#dataset-source');
  if (!root) return;
  root.replaceChildren();
  const stats = sourceStats(state.postings);

  const leadText = state.localSource
    ? t('uploadSource')
    : state.meta?.demo
      ? t('demoSource', { date: state.meta.date })
      : t('updated', { date: state.meta?.date || '' });
  root.append(el('span', { text: leadText }));
  if (state.localSource) {
    root.append(
      ' · ',
      el('button', {
        id: 'sources-clear',
        type: 'button',
        class: 'link-button',
        text: t('clearData'),
        onclick: () => openDialog('clear-dialog'),
      })
    );
  }

  for (const s of stats.slice(0, 3)) {
    root.append(el('span', { text: ` · ${s.name}` }));
  }
  if (stats.length <= 3) return;

  const button = el('button', {
    id: 'sources-more',
    type: 'button',
    text: t('sourcesMore', { n: stats.length - 3 }),
    'aria-expanded': 'false',
    'aria-haspopup': 'dialog',
    'aria-controls': 'source-popover',
  });

  const popover = el(
    'span',
    { id: 'source-popover', role: 'dialog', 'aria-labelledby': 'source-heading', tabindex: '-1' },
    [el('strong', { id: 'source-heading', text: t('sourcesHelp') })]
  );
  popover.hidden = true;

  const list = el('span', { class: 'source-list', role: 'list' });
  for (const s of stats) {
    list.append(
      el('span', { role: 'listitem' }, [
        el('span', { text: s.name }),
        el('span', { text: `${s.count} · ${s.share.toFixed(1)}%` }),
      ])
    );
  }
  popover.append(list, el('button', { type: 'button', text: t('close'), onclick: () => closeSources(true) }));

  button.addEventListener('click', () => {
    const opening = popover.hidden;
    popover.hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
    if (opening) popover.focus();
  });

  root.append(button, popover);
}

function syncHeader() {
  const button = qs('#header-toggle');
  const label = t(state.headerExpanded ? 'collapseHeader' : 'expandHeader');
  const card = qs('.map-card');
  card.classList.toggle('header-collapsed', !state.headerExpanded);
  if (card.classList.contains('no-anim')) {
    setTimeout(() => card.classList.remove('no-anim'), 60);
  }
  button.setAttribute('aria-expanded', String(state.headerExpanded));
  button.setAttribute('aria-label', label);
  button.title = label;

  for (const id of ['header-eyebrow', 'header-content']) {
    const section = qs(`#${id}`);
    section.inert = !state.headerExpanded;
    section.setAttribute('aria-hidden', String(!state.headerExpanded));
  }

  const viewBadge = qs('#header-view');
  viewBadge.hidden = state.headerExpanded;
  viewBadge.textContent = t(state.view);

  const titleEl = qs('#dataset-title');
  titleEl.title = titleEl.textContent;
}

function toggleHeader() {
  state.headerExpanded = !state.headerExpanded;
  if (!state.headerExpanded) {
    closeSources();
    if (qs('#header-content').contains(document.activeElement)) {
      qs('#header-toggle').focus({ preventScroll: true });
    }
  }
  storage.set('atlas-header-expanded', String(state.headerExpanded));
  syncHeader();
  map.refreshOverlays();
}

function syncMobileSheetInert() {
  const filtersOpen = isMobile() && document.body.classList.contains('mobile-filters');
  qs('.map-stage').inert = filtersOpen;
  qs('.app-header').inert = filtersOpen;
  const aside = qs('#filters');
  if (filtersOpen) {
    aside.setAttribute('role', 'dialog');
    aside.setAttribute('aria-modal', 'true');
  } else {
    aside.removeAttribute('role');
    aside.removeAttribute('aria-modal');
  }
}

function closeDetails(restoreFocus = false) {
  map.stopCamera();
  const detailsEl = qs('#details');
  const wasClosed = detailsEl.hidden && !state.selection && !state.autoCollapsedFilters;
  detailsEl.hidden = true;
  state.selection = null;
  if (state.autoCollapsedFilters) {
    state.autoCollapsedFilters = false;
    document.body.classList.remove('filters-collapsed');
  }
  if (wasClosed) return;
  map.syncSelectionHighlight();
  if (restoreFocus) {
    const target = state.returnFocus?.isConnected ? state.returnFocus : qs('#map');
    target.focus({ preventScroll: true });
  }
  map.refreshOverlays();
}

function selectArea(name, city = state.drill, selectionView = state.view, code = null, whole = false, focus = true) {
  if (!isMobile() && innerWidth < 1280 && !document.body.classList.contains('filters-collapsed')) {
    state.autoCollapsedFilters = true;
    document.body.classList.add('filters-collapsed');
  }
  const resolvedCode = map.selectionCode(name, city, selectionView, code);
  state.returnFocus = document.activeElement;
  state.postingsVisibleLimit = POSTINGS_PAGE_SIZE;
  state.selection = {
    view: city ? 'ward' : selectionView,
    name,
    ...(city ? { city } : {}),
    ...(resolvedCode ? { code: resolvedCode } : {}),
    ...(whole || selectionView === 'city' ? { whole: true } : {}),
  };

  document.body.classList.remove('mobile-filters');
  syncMobileSheetInert();
  const detailsEl = qs('#details');
  detailsEl.hidden = false;
  detailsEl.dataset.snap = 'half';
  renderDetails();
  if (focus) qs('#detail-title').focus({ preventScroll: true });
  map.syncSelectionHighlight();
  map.refreshOverlays();
}

// Opens the insights panel for a selection that is not one map area: the wards outside a
// drilled city ('elsewhere') or the filtered postings the map cannot place ('unplaced').
function openAreaPanel(selection) {
  if (!isMobile() && innerWidth < 1280 && !document.body.classList.contains('filters-collapsed')) {
    state.autoCollapsedFilters = true;
    document.body.classList.add('filters-collapsed');
  }
  state.returnFocus = document.activeElement;
  state.postingsVisibleLimit = POSTINGS_PAGE_SIZE;
  state.selection = selection;
  document.body.classList.remove('mobile-filters');
  syncMobileSheetInert();
  map.syncSelectionHighlight();
  const detailsEl = qs('#details');
  detailsEl.hidden = false;
  detailsEl.dataset.snap = 'half';
  renderDetails();
  qs('#detail-title').focus();
  map.refreshOverlays();
}

function selectWholeArea(area, focus = true) {
  map.stopCamera();
  if (state.drill) {
    state.drill = null;
    map.render();
  }
  selectArea(area.name, null, area.view, area.code || null, true, focus);
  map.fitSelection(state.selection);
}

async function startDrill(city) {
  if (!topologies[city]) {
    const loaded = await map.ensureCity(city);
    if (!loaded) return;
  }
  closeDetails(false);
  state.drill = city;
  map.render();
  map.zoomToData(false);
  qs('#back')?.focus();
}

function regionBreakdownNote() {
  const counts = groupCounts(state.filtered, 'prefecture', state.filters.location, state.geography);
  const parts = state.names.prefectures
    .filter((p) => p.region === 'Kyushu-Okinawa' && counts[p.en])
    .map((p) => `${map.areaName(p.en)} ${counts[p.en]}`);
  return parts.length ? ` · ${t('regionBreakdown')}: ${parts.join(', ')}` : '';
}

let clearOpenedFromUpload = false;

function openDialog(id) {
  // Keyboard focus goes back where it was (or to the menu button on phones) when the dialog closes.
  const opener = document.activeElement;
  const dialog = qs(`#${id}`);
  dialog?.addEventListener(
    'close',
    () => {
      if (document.querySelector('dialog[open]')) return;
      const visible = opener?.isConnected && opener !== document.body && opener.getClientRects().length > 0;
      const target = visible ? opener : isMobile() ? qs('#menu-toggle') : null;
      target?.focus({ preventScroll: true });
    },
    { once: true }
  );
  document.body.classList.remove('menu-open');
  qs('#menu-toggle').setAttribute('aria-expanded', 'false');
  if (isMobile()) document.body.classList.remove('mobile-filters');
  closeDetails(false);
  syncMobileSheetInert();
  qs(`#${id}`)?.showModal();
}

function showFilters() {
  state.autoCollapsedFilters = false;
  closeDetails(false);
  document.body.classList.remove('filters-collapsed');
  if (isMobile()) document.body.classList.add('mobile-filters');
  setTimeout(() => qs('#filters-close')?.focus(), 0);
  syncMobileSheetInert();
  map.refreshOverlays();
}

function hideFilters() {
  state.autoCollapsedFilters = false;
  document.body.classList.remove('mobile-filters');
  if (!isMobile()) document.body.classList.add('filters-collapsed');
  syncMobileSheetInert();
  map.refreshOverlays();
  (isMobile() ? qs('#filters-open') : qs('#filter-rail'))?.focus();
}

function renderDetails() {
  renderDetailsPanel({
    state,
    topologies,
    map,
    t,
    translateCat,
    getSubject,
    regionBreakdownNote,
    onSelectWholeArea: selectWholeArea,
    onStartDrill: startDrill,
  });
}

// Quick jumps select the whole area and fly the camera to it, like the place-title links.
// Inside a drilled city they select the ward. Focus stays on the button.
function quickJump(event) {
  const name = event.currentTarget.dataset.area;
  if (state.drill) {
    selectArea(state.names.wards.find((w) => w.code === name)?.en || name, state.drill, state.view, name, false, false);
    return;
  }
  selectWholeArea({ name, view: state.view, code: map.selectionCode(name, null, state.view, null) }, false);
}

function updateQuickAreas(quickTotals, parentTotals) {
  const quickNames = state.drill
    ? Object.keys(parentTotals)
        .sort((a, b) => parentTotals[b] - parentTotals[a])
        .slice(0, 3)
    : quickAreaNames(state.view, state.geography, state.names);

  // Reuse button nodes across redraws so keyboard focus stays on the button after a quick jump.
  const container = qs('#quick-areas');
  const previous = new Map(qsa('#quick-areas button').map((b) => [b.dataset.area, b]));
  const buttons = quickNames.map((name) => {
    const label = state.drill ? map.areaName(null, state.drill, name) : map.mapName(name);
    const count = quickTotals[name] || 0;
    const button =
      previous.get(name) ||
      el('button', { type: 'button', 'data-area': name }, [
        el('span', { class: 'quick-name' }),
        ' ',
        el('span', { class: 'quick-count' }),
      ]);
    button.title = `${label} ${count}`;
    button.querySelector('.quick-name').textContent = label;
    button.querySelector('.quick-count').textContent = String(count);
    button.onclick = quickJump;
    return button;
  });
  if (buttons.length !== container.children.length || buttons.some((b, i) => b !== container.children[i])) {
    container.replaceChildren(...buttons);
  }

  map.setQuickChipsUpdater(() => {
    for (const button of qsa('#quick-areas button')) {
      const name = button.dataset.area;
      const label = state.drill ? map.mapName(null, state.drill, name) : map.mapName(name);
      const count = quickTotals[name] || 0;
      const nameSpan = button.querySelector('.quick-name');
      if (nameSpan) nameSpan.textContent = label;
      button.title = `${label} ${count}`;
    }
  });
}

const map = createMapController({
  state,
  topologies,
  loadJson,
  t: (key, args) => t(key, args),
  isMobile,
  onSelectArea: selectArea,
  onCloseDetails: closeDetails,
  onDetailsRefresh: renderDetails,
  onQuickAreasUpdate: updateQuickAreas,
  regionBreakdownNote,
});

function update() {
  const req = requiredKeywordSet(state.postings);
  state.filters.requiredKeywords = req.keywords;
  if (!req.hasRequired) state.filters.required = 'off';
  state.filtered = filterPostings(state.postings, state.filters, state.geography);
  state.unplaced = filterPostings(state.postings, state.filters, state.geography, { placed: false });
  // Postings that offer relocation support, on the map or not (the relocation insights panel).
  state.relocationRows = [...state.filtered, ...state.unplaced].filter((p) => String(p.relocation_support || '').toLowerCase() === 'yes');
  updateFilterSummary({ state, t });
  map.updateData();
  // The "not on the map" panel closes once no filtered posting is off the map.
  if (state.selection?.view === 'unplaced' && !state.unplaced.length) closeDetails();
  else if (state.selection?.view === 'relocation' && !state.relocationRows.length) closeDetails();
  else if (state.selection) renderDetails();
}

function subjectFormType() {
  return qs('#subject-type [aria-pressed="true"]')?.dataset.type || 'occupation';
}

function syncSubjectForm() {
  const type = subjectFormType();
  const labelEl = qs('#subject-label-text');
  labelEl.replaceChildren(
    t(type === 'keyword' ? 'subjectLabelKeyword' : 'subjectLabelOccupation'),
    el('span', { class: 'required-mark', 'aria-hidden': 'true', text: ' *' })
  );
  qs('#subject-label').placeholder = t(type === 'keyword' ? 'subjectPlaceholderKeyword' : 'subjectPlaceholderOccupation');
  qs('#subject-type').setAttribute('aria-label', t('subjectQuestion'));
  qs('#subject-error').textContent =
    type === 'keyword' && splitKeywords(qs('#subject-label').value).length > MAX_KEYWORDS
      ? t('keywordsTooMany', { n: MAX_KEYWORDS })
      : '';
}

// A job role is one name: no commas or periods (keywords are the comma-separated list).
function cleanSubjectInput() {
  const input = qs('#subject-label');
  if (subjectFormType() !== 'occupation') return;
  const cleaned = input.value.replace(/[,.、。，．]/g, '');
  if (cleaned !== input.value) input.value = cleaned;
}

// The survey subject and optional map title for an upload. With no subject set (the file
// was loaded without the Agent prompt tab), the file name stands in.
function getUploadSubject(fileName = '') {
  const type = subjectFormType();
  const raw = qs('#subject-label').value.trim();
  const label = raw || fileName.replace(/\.[^.]+$/, '') || DEFAULT_SUBJECT.label[state.lang];
  const title = qs('#subject-title').value.trim();
  return { type, label: { en: label, ja: label, ru: label }, ...(title ? { title } : {}) };
}

function syncStaticText() {
  const distinctSkills = new Set(state.skills.map((s) => s.skill)).size;
  t = createTranslator(state.lang, {
    subject: getSubjectLabel(),
    n: state.postings.length,
    skills: distinctSkills,
  });

  document.documentElement.lang = state.lang;
  document.title = `${APP_NAME} · ${getSubjectLabel()}`;
  qs('#app-name').textContent = APP_NAME;

  for (const node of qsa('[data-t]')) {
    node.textContent = t(node.dataset.t);
  }

  languageMenu?.sync();
  syncWelcomeLanguages();

  const ariaMappings = [
    ['zoom-in', 'zoomIn'],
    ['zoom-out', 'zoomOut'],
    ['zoom-reset', 'zoomReset'],
    ['zoom-data', 'zoomData'],
    ['menu-toggle', 'menu'],
    ['filters-open', 'filterOpen'],
    ['filter-rail', 'filterOpen'],
    ['filters-close', 'filterClose'],
    ['details-close', 'detailClose'],
    ['sheet-handle', 'resizeDetails'],
    ['map', 'mapAria'],
    ['views', 'viewAria'],
  ];
  for (const [id, key] of ariaMappings) {
    qs(`#${id}`)?.setAttribute('aria-label', t(key));
  }
  for (const btn of qsa('.map-zoom button')) {
    btn.title = btn.getAttribute('aria-label');
  }

  const legendInfo = qs('#legend-info');
  legendInfo.setAttribute('aria-label', t('legendInfoAria'));
  legendInfo.title = t('legendInfoAria');

  for (const btn of qsa('.dialog-close')) {
    btn.setAttribute('aria-label', t('close'));
  }

  qs('.header-actions').setAttribute('aria-label', t('appControlsAria'));
  qs('.map-stage').setAttribute('aria-label', t('mapAria'));
  qs('#quick-areas').setAttribute('aria-label', t('topAreasAria'));
  qs('.map-zoom').setAttribute('aria-label', t('mapZoomAria'));

  const titleTemplate = state.localSource
    ? getSubject().title || t('uploadTitle')
    : (state.meta?.title?.[state.lang] || state.meta?.title?.en || t('postings')).replaceAll(
        '{subject}',
        getSubjectLabel()
      );
  qs('#dataset-title').textContent = titleTemplate;

  applyTheme();
  syncHeader();
  renderSources();
  syncSubjectForm();
  syncUploadFileNames(t);

  qs('#upload-raw-note').textContent = state.ignoredRawColumns ? t('rawIgnored', { n: state.ignoredRawColumns }) : '';

  qs('#views').replaceChildren(
    ...['prefecture', 'region', 'metro_area'].map((v) =>
      el('button', {
        type: 'button',
        text: t(v),
        'aria-pressed': String(state.view === v),
        onclick: () => {
          closeDetails(false);
          state.view = v;
          state.drill = null;
          state.selection = null;
          syncStaticText();
          update();
        },
      })
    )
  );

  buildFilterControls({
    state,
    t,
    translateCat,
    getSubject,
    onFilterChange: update,
    onOpenDialog: openDialog,
    onShowUnplaced: () => {
      openAreaPanel({ view: 'unplaced', name: 'unplaced' });
      // No area to fly to: keep the mapped postings in view beside the panel.
      map.stopCamera();
      map.zoomToData(false);
    },
    onShowRelocation: () => {
      openAreaPanel({ view: 'relocation', name: 'relocation' });
      map.stopCamera();
      map.zoomToData(false);
    },
  });
  buildAboutDialog({ state, t });
  qs('#clear-data').hidden = !state.localSource;
  qs('#review-values').hidden = !state.localSource;
  syncChoicesLine();
  if (dialogLang !== state.lang) {
    dialogLang = state.lang;
    renderImportGuide(qs('#guide-content'), state.lang);
    promptForm?.render(state.lang);
  }
}

async function getFullGeography() {
  if (!cachedFullGeography) {
    const lookup = await loadJson('data/municipalities.json');
    cachedFullGeography = createGeography(lookup, state.names, state.names.remainders);
  }
  return cachedFullGeography;
}

async function loadDemoDataset(preloadedCsv = null) {
  const [csvText, fullGeo] = await Promise.all([
    preloadedCsv != null ? Promise.resolve(preloadedCsv) : loadText(demoMetaSnapshot.dataset_url || 'data/demo-sales.csv'),
    getFullGeography(),
  ]);
  const result = importSingleCsv(csvText, fullGeo, Papa);
  if (result.errors.length) {
    throw new Error(result.errors[0].message);
  }
  state.geography = fullGeo;
  state.postings = result.postings;
  state.skills = result.skills;
  state.meta = { ...demoMetaSnapshot };
  state.localSource = null;
  state.ignoredRawColumns = 0;
  state.filters = createDefaultFilters();
  state.drill = null;
}

// Import an uploaded CSV text with the saved value choices applied.
// The station table is only needed to read uploaded files, so it is fetched on the first import.
let stationTable = null;
async function importUpload(upload) {
  const geography = await getFullGeography();
  stationTable ??= await loadJson('data/stations.json').catch(() => ({}));
  attachStations(geography, stationTable);
  return { geography, result: importSingleCsv(upload.text, geography, Papa, { mappings: savedMappings }) };
}

// Put an imported upload on the map (state only).
function commitUpload(upload, result, geography) {
  state.geography = geography;
  state.ignoredRawColumns = result.ignoredRawColumns;
  state.postings = result.postings;
  state.skills = result.skills;
  state.meta = { ...demoMetaSnapshot, demo: false, subject: upload.subject };
  state.localSource = { name: upload.name, savedAt: upload.savedAt };
  state.filters = createDefaultFilters();
  state.drill = null;
}

// Load an uploaded CSV ({ text, name, subject, savedAt }) without review (boot). State is unchanged on errors.
async function applyUpload(upload) {
  const { geography, result } = await importUpload(upload);
  if (!result.errors.length) commitUpload(upload, result, geography);
  return result;
}

function uploadReport(result, saved, encoding) {
  const { excluded, ignoredColumns, unparsed } = result.report;
  const parts = [
    t('loadSuccess', { n: result.postings.length }),
    t('locationReport', { guesses: result.bestGuessMatches, warnings: result.warnings.length }),
  ];
  if (excluded.partTime || excluded.freelance || excluded.chosen) parts.push(t('excludedReport', { ...excluded }));
  if (result.report.duplicates) parts.push(t('duplicatesReport', { n: result.report.duplicates }));
  if (encoding === 'shift_jis') parts.push(t('shiftJisNote'));
  if (ignoredColumns.length) parts.push(t('ignoredColumnsReport', { list: ignoredColumns.join(', ') }));
  if (unparsed.salary || unparsed.hourly || unparsed.workStyle || unparsed.location) {
    parts.push(t('unparsedReport', { ...unparsed }));
  }
  parts.push(t(saved ? 'savedNote' : 'notSavedNote'));
  return parts.join(' ');
}

const MAX_LISTED_ISSUES = 50;

function showUploadErrors(errors) {
  const errorsEl = qs('#upload-errors');
  const list = el('ul');
  for (const err of errors.slice(0, MAX_LISTED_ISSUES)) {
    list.append(el('li', { text: formatUploadError(err, state.lang) }));
  }
  if (errors.length > MAX_LISTED_ISSUES) {
    list.append(el('li', { text: t('moreIssues', { n: errors.length - MAX_LISTED_ISSUES }) }));
  }
  errorsEl.append(el('p', { text: t('errors', { n: errors.length }) }), list);
}

// Put the upload on the map, keep it in this browser, and show the load report in the Upload tab.
async function finishUpload(upload, result, geography) {
  commitUpload(upload, result, geography);
  // The map title belongs to this upload only; the next file starts without it.
  qs('#subject-title').value = '';
  const saved = await saveUpload(upload);
  closeDetails(false);
  syncStaticText();
  update();

  // The upload window closes; a confirmation with the load report opens over the new map.
  qs('#upload-status').replaceChildren();
  qs('#upload-errors').replaceChildren();
  qs('#upload-dialog').close();
  const statusEl = qs('#loaded-dialog-report');
  const errorsEl = qs('#loaded-dialog-notes');
  errorsEl.replaceChildren();
  statusEl.replaceChildren(uploadReport(result, saved, upload.encoding));
  if (result.report.autoFilled) {
    statusEl.append(
      ' ',
      t('autoFilledReport', { n: result.report.autoFilled }),
      ' ',
      el('button', { type: 'button', class: 'link-button', text: t('reviewLink'), onclick: () => { qs('#loaded-dialog').close(); reviewLoadedData(); } })
    );
  }
  for (const w of result.warnings.slice(0, MAX_LISTED_ISSUES)) {
    if (w.reason === 'unknown-location' && result.report.unmapped.some((g) => g.column === 'location')) continue;
    const key = w.reason === 'unknown-location' ? 'unknownLocationWarning' : 'locationWarning';
    errorsEl.append(el('p', { class: 'muted', text: t(key, { row: w.row, value: w.value }) }));
  }
  selectUploadTab('upload');
  openDialog('loaded-dialog');
}

function downloadMappings(entries) {
  const byCode = new Map((state.lookup?.municipalities || []).map((x) => [x.code, x]));
  const name = (code) => {
    const entry = byCode.get(code);
    if (entry) return placeLabel(entry, byCode, state.lookup, 'en');
    return (state.lookup?.prefectures || []).find((p) => `${p.code}000` === code)?.en || '';
  };
  const blob = new Blob([mappingsToCsv(entries, name)], { type: 'text/csv;charset=utf-8' });
  const link = el('a', { href: URL.createObjectURL(blob), download: 'japan-job-atlas-value-choices.csv' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function readMappingFile(file) {
  return csvToMappings(decodeCsvBytes(await file.arrayBuffer()).text, Papa);
}

// Review screen: 'upload' before the map switches, 'edit' for the loaded dataset.
function openReview(mode, upload, result, geography) {
  qs('#upload-dialog').close();
  openReviewDialog({
    dialog: qs('#review-dialog'),
    lang: state.lang,
    translateCat,
    lookup: state.lookup,
    mode,
    groups: result.report.unmapped,
    appliedGroups: result.report.applied,
    saved: mappingIndex(savedMappings),
    onApply: async ({ set, unset }) => {
      const removed = new Set(unset);
      savedMappings = mergeMappings(
        savedMappings.filter((e) => !removed.has(mappingKey(e.column, e.original))),
        set
      );
      await saveMappings(savedMappings);
      const again = importSingleCsv(upload.text, geography, Papa, { mappings: savedMappings });
      if (again.errors.length) {
        selectUploadTab('upload');
        openDialog('upload-dialog');
        showUploadErrors(again.errors);
        return;
      }
      await finishUpload(upload, again, geography);
    },
    onLoadAnyway: () => finishUpload(upload, result, geography),
    onSaveFile: (entries) => downloadMappings(mergeMappings(savedMappings, entries)),
    onLoadFile: async (file) => (await readMappingFile(file)).entries,
  });
}

async function handleImport(file) {
  qs('#upload-errors').replaceChildren();
  qs('#upload-status').textContent = '';

  const decoded = decodeCsvBytes(await file.arrayBuffer());
  const upload = { text: decoded.text, name: file.name, subject: getUploadSubject(file.name), savedAt: new Date().toISOString(), encoding: decoded.encoding };
  const { geography, result } = await importUpload(upload);

  if (result.errors.length) {
    showUploadErrors(result.errors);
    return false;
  }
  if (result.report.unmapped.length) {
    openReview('upload', upload, result, geography);
    return true;
  }
  await finishUpload(upload, result, geography);
  return true;
}

// Reopen the review for the loaded dataset, with every choice editable.
async function reviewLoadedData() {
  const upload = await loadUpload();
  if (!upload?.text) return;
  const { geography, result } = await importUpload(upload);
  if (!result.report.unmapped.length && !result.report.applied.length) {
    qs('#upload-status').textContent = t('nothingToReview');
    return;
  }
  openReview('edit', upload, result, geography);
}

// Merge a mapping file into the saved choices and re-apply them to the loaded dataset.
async function loadChoicesFile(file) {
  const { entries, skipped } = await readMappingFile(file);
  savedMappings = mergeMappings(savedMappings, entries);
  await saveMappings(savedMappings);
  syncChoicesLine();
  qs('#upload-status').textContent = t('choicesLoaded', { n: entries.length, skipped });
  if (state.localSource) {
    const upload = await loadUpload();
    if (upload?.text) {
      const { geography, result } = await importUpload(upload);
      if (!result.errors.length) await finishUpload(upload, result, geography);
    }
  }
}

function syncChoicesLine() {
  qs('#saved-choices-count').textContent = t('savedChoices', { n: savedMappings.length });
  qs('#choices-download').disabled = savedMappings.length === 0;
}

// Show the saved survey question (type + label) in the dialog after a reload.
function setSubjectForm(subject) {
  if (!subject) return;
  for (const btn of qsa('#subject-type button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.type === subject.type));
  }
  qs('#subject-label').value = subject.label?.[state.lang] || subject.label?.en || '';
  qs('#subject-title').value = '';
  syncSubjectForm();
}

async function clearMyData({ forgetChoices = false } = {}) {
  await clearUpload();
  if (forgetChoices) {
    await clearMappings();
    savedMappings = [];
  }
  await loadDemoDataset();
  qs('#upload-form').reset();
  qs('#upload-errors').replaceChildren();
  qs('#upload-status').textContent = '';
  closeDetails(false);
  syncStaticText();
  update();
}

function wireMobileSheetDrag() {
  const handle = qs('#sheet-handle');
  const panel = qs('#details');
  if (!handle || !panel) return;

  let startY = 0;
  let startHeight = 0;
  let moved = false;
  const snaps = ['peek', 'half', 'full'];

  handle.addEventListener('click', () => {
    if (moved) return;
    const current = panel.dataset.snap || 'half';
    panel.dataset.snap = snaps[(snaps.indexOf(current) + 1) % snaps.length];
  });

  handle.addEventListener('pointerdown', (e) => {
    startY = e.clientY;
    startHeight = panel.offsetHeight;
    moved = false;
    handle.setPointerCapture(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    const delta = startY - e.clientY;
    if (Math.abs(delta) > 6) moved = true;
    if (moved) {
      panel.style.transition = 'none';
      panel.style.height = `${Math.max(110, Math.min(innerHeight * 0.9, startHeight + delta))}px`;
    }
  });

  const endDrag = () => {
    if (!moved) return;
    const ratio = panel.offsetHeight / innerHeight;
    panel.style.height = '';
    panel.style.transition = '';
    panel.dataset.snap = ratio < 0.38 ? 'peek' : ratio > 0.72 ? 'full' : 'half';
  };

  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', () => {
    panel.style.height = '';
    panel.style.transition = '';
  });
}

function wireEvents() {
  document.documentElement.setAttribute('data-focus-input', 'pointer');
  document.addEventListener('pointerdown', () => document.documentElement.setAttribute('data-focus-input', 'pointer'), true);
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab') document.documentElement.setAttribute('data-focus-input', 'keyboard');
    },
    true
  );

  qs('#header-toggle').addEventListener('click', toggleHeader);
  qs('#theme').addEventListener('click', toggleTheme);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (state.theme === 'system') {
      applyTheme();
      map.updateData();
    }
  });

  // Sync color-scheme changes from other browser tabs.
  window.addEventListener('storage', (event) => {
    if (event.key !== 'atlas-color-scheme') return;
    state.theme = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system';
    applyTheme();
    map.updateData();
  });

  languageMenu = createLanguageMenu(qs('#language-menu'), {
    getLang: () => state.lang,
    label: () => t('language'),
    onChange: setLanguage,
  });
  buildWelcomeLanguages();

  // Welcome screen: either button, the close button or a click outside closes it.
  qs('#welcome-demo').addEventListener('click', () => qs('#welcome-dialog').close());
  qs('#welcome-own').addEventListener('click', () => {
    qs('#welcome-dialog').close();
    selectUploadTab('guide');
    openDialog('upload-dialog');
  });

  qs('#filters-open').addEventListener('click', showFilters);
  qs('#filter-rail').addEventListener('click', showFilters);
  qs('#filters-close').addEventListener('click', hideFilters);
  qs('#filters-apply').addEventListener('click', hideFilters);
  qs('#reset-filters').addEventListener('click', () => {
    state.filters = createDefaultFilters();
    buildFilterControls({
      state,
      t,
      translateCat,
      getSubject,
      onFilterChange: update,
      onOpenDialog: openDialog,
    });
    update();
  });
  qs('#details-close').addEventListener('click', () => closeDetails(true));

  qs('#back').addEventListener('click', () => {
    closeDetails(false);
    state.drill = null;
    map.render();
    qs('#views button[aria-pressed="true"]')?.focus();
  });

  qs('#elsewhere').addEventListener('click', () => {
    openAreaPanel({ view: 'elsewhere', city: state.drill, code: map.coreCode(state.drill) });
  });

  qs('#zoom-in').addEventListener('click', () => map.zoomBy(1.5));
  qs('#zoom-out').addEventListener('click', () => map.zoomBy(1 / 1.5));
  qs('#zoom-reset').addEventListener('click', () => map.resetCamera());
  qs('#zoom-data').addEventListener('click', () => map.zoomToData());

  // Legend controls refresh label occlusions only (no full SVG teardown).
  qs('#legend-toggle').addEventListener('click', () => {
    const btn = qs('#legend-toggle');
    btn.setAttribute('aria-expanded', String(btn.getAttribute('aria-expanded') !== 'true'));
    map.refreshOverlays();
  });
  qs('#legend-info').addEventListener('click', () => {
    const note = qs('#legend-explanation');
    note.hidden = !note.hidden;
    qs('#legend-info').setAttribute('aria-expanded', String(!note.hidden));
    map.refreshOverlays();
  });

  qs('#menu-toggle').addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    qs('#menu-toggle').setAttribute('aria-expanded', String(open));
  });

  qs('#about-open').addEventListener('click', () => openDialog('about-dialog'));
  qs('#upload-open').addEventListener('click', () => openDialog('upload-dialog'));
  wireDialogLightDismiss();

  for (const btn of qsa('#subject-type button')) {
    btn.addEventListener('click', () => {
      for (const other of qsa('#subject-type button')) {
        other.setAttribute('aria-pressed', String(other === btn));
      }
      cleanSubjectInput();
      syncSubjectForm();
      promptForm?.refresh();
    });
  }
  qs('#subject-label').addEventListener('input', () => {
    cleanSubjectInput();
    syncSubjectForm();
    promptForm?.refresh();
  });

  for (const input of qsa('.file-input')) {
    input.addEventListener('change', () => syncUploadFileNames(t));
  }

  qs('#upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const file = qs('#single-file').files[0];
      if (!file) {
        qs('#upload-errors').textContent = t('fileError');
        return;
      }
      await handleImport(file);
    } catch {
      qs('#upload-errors').textContent = t('fileError');
    }
  });

  qs('#clear-data').addEventListener('click', () => {
    qs('#upload-dialog').close();
    clearOpenedFromUpload = true;
    openDialog('clear-dialog');
  });
  qs('#loaded-ok').addEventListener('click', () => qs('#loaded-dialog').close());
  qs('#clear-cancel').addEventListener('click', () => {
    qs('#clear-dialog').close();
    if (clearOpenedFromUpload) openDialog('upload-dialog');
  });
  qs('#clear-dialog').addEventListener('close', () => {
    // Set again by the Upload tab's button; the title-card link opens it on its own.
    setTimeout(() => (clearOpenedFromUpload = false), 0);
  });
  qs('#review-values').addEventListener('click', () => reviewLoadedData());
  qs('#choices-download').addEventListener('click', () => downloadMappings(savedMappings));
  qs('#choices-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) await loadChoicesFile(file);
    e.target.value = '';
  });
  qs('#clear-yes').addEventListener('click', async () => {
    const forgetChoices = qs('#clear-forget').checked;
    qs('#clear-dialog').close();
    qs('#clear-forget').checked = false;
    try {
      await clearMyData({ forgetChoices });
    } catch (err) {
      console.error(err);
    }
  });
  qs('#clear-upload').addEventListener('click', () => {
    qs('#clear-dialog').close();
    selectUploadTab('guide');
    openDialog('upload-dialog');
  });

  // Any press or focus outside the sources popover closes it. Capture phase: map clicks stop
  // propagation, so a bubbling "click" listener never heard them and the raised header stayed
  // above the area panel.
  const closeSourcesOutside = (e) => {
    const pop = qs('#source-popover');
    if (pop && !pop.hidden && !qs('#dataset-source')?.contains(e.target)) closeSources();
  };
  document.addEventListener('pointerdown', closeSourcesOutside, true);
  document.addEventListener('focusin', closeSourcesOutside, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const pop = qs('#source-popover');
      if (pop && !pop.hidden) {
        e.preventDefault();
        closeSources(true);
        return;
      }
      document.body.classList.remove('menu-open');
      qs('#menu-toggle').setAttribute('aria-expanded', 'false');
      if (!qsa('dialog').some((d) => d.open)) {
        if (!qs('#details').hidden) closeDetails(true);
        else if (document.body.classList.contains('mobile-filters')) hideFilters();
      }
    }

    if (e.key === 'Tab' && isMobile() && document.body.classList.contains('mobile-filters')) {
      const focusable = qsa('#filters button, #filters input, #filters select, #filters summary').filter(
        (n) => n.getClientRects().length
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  });

  wireMobileSheetDrag();

  let lastMobile = isMobile();
  const observer = new ResizeObserver(() => {
    const svgNode = qs('#map');
    const frame = map.getMapFrame();
    if (!svgNode || !frame) return;
    const nowMobile = isMobile();
    const sizeChanged = svgNode.clientWidth !== frame.width || svgNode.clientHeight !== frame.height;
    if (sizeChanged && (nowMobile !== lastMobile || map.isAtCountryFit())) {
      lastMobile = nowMobile;
      map.resetProjection();
    } else if (sizeChanged) {
      map.render();
    } else {
      map.refreshOverlays();
    }
  });
  for (const selector of ['.map-stage', '.map-card', '#filters', '#details', '.map-footer', '.map-zoom']) {
    const node = qs(selector);
    if (node) observer.observe(node);
  }
}

// Fetch and draw the zoom-only map files in the background soon after the first paint,
// so zooming and drilling in never wait for them. Skipped when the browser asks to save data.
function schedulePreload() {
  if (navigator.connection?.saveData) return;
  const start = () => map.preloadAll();
  if (typeof requestIdleCallback === 'function') requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 300);
}

function setLanguage(lang) {
  if (lang === state.lang) return;
  state.lang = lang;
  storage.set('atlas-language', state.lang);
  syncStaticText();
  update();
}

// Horizontal language radios on the welcome screen, with the same flags as the header menu.
function buildWelcomeLanguages() {
  const root = qs('#welcome-langs');
  for (const { code, name } of LANGUAGES) {
    const input = el('input', { type: 'radio', name: 'welcome-lang', value: code, id: `welcome-lang-${code}` });
    input.addEventListener('change', () => input.checked && setLanguage(code));
    const label = el('label', { class: 'welcome-lang', for: input.id, lang: code }, [input, flagIcon(code), el('span', { text: name })]);
    root.append(label);
  }
  syncWelcomeLanguages();
}

function syncWelcomeLanguages() {
  for (const input of qsa('#welcome-langs input')) input.checked = input.value === state.lang;
}

// The first visit opens the welcome screen over the map, while the zoom data preloads behind it.
// It counts as seen as soon as it is shown, so a reload never brings it back.
function showWelcomeOnce() {
  if (storage.get('atlas-welcomed')) return;
  storage.set('atlas-welcomed', '1');
  openDialog('welcome-dialog');
}

async function init() {
  selectUploadTab = wireUploadTabs();
  promptForm = createAgentPromptForm(qs('#prompt-form'), () => ({
    type: subjectFormType(),
    label: qs('#subject-label').value.trim(),
  }));
  wireEvents();

  try {
    // Load all boot resources in parallel (no sequential waterfall on municipalities or the dataset CSV).
    // A local dataset in data/local/ (git-ignored: meta.json + the CSV its dataset_url names)
    // replaces the built-in demo when present; public clones fall back to the synthetic demo.
    // The local default dataset (data/local/, git-ignored) only exists on a developer's machine;
    // the hosted site does not ask for it.
    const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const localMetaPromise = isLocalHost ? loadOptionalJson('data/local/meta.json') : Promise.resolve(null);
    const datasetPromise = localMetaPromise.then(async (localMeta) => {
      const meta = localMeta || (await loadJson('data/meta.json'));
      return [meta, await loadText(meta.dataset_url || 'data/demo-sales.csv')];
    });
    const [names, [meta, demoCsvText], mainTopo, manifest, municipalitiesLookup, lakesTopo, saved, mappings] = await Promise.all([
      loadJson('geo/metro-names.json'),
      datasetPromise,
      loadJson('geo/metro-areas.topo.json'),
      loadJson('geo/metro-manifest.json'),
      loadJson('data/municipalities.json'),
      loadJson('geo/lakes-fit.topo.json'),
      loadUpload(),
      loadMappings(),
    ]);

    mainTopo.objects.areas = mainTopo.objects.prefectures;
    topologies.prefectures = mainTopo;
    topologies.lakes = lakesTopo;

    map.setSeparateIslands(mainTopo.objects.islands.geometries.map((g) => g.id || g.properties.code));

    names.wards = municipalitiesLookup.municipalities
      .filter((m) => m.parent_city)
      .map(({ code, en, ja, parent_city, full_ja }) => ({ code, en, ja, parent_city, full_ja }));
    names.remainders = mainTopo.objects.remainders.geometries.map((g) => g.properties);
    for (const c of names.cities) {
      names[c.en] = names.wards.filter((w) => w.parent_city === c.code);
    }

    geoNameEntries = new Map([...names.prefectures, ...names.regions, ...names.metros].map((item) => [item.en, item]));

    state.names = names;
    state.manifest = manifest;
    state.lookup = municipalitiesLookup;
    savedMappings = mappings;
    demoMetaSnapshot = meta;
    cachedFullGeography = createGeography(municipalitiesLookup, names, names.remainders);

    // Load the built-in synthetic demo dataset so the atlas is immediately interactive.
    await loadDemoDataset(demoCsvText);

    // Data the user loaded earlier is kept in this browser; it replaces the default dataset.
    if (saved?.text) {
      const result = await applyUpload(saved);
      if (result.errors.length) await clearUpload();
      else setSubjectForm(saved.subject);
    }

    syncStaticText();
    update();
    qs('#loading').hidden = true;
    schedulePreload();
    showWelcomeOnce();
  } catch (err) {
    qs('#loading').textContent = `${t('loadError')} ${String(err)}`;
    console.error(err);
  }
}

init();
