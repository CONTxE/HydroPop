/**
 * Modulo dedicato alla persistenza su localStorage (pronto per futura integrazione Supabase).
 * Struttura dati salvata:
 * {
 *   dailyGoal: number,
 *   logs: { [YYYY-MM-DD]: { totalMl: number, sips: Array<SipEntry> } },
 *   unlockedLevel: number (0..5),
 *   selectedMascot: number (0..5),
 *   profile: { name: string, weightKg: number, activity: string },
 *   settings: { unit, selectedDrink, smartReminders, wakeTime, sleepTime, intervalMinutes, soundEnabled },
 *   lastActiveDate: string (YYYY-MM-DD),
 *   lastSavedAt: number
 * }
 */

const STORAGE_KEY = 'hydropop_data_v3';
const VALID_UNITS = new Set(['ml', 'oz']);
const VALID_DRINKS = new Set(['water', 'tea', 'coca_zero', 'coffee']);
const VALID_ACTIVITIES = new Set(['light', 'moderate', 'active']);
const VALID_INTERVALS = new Set([60, 90, 120]);
const VALID_THEMES = new Set(['system', 'light', 'dark']);
const VALID_URINE_CHECKS = new Set([
  'transparent',
  'pale_straw',
  'light_yellow',
  'dark_yellow',
  'amber',
  'brown'
]);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isValidDateKey(key) {
  if (!DATE_KEY_RE.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function sanitizeSip(rawSip, idx) {
  if (!isPlainObject(rawSip)) return null;
  const amountMl = Math.round(Number(rawSip.amountMl));
  const rawEffective = rawSip.effectiveMl !== undefined ? Math.round(Number(rawSip.effectiveMl)) : amountMl;
  if (!Number.isFinite(amountMl) || amountMl <= 0 || amountMl > 10000) return null;
  const effectiveMl =
    Number.isFinite(rawEffective) && rawEffective > 0 && rawEffective <= 10000 ? rawEffective : amountMl;
  const normalizedDrink = rawSip.drinkId === 'infusion' ? 'tea' : rawSip.drinkId;
  const drinkId = VALID_DRINKS.has(normalizedDrink) ? normalizedDrink : 'water';
  const label =
    typeof rawSip.label === 'string' && rawSip.label.trim()
      ? rawSip.label.trim().slice(0, 40)
      : 'Acqua';
  const timestamp = Number.isFinite(Number(rawSip.timestamp)) && Number(rawSip.timestamp) > 0
    ? Number(rawSip.timestamp)
    : Date.now();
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

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultData() {
  return {
    dailyGoal: 2500,
    logs: {},
    unlockedLevel: 0,
    selectedMascot: 0,
    profile: {
      name: 'Marco',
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
    lastActiveDate: dateKey(),
    lastSavedAt: Date.now(),
    customPresets: []
  };
}

function sanitizeUrineCheckItem(rawCheck) {
  if (!isPlainObject(rawCheck)) return null;
  const level = rawCheck.level || rawCheck.id;
  if (!VALID_URINE_CHECKS.has(level)) return null;
  const label = typeof rawCheck.label === 'string' && rawCheck.label.trim()
    ? rawCheck.label.trim().slice(0, 40)
    : level;
  const timestamp =
    Number.isFinite(Number(rawCheck.timestamp)) && Number(rawCheck.timestamp) > 0
      ? Number(rawCheck.timestamp)
      : Date.now();
  const hasSupplements = Boolean(rawCheck.hasSupplements);
  return { level, label, timestamp, hasSupplements };
}

function sanitizeUrineChecksList(dayVal) {
  const list = [];
  if (Array.isArray(dayVal.urineChecks)) {
    for (let i = 0; i < dayVal.urineChecks.length && list.length < 50; i++) {
      const clean = sanitizeUrineCheckItem(dayVal.urineChecks[i]);
      if (clean) list.push(clean);
    }
  } else if (dayVal.urineCheck) {
    const legacy = sanitizeUrineCheckItem(dayVal.urineCheck);
    if (legacy) list.push(legacy);
  }
  return list;
}

function sanitizeLoadedData(raw) {
  const defaults = createDefaultData();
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
        const cleanSip = sanitizeSip(rawSips[i], i);
        if (cleanSip) sips.push(cleanSip);
      }
      const totalMl = sips.reduce((sum, s) => sum + (s.effectiveMl ?? s.amountMl), 0);
      const urineChecks = sanitizeUrineChecksList(dayVal);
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
  const rawSelectedDrink = rawSettings.selectedDrink === 'infusion' ? 'tea' : rawSettings.selectedDrink;
  const settings = {
    unit: VALID_UNITS.has(rawSettings.unit) ? rawSettings.unit : defaults.settings.unit,
    selectedDrink: VALID_DRINKS.has(rawSelectedDrink)
      ? rawSelectedDrink
      : defaults.settings.selectedDrink,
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
      : dateKey();

  const lastSavedAt =
    Number.isFinite(Number(raw.lastSavedAt)) && Number(raw.lastSavedAt) > 0
      ? Number(raw.lastSavedAt)
      : Date.now();

  const customPresets = [];
  if (Array.isArray(raw.customPresets)) {
    for (let i = 0; i < raw.customPresets.length && customPresets.length < 12; i++) {
      const p = raw.customPresets[i];
      if (!isPlainObject(p)) continue;
      const label = typeof p.label === 'string' ? p.label.trim().slice(0, 40) : '';
      const ml = Math.round(Number(p.ml));
      if (!label || !Number.isFinite(ml) || ml < 10 || ml > 5000) continue;
      const dId = p.drinkId === 'infusion' ? 'tea' : p.drinkId;
      customPresets.push({
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 40) : `cp-${i}`,
        label,
        ml,
        drinkId: VALID_DRINKS.has(dId) ? dId : 'water'
      });
    }
  }

  return {
    dailyGoal,
    logs,
    unlockedLevel,
    selectedMascot,
    profile: { name: cleanName, weightKg, activity },
    settings,
    lastActiveDate,
    lastSavedAt,
    customPresets
  };
}

export function loadData() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) {
      const initial = createDefaultData();
      saveData(initial);
      return initial;
    }
    return sanitizeLoadedData(JSON.parse(text));
  } catch {
    return createDefaultData();
  }
}

export function saveData(data) {
  data.lastSavedAt = Date.now();
  data.lastActiveDate = dateKey();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetData() {
  const fresh = createDefaultData();
  saveData(fresh);
  return fresh;
}

export function exportBackupJson(data) {
  const payload = {
    app: 'HydroPop',
    version: 3,
    exportedAt: new Date().toISOString(),
    data
  };
  return JSON.stringify(payload, null, 2);
}

export function importBackupJson(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('Il file selezionato è vuoto. Scegli un backup JSON esportato da HydroPop.');
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('File JSON non valido o danneggiato. Controlla di aver scelto un backup HydroPop.');
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Formato backup non riconosciuto: atteso un oggetto JSON HydroPop.');
  }

  if (parsed.app && parsed.app !== 'HydroPop') {
    throw new Error('Questo file JSON non appartiene a HydroPop.');
  }

  const candidate = isPlainObject(parsed.data) ? parsed.data : parsed;
  if (!isPlainObject(candidate) || !isPlainObject(candidate.logs) || !Number.isFinite(Number(candidate.dailyGoal))) {
    throw new Error('Backup incompleto: mancano lo storico o l’obiettivo giornaliero.');
  }

  const clean = sanitizeLoadedData(candidate);
  saveData(clean);
  return clean;
}
