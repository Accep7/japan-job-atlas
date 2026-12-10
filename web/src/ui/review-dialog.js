// Review values screen (IMPORT-GUIDE.md section 8.1): fix values the importer could not read.
// One section per column, most frequent first; choices are exact values and are remembered.

import {
  EXCLUDE,
  formatMappedSalary,
  mappingKey,
  parseMappedSalary,
  payToYearly,
  placeCandidates,
  placeLabel,
  reviewColumn,
  yenAmounts,
} from '../data/value-review.js';
import { el } from './dom.js';
import { localName } from '../i18n.js';

const PAGE = 20;

// Links to the postings behind a value (up to five), opened in a new tab so the review stays open.
function postingLinks(links = [], T) {
  const a = (href, text, label) =>
    el('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'review-link', text, ...(label ? { 'aria-label': label } : {}) });
  if (!links.length) return [];
  if (links.length === 1) return [a(links[0], `${T.openPosting} ↗`)];
  return [
    el('span', { class: 'review-links' }, [
      el('span', { class: 'muted', text: T.postings }),
      ...links.map((href, i) => a(href, `${i + 1} ↗`, `${T.openPosting} ${i + 1}`)),
    ]),
  ];
}

export const REVIEW_TEXT = {
  en: {
    title: 'Review values',
    introUpload:
      'Some values in your file could not be read. Choose what they mean, or leave them as not stated. Your choices are remembered in this browser and used for future uploads too.',
    introEdit:
      'Values from the loaded file that could not be read, and the ones filled from your saved choices. Change any choice; Apply updates the map.',
    rows: '{n} rows',
    values: '{n} values',
    search: 'Search values',
    restNotStated: 'Set the rest to not stated',
    showAll: 'Show all ({n})',
    choose: 'Choose…',
    notStated: 'Not stated',
    exclude: 'Leave out (not full-time)',
    fromSaved: 'from your saved choices',
    openPosting: 'Open posting',
    postings: 'Postings:',
    noPlace: 'No place on the map',
    candidates: 'Possible places:',
    placeSearch: 'Search a place',
    prefecture: 'Prefecture',
    place: 'City / ward',
    wholePrefecture: 'Whole prefecture',
    chosenPlace: 'Chosen: {place}',
    min: 'Min',
    max: 'Max',
    yearly: 'yearly, million yen',
    monthly: 'monthly, 10,000 yen (×12)',
    hourlyNote: 'Hourly or daily pay. Convert with these assumptions, or leave it as not stated:',
    hoursPerDay: 'hours / day',
    daysPerMonth: 'days / month',
    convert: 'Convert to yearly',
    years: 'Minimum years',
    apply: 'Apply and load',
    applyEdit: 'Apply',
    loadAnyway: 'Load anyway',
    cancel: 'Cancel',
    saveFile: 'Save mapping (CSV)',
    loadFile: 'Load mapping',
    loaded: 'Loaded {n} choices from the file.',
    pending: '{done} of {total} values chosen. Values left on “Choose…” stay not stated and will be asked again.',
    columns: {
      location: 'Location',
      salary: 'Salary',
      experience: 'Experience',
      employment_type: 'Employment type',
      work_style: 'Work style',
      jp_level: 'Japanese level',
      en_level: 'English level',
      company_origin: 'Company origin',
      employment_source: 'Employment source',
      transfer_risk: 'Transfer risk',
      relocation_support: 'Relocation support',
      seniority: 'Seniority',
      education: 'Education',
      work_model: 'Work model',
    },
  },
  ja: {
    title: '値の確認',
    introUpload:
      'ファイル内に読み取れない値がありました。意味を選ぶか、「記載なし」のままにしてください。選択はこのブラウザに保存され、今後の読み込みにも使われます。',
    introEdit: '読み込んだファイルで読み取れなかった値と、保存済みの選択で補った値です。選択を変更して「適用」を押すと地図に反映されます。',
    rows: '{n}行',
    values: '{n}種類',
    search: '値を検索',
    restNotStated: '残りを「記載なし」にする',
    showAll: 'すべて表示（{n}）',
    choose: '選択…',
    notStated: '記載なし',
    exclude: '除外する（フルタイム以外）',
    fromSaved: '保存済みの選択',
    openPosting: '求人を開く',
    postings: '求人：',
    noPlace: '地図に配置しない',
    candidates: '候補：',
    placeSearch: '地名を検索',
    prefecture: '都道府県',
    place: '市区町村・区',
    wholePrefecture: '都道府県全体',
    chosenPlace: '選択：{place}',
    min: '下限',
    max: '上限',
    yearly: '年収・百万円',
    monthly: '月給・万円（×12）',
    hourlyNote: '時給・日給です。次の前提で換算するか、「記載なし」のままにしてください：',
    hoursPerDay: '時間／日',
    daysPerMonth: '日／月',
    convert: '年収に換算',
    years: '最低年数',
    apply: '適用して読み込む',
    applyEdit: '適用',
    loadAnyway: 'このまま読み込む',
    cancel: 'キャンセル',
    saveFile: '選択を保存（CSV）',
    loadFile: '選択を読み込む',
    loaded: 'ファイルから{n}件の選択を読み込みました。',
    pending: '{total}件中{done}件を選択済み。「選択…」のままの値は「記載なし」となり、次回も確認します。',
    columns: {
      location: '勤務地',
      salary: '給与',
      experience: '経験',
      employment_type: '雇用形態',
      work_style: '働き方',
      jp_level: '日本語レベル',
      en_level: '英語レベル',
      company_origin: '企業区分',
      employment_source: '雇用元',
      transfer_risk: '転勤リスク',
      relocation_support: '移住サポート',
      seniority: 'ポジションのレベル',
      education: '学歴',
      work_model: '就業形態',
    },
  },
  ru: {
    title: 'Проверка значений',
    introUpload:
      'Некоторые значения в файле не удалось прочитать. Выберите, что они означают, или оставьте «не указано». Ваш выбор запоминается в этом браузере и используется и при следующих загрузках.',
    introEdit:
      'Значения из загруженного файла, которые не удалось прочитать, и значения, заполненные из сохранённых сопоставлений. Измените любой выбор; «Применить» обновит карту.',
    rows: 'строк: {n}',
    values: 'значений: {n}',
    search: 'Поиск значений',
    restNotStated: 'Остальным — «не указано»',
    showAll: 'Показать все ({n})',
    choose: 'Выбрать…',
    notStated: 'Не указано',
    exclude: 'Исключить (не полная занятость)',
    fromSaved: 'из сохранённых сопоставлений',
    openPosting: 'Открыть вакансию',
    postings: 'Вакансии:',
    noPlace: 'Без места на карте',
    candidates: 'Возможные места:',
    placeSearch: 'Найти место',
    prefecture: 'Префектура',
    place: 'Город / район',
    wholePrefecture: 'Вся префектура',
    chosenPlace: 'Выбрано: {place}',
    min: 'Мин.',
    max: 'Макс.',
    yearly: 'в год, млн иен',
    monthly: 'в месяц, 10 000 иен (×12)',
    hourlyNote: 'Почасовая или дневная оплата. Пересчитайте по этим допущениям или оставьте «не указано»:',
    hoursPerDay: 'часов / день',
    daysPerMonth: 'дней / месяц',
    convert: 'Пересчитать в годовую',
    years: 'Минимум лет',
    apply: 'Применить и загрузить',
    applyEdit: 'Применить',
    loadAnyway: 'Загрузить как есть',
    cancel: 'Отмена',
    saveFile: 'Сохранить сопоставления (CSV)',
    loadFile: 'Загрузить сопоставления',
    loaded: 'Загружено сопоставлений из файла: {n}.',
    pending: 'Выбрано значений: {done} из {total}. Значения с «Выбрать…» останутся «не указано», и о них спросят снова.',
    columns: {
      location: 'Место работы',
      salary: 'Зарплата',
      experience: 'Опыт',
      employment_type: 'Тип занятости',
      work_style: 'Формат работы',
      jp_level: 'Японский язык',
      en_level: 'Английский язык',
      company_origin: 'Происхождение компании',
      employment_source: 'Источник найма',
      transfer_risk: 'Риск переезда',
      relocation_support: 'Поддержка переезда',
      seniority: 'Уровень позиции',
      education: 'Образование',
      work_model: 'Модель работы',
    },
  },
};

const fill = (text, args) => Object.entries(args).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), text);

/**
 * Show the review. options:
 *   dialog, lang, translateCat, lookup, mode ('upload' | 'edit'),
 *   groups: [{ column, items: [{ key, value, count, links, ambiguous?, hourly? }] }] (unreadable values),
 *   appliedGroups: same shape with `mapped` (values filled from saved choices; shown in edit mode),
 *   saved: Map(key → { column, original, mapped }) of saved choices,
 *   onApply({ set: [{ column, original, mapped }], unset: [key] }), onLoadAnyway(), onSaveFile(entries), onLoadFile(file) → entries
 */
export function openReviewDialog(options) {
  const { dialog, lang, translateCat, lookup, mode, saved } = options;
  const T = REVIEW_TEXT[lang] || REVIEW_TEXT.en;
  const byCode = new Map((lookup?.municipalities || []).map((m) => [m.code, m]));
  const prefectures = lookup?.prefectures || [];

  // Rows: unreadable values plus (in edit mode) values filled from saved choices.
  const groups = new Map();
  for (const group of options.groups) groups.set(group.column, group.items.map((item) => ({ ...item })));
  if (mode === 'edit') {
    for (const group of options.appliedGroups || []) {
      const list = groups.get(group.column) || [];
      for (const item of group.items) if (!list.some((i) => i.key === item.key)) list.push({ ...item, fromSaved: true });
      groups.set(group.column, list.sort((a, b) => b.count - a.count));
    }
  }
  const order = [...groups.keys()];
  const allItems = order.flatMap((column) => groups.get(column));
  // Current choices: key → mapped ('' = not stated). Prefilled from saved choices.
  const choices = new Map();
  for (const item of allItems) {
    const s = saved.get(item.key);
    if (s) choices.set(item.key, s.mapped);
  }
  const initiallyChosen = new Set(choices.keys());

  const placeName = (code) => {
    if (!code) return T.noPlace;
    const m = byCode.get(code);
    if (m) return placeLabel(m, byCode, lookup, lang);
    const pref = prefectures.find((p) => `${p.code}000` === code);
    return pref ? localName(pref, lang) : code;
  };

  // All places for type-to-search, labelled in the current language.
  const placeOptions = (lookup?.municipalities || []).map((m) => ({ code: m.code, label: placeLabel(m, byCode, lookup, lang) }));
  const datalist = el(
    'datalist',
    { id: 'review-places' },
    [
      ...prefectures.map((p) => el('option', { value: localName(p, lang) })),
      ...placeOptions.map((p) => el('option', { value: p.label })),
    ]
  );
  const codeForLabel = (label) => {
    const text = String(label || '').trim();
    const pref = prefectures.find((p) => p.en === text || p.ja === text || localName(p, lang) === text);
    if (pref) return `${pref.code}000`;
    return placeOptions.find((p) => p.label === text)?.code || null;
  };

  const status = el('p', { class: 'muted review-progress', role: 'status' });
  const updateProgress = () => {
    const done = allItems.filter((item) => choices.has(item.key)).length;
    status.textContent = fill(T.pending, { done, total: allItems.length });
  };

  const choiceLabel = (column, value) => (value === EXCLUDE ? T.exclude : translateCat(value));

  // One control per kind; each calls set(mapped) / unset().
  const controlFor = (column, item, rerender) => {
    const def = reviewColumn(column);
    const set = (mapped) => {
      choices.set(item.key, mapped);
      updateProgress();
    };
    const unset = () => {
      choices.delete(item.key);
      updateProgress();
    };
    const current = choices.has(item.key) ? choices.get(item.key) : undefined;

    if (def.kind === 'choice') {
      const select = el(
        'select',
        {
          'aria-label': `${T.columns[column]}: ${item.value}`,
          onchange: (e) => (e.target.value === '__unset' ? unset() : set(e.target.value)),
        },
        [
          el('option', { value: '__unset', text: T.choose }),
          el('option', { value: '', text: T.notStated }),
          ...def.options.map((o) => el('option', { value: o, text: choiceLabel(column, o) })),
        ]
      );
      select.value = current === undefined ? '__unset' : current;
      return select;
    }

    if (def.kind === 'experience') {
      const input = el('input', {
        type: 'number',
        min: '0',
        max: '50',
        step: '0.5',
        'aria-label': `${T.years}: ${item.value}`,
        value: current ? current : '',
        oninput: (e) => (e.target.value === '' ? unset() : set(String(Number(e.target.value)))),
      });
      return el('div', { class: 'review-inline' }, [
        el('label', {}, [el('span', { text: T.years }), input]),
        el('button', { type: 'button', class: 'link-button', text: T.notStated, onclick: () => { set(''); rerender(); } }),
      ]);
    }

    if (def.kind === 'salary') {
      const chosen = current ? parseMappedSalary(current) : null;
      const unit = el('select', { 'aria-label': `${T.yearly} / ${T.monthly}` }, [
        el('option', { value: 'yearly', text: T.yearly }),
        el('option', { value: 'monthly', text: T.monthly }),
      ]);
      const min = el('input', { type: 'number', min: '0', step: '0.1', 'aria-label': T.min, value: chosen?.min ?? '' });
      const max = el('input', { type: 'number', min: '0', step: '0.1', 'aria-label': T.max, value: chosen?.max ?? '' });
      const toYearly = (v) => (v === '' ? null : unit.value === 'monthly' ? (Number(v) * 12) / 100 : Number(v));
      const sync = () => {
        const lo = toYearly(min.value);
        const hi = toYearly(max.value);
        if (lo == null && hi == null) unset();
        else set(formatMappedSalary(lo, hi));
      };
      for (const node of [unit, min, max]) node.addEventListener('input', sync);
      const parts = [
        el('div', { class: 'review-inline' }, [
          el('label', {}, [el('span', { text: T.min }), min]),
          el('label', {}, [el('span', { text: T.max }), max]),
          unit,
          el('button', { type: 'button', class: 'link-button', text: T.notStated, onclick: () => { set(''); rerender(); } }),
        ]),
      ];
      if (item.hourly) {
        const amounts = yenAmounts(item.value);
        const daily = /日給|daily|per\s*day/i.test(item.value);
        const hours = el('input', { type: 'number', min: '1', max: '24', value: '8', 'aria-label': T.hoursPerDay });
        const days = el('input', { type: 'number', min: '1', max: '31', value: '20', 'aria-label': T.daysPerMonth });
        parts.push(
          el('div', { class: 'review-inline review-hourly' }, [
            el('span', { class: 'muted', text: T.hourlyNote }),
            ...(daily ? [] : [el('label', {}, [hours, el('span', { text: T.hoursPerDay })])]),
            el('label', {}, [days, el('span', { text: T.daysPerMonth })]),
            el('button', {
              type: 'button',
              text: T.convert,
              disabled: amounts.length ? null : '',
              onclick: () => {
                const opts = { per: daily ? 'day' : 'hour', hoursPerDay: Number(hours.value) || 8, daysPerMonth: Number(days.value) || 20 };
                unit.value = 'yearly';
                min.value = String(payToYearly(amounts[0], opts));
                max.value = String(payToYearly(amounts[amounts.length - 1], opts));
                sync();
              },
            }),
          ])
        );
      }
      return el('div', { class: 'review-salary' }, parts);
    }

    // Location: candidates, search, prefecture → place, or no place.
    const chosenLine = el('p', { class: 'review-chosen', text: current === undefined ? '' : fill(T.chosenPlace, { place: placeName(current) }) });
    const setPlace = (code) => {
      set(code);
      chosenLine.textContent = fill(T.chosenPlace, { place: placeName(code) });
    };
    const candidates = placeCandidates(item.value, lookup);
    const prefSelect = el(
      'select',
      { 'aria-label': T.prefecture },
      [el('option', { value: '', text: T.prefecture }), ...prefectures.map((p) => el('option', { value: p.code, text: localName(p, lang) }))]
    );
    const placeSelect = el('select', { 'aria-label': T.place, disabled: '' }, [el('option', { value: '', text: T.place })]);
    prefSelect.addEventListener('change', () => {
      const code = prefSelect.value;
      placeSelect.replaceChildren(el('option', { value: '', text: T.place }));
      placeSelect.disabled = !code;
      if (!code) return;
      placeSelect.append(el('option', { value: `${code}000`, text: T.wholePrefecture }));
      const members = (lookup.municipalities || []).filter((m) => m.prefecture === code);
      for (const m of members.filter((m) => !m.parent_city)) {
        placeSelect.append(el('option', { value: m.code, text: localName(m, lang) }));
        for (const w of members.filter((w) => w.parent_city === m.code)) {
          placeSelect.append(el('option', { value: w.code, text: `　${localName(w, lang)}` }));
        }
      }
    });
    placeSelect.addEventListener('change', () => placeSelect.value && setPlace(placeSelect.value));
    const search = el('input', {
      type: 'search',
      list: 'review-places',
      placeholder: T.placeSearch,
      'aria-label': T.placeSearch,
      onchange: (e) => {
        const code = codeForLabel(e.target.value);
        if (code) setPlace(code);
      },
    });
    return el('div', { class: 'review-location' }, [
      ...(candidates.length
        ? [
            el('div', { class: 'review-candidates' }, [
              el('span', { class: 'muted', text: T.candidates }),
              ...candidates.map((c) => el('button', { type: 'button', class: 'chip', text: c[lang] || c.en, onclick: () => setPlace(c.code) })),
            ]),
          ]
        : []),
      el('div', { class: 'review-inline' }, [
        search,
        prefSelect,
        placeSelect,
        el('button', { type: 'button', class: 'link-button', text: T.noPlace, onclick: () => setPlace('') }),
      ]),
      chosenLine,
    ]);
  };

  const sectionFor = (column) => {
    const items = groups.get(column);
    let query = '';
    let showAll = false;
    const list = el('ol', { class: 'review-list' });
    const more = el('button', { type: 'button', class: 'link-button' });
    const render = () => {
      const visible = items.filter((item) => !query || item.value.toLowerCase().includes(query));
      const shown = showAll || query ? visible : visible.slice(0, PAGE);
      list.replaceChildren(
        ...shown.map((item) =>
          el('li', { class: 'review-item' }, [
            el('div', { class: 'review-value' }, [
              el('span', { class: 'review-text', title: item.value, text: item.value }),
              el('span', { class: 'review-count', text: `×${item.count}` }),
              ...(item.fromSaved || initiallyChosen.has(item.key) ? [el('span', { class: 'review-saved', text: T.fromSaved })] : []),
              ...postingLinks(item.links, T),
            ]),
            controlFor(column, item, render),
          ])
        )
      );
      more.hidden = showAll || query || visible.length <= PAGE;
      more.textContent = fill(T.showAll, { n: visible.length });
    };
    more.addEventListener('click', () => {
      showAll = true;
      render();
    });
    render();
    const rows = items.reduce((n, item) => n + item.count, 0);
    return el('section', { class: 'review-section' }, [
      el('div', { class: 'review-section-head' }, [
        el('h3', { text: T.columns[column] || column }),
        el('span', { class: 'muted', text: `${fill(T.values, { n: items.length })} · ${fill(T.rows, { n: rows })}` }),
      ]),
      el('div', { class: 'review-tools' }, [
        el('input', {
          type: 'search',
          placeholder: T.search,
          'aria-label': `${T.search}: ${T.columns[column]}`,
          oninput: (e) => {
            query = e.target.value.trim().toLowerCase();
            render();
          },
        }),
        el('button', {
          type: 'button',
          text: T.restNotStated,
          onclick: () => {
            for (const item of items) if (!choices.has(item.key)) choices.set(item.key, '');
            updateProgress();
            render();
          },
        }),
      ]),
      list,
      more,
    ]);
  };

  const fileInput = el('input', { type: 'file', accept: '.csv,text/csv', class: 'sr-only', id: 'review-mapping-file' });
  const fileStatus = el('p', { class: 'muted', role: 'status' });
  const body = el('div', { class: 'review-body' }, order.map(sectionFor));
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const entries = await options.onLoadFile(file);
    for (const entry of entries) {
      const item = allItems.find((i) => i.key === mappingKey(entry.column, entry.original));
      if (item) choices.set(item.key, entry.mapped);
    }
    fileStatus.textContent = fill(T.loaded, { n: entries.length });
    body.replaceChildren(...order.map(sectionFor));
    updateProgress();
    fileInput.value = '';
  });

  const finish = (fn) => {
    dialog.close();
    fn();
  };
  const collect = () => {
    const set = allItems.filter((item) => choices.has(item.key)).map((item) => ({ column: item.column, original: item.value, mapped: choices.get(item.key) }));
    const unset = allItems.filter((item) => !choices.has(item.key) && initiallyChosen.has(item.key)).map((item) => item.key);
    return { set, unset };
  };

  dialog.replaceChildren(
    el('div', { class: 'dialog-heading' }, [
      el('h2', { id: 'review-dialog-title', text: T.title }),
      el('button', { type: 'button', class: 'dialog-close icon-button', 'aria-label': T.cancel, text: '×', onclick: () => dialog.close() }),
    ]),
    el('p', { text: mode === 'edit' ? T.introEdit : T.introUpload }),
    el('div', { class: 'review-file-tools' }, [
      el('button', { type: 'button', text: T.saveFile, onclick: () => options.onSaveFile(collect().set) }),
      el('label', { class: 'file-button', for: 'review-mapping-file', text: T.loadFile }),
      fileInput,
    ]),
    fileStatus,
    datalist,
    body,
    status,
    el('div', { class: 'dialog-actions' }, [
      el('button', { type: 'button', class: 'primary', text: mode === 'edit' ? T.applyEdit : T.apply, onclick: () => finish(() => options.onApply(collect())) }),
      mode === 'edit'
        ? el('button', { type: 'button', text: T.cancel, onclick: () => dialog.close() })
        : el('button', { type: 'button', text: T.loadAnyway, onclick: () => finish(() => options.onLoadAnyway()) }),
    ])
  );
  updateProgress();
  dialog.showModal();
}
