// Centralized application state store and guarded storage helpers.
import { LANGUAGE_CODES } from './i18n.js';

export const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage may be disabled in private browsing or sandboxed contexts.
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
  },
};

export function createDefaultFilters() {
  return {
    direct: false,
    worst: true,
    location: 'assumed',
    categories: {},
  };
}

export function detectInitialLanguage() {
  const stored = storage.get('atlas-language');
  if (LANGUAGE_CODES.includes(stored)) return stored;
  const browser = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return LANGUAGE_CODES.find((code) => browser.toLowerCase().startsWith(code)) || 'en';
}

export function detectInitialTheme() {
  const stored = storage.get('atlas-color-scheme');
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function detectInitialHeaderExpanded() {
  const stored = storage.get('atlas-header-expanded');
  if (stored === 'true' || stored === 'false') return stored === 'true';
  if (typeof matchMedia === 'function') {
    return !matchMedia('(max-width: 600px)').matches;
  }
  return true;
}

export function createAppState() {
  return {
    lang: detectInitialLanguage(),
    theme: detectInitialTheme(),
    headerExpanded: detectInitialHeaderExpanded(),
    view: 'prefecture',
    drill: null,
    selection: null,
    filters: createDefaultFilters(),
    threshold: { mode: 'top', value: 10 },
    postingsVisibleLimit: 30,

    // Loaded dataset
    meta: null,
    schema: null,
    names: null,
    manifest: null,
    geography: [],
    postings: [],
    skills: [],
    filtered: [],
    localSource: null,
    ignoredRawColumns: 0,

    // UI transient state
    autoCollapsedFilters: false,
    returnFocus: null,
  };
}
