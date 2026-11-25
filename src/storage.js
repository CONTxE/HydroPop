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
      soundEnabled: true
    },
    lastActiveDate: dateKey(),
    lastSavedAt: Date.now()
  };
}

function sanitizeLoadedData(raw) {
  const defaults = createDefaultData();
  if (!raw || typeof raw !== 'object') return defaults;

  const dailyGoal = Number.isFinite(Number(raw.dailyGoal))
    ? Math.min(5000, Math.max(500, Number(raw.dailyGoal)))
    : defaults.dailyGoal;

  const unlockedLevel = Number.isInteger(raw.unlockedLevel)
    ? Math.min(5, Math.max(0, raw.unlockedLevel))
    : 0;

  const selectedMascot = Number.isInteger(raw.selectedMascot)
    ? Math.min(unlockedLevel, Math.max(0, raw.selectedMascot))
    : 0;

  const logs = {};
  if (raw.logs && typeof raw.logs === 'object') {
    for (const [k, dayVal] of Object.entries(raw.logs)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !dayVal || typeof dayVal !== 'object') continue;
      const sips = Array.isArray(dayVal.sips) ? dayVal.sips : [];
      const totalMl = sips.reduce((sum, s) => sum + (Number(s.effectiveMl ?? s.amountMl) || 0), 0);
      logs[k] = { totalMl, sips };
    }
  }

  return {
    dailyGoal,
    logs,
    unlockedLevel,
    selectedMascot,
    profile: { ...defaults.profile, ...(raw.profile || {}) },
    settings: { ...defaults.settings, ...(raw.settings || {}) },
    lastActiveDate: typeof raw.lastActiveDate === 'string' ? raw.lastActiveDate : dateKey(),
    lastSavedAt: Number(raw.lastSavedAt) || Date.now()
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
  const parsed = JSON.parse(jsonText);
  const candidate = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!candidate || typeof candidate !== 'object' || !('logs' in candidate) || !('dailyGoal' in candidate)) {
    throw new Error('Formato backup JSON non valido.');
  }
  const clean = sanitizeLoadedData(candidate);
  saveData(clean);
  return clean;
}
