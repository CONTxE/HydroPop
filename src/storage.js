/**
 * Modulo di persistenza, sanitizzazione e adapter (storage + clock).
 * Mantiene piena retrocompatibilità con `hydropop_data_v3` e i backup JSON v3.
 */

import { normalizeDrinkId } from './drinks.js';
import { t } from './i18n.js';
import { dateKey } from './utils/format.js';

export const STORAGE_KEY = 'hydropop_data_v3';
export const URINE_SNOOZE_KEY = 'hydropop_urine_snooze_until';
export const LAST_REMINDER_KEY = 'hydropop_last_reminder_at';
export const ONBOARDING_DONE_KEY = 'hydropop_onboarding_done_v1';
export const SYNC_META_KEY = 'hydropop_sync_meta_v1';
export const ALL_STORAGE_KEYS = [
  STORAGE_KEY,
  URINE_SNOOZE_KEY,
  LAST_REMINDER_KEY,
  ONBOARDING_DONE_KEY,
  SYNC_META_KEY
];

export const DEFAULT_PROFILE_NAME = 'Ospite';
export const MAX_TOMBSTONES = 500;
export const TOMBSTONE_TTL_MS = 45 * 24 * 60 * 60 * 1000;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const VALID_UNITS = new Set(['ml', 'oz']);
export const VALID_ACTIVITIES = new Set(['light', 'moderate', 'active']);
export const VALID_INTERVALS = new Set([60, 90, 120]);
export const VALID_THEMES = new Set(['system', 'light', 'dark']);
export const VALID_URINE_CHECKS = new Set([
  'transparent',
  'pale_straw',
  'light_yellow',
  'dark_yellow',
  'amber',
  'brown'
]);

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function createSystemClock() {
  return {
    now: () => Date.now(),
    date: () => new Date()
  };
}

export function createFixedClock(initialDateOrMs) {
  let currentMs = initialDateOrMs instanceof Date ? initialDateOrMs.getTime() : Number(initialDateOrMs);
  if (!Number.isFinite(currentMs)) currentMs = Date.now();
  return {
    now: () => currentMs,
    date: () => new Date(currentMs),
    set: (nextDateOrMs) => {
      currentMs = nextDateOrMs instanceof Date ? nextDateOrMs.getTime() : Number(nextDateOrMs);
    },
    advance: (deltaMs) => {
      currentMs += Number(deltaMs) || 0;
    }
  };
}

export function createMemoryStorageAdapter(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    keys() {
      return Array.from(map.keys());
    }
  };
}

export function createBrowserStorageAdapter(storageObj = globalThis.localStorage) {
  if (!storageObj) {
    return createMemoryStorageAdapter();
  }
  return {
    getItem(key) {
      try {
        return storageObj.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        storageObj.setItem(key, String(value));
      } catch {
        // Ignore storage quota errors
      }
    },
    removeItem(key) {
      try {
        storageObj.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    },
    keys() {
      try {
        const result = [];
        for (let i = 0; i < storageObj.length; i++) {
          const k = storageObj.key(i);
          if (typeof k === 'string') result.push(k);
        }
        return result;
      } catch {
        return [];
      }
    }
  };
}

const defaultClock = createSystemClock();

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isValidDateKey(key) {
  if (!DATE_KEY_RE.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function sumEffectiveMl(sips) {
  return (sips || []).reduce((sum, item) => {
    const val = Number(item?.effectiveMl ?? item?.amountMl);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);
}

function sanitizeSip(rawSip, idx, clock = defaultClock) {
  if (!isPlainObject(rawSip)) return null;
  const amountMl = Math.round(Number(rawSip.amountMl));
  const rawEffective = rawSip.effectiveMl !== undefined ? Math.round(Number(rawSip.effectiveMl)) : amountMl;
  if (!Number.isFinite(amountMl) || amountMl <= 0 || amountMl > 10000) return null;
  const effectiveMl =
    Number.isFinite(rawEffective) && rawEffective > 0 && rawEffective <= 10000 ? rawEffective : amountMl;
  const drinkId = normalizeDrinkId(rawSip.drinkId);
  const label =
    typeof rawSip.label === 'string' && rawSip.label.trim()
      ? rawSip.label.trim().slice(0, 40)
      : 'Acqua';
  const timestamp =
    Number.isFinite(Number(rawSip.timestamp)) && Number(rawSip.timestamp) > 0
      ? Number(rawSip.timestamp)
      : clock.now();
  const time =
    typeof rawSip.time === 'string' && TIME_RE.test(rawSip.time)
      ? rawSip.time
      : new Date(timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const id =
    typeof rawSip.id === 'string' && rawSip.id.trim()
      ? rawSip.id.trim().slice(0, 64)
      : `log-${timestamp}-${idx}`;

  return { id, amountMl, effectiveMl, drinkId, label, time, timestamp };
}

export function createDefaultData(clock = defaultClock) {
  const now = clock.now();
  return {
    dailyGoal: 2500,
    logs: {},
    unlockedLevel: 0,
    selectedMascot: 0,
    profile: {
      name: DEFAULT_PROFILE_NAME,
      weightKg: 68,
      activity: 'moderate'
    },
    settings: {
      unit: 'ml',
      selectedDrink: 'water',
      smartReminders: true,
      wakeTime: '07:30',
      sleepTime: '23:00',
      intervalMinutes: 90,
      soundEnabled: true,
      theme: 'system'
    },
    lastActiveDate: dateKey(clock.date()),
    lastSavedAt: now,
    customPresets: [],
    deletedSipIds: {},
    sectionTimestamps: {
      profile: now,
      settings: now,
      dailyGoal: now,
      customPresets: now,
      mascot: now
    }
  };
}

function sanitizeUrineCheckItem(rawCheck, clock = defaultClock) {
  if (!isPlainObject(rawCheck)) return null;
  const level = rawCheck.level || rawCheck.id;
  if (!VALID_URINE_CHECKS.has(level)) return null;
  const label =
    typeof rawCheck.label === 'string' && rawCheck.label.trim()
      ? rawCheck.label.trim().slice(0, 40)
      : level;
  const timestamp =
    Number.isFinite(Number(rawCheck.timestamp)) && Number(rawCheck.timestamp) > 0
      ? Number(rawCheck.timestamp)
      : clock.now();
  const hasSupplements = Boolean(rawCheck.hasSupplements);
  return { level, label, timestamp, hasSupplements };
}

function sanitizeUrineChecksList(dayVal, clock = defaultClock) {
  const list = [];
  if (Array.isArray(dayVal.urineChecks)) {
    for (let i = 0; i < dayVal.urineChecks.length && list.length < 50; i++) {
      const clean = sanitizeUrineCheckItem(dayVal.urineChecks[i], clock);
      if (clean) list.push(clean);
    }
  } else if (dayVal.urineCheck) {
    const legacy = sanitizeUrineCheckItem(dayVal.urineCheck, clock);
    if (legacy) list.push(legacy);
  }
  return list;
}

export function sanitizeLoadedData(raw, clock = defaultClock) {
  const defaults = createDefaultData(clock);
  if (!isPlainObject(raw)) return defaults;

  const parsedGoal = Number(raw.dailyGoal);
  const dailyGoal = Number.isFinite(parsedGoal)
    ? Math.min(5000, Math.max(500, Math.round(parsedGoal)))
    : defaults.dailyGoal;

  const unlockedLevel = Number.isInteger(raw.unlockedLevel)
    ? Math.min(5, Math.max(0, raw.unlockedLevel))
    : 0;

  const selectedMascot = Number.isInteger(raw.selectedMascot)
    ? Math.min(unlockedLevel, Math.max(0, raw.selectedMascot))
    : 0;

  const logs = {};
  if (isPlainObject(raw.logs)) {
    for (const [k, dayVal] of Object.entries(raw.logs)) {
      if (!isValidDateKey(k) || !isPlainObject(dayVal)) continue;
      const rawSips = Array.isArray(dayVal.sips) ? dayVal.sips : [];
      const sips = [];
      for (let i = 0; i < rawSips.length && sips.length < 500; i++) {
        const cleanSip = sanitizeSip(rawSips[i], i, clock);
        if (cleanSip) sips.push(cleanSip);
      }
      const totalMl = sumEffectiveMl(sips);
      const urineChecks = sanitizeUrineChecksList(dayVal, clock);
      const dayEntry = { totalMl, sips };
      if (urineChecks.length > 0) dayEntry.urineChecks = urineChecks;
      const snapGoalNum = Number(dayVal.goalMl);
      if (Number.isFinite(snapGoalNum) && snapGoalNum >= 500 && snapGoalNum <= 6000) {
        dayEntry.goalMl = Math.round(snapGoalNum);
      }
      const overrideNum = Number(dayVal.goalOverrideMl);
      if (Number.isFinite(overrideNum) && overrideNum >= 500 && overrideNum <= 6000) {
        dayEntry.goalOverrideMl = Math.round(overrideNum);
      }
      const bonusNum = Number(dayVal.intensityBonusMl);
      if (Number.isFinite(bonusNum) && bonusNum > 0 && bonusNum <= 2000) {
        dayEntry.intensityBonusMl = Math.round(bonusNum);
      }
      if (dayVal.adaptiveDismissed === true) {
        dayEntry.adaptiveDismissed = true;
      }
      const dayUpdatedAt = Number(dayVal.updatedAt);
      if (Number.isFinite(dayUpdatedAt) && dayUpdatedAt > 0) {
        dayEntry.updatedAt = dayUpdatedAt;
      }
      logs[k] = dayEntry;
    }
  }

  const rawProfile = isPlainObject(raw.profile) ? raw.profile : {};
  const cleanName =
    typeof rawProfile.name === 'string' && rawProfile.name.trim()
      ? rawProfile.name.trim().slice(0, 24)
      : defaults.profile.name;
  const rawWeight = Number(rawProfile.weightKg);
  const weightKg = Number.isFinite(rawWeight)
    ? Math.min(160, Math.max(35, Math.round(rawWeight)))
    : defaults.profile.weightKg;
  const activity = VALID_ACTIVITIES.has(rawProfile.activity)
    ? rawProfile.activity
    : defaults.profile.activity;

  const rawSettings = isPlainObject(raw.settings) ? raw.settings : {};
  const intervalNum = Number(rawSettings.intervalMinutes);
  const settings = {
    unit: VALID_UNITS.has(rawSettings.unit) ? rawSettings.unit : defaults.settings.unit,
    selectedDrink: normalizeDrinkId(rawSettings.selectedDrink, defaults.settings.selectedDrink),
    smartReminders:
      typeof rawSettings.smartReminders === 'boolean'
        ? rawSettings.smartReminders
        : defaults.settings.smartReminders,
    wakeTime:
      typeof rawSettings.wakeTime === 'string' && TIME_RE.test(rawSettings.wakeTime)
        ? rawSettings.wakeTime
        : defaults.settings.wakeTime,
    sleepTime:
      typeof rawSettings.sleepTime === 'string' && TIME_RE.test(rawSettings.sleepTime)
        ? rawSettings.sleepTime
        : defaults.settings.sleepTime,
    intervalMinutes: VALID_INTERVALS.has(intervalNum)
      ? intervalNum
      : defaults.settings.intervalMinutes,
    soundEnabled:
      typeof rawSettings.soundEnabled === 'boolean'
        ? rawSettings.soundEnabled
        : defaults.settings.soundEnabled,
    theme: VALID_THEMES.has(rawSettings.theme) ? rawSettings.theme : defaults.settings.theme
  };

  const lastActiveDate =
    typeof raw.lastActiveDate === 'string' && isValidDateKey(raw.lastActiveDate)
      ? raw.lastActiveDate
      : dateKey(clock.date());

  const lastSavedAt =
    Number.isFinite(Number(raw.lastSavedAt)) && Number(raw.lastSavedAt) > 0
      ? Number(raw.lastSavedAt)
      : clock.now();

  const customPresets = [];
  if (Array.isArray(raw.customPresets)) {
    for (let i = 0; i < raw.customPresets.length && customPresets.length < 12; i++) {
      const p = raw.customPresets[i];
      if (!isPlainObject(p)) continue;
      const label = typeof p.label === 'string' ? p.label.trim().slice(0, 40) : '';
      const ml = Math.round(Number(p.ml));
      if (!label || !Number.isFinite(ml) || ml < 10 || ml > 5000) continue;
      customPresets.push({
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 40) : `cp-${i}`,
        label,
        ml,
        drinkId: normalizeDrinkId(p.drinkId)
      });
    }
  }

  const deletedSipIds = sanitizeTombstones(raw.deletedSipIds, clock);
  const rawTs = isPlainObject(raw.sectionTimestamps) ? raw.sectionTimestamps : {};
  const validTs = (val) => (Number.isFinite(Number(val)) && Number(val) > 0 ? Number(val) : lastSavedAt);
  const sectionTimestamps = {
    profile: validTs(rawTs.profile),
    settings: validTs(rawTs.settings),
    dailyGoal: validTs(rawTs.dailyGoal),
    customPresets: validTs(rawTs.customPresets),
    mascot: validTs(rawTs.mascot)
  };

  return {
    dailyGoal,
    logs,
    unlockedLevel,
    selectedMascot,
    profile: { name: cleanName, weightKg, activity },
    settings,
    lastActiveDate,
    lastSavedAt,
    customPresets,
    deletedSipIds,
    sectionTimestamps
  };
}

export function sanitizeTombstones(rawTombstones, clock = defaultClock) {
  if (!isPlainObject(rawTombstones)) return {};
  const cutoff = clock.now() - TOMBSTONE_TTL_MS;
  const entries = [];
  for (const [id, ts] of Object.entries(rawTombstones)) {
    const cleanId = typeof id === 'string' ? id.trim().slice(0, 64) : '';
    const numTs = Number(ts);
    if (!cleanId || DANGEROUS_KEYS.has(cleanId) || !Number.isFinite(numTs) || numTs <= 0) continue;
    if (numTs >= cutoff) {
      entries.push([cleanId, numTs]);
    }
  }
  if (entries.length > MAX_TOMBSTONES) {
    entries.sort((a, b) => b[1] - a[1]);
    entries.length = MAX_TOMBSTONES;
  }
  const result = {};
  for (const [id, ts] of entries) {
    result[id] = ts;
  }
  return result;
}

export function needsOnboarding(storage = createBrowserStorageAdapter()) {
  const done = storage.getItem(ONBOARDING_DONE_KEY) === '1';
  if (done) return false;
  // Utenti esistenti pre-aggiornamento: se hanno già dati salvati in STORAGE_KEY, non forzare onboarding
  const hasExistingData = Boolean(storage.getItem(STORAGE_KEY));
  if (hasExistingData) {
    storage.setItem(ONBOARDING_DONE_KEY, '1');
    return false;
  }
  return true;
}

export function markOnboardingDone(storage = createBrowserStorageAdapter()) {
  storage.setItem(ONBOARDING_DONE_KEY, '1');
}

export function clearOnboardingDone(storage = createBrowserStorageAdapter()) {
  storage.removeItem(ONBOARDING_DONE_KEY);
}

export function loadData(
  storage = createBrowserStorageAdapter(),
  clock = defaultClock,
  { persistOnEmpty = true } = {}
) {
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) {
      const initial = createDefaultData(clock);
      if (persistOnEmpty) {
        saveData(initial, storage, clock);
      }
      return initial;
    }
    return sanitizeLoadedData(JSON.parse(text), clock);
  } catch {
    return createDefaultData(clock);
  }
}

/**
 * Persiste lo stato su storage senza sovrascrivere `lastActiveDate`,
 * così il rollover di mezzanotte resta sotto il controllo esclusivo dello store.
 */
export function saveData(
  data,
  storage = createBrowserStorageAdapter(),
  clock = defaultClock,
  { preserveTimestamp = false } = {}
) {
  if (!preserveTimestamp || !Number.isFinite(Number(data.lastSavedAt))) {
    data.lastSavedAt = clock.now();
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function resetStorage(storage = createBrowserStorageAdapter(), clock = defaultClock) {
  storage.removeItem(URINE_SNOOZE_KEY);
  storage.removeItem(LAST_REMINDER_KEY);
  const fresh = createDefaultData(clock);
  saveData(fresh, storage, clock);
  return fresh;
}

export function clearSessionAndCacheStorage() {
  try {
    if (typeof globalThis.sessionStorage !== 'undefined' && globalThis.sessionStorage) {
      globalThis.sessionStorage.clear();
    }
  } catch {
    // Ignore sessionStorage errors
  }

  try {
    if (typeof globalThis.caches !== 'undefined' && typeof globalThis.caches.keys === 'function') {
      return globalThis.caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => globalThis.caches.delete(key))))
        .catch(() => {});
    }
  } catch {
    // Ignore Cache API errors
  }
  return Promise.resolve();
}

export function wipeAllLocalData(storage = createBrowserStorageAdapter(), clock = defaultClock) {
  for (const key of ALL_STORAGE_KEYS) {
    storage.removeItem(key);
  }
  storage.removeItem('hydropop_push_active');
  if (typeof storage.keys === 'function') {
    for (const key of storage.keys()) {
      if (key.startsWith('sb-') || (key.startsWith('hydropop_') && key !== 'hydropop_lang')) {
        storage.removeItem(key);
      }
    }
  }
  clearSessionAndCacheStorage();
  return createDefaultData(clock);
}

export function exportBackupJson(data, clock = defaultClock) {
  const payload = {
    app: 'HydroPop',
    version: 3,
    exportedAt: clock.date().toISOString(),
    data
  };
  return JSON.stringify(payload, null, 2);
}

function getUtf8ByteLength(text) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length * 2;
}

function assertSafeJsonStructure(node, depth = 0) {
  if (depth > 32) {
    throw new Error(t('err.backupBadFormat'));
  }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      assertSafeJsonStructure(node[i], depth + 1);
    }
    return;
  }
  for (const key of Object.getOwnPropertyNames(node)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new Error(t('err.backupBadFormat'));
    }
    assertSafeJsonStructure(node[key], depth + 1);
  }
}

export function parseBackupJson(jsonText, clock = defaultClock) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error(t('err.backupEmpty'));
  }

  if (getUtf8ByteLength(jsonText) > MAX_BACKUP_BYTES) {
    throw new Error(t('toast.backupTooLarge'));
  }

  let hasDangerousKey = false;
  let parsed;
  try {
    parsed = JSON.parse(jsonText, (key, value) => {
      if (DANGEROUS_KEYS.has(key)) {
        hasDangerousKey = true;
      }
      return value;
    });
  } catch {
    throw new Error(t('err.backupInvalidJson'));
  }

  if (hasDangerousKey || !isPlainObject(parsed)) {
    throw new Error(t('err.backupBadFormat'));
  }

  assertSafeJsonStructure(parsed);

  if (parsed.app !== undefined && parsed.app !== 'HydroPop') {
    throw new Error(t('err.backupWrongApp'));
  }

  const candidate = isPlainObject(parsed.data) ? parsed.data : parsed;
  if (
    !isPlainObject(candidate) ||
    !isPlainObject(candidate.logs) ||
    !Number.isFinite(Number(candidate.dailyGoal))
  ) {
    throw new Error(t('err.backupIncomplete'));
  }

  return sanitizeLoadedData(candidate, clock);
}
