// About modal and the Use-your-own-data dialog (tabs, file name).

import { el, qs, qsa } from './dom.js';

export function buildAboutDialog({ state, t }) {
  const root = qs('#about-content');
  if (!root) return;
  root.replaceChildren(el('p', { class: 'about-intro', text: t('aboutIntro') }));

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
    ['readingTitle', 'reading'],
    ['limitsTitle', 'dataLimitation'],
    ['mapCreditTitle', 'mapCredit'],
  ];
  for (const [headingKey, bodyKey] of sections) {
    const body = t(bodyKey);
    root.append(
      el('h3', { text: t(headingKey) }),
      body.includes('\n') ? el('ul', {}, body.split('\n').map((line) => el('li', { text: line }))) : el('p', { text: body })
    );
  }

  root.append(
    el('p', {}, [
      el('a', {
        href: 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: { ja: '国土数値情報（行政区域）', ru: 'MLIT · административные границы' }[state.lang] || 'MLIT · Administrative Areas',
      }),
      ' · ',
      el('a', {
        href: 'geo/SOURCES.md',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: { ja: '出典・加工の詳細', ru: 'Источники и обработка' }[state.lang] || 'Sources & processing',
      }),
      ' · ',
      el('a', {
        href: 'vendor/LICENSES.md',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: { ja: 'ライブラリのライセンス', ru: 'Лицензии библиотек' }[state.lang] || 'Library licenses',
      }),
    ]),
    el('p', {}, [
      el('a', {
        href: 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html',
        target: '_blank',
        rel: 'noopener noreferrer',
        text:
          {
            ja: '出典：国土数値情報（湖沼データ、2005年）（国土交通省）',
            ru: 'Источник: MLIT, National Land Numerical Information, озёра (2005)',
          }[state.lang] || 'Source: MLIT National Land Numerical Information, Lakes (2005)',
      }),
      { ja: '。Japan Job Atlasが選別・簡略化して作成。', ru: '. Отобрано и упрощено Japan Job Atlas.' }[state.lang] ||
        '. Selected and simplified by Japan Job Atlas.',
    ]),
    el('p', {}, [
      el('a', {
        href: 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html',
        target: '_blank',
        rel: 'noopener noreferrer',
        text:
          {
            ja: '出典：国土数値情報（鉄道データ、2025年）（国土交通省）',
            ru: 'Источник: MLIT, National Land Numerical Information, железные дороги (2025)',
          }[state.lang] || 'Source: MLIT National Land Numerical Information, Railways (2025)',
      }),
      {
        ja: '（CC BY 4.0）。駅と区市町村の対応表としてJapan Job Atlasが加工して作成。',
        ru: ' (CC BY 4.0). Преобразовано Japan Job Atlas в таблицу «станция — район».',
      }[state.lang] || ' (CC BY 4.0). Turned into a station-to-ward table by Japan Job Atlas.',
    ])
  );
}

export function syncUploadFileNames(t) {
  const input = qs('#single-file');
  const label = qs('#single-filename');
  if (input && label) label.textContent = input.files?.[0]?.name || t('noFileChosen');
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


/**
 * Wire the dialog's tablist (click, arrow keys, Home/End). Returns selectTab(id), id being
 * 'guide', 'prompt' or 'upload'.
 */
export function wireUploadTabs() {
  const tabs = qsa('#upload-tabs [role="tab"]');
  const select = (id, { focus = false } = {}) => {
    for (const tab of tabs) {
      const on = tab.id === `tab-${id}`;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      const panel = qs(`#${tab.getAttribute('aria-controls')}`);
      if (panel) panel.hidden = !on;
      if (on && focus) tab.focus();
    }
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab.id.replace('tab-', '')));
    tab.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      let next = null;
      if (step) next = tabs[(i + step + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (!next) return;
      e.preventDefault();
      select(next.id.replace('tab-', ''), { focus: true });
    });
  });
  return select;
}
