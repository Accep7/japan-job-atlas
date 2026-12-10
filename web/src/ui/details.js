// Area Insights side panel / mobile bottom sheet rendering.

import { POSTINGS_PAGE_SIZE } from '../config.js';
import {
  areaRows,
  cityNotStated,
  frequencies,
  median,
  postingMeta,
  safeLink,
  skillStats,
  VALUE_LEGENDS,
  thresholdSkills,
  unknown,
  wardNotStatedCounts,
} from '../data/analytics.js';
import { displayCityName, locate, locationByCode } from '../data/geography.js';
import { localName } from '../i18n.js';
import { layerFeatures } from '../geo/topology.js';
import { el, qs } from './dom.js';
import {
  barChart,
  COLUMN_SCALES,
  columnChart,
  HIRE_STACKS,
  hasValues,
  LANGUAGE_SCALES,
  languageChart,
  SPECIAL_CHART_KEYS,
  stackedChart,
} from './insight-charts.js';
import { storage } from '../state.js';

const DETAIL_CATEGORY_KEYS = [
  'matched_keywords',
  'required_keywords',
  'focus_duty',
  'years_bucket',
  'jp_level',
  'en_level',
  'jlpt_required',
  'toeic_required',
  'company_origin',
  'industry',
  'data_domain_clean',
  'role_family',
  'employment_type_jp',
  'employment_source',
  'transfer_risk',
  'relocation_support',
  'work_style',
  'seniority_clean',
  'education',
  'work_model',
];

function getSelectionPrefectures(area, topologies) {
  if (area.view === 'municipality' || area.view === 'city' || area.city) {
    return area.code ? [area.code.slice(0, 2)] : [];
  }
  if (area.view === 'prefecture') return area.code ? [area.code] : [];
  if (area.view !== 'metro_area') return [];

  const feature = ['metros', 'remainders']
    .flatMap((k) => layerFeatures(topologies.prefectures, k))
    .find((f) => f.properties.en === area.name);
  if (feature?.properties.prefecture) return [feature.properties.prefecture];

  return [
    ...new Set(
      topologies.prefectures.objects.metroParts.geometries
        .filter((g) => g.properties.metro_id === feature?.properties.id)
        .map((g) => g.properties.prefecture)
    ),
  ];
}

function renderPlaceHeading(title, { state, onSelectWholeArea }) {
  const heading = qs('#detail-title');
  const parentLine = qs('#detail-parent-city');
  const subtitle = qs('#detail-subtitle');
  heading.replaceChildren();
  parentLine.replaceChildren();
  subtitle.replaceChildren();

  const makeLink = (text, area) =>
    el('button', { type: 'button', class: 'place-link', text, onclick: () => onSelectWholeArea(area) });

  const parent = locationByCode(state.selection.code, state.geography);
  heading.textContent = title.line1;

  if (title.parentCity && parent) {
    parentLine.append(
      makeLink(title.parentCity, { view: 'city', name: parent.city, code: parent.municipality_code })
    );
  }
  parentLine.hidden = !title.parentCity;

  if (['ward', 'city', 'municipality', 'subprefecture'].includes(state.selection.view)) {
    const prefCode = state.selection.view === 'subprefecture' ? '01' : parent?.prefecture_code;
    const pref = state.names.prefectures.find((p) => p.code === prefCode);
    if (pref) {
      subtitle.append(makeLink(title.line2, { view: 'prefecture', name: pref.en, code: pref.code }));
    } else {
      subtitle.textContent = title.line2;
    }
  } else if (
    state.selection.view === 'metro_area' &&
    state.names.metros.some((m) => m.en === state.selection.name)
  ) {
    const prefix = { ja: '大都市圏 · ', ru: 'Агломерация · ' }[state.lang] || 'Metro area · ';
    const sep = state.lang === 'ja' ? '、' : ', ';
    subtitle.append(prefix);
    title.line2
      .slice(prefix.length)
      .split(sep)
      .forEach((label, idx) => {
        if (idx) subtitle.append(sep);
        const pref = state.names.prefectures.find((p) => localName(p, state.lang) === label);
        subtitle.append(pref ? makeLink(label, { view: 'prefecture', name: pref.en, code: pref.code }) : label);
      });
  } else if (title.line2) {
    const pref = state.names.prefectures.find((p) => p.code === state.selection.code);
    if (pref) {
      subtitle.append(makeLink(title.line2, { view: 'region', name: pref.region }));
    } else {
      subtitle.textContent = title.line2;
    }
  }

  subtitle.hidden = !title.line2;
}

export function renderDetailsPanel(options) {
  const { state, topologies, map, t, translateCat, getSubject, regionBreakdownNote, onSelectWholeArea, onStartDrill } = options;
  if (!state.selection) return;
  const partition = map.getPartitionState();

  const querySelection =
    !state.selection.whole &&
    !state.drill &&
    ['prefecture', 'metro_area', 'region', 'subprefecture'].includes(state.selection.view)
      ? {
          ...state.selection,
          mapView: state.view,
          visibleKey:
            state.selection.view === 'subprefecture'
              ? `subprefecture:${state.selection.code}`
              : state.selection.name,
          municipalities: partition.municipalities,
          cities: partition.cities,
        }
      : state.selection;

  const isUnplaced = state.selection.view === 'unplaced';
  const isRelocation = state.selection.view === 'relocation';
  const stated = state.filters.location === 'stated';
  const rows = isUnplaced
    ? state.unplaced || []
    : isRelocation
      ? state.relocationRows || []
      : areaRows(state.filtered, querySelection, state.filters.location, state.geography);
  const root = qs('#detail-content');
  root.replaceChildren();

  const title = isUnplaced
    ? { line1: t(stated ? 'unplacedTitleStated' : 'unplacedTitleAssumed'), line2: '' }
    : isRelocation
      ? { line1: t('relocationTitle'), line2: '' }
    : state.selection.view === 'elsewhere'
      ? { line1: `${displayCityName(state.selection.city, state.lang, state.names)} · ${t('elsewhere')}`, line2: '' }
      : map.insightTitle(
          state.selection.name,
          state.selection.city || state.drill,
          state.selection.view,
          state.selection.code,
          state.selection.whole
        );

  renderPlaceHeading(title, { state, onSelectWholeArea });

  // Ward-not-stated context for cities/wards.
  const parent = locationByCode(state.selection.code, state.geography);
  if (parent?.wards?.length && (state.selection.view === 'ward' || state.selection.view === 'city')) {
    const missingWardCount = wardNotStatedCounts(state.filtered, state.filters.location, state.geography)[parent.municipality_code] || 0;
    const cityLabel =
      state.lang === 'ja'
        ? parent.full_ja
        : parent.municipality_code === '13100'
          ? state.lang === 'ru'
            ? 'Токио (23 района)'
            : 'Tokyo City (23 wards)'
          : state.lang === 'ru'
            ? `город ${localName({ code: parent.municipality_code, en: parent.city }, 'ru')}`
            : `${parent.city} City`;
    root.append(
      el('p', {
        class: 'muted ward-not-stated',
        text:
          state.selection.view === 'city'
            ? t('wardNotStatedCity', { n: missingWardCount })
            : t('wardNotStatedWard', { n: missingWardCount, city: cityLabel }),
      })
    );
  }

  // Headline area posting count and share (for postings off the map: of all filtered postings).
  const base = state.filtered.length + (isUnplaced ? rows.length : isRelocation ? (state.unplaced || []).length : 0);
  const share = base ? ((rows.length / base) * 100).toFixed(1) : '0.0';
  root.append(
    el('div', { class: 'area-total' }, [
      el('strong', { text: String(rows.length) }),
      el('span', { text: t('share', { share, n: rows.length }) }),
    ])
  );
  if (isUnplaced) {
    root.append(el('p', { class: 'muted', text: t(stated ? 'unplacedNoteStated' : 'unplacedNoteAssumed') }));
  }
  if (isRelocation) root.append(el('p', { class: 'muted', text: t('relocationNote') }));

  // Compare with all of Japan: the filtered postings of every area (remembered in this browser).
  state.compareJapan ??= storage.get('atlas-compare') !== 'off';
  const compare = state.compareJapan;
  const compareInput = el('input', {
    type: 'checkbox',
    id: 'compare-japan',
    onchange: (e) => {
      state.compareJapan = e.target.checked;
      storage.set('atlas-compare', e.target.checked ? 'on' : 'off');
      const scroller = qs('#detail-content');
      const top = scroller?.scrollTop || 0;
      renderDetailsPanel(options);
      if (scroller) scroller.scrollTop = top;
      qs('#compare-japan')?.focus({ preventScroll: true });
    },
  });
  compareInput.checked = compare;
  root.append(
    el('label', { class: 'check-label compare-toggle', for: 'compare-japan' }, [
      compareInput,
      el('span', { text: t('insCompare') }, compare ? [el('small', { text: t('insCompareNote') })] : []),
    ])
  );
  const chartCtx = { rows, base: state.filtered, compare, t, translateCat };

  // Remainder context notes & whole-area jump link.
  const pref = state.names.prefectures.find((p) => p.en === state.selection.name);
  if (!state.selection.whole && pref && map.isShownAsRemainder(state.selection, state.selection.view)) {
    const wholeArea = { view: 'prefecture', name: pref.en, code: pref.code };
    const wholeTotal = areaRows(state.filtered, wholeArea, state.filters.location, state.geography).length;
    root.append(
      el('p', { class: 'muted whole-prefecture-total' }, [
        el('button', {
          type: 'button',
          class: 'place-link',
          text: t('wholePrefecture'),
          onclick: () => onSelectWholeArea(wholeArea),
        }),
        { ja: `：${wholeTotal}件`, ru: ` — вакансий: ${wholeTotal}` }[state.lang] || `: ${wholeTotal} postings`,
      ])
    );
  }

  if (
    !state.selection.whole &&
    state.selection.view === 'metro_area' &&
    !state.selection.city &&
    state.names.metros.some((m) => m.en === state.selection.name) &&
    map.isShownAsRemainder(state.selection, state.selection.view)
  ) {
    const metro = state.names.metros.find((m) => m.en === state.selection.name);
    const unsplitMembers = state.geography.filter(
      (g) =>
        g.municipality_code &&
        g.metro_area === metro.en &&
        !g.ward_code &&
        !partition.municipalities.has(g.municipality_code) &&
        !partition.cities.has(g.municipality_code)
    );
    const memberCount = new Set(unsplitMembers.map((g) => g.municipality_code)).size;
    const wholeTotal = areaRows(state.filtered, state.selection, state.filters.location, state.geography).length;

    root.append(
      el('p', {
        class: 'muted metro-remainder-note',
        text: t('metroRemainderMembers', { metro: localName(metro, state.lang), n: memberCount }),
      }),
      el('p', { class: 'muted whole-metro-total', text: t('wholeMetro', { n: wholeTotal }) })
    );
  }

  if (state.selection.view === 'elsewhere') {
    root.append(el('p', { class: 'muted', text: t('elsewhereHelp') }));
  }
  if (state.selection.name === 'Kyushu-Okinawa') {
    root.append(el('p', { class: 'muted', text: regionBreakdownNote().replace(/^ · /, '') }));
  }

  if (
    !state.selection.whole &&
    state.selection.view === 'metro_area' &&
    !state.selection.city &&
    map.isShownAsRemainder(state.selection, state.selection.view)
  ) {
    const rest = state.names.remainders.find((r) => r.en === state.selection.name);
    const ids = rest?.metro_ids || pref?.metros || [];
    if (pref && ids.length) {
      const metroLabels = ids.map((id) => {
        const m = state.names.metros.find((item) => item.id === id);
        return localName(m, state.lang);
      });
      root.append(
        el('p', {
          class: 'muted remainder-note',
          text: t('partlyInMetro', {
            prefecture: localName(pref, state.lang),
            metros: metroLabels.join({ ja: '・', ru: ' и ' }[state.lang] || ' and '),
          }),
        })
      );
    }
  }

  const areaPrefs = getSelectionPrefectures(state.selection, topologies);
  if (state.view === 'metro_area') {
    const buckets = cityNotStated(state.filtered, state.filters.location, state.geography);
    for (const code of areaPrefs) {
      const p = state.names.prefectures.find((item) => item.code === code);
      if (p && buckets[p.en]) {
        root.append(
          el('p', {
            class: 'muted city-not-stated',
            text: t('cityNotStated', { n: buckets[p.en], prefecture: map.areaName(p.en, null, null, true) }),
          })
        );
      }
    }
  }

  // Ward drill-down buttons.
  const explore = el('div', { class: 'explore-wards' });
  if (!state.drill && (state.selection.view === 'prefecture' || state.selection.view === 'metro_area')) {
    for (const entry of state.manifest.wards) {
      const loc = state.geography.find((g) => g.municipality_code === entry.city_code);
      const matches =
        state.selection.view === 'prefecture'
          ? areaPrefs.includes(entry.city_code.slice(0, 2))
          : loc?.metro_area === state.selection.name;
      if (matches) {
        explore.append(
          el('button', {
            type: 'button',
            class: 'primary',
            text: t('drillCity', { city: displayCityName(entry.en, state.lang, state.names) }),
            onclick: () => onStartDrill(entry.en),
          })
        );
      }
    }
  }
  if (explore.children.length) root.append(explore);

  const addSection = (sectionTitle) => {
    const sec = el('section', { class: 'detail-section' }, [el('h3', { text: sectionTitle })]);
    root.append(sec);
    return sec;
  };

  // Postings off the map in stated mode: where they would be placed by assumption.
  if (isUnplaced && stated && rows.length) {
    const places = rows.map((p) => {
      const g = locate(p, 'assumed', state.geography);
      return { place: g?.prefecture || null };
    });
    const section = addSection(t('assumedWorkplace'));
    const maxVal = Math.max(1, ...frequencies(places, 'place').map((s) => s[1]));
    for (const [value, count] of frequencies(places, 'place')) {
      const pct = Math.round((count / rows.length) * 100);
      section.append(
        el('div', { class: 'bar-row', style: `--bar:${(count / maxVal) * 100}%` }, [
          el('span', { text: translateCat(value) }),
          el('b', { text: `${count} · ${pct}%` }),
          el('i', { 'aria-hidden': 'true' }),
        ])
      );
    }
  }

  // Salary section.
  const salarySection = addSection(t('salary'));
  const loMed = median(rows, 'salary_min_m');
  const hiMed = median(rows, 'salary_max_m');
  const loCount = rows.filter((p) => p.salary_min_m != null).length;
  const hiCount = rows.filter((p) => p.salary_max_m != null).length;
  salarySection.append(
    el('p', {
      class: 'salary-median',
      title: t('medianHelp'),
      text: `${t('medians')}: ${loMed == null ? '—' : +loMed.toFixed(2)} / ${hiMed == null ? '—' : +hiMed.toFixed(2)} (${loCount} / ${hiCount})`,
    }),
    barChart('salary_band', frequencies(rows, 'salary_band'), chartCtx, { fold: false })
  );
  const bases = new Set(rows.map((p) => p.salary_basis).filter(Boolean));
  if (bases.has('annual') && bases.has('monthly')) {
    salarySection.append(el('p', { class: 'muted salary-mixed', text: t('salaryMixed') }));
  }
  salarySection.append(
    el('details', { class: 'threshold-help' }, [el('summary', { text: t('salaryHowTitle') }), el('p', { text: t('salaryHow') })])
  );

  // Skills section (dynamic max based on distinct skills in dataset).
  const distinctSkillMax = Math.max(10, new Set(state.skills.map((s) => s.skill)).size);
  const skillSection = addSection(t('skills'));
  const control = el('div', { class: 'threshold' });
  const modeSelect = el('select', { 'aria-label': t('skills'), title: t('thresholdHelp') });
  for (const mode of ['top', 'percent', 'pareto']) {
    const opt = el('option', { value: mode, text: t(mode) });
    opt.selected = state.threshold.mode === mode;
    modeSelect.append(opt);
  }
  const valueInput = el('input', {
    type: 'number',
    min: 1,
    max: state.threshold.mode === 'top' ? distinctSkillMax : 100,
    value: state.threshold.value,
    'aria-label': t(state.threshold.mode),
    title: t('thresholdHelp'),
  });
  const lists = el('div');

  const drawSkills = () => {
    lists.replaceChildren();
    for (const kind of ['must', 'welcome']) {
      const stats = thresholdSkills(skillStats(rows, state.skills, kind), state.threshold.mode, state.threshold.value);
      lists.append(el('h4', { class: 'skill-heading', text: t(kind) }));
      if (!stats.length) {
        lists.append(el('p', { class: 'muted', text: t('none') }));
        continue;
      }
      for (const s of stats) {
        lists.append(
          el('div', { class: 'bar-row', style: `--bar:${s.percent}%` }, [
            el('span', { text: translateCat(s.skill) }),
            el('b', { text: `${s.count} · ${s.percent.toFixed(1)}%` }),
            el('i', { 'aria-hidden': 'true' }),
          ])
        );
      }
    }
  };

  modeSelect.addEventListener('change', () => {
    state.threshold.mode = modeSelect.value;
    state.threshold.value = state.threshold.mode === 'top' ? 10 : 80;
    valueInput.value = String(state.threshold.value);
    valueInput.max = String(state.threshold.mode === 'top' ? distinctSkillMax : 100);
    valueInput.setAttribute('aria-label', t(state.threshold.mode));
    drawSkills();
  });

  valueInput.addEventListener('input', () => {
    state.threshold.value = Math.max(1, Math.min(Number(valueInput.max), Number(valueInput.value) || 1));
    drawSkills();
  });

  control.append(
    modeSelect,
    valueInput,
    el('details', { class: 'threshold-help' }, [
      el('summary', { text: t('howThresholdsWork') }),
      el('p', { text: t('thresholdHelp') }),
      el('p', { text: t('skillsHow') }),
    ])
  );
  skillSection.append(control, lists);
  drawSkills();


  // Sections for data the loaded file does not have at all are hidden, not shown empty.
  salarySection.hidden = !state.postings.some((p) => p.salary_min_m != null || p.salary_max_m != null || p.salary_band);
  skillSection.hidden = state.skills.length === 0;

  // Category charts. Each shows only when the file has that column at all (keyword surveys
  // bring matched_keywords, required_keywords and focus_duty). Hiring conditions, languages
  // and graded scales get their own chart forms; the rest are bars.
  const keywordKeys = ['matched_keywords', 'required_keywords', 'focus_duty'];
  const barSection = (key) => {
    const section = addSection(t(key));
    section.append(barChart(key, frequencies(rows, key), chartCtx));
    return section;
  };
  for (const key of keywordKeys) if (hasValues(state.postings, key)) barSection(key);

  const hire = HIRE_STACKS.filter(([key]) => hasValues(state.postings, key));
  if (hire.length) {
    const section = addSection(t('insHireTitle'));
    for (const [key, pairs] of hire) section.append(stackedChart(key, pairs, chartCtx));
  }
  const languages = LANGUAGE_SCALES.filter(([key]) => hasValues(state.postings, key));
  if (languages.length) {
    const section = addSection(t('insLanguages'));
    for (const [key, levels, knownOnly] of languages) section.append(languageChart(key, levels, knownOnly, chartCtx));
  }
  const scales = COLUMN_SCALES.filter(([key]) => hasValues(state.postings, key));
  if (scales.length) {
    const section = addSection(t('insExperience'));
    for (const [key, levels] of scales) section.append(columnChart(key, levels, chartCtx));
  }

  const categoryKeys = DETAIL_CATEGORY_KEYS.filter((key) => !keywordKeys.includes(key) && !SPECIAL_CHART_KEYS.has(key));
  for (const key of categoryKeys) {
    if (!hasValues(state.postings, key)) continue;
    const section = barSection(key);
    if (VALUE_LEGENDS[key]) {
      section.append(
        el(
          'dl',
          { class: 'value-legend' },
          Object.entries(VALUE_LEGENDS[key]).flatMap(([value, legendKey]) => [
            el('dt', { text: translateCat(value) }),
            el('dd', { text: t(legendKey) }),
          ])
        )
      );
    }
  }

  // Top companies: named employers only (hidden employers are not a company; hidden when there are none).
  const companiesSection = addSection(t('topCompanies'));
  companiesSection.hidden = !state.postings.some((p) => p.company_clean && p.company_clean !== 'Undisclosed');
  const named = frequencies(rows, 'company_clean').filter(([name]) => name !== 'Undisclosed');
  if (!named.length) companiesSection.hidden = true;
  for (const [name, count] of named.slice(0, 10)) {
    companiesSection.append(
      el('div', { class: 'company-row' }, [el('span', { text: translateCat(name) }), el('b', { text: String(count) })])
    );
  }

  // Paginated postings list (never mounts thousands of DOM cards at once).
  const jobsSection = addSection(`${t('originalLinks')} (${rows.length})`);
  const jobsList = el('div');
  jobsSection.append(jobsList);

  const renderPostingSlice = (limit) => {
    jobsList.replaceChildren();
    const visible = rows.slice(0, limit);
    for (const p of visible) {
      const url = safeLink(p.url);
      const titleText = unknown(p.title) ? t('jobTitleNotStated') : p.title;
      const card = el('article', { class: 'posting-card' }, [
        el(url ? 'a' : 'strong', {
          ...(url ? { href: url, target: '_blank', rel: 'noopener noreferrer', title: t('openOriginal') } : {}),
          text: titleText,
        }),
        el('p', { text: postingMeta(p, state.lang, translateCat) }),
      ]);
      jobsList.append(card);
    }

    const remaining = rows.length - visible.length;
    if (remaining > 0) {
      jobsList.append(
        el('button', {
          type: 'button',
          class: 'load-more-postings',
          text: t('showMorePostings', { remaining }),
          onclick: () => {
            state.postingsVisibleLimit = limit + POSTINGS_PAGE_SIZE;
            renderPostingSlice(state.postingsVisibleLimit);
          },
        })
      );
    }
  };

  renderPostingSlice(state.postingsVisibleLimit);
}
