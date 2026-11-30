// About modal, schema table, and single/dual CSV upload dialog.

import { el, qs, qsa } from './dom.js';

export function buildAboutDialog({ state, t }) {
  const root = qs('#about-content');
  if (!root) return;
  root.replaceChildren();

  if (state.localSource) {
    root.append(el('p', { class: 'privacy-note', text: t('localMethod') }));
  } else if (state.meta?.demo) {
    root.append(el('p', { class: 'privacy-note', text: t('demoNotice') }));
  }

  const distinctSkills = new Set(state.skills.map((s) => s.skill)).size;
  const stats = el('div', { class: 'about-stats' }, [
    el('div', {}, [el('strong', { text: state.postings.length.toLocaleString() }), el('span', { text: t('public') })]),
    el('div', {}, [el('strong', { text: distinctSkills.toLocaleString() }), el('span', { text: t('canonical') })]),
    el('div', {}, [el('strong', { text: state.skills.length.toLocaleString() }), el('span', { text: t('mentioned') })]),
  ]);
  root.append(stats);

  const sections = [
    ['methodTitle', 'method'],
    ['locationTitle', 'assumption'],
    ['limitsTitle', 'dataLimitation'],
    ['mapCreditTitle', 'mapCredit'],
  ];
  for (const [headingKey, bodyKey] of sections) {
    root.append(el('h3', { text: t(headingKey) }), el('p', { text: t(bodyKey) }));
  }

  root.append(
    el('p', {}, [
      el('a', {
        href: 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: state.lang === 'ja' ? '国土数値情報（行政区域）' : 'MLIT · Administrative Areas',
      }),
      ' · ',
      el('a', {
        href: 'geo/SOURCES.md',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: state.lang === 'ja' ? '出典・加工の詳細' : 'Sources & processing',
      }),
      ' · ',
      el('a', {
        href: 'vendor/LICENSES.md',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: state.lang === 'ja' ? 'ライブラリのライセンス' : 'Library licenses',
      }),
    ]),
    el('p', {}, [
      el('a', {
        href: 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html',
        target: '_blank',
        rel: 'noopener noreferrer',
        text:
          state.lang === 'ja'
            ? '出典：国土数値情報（湖沼データ、2005年）（国土交通省）'
            : 'Source: MLIT National Land Numerical Information, Lakes (2005)',
      }),
      state.lang === 'ja'
        ? '。Japan Job Atlasが選別・簡略化して作成。'
        : '. Selected and simplified by Japan Job Atlas.',
    ])
  );
}

export function buildSchemaTable({ state, t, translateCat }) {
  const root = qs('#schema-table');
  if (!root || !state.schema) return;
  root.replaceChildren();

  const jaTypeLabel = {
    string: '文字列',
    number: '数値',
    'list (semicolon separated)': 'リスト（セミコロン区切り）',
  };

  for (const [titleKey, defs] of [
    ['schemaPosting', state.schema.columns],
    ['schemaSkills', state.schema.skills],
  ]) {
    root.append(el('h3', { text: t(titleKey) }));
    const headRow = el(
      'tr',
      {},
      ['schemaColumn', 'schemaType', 'schemaAllowed'].map((k) => el('th', { scope: 'col', text: t(k) }))
    );
    const tbody = el('tbody');

    for (const [col, def] of Object.entries(defs)) {
      const typeLabel = state.lang === 'ja' ? jaTypeLabel[def.type] || def.type : def.type;
      const allowedText = def.allowed
        ? def.allowed
            .map((val) => {
              const ward = col.endsWith('_ward') ? state.names.wards.find((n) => n.en === val) : null;
              return state.lang === 'ja' ? `${val} (${ward?.ja || translateCat(val)})` : val;
            })
            .join(' / ')
        : t('freeText');

      tbody.append(
        el('tr', {}, [
          el('td', {}, [el('code', { text: col })]),
          el('td', { text: `${typeLabel} · ${t(def.required ? 'required' : 'optional')}` }),
          el('td', { text: allowedText }),
        ])
      );
    }

    root.append(el('table', {}, [el('thead', {}, [headRow]), tbody]));
  }
}

export function syncUploadFileNames(t) {
  for (const id of ['single', 'postings', 'skills']) {
    const input = qs(`#${id}-file`);
    const label = qs(`#${id}-filename`);
    if (input && label) {
      label.textContent = input.files?.[0]?.name || t('noFileChosen');
    }
  }
}

export function wireDialogLightDismiss() {
  for (const btn of qsa('.dialog-close')) {
    btn.addEventListener('click', () => btn.closest('dialog')?.close());
  }

  // Fallback for browsers without native <dialog closedby="any"> support (e.g. Safari).
  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    for (const dialog of qsa('dialog[closedby="any"]')) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      });
    }
  }
}

export function wireUploadModeToggle() {
  const buttons = qsa('#upload-mode button');
  const singleWrap = qs('#single-csv-fields');
  const dualWrap = qs('#dual-csv-fields');
  const singleInput = qs('#single-file');
  const postingsInput = qs('#postings-file');
  const skillsInput = qs('#skills-file');

  const setMode = (mode) => {
    const isSingle = mode === 'single';
    for (const btn of buttons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    }
    if (singleWrap) singleWrap.hidden = !isSingle;
    if (dualWrap) dualWrap.hidden = isSingle;
    if (singleInput) singleInput.required = isSingle;
    if (postingsInput) postingsInput.required = !isSingle;
    if (skillsInput) skillsInput.required = !isSingle;
  };

  for (const btn of buttons) {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  }

  return () => qs('#upload-mode [aria-pressed="true"]')?.dataset.mode || 'single';
}
