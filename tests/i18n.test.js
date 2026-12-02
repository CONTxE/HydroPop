import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SUPPORTED_LANGUAGES, TRANSLATIONS } from '../translations.js';
import {
  LANG_STORAGE_KEY,
  detectDeviceLanguage,
  getLanguage,
  getLocale,
  initI18n,
  setLanguage,
  t
} from '../src/i18n.js';
import { createMemoryStorageAdapter } from '../src/storage.js';
import { formatRelativeTime, formatTodayDate } from '../src/utils/format.js';

describe('HydroPop i18n & Translations', () => {
  it('include tutte e 6 le lingue supportate con esattamente le stesse chiavi', () => {
    assert.deepEqual(SUPPORTED_LANGUAGES, ['it', 'en', 'es', 'pt', 'fr', 'zh']);
    const baseKeys = Object.keys(TRANSLATIONS.it).sort();
    assert.ok(baseKeys.length > 150);

    for (const lang of SUPPORTED_LANGUAGES) {
      const langKeys = Object.keys(TRANSLATIONS[lang]).sort();
      assert.deepEqual(
        langKeys,
        baseKeys,
        `Disallineamento chiavi nel dizionario "${lang}"`
      );
      for (const k of langKeys) {
        assert.equal(typeof TRANSLATIONS[lang][k], 'string');
        assert.ok(TRANSLATIONS[lang][k].length > 0, `Chiave vuota ${lang}.${k}`);
      }
    }
  });

  it('rileva la lingua del dispositivo da navigator.language con fallback su en', () => {
    assert.equal(detectDeviceLanguage({ language: 'it-IT' }), 'it');
    assert.equal(detectDeviceLanguage({ language: 'pt-BR' }), 'pt');
    assert.equal(detectDeviceLanguage({ language: 'zh-CN' }), 'zh');
    assert.equal(detectDeviceLanguage({ language: 'zh-Hans-CN' }), 'zh');
    assert.equal(detectDeviceLanguage({ language: 'es-419' }), 'es');
    assert.equal(detectDeviceLanguage({ language: 'fr-FR' }), 'fr');
    assert.equal(detectDeviceLanguage({ language: 'en-GB' }), 'en');
    assert.equal(detectDeviceLanguage({ language: 'de-DE' }), 'en');
    assert.equal(detectDeviceLanguage({ language: 'ja-JP' }), 'en');
    assert.equal(detectDeviceLanguage(null), 'en');
  });

  it('rispetta la preferenza salvata in storage o rileva al primo avvio', () => {
    const emptyStorage = createMemoryStorageAdapter();
    assert.equal(initI18n({ storage: emptyStorage, navigatorObj: { language: 'pt-BR' } }), 'pt');
    assert.equal(getLanguage(), 'pt');

    assert.equal(initI18n({ storage: emptyStorage, navigatorObj: { language: 'ko-KR' } }), 'en');
    assert.equal(getLanguage(), 'en');

    const savedStorage = createMemoryStorageAdapter({ [LANG_STORAGE_KEY]: 'fr' });
    assert.equal(initI18n({ storage: savedStorage, navigatorObj: { language: 'it-IT' } }), 'fr');
    assert.equal(getLanguage(), 'fr');
  });

  it('interpola i parametri in t() e aggiorna locale e date al cambio lingua', () => {
    const storage = createMemoryStorageAdapter();
    setLanguage('en', { storage });
    assert.equal(getLocale(), 'en-US');
    assert.equal(t('today.greeting', { name: 'Alex' }), 'Hi, Alex');
    assert.equal(t('today.sipsToday', { count: 0, unit: t('today.sipPlural') }), '0 sips today');
    assert.equal(storage.getItem(LANG_STORAGE_KEY), 'en');

    const now = Date.UTC(2026, 10, 26, 12, 0, 0);
    assert.equal(formatRelativeTime(now - 10 * 60_000, now), '10m ago');

    setLanguage('es', { storage });
    assert.equal(getLocale(), 'es-ES');
    assert.equal(formatRelativeTime(now - 10 * 60_000, now), 'hace 10 min');

    setLanguage('zh', { storage });
    assert.equal(getLocale(), 'zh-CN');
    assert.equal(formatRelativeTime(now - 10 * 60_000, now), '10 分钟前');
    assert.ok(formatTodayDate(new Date(2026, 10, 26)).length > 0);

    // Ripristina it per gli altri test nello stesso processo
    setLanguage('it', { persist: false });
  });
});
