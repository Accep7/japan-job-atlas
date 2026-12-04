// Global filter sidebar rendering and count summary updates.

import { FILTER_FIELDS, VALUE_LEGENDS, filterOptions, filterPostings, fold } from '../data/analytics.js';
import { locate } from '../data/geography.js';
import { el, qs } from './dom.js';

// Filters whose values follow a reading rule worth stating next to them.
const FILTER_HELP = new Set(['years_bucket', 'salary_band', 'employment_type_jp', 'work_style', 'seniority_clean', 'work_model']);

export function buildFilterControls({ state, t, translateCat, getSubject, onFilterChange, onOpenDialog }) {
  const root = qs('#filter-controls');
  if (!root) return;
  root.replaceChildren();

  const addSection = () => {
    const section = el('div', { class: 'filter-section' });
    root.append(section);
    return section;
  };

  // Location evidence mode (assumed vs stated-only).
  const locSection = addSection();
  locSection.append(el('label', { for: 'location-mode', text: t('location') }));
  const locationSelect = el('select', {
    id: 'location-mode',
    'aria-describedby': 'location-help',
    onchange: (e) => {
      state.filters.location = e.target.value;
      onFilterChange();
    },
  });
  for (const mode of ['assumed', 'stated']) {
    const option = el('option', { value: mode, text: t(mode) });
    option.selected = state.filters.location === mode;
    locationSelect.append(option);
  }
  locSection.append(locationSelect, el('p', { id: 'location-help', class: 'muted', text: t('locationHelp') }));

  const addCheckbox = (parent, id, label, checked, onChange, helpText) => {
    const input = el('input', {
      id,
      type: 'checkbox',
      onchange: (e) => onChange(e.target.checked),
    });
    input.checked = checked;
    const textWrap = el('span', { text: label });
    if (helpText) textWrap.append(el('small', { text: helpText }));
    parent.append(el('label', { class: 'check-label', for: id }, [input, textWrap]));
  };

  if (getSubject().type === 'keyword') {
    addCheckbox(addSection(), 'direct-duty', t('direct'), state.filters.direct, (checked) => {
      state.filters.direct = checked;
      onFilterChange();
    });
  }

  addCheckbox(
    addSection(),
    'include-worst',
    t('worst'),
    state.filters.worst,
    (checked) => {
      state.filters.worst = checked;
      onFilterChange();
    },
    t('worstHelp')
  );

  // Category multi-select filters.
  for (const key of FILTER_FIELDS) {
    const selected = state.filters.categories[key] || [];
    const options = filterOptions(state.postings, key, selected, translateCat, state.lang);
    if (!options.length) {
      delete state.filters.categories[key];
      continue;
    }

    const section = addSection();
    const details = el('details');
    const summary = el('summary', {
      text: t(key) + (selected.length ? ` (${selected.length})` : ''),
    });
    const fieldset = el('fieldset', { class: 'check-options' }, [
      el('legend', { class: 'visually-hidden', text: t(key) }),
    ]);

    const legends = VALUE_LEGENDS[key];
    options.forEach((value, idx) => {
      const isChecked = selected.some((s) => fold(s) === fold(value));
      const legendKey = legends && Object.entries(legends).find(([v]) => fold(v) === fold(value))?.[1];
      addCheckbox(fieldset, `f-${key}-${idx}`, translateCat(value), isChecked, (checked) => {
        const nextSet = new Set((state.filters.categories[key] || []).filter((s) => fold(s) !== fold(value)));
        if (checked) nextSet.add(value);
        state.filters.categories[key] = [...nextSet];
        summary.textContent = t(key) + (nextSet.size ? ` (${nextSet.size})` : '');
        onFilterChange();
      }, legendKey ? t(legendKey) : undefined);
    });

    if (FILTER_HELP.has(key)) details.append(summary, el('p', { class: 'muted filter-help', text: t(`help_${key}`) }), fieldset);
    else details.append(summary, fieldset);
    section.append(details);
  }

  const mobileTools = el('div', { class: 'mobile-tools' }, [
    el('button', { type: 'button', text: t('mobileAbout'), onclick: () => onOpenDialog('about-dialog') }),
    el('button', { type: 'button', text: t('mobileUpload'), onclick: () => onOpenDialog('upload-dialog') }),
  ]);
  root.append(mobileTools);
}

export function updateFilterSummary({ state, t }) {
  const countEl = qs('#count');
  if (countEl) {
    countEl.textContent = t('count', { n: state.filtered.length, total: state.postings.length });
  }

  const excludedEl = qs('#excluded');
  if (excludedEl) {
    if (state.filters.location === 'stated') {
      const candidates = filterPostings(state.postings, { ...state.filters, location: 'assumed' }, state.geography);
      const excluded = candidates.filter((p) => !locate(p, 'stated', state.geography)).length;
      excludedEl.textContent = t('excluded', { n: excluded });
    } else {
      const unplaced = state.postings.filter((p) => !locate(p, 'assumed', state.geography)).length;
      excludedEl.textContent = unplaced ? t('unplaced', { n: unplaced }) : '';
    }
  }

  const activeCount =
    Object.values(state.filters.categories).reduce((sum, list) => sum + list.length, 0) +
    Number(state.filters.direct) +
    Number(!state.filters.worst) +
    Number(state.filters.location === 'stated');

  const badge = qs('#active-filters');
  if (badge) {
    badge.textContent = String(activeCount);
    badge.hidden = activeCount === 0;
  }

  const emptyState = qs('#empty-state');
  if (emptyState) {
    emptyState.hidden = state.filtered.length > 0;
  }
}
