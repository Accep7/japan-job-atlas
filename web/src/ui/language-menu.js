// Interface-language dropdown in the header: a button showing the current language's flag and
// code, and a menu of all languages with flag-like icons (inline SVG; emoji flags do not render
// on Windows).

import { LANGUAGES } from '../i18n.js';

const SVG = 'http://www.w3.org/2000/svg';

// Simplified 3:2 flags on a 24×16 box.
const FLAG_SHAPES = {
  // United States (American English): 13 stripes and a plain canton.
  en: [
    ['rect', { width: 24, height: 16, fill: '#ffffff' }],
    ...[0, 2, 4, 6, 8, 10, 12].map((i) => ['rect', { y: (i * 16) / 13, width: 24, height: 16 / 13, fill: '#b22234' }]),
    ['rect', { width: 10.4, height: (7 * 16) / 13, fill: '#3c3b6e' }],
    ...[
      [2, 2], [5.2, 2], [8.4, 2], [3.6, 4.3], [6.8, 4.3], [2, 6.6], [5.2, 6.6], [8.4, 6.6],
    ].map(([cx, cy]) => ['circle', { cx, cy, r: 0.75, fill: '#ffffff' }]),
  ],
  ja: [
    ['rect', { width: 24, height: 16, fill: '#ffffff' }],
    ['circle', { cx: 12, cy: 8, r: 4.8, fill: '#bc002d' }],
  ],
  ru: [
    ['rect', { width: 24, height: 16 / 3, fill: '#ffffff' }],
    ['rect', { y: 16 / 3, width: 24, height: 16 / 3, fill: '#0039a6' }],
    ['rect', { y: 32 / 3, width: 24, height: 16 / 3, fill: '#d52b1e' }],
  ],
};

export function flagIcon(code) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 16');
  svg.setAttribute('class', 'flag');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [tag, attrs] of FLAG_SHAPES[code] || []) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    svg.append(node);
  }
  // Hairline frame so white fields stay visible on light surfaces.
  const frame = document.createElementNS(SVG, 'rect');
  for (const [k, v] of Object.entries({ x: 0.25, y: 0.25, width: 23.5, height: 15.5, fill: 'none', class: 'flag-frame' })) {
    frame.setAttribute(k, String(v));
  }
  svg.append(frame);
  return svg;
}

/**
 * Wire the dropdown inside `root` (a container holding #language and #language-list).
 * `getLang()` returns the current code; `onChange(code)` switches language.
 */
export function createLanguageMenu(root, { getLang, onChange, label }) {
  const button = root.querySelector('#language');
  const list = root.querySelector('#language-list');

  const items = LANGUAGES.map(({ code, name }) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'language-option';
    item.setAttribute('role', 'menuitemradio');
    item.dataset.lang = code;
    item.lang = code;
    const text = document.createElement('span');
    text.textContent = name;
    item.append(flagIcon(code), text);
    item.addEventListener('click', () => {
      close(true);
      if (code !== getLang()) onChange(code);
    });
    const li = document.createElement('li');
    li.setAttribute('role', 'none');
    li.append(item);
    list.append(li);
    return item;
  });

  const isOpen = () => !list.hidden;
  function open(focusCurrent = false) {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    root.classList.add('is-open');
    if (focusCurrent) (items.find((i) => i.dataset.lang === getLang()) || items[0]).focus();
  }
  function close(focusButton = false) {
    if (!isOpen()) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-open');
    if (focusButton) button.focus();
  }

  button.addEventListener('click', () => (isOpen() ? close() : open()));
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open(true);
    }
  });
  list.addEventListener('keydown', (event) => {
    const idx = items.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(idx + step + items.length) % items.length].focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1].focus();
    } else if (event.key === 'Tab') {
      close();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !root.contains(event.target)) close();
  });

  function sync() {
    const lang = getLang();
    const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
    button.replaceChildren(
      flagIcon(current.code),
      Object.assign(document.createElement('span'), { className: 'language-code', textContent: current.code.toUpperCase() }),
      Object.assign(document.createElement('span'), { className: 'language-name', textContent: current.name }),
      Object.assign(document.createElement('span'), { className: 'language-caret', textContent: '▾' })
    );
    button.lastChild.setAttribute('aria-hidden', 'true');
    const text = label();
    button.setAttribute('aria-label', `${text}: ${current.name}`);
    button.title = text;
    list.setAttribute('aria-label', text);
    for (const item of items) item.setAttribute('aria-checked', String(item.dataset.lang === lang));
  }

  sync();
  return { sync, close };
}
