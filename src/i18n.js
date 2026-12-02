import { LANGUAGE_OPTIONS, SUPPORTED_LANGUAGES, TRANSLATIONS } from '../translations.js';

export const LANG_STORAGE_KEY = 'hydropop_lang';

const SUPPORTED_SET = new Set(SUPPORTED_LANGUAGES);
const LOCALE_BY_LANG = Object.fromEntries(LANGUAGE_OPTIONS.map((opt) => [opt.code, opt.locale]));

let currentLang = null;

function getSafeLocalStorage(explicitStorage) {
  if (explicitStorage) return explicitStorage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeLanguageCode(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  const primary = cleaned.split(/[-_]/)[0];
  return SUPPORTED_SET.has(primary) ? primary : null;
}

export function detectDeviceLanguage(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return 'en';
  const candidates = [];
  if (typeof nav.language === 'string') candidates.push(nav.language);
  if (Array.isArray(nav.languages)) candidates.push(...nav.languages);

  for (const candidate of candidates) {
    const normalized = normalizeLanguageCode(candidate);
    if (normalized) return normalized;
  }
  return 'en';
}

export function initI18n({ storage = null, navigatorObj = undefined } = {}) {
  const store = getSafeLocalStorage(storage);
  let saved = null;
  try {
    saved = store?.getItem(LANG_STORAGE_KEY) || null;
  } catch {
    saved = null;
  }

  const normalizedSaved = normalizeLanguageCode(saved);
  currentLang = normalizedSaved || detectDeviceLanguage(navigatorObj);

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  return currentLang;
}

export function getLanguage() {
  if (!currentLang) {
    initI18n();
  }
  return currentLang;
}

export function getLocale(lang = getLanguage()) {
  return LOCALE_BY_LANG[lang] || 'en-US';
}

export function t(key, params = {}) {
  const lang = getLanguage();
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  let template = dict[key];
  if (template === undefined) template = TRANSLATIONS.en[key];
  if (template === undefined) template = TRANSLATIONS.it[key];
  if (template === undefined) return key;

  if (!params || typeof params !== 'object') return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
    if (Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null) {
      return String(params[name]);
    }
    return match;
  });
}

export function applyTranslations(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return;

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });

  root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key));
  });

  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });

  if (typeof document !== 'undefined' && root === document) {
    document.documentElement.lang = getLanguage();
    document.title = t('app.title');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', t('app.description'));
  }
}

export function setLanguage(lang, { storage = null, persist = true } = {}) {
  const next = normalizeLanguageCode(lang) || 'en';
  currentLang = next;
  if (persist) {
    const store = getSafeLocalStorage(storage);
    try {
      store?.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota errors
    }
  }
  if (typeof document !== 'undefined') {
    applyTranslations(document);
  }
  return next;
}

export { LANGUAGE_OPTIONS, SUPPORTED_LANGUAGES, TRANSLATIONS };
