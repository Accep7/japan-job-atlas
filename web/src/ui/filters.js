// Global filter sidebar rendering and count summary updates.

import { FILTER_FIELDS, VALUE_LEGENDS, filterOptions, filterPostings, fold, requiredKeywordSet } from '../data/analytics.js';
import { locate } from '../data/geography.js';
import { el, qs } from './dom.js';

// Filters whose values follow a reading rule worth stating next to them.
const FILTER_HELP = new Set(['years_bucket', 'salary_band', 'employment_type_jp', 'work_style', 'seniority_clean', 'work_model']);

export function buildFilterControls({ state, t, translateCat, getSubject, onFilterChange, onOpenDialog, onShowUnplaced, onShowRelocation }) {
  const root = qs('#filter-controls');
  if (!root) return;
  root.replaceChildren();

  const addSection = () => {
    const section = el('div', { class: 'filter-section' });
    root.append(section);
    return section;
  };

  // Location evidence mode (assumed vs stated-only): radio options, each with what it does.
  const locSection = addSection();
  const locFieldset = el('fieldset', { class: 'location-modes' }, [el('legend', { text: t('location') })]);
  for (const mode of ['assumed', 'stated']) {
    const input = el('input', {
      id: `location-${mode}`,
      type: 'radio',
      name: 'location-mode',
      value: mode,
      onchange: (e) => {
        if (!e.target.checked) return;
        state.filters.location = mode;
        onFilterChange();
      },
    });
    input.checked = state.filters.location === mode;
    const text = el('span', { text: t(mode) });
    text.append(el('small', { text: t(`${mode}Desc`) }));
    locFieldset.append(el('label', { class: 'check-label', for: input.id }, [input, text]));
  }
  // Opens the insights panel for the filtered postings the map cannot place in this mode.
  const unplacedButton = el('button', {
    id: 'unplaced-insights',
    type: 'button',
    class: 'unplaced-insights',
    onclick: () => onShowUnplaced?.(),
  });
  unplacedButton.hidden = true;
  locSection.append(locFieldset, unplacedButton);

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

  // Required keywords (keyword surveys whose file lists required_keywords): one keyword is a
  // checkbox; several are a choice between at least one and all of them required.
  const req = requiredKeywordSet(state.postings);
  if (req.hasRequired) {
    const section = addSection();
    if (req.keywords.length <= 1) {
      addCheckbox(
        section,
        'required-keywords',
        t('requiredOne', { kw: req.keywords[0] || getSubject().label?.[state.lang] || '' }),
        state.filters.required !== 'off',
        (checked) => {
          state.filters.required = checked ? 'any' : 'off';
          onFilterChange();
        },
        t('requiredHelp')
      );
    } else {
      const fieldset = el('fieldset', { class: 'location-modes' }, [el('legend', { text: t('requiredTitle') })]);
      for (const mode of ['off', 'any', 'all']) {
        const input = el('input', {
          id: `required-${mode}`,
          type: 'radio',
          name: 'required-keywords',
          value: mode,
          onchange: (e) => {
            if (!e.target.checked) return;
            state.filters.required = mode;
            onFilterChange();
          },
        });
        input.checked = (state.filters.required || 'off') === mode;
        fieldset.append(el('label', { class: 'check-label', for: input.id }, [input, el('span', { text: t(`required_${mode}`) })]));
      }
      fieldset.append(el('p', { class: 'muted filter-help', text: t('requiredHelp') }));
      section.append(fieldset);
    }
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
    // Relocation support: open the area panel for the postings that offer it.
    if (key === 'relocation_support') {
      const button = el('button', {
        id: 'relocation-insights',
        type: 'button',
        class: 'unplaced-insights',
        text: t('relocationButton'),
        onclick: () => onShowRelocation?.(),
      });
      button.hidden = !(state.relocationRows || []).length;
      section.append(button);
    }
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
    countEl.textContent = t('count', { n: state.filtered.length, total: state.postings.length, plural: state.postings.length });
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

  const relocationButton = qs('#relocation-insights');
  if (relocationButton) relocationButton.hidden = !(state.relocationRows || []).length;

  const unplacedButton = qs('#unplaced-insights');
  if (unplacedButton) {
    const n = state.unplaced?.length || 0;
    unplacedButton.hidden = n === 0;
    unplacedButton.textContent = t(state.filters.location === 'stated' ? 'unplacedButtonStated' : 'unplacedButtonAssumed', { n });
  }

  const activeCount =
    Object.values(state.filters.categories).reduce((sum, list) => sum + list.length, 0) +
    Number((state.filters.required || 'off') !== 'off') +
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
