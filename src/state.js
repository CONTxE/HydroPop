import {
  dateKey,
  exportBackupJson,
  importBackupJson,
  loadData,
  resetData,
  saveData
} from './storage.js';

export { dateKey, exportBackupJson, importBackupJson, loadData, resetData, saveData };

export const DRINK_TYPES = [
  { id: 'water', label: 'Acqua', detail: 'Acqua naturale', factor: 1.0, icon: 'water_drop', tone: 'primary' },
  { id: 'coca_zero', label: 'Coca Zero', detail: 'Bibita senza zuccheri', factor: 0.85, icon: 'local_drink', tone: 'neutral' },
  { id: 'tea', label: 'Tè e Tisane', detail: 'Tè o infuso', factor: 0.95, icon: 'emoji_food_beverage', tone: 'secondary' },
  { id: 'coffee', label: 'Caffè / Cappuccino', detail: 'Espresso o cappuccino', factor: 0.8, icon: 'local_cafe', tone: 'neutral' }
];

export const URINE_CHECK_LEVELS = [
  {
    id: 'transparent',
    name: 'Quasi trasparente',
    status: 'Troppo diluita',
    color: '#F2F9FC',
    description: 'Hai bevuto più del necessario. Rallenta un po\' per non diluire i sali minerali.',
    actionMl: 0,
    actionLabel: 'Salva check',
    facePercent: 100
  },
  {
    id: 'pale_straw',
    name: 'Giallo paglierino',
    status: 'Ideale',
    color: '#FCF6BD',
    description: 'Perfetto! Sei esattamente al livello ottimale di idratazione.',
    actionMl: 0,
    actionLabel: 'Salva check',
    facePercent: 100
  },
  {
    id: 'light_yellow',
    name: 'Giallo chiaro',
    status: 'Buona',
    color: '#FAE48B',
    description: 'Tutto nella norma, mantieni questo ritmo durante la giornata.',
    actionMl: 0,
    actionLabel: 'Salva check',
    facePercent: 80
  },
  {
    id: 'dark_yellow',
    name: 'Giallo carico',
    status: 'Bevi ora',
    color: '#F4C444',
    description: 'Il corpo sta risparmiando acqua: bevi un bicchiere adesso.',
    actionMl: 250,
    actionLabel: '+250 ml subito',
    facePercent: 35
  },
  {
    id: 'amber',
    name: 'Ambra / Miele',
    status: 'Disidratato',
    color: '#E29432',
    description: 'Sei nettamente indietro con i liquidi: reintegra subito.',
    actionMl: 500,
    actionLabel: '+500 ml subito',
    facePercent: 25
  },
  {
    id: 'brown',
    name: 'Scuro / Brunastro',
    status: 'Allarme disidratazione',
    color: '#B06526',
    description: 'Disidratazione forte. Bevi acqua gradualmente e consulta un medico se il colore persiste.',
    actionMl: 500,
    actionLabel: '+500 ml subito',
    facePercent: 0
  }
];

export const EVOLUTION_LEVELS = [
  {
    level: 0,
    key: 'drop',
    name: 'Goccia',
    shortName: 'Goccia',
    daysRequired: 0,
    hint: 'Sbloccato di default'
  },
  {
    level: 1,
    key: 'dispenser',
    name: 'Boccione da ufficio',
    shortName: 'Boccione',
    daysRequired: 2,
    hint: '2 giorni al 100%'
  },
  {
    level: 2,
    key: 'fishbowl',
    name: 'Boccia del pesce rosso',
    shortName: 'Boccia del Pesce',
    daysRequired: 7,
    hint: '7 giorni al 100%'
  },
  {
    level: 3,
    key: 'pool',
    name: 'Piscina gonfiabile',
    shortName: 'Piscina',
    daysRequired: 15,
    hint: '15 giorni al 100%'
  },
  {
    level: 4,
    key: 'aqueduct',
    name: 'Acquedotto',
    shortName: 'Acquedotto',
    daysRequired: 30,
    hint: '30 giorni al 100%'
  },
  {
    level: 5,
    key: 'earth',
    name: 'Pianeta Terra',
    shortName: 'Pianeta Terra',
    daysRequired: 60,
    hint: '60 giorni al 100%'
  }
];

export function getDrinkMeta(drinkId) {
  const normalized = drinkId === 'infusion' ? 'tea' : drinkId;
  return DRINK_TYPES.find((d) => d.id === normalized) || DRINK_TYPES[0];
}

export function saveCustomPreset(state, { label, ml, drinkId }) {
  const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 40) : '';
  const cleanMl = Math.round(Number(ml));
  if (!cleanLabel || !Number.isFinite(cleanMl) || cleanMl < 10 || cleanMl > 5000) return null;

  if (!Array.isArray(state.customPresets)) {
    state.customPresets = [];
  }
  const existingIdx = state.customPresets.findIndex(
    (p) => p.label.toLowerCase() === cleanLabel.toLowerCase()
  );
  const entry = {
    id: existingIdx >= 0 ? state.customPresets[existingIdx].id : `cp-${Date.now().toString(36)}`,
    label: cleanLabel,
    ml: cleanMl,
    drinkId: getDrinkMeta(drinkId).id
  };
  if (existingIdx >= 0) {
    state.customPresets.splice(existingIdx, 1);
  }
  state.customPresets.unshift(entry);
  state.customPresets = state.customPresets.slice(0, 12);
  saveData(state);
  return entry;
}

export function removeCustomPreset(state, presetId) {
  if (!Array.isArray(state.customPresets)) return;
  state.customPresets = state.customPresets.filter((p) => p.id !== presetId);
  saveData(state);
}

export function getUrineCheckMeta(checkId) {
  return URINE_CHECK_LEVELS.find((c) => c.id === checkId) || URINE_CHECK_LEVELS[2];
}

const URINE_SNOOZE_KEY = 'hydropop_urine_snooze_until';
const DEHYDRATION_LEVELS = new Set(['dark_yellow', 'amber', 'brown']);

function ensureDayEntry(state, key = dateKey()) {
  if (!state.logs[key]) {
    state.logs[key] = {
      totalMl: 0,
      sips: [],
      goalMl: Math.max(500, state.dailyGoal)
    };
  } else if (!Number.isFinite(state.logs[key].goalMl) || state.logs[key].goalMl < 500) {
    state.logs[key].goalMl = Math.max(500, state.dailyGoal);
  }
  return state.logs[key];
}

function parseTimeMinutes(hhmm, fallbackMin) {
  if (typeof hhmm !== 'string') return fallbackMin;
  const parts = hhmm.split(':');
  if (parts.length !== 2) return fallbackMin;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMin;
  }
  return h * 60 + m;
}

export function getEffectiveDailyGoal(state, key = dateKey()) {
  const entry = state.logs?.[key];
  let base;
  if (entry && Number.isFinite(entry.goalOverrideMl) && entry.goalOverrideMl >= 500) {
    base = entry.goalOverrideMl;
  } else if (entry && Number.isFinite(entry.goalMl) && entry.goalMl >= 500) {
    base = entry.goalMl;
  } else {
    base = Math.max(500, state.dailyGoal);
  }
  const bonus = entry && Number.isFinite(entry.intensityBonusMl) && entry.intensityBonusMl > 0
    ? entry.intensityBonusMl
    : 0;
  return base + bonus;
}

export function hasTodayIntensityBonus(state, key = dateKey()) {
  const entry = state.logs?.[key];
  return Boolean(entry && Number.isFinite(entry.intensityBonusMl) && entry.intensityBonusMl > 0);
}

export function toggleTodayIntensityBonus(state, bonusMl = 500) {
  syncDayRollover(state);
  const key = dateKey();
  const entry = ensureDayEntry(state, key);
  if (entry.intensityBonusMl > 0) {
    delete entry.intensityBonusMl;
  } else {
    entry.intensityBonusMl = bonusMl;
  }
  saveData(state);
  return hasTodayIntensityBonus(state, key);
}

export function updateBaseDailyGoal(state, nextMl) {
  const clamped = Math.min(5000, Math.max(500, Math.round(nextMl)));
  state.dailyGoal = clamped;
  const today = dateKey();
  if (state.logs?.[today]) {
    state.logs[today].goalMl = clamped;
  }
  saveData(state);
  return clamped;
}

export function getHydrationPace(state, nowDate = new Date()) {
  const key = dateKey(nowDate);
  const goalMl = getEffectiveDailyGoal(state, key);
  const totalMl = getDayTotalMl(state, key);
  if (totalMl >= goalMl) {
    return { inWindow: false, reached: true, expectedMl: goalMl, totalMl, diffMl: totalMl - goalMl, behindMl: 0, status: 'reached' };
  }

  const wakeMin = parseTimeMinutes(state.settings?.wakeTime, 7 * 60 + 30);
  const sleepMin = parseTimeMinutes(state.settings?.sleepTime, 23 * 60);
  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  let elapsedMin;
  let spanMin;
  if (sleepMin > wakeMin) {
    if (nowMin < wakeMin || nowMin >= sleepMin) {
      return { inWindow: false, reached: false, expectedMl: 0, totalMl, diffMl: 0, behindMl: 0, status: 'outside' };
    }
    elapsedMin = nowMin - wakeMin;
    spanMin = sleepMin - wakeMin;
  } else {
    // Overnight window
    spanMin = 24 * 60 - wakeMin + sleepMin;
    if (nowMin >= wakeMin) {
      elapsedMin = nowMin - wakeMin;
    } else if (nowMin < sleepMin) {
      elapsedMin = 24 * 60 - wakeMin + nowMin;
    } else {
      return { inWindow: false, reached: false, expectedMl: 0, totalMl, diffMl: 0, behindMl: 0, status: 'outside' };
    }
  }

  if (spanMin < 60 || elapsedMin < 30) {
    return { inWindow: false, reached: false, expectedMl: 0, totalMl, diffMl: 0, behindMl: 0, status: 'outside' };
  }

  const fraction = Math.min(1, Math.max(0, elapsedMin / spanMin));
  const expectedMl = Math.round((goalMl * fraction) / 50) * 50;
  const diffMl = totalMl - expectedMl;
  const behindMl = Math.max(0, expectedMl - totalMl);

  return {
    inWindow: true,
    reached: false,
    expectedMl,
    totalMl,
    diffMl,
    behindMl,
    status: behindMl >= 150 ? 'behind' : 'on-track'
  };
}

export function getDayUrineChecks(state, key = dateKey()) {
  const entry = state.logs?.[key];
  if (!entry) return [];
  if (Array.isArray(entry.urineChecks)) return entry.urineChecks;
  if (entry.urineCheck) {
    return [{
      level: entry.urineCheck.id || entry.urineCheck.level,
      label: entry.urineCheck.label,
      timestamp: entry.urineCheck.timestamp,
      hasSupplements: Boolean(entry.urineCheck.hasSupplements)
    }];
  }
  return [];
}

export function getDayUrineCheck(state, key = dateKey()) {
  const checks = getDayUrineChecks(state, key);
  if (checks.length === 0) return null;
  const last = checks[checks.length - 1];
  const meta = getUrineCheckMeta(last.level);
  return {
    ...meta,
    level: meta.id,
    label: last.label || meta.name,
    timestamp: last.timestamp,
    hasSupplements: Boolean(last.hasSupplements)
  };
}

export function getTodayHasSupplements(state, key = dateKey()) {
  return getDayUrineChecks(state, key).some((c) => Boolean(c.hasSupplements));
}

export function saveUrineCheck(state, checkId, hasSupplements = false) {
  syncDayRollover(state);
  const key = dateKey();
  const meta = getUrineCheckMeta(checkId);
  const entry = ensureDayEntry(state, key);
  const checks = getDayUrineChecks(state, key).slice();
  checks.push({
    level: meta.id,
    label: meta.name,
    timestamp: Date.now(),
    hasSupplements: Boolean(hasSupplements)
  });
  entry.urineChecks = checks;
  delete entry.urineCheck;
  saveData(state);
  return getDayUrineCheck(state, key);
}

export function snoozeUrinePrompt(hours = 2) {
  try {
    localStorage.setItem(URINE_SNOOZE_KEY, String(Date.now() + hours * 3600 * 1000));
  } catch {
    // Ignore storage errors
  }
}

export function shouldShowUrinePrompt(state, nowDate = new Date()) {
  const minsOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();
  const wakeMin = parseTimeMinutes(state.settings?.wakeTime, 7 * 60 + 30);
  const sleepMin = parseTimeMinutes(state.settings?.sleepTime, 23 * 60);

  let elapsedSinceWake = -1;
  if (sleepMin > wakeMin) {
    if (minsOfDay < wakeMin || minsOfDay >= sleepMin) return false;
    elapsedSinceWake = minsOfDay - wakeMin;
  } else {
    if (minsOfDay >= wakeMin) {
      elapsedSinceWake = minsOfDay - wakeMin;
    } else if (minsOfDay < sleepMin) {
      elapsedSinceWake = 24 * 60 - wakeMin + minsOfDay;
    } else {
      return false;
    }
  }

  try {
    const snoozeUntil = Number(localStorage.getItem(URINE_SNOOZE_KEY) || 0);
    if (Date.now() < snoozeUntil) return false;
  } catch {
    // Ignore
  }

  const checks = getDayUrineChecks(state);
  if (checks.length === 0) {
    // Start prompting 60 min after user's configured wakeTime
    return elapsedSinceWake >= 60;
  }

  const lastTs = checks[checks.length - 1].timestamp || 0;
  return Date.now() - lastTs >= 3.5 * 3600 * 1000;
}

export function getAdaptiveGoalSuggestion(state, nowDate = new Date()) {
  const key = dateKey(nowDate);
  const entry = state.logs?.[key];
  if (entry?.adaptiveDismissed) return null;

  const effectiveGoal = getEffectiveDailyGoal(state, key);
  const totalMl = getDayTotalMl(state, key);
  const checks = getDayUrineChecks(state, key).filter((c) => !c.hasSupplements);
  const dehydrationChecks = checks.filter((c) => DEHYDRATION_LEVELS.has(c.level));

  if (dehydrationChecks.length > 0) {
    const has75Pct = totalMl >= effectiveGoal * 0.75;
    const hasAfter14 = dehydrationChecks.some((c) => new Date(c.timestamp).getHours() >= 14);
    if (has75Pct || hasAfter14 || dehydrationChecks.length >= 2) {
      return {
        type: 'increase',
        currentGoal: state.dailyGoal,
        effectiveGoal,
        totalMl,
        suggestedBaseGoal: Math.min(5000, state.dailyGoal + 300),
        suggestedTodayGoal: Math.min(6000, effectiveGoal + 300)
      };
    }
  }

  // Inverse logic: 3 consecutive days at 100% with only 'transparent' checks (and no dark checks)
  let consecutiveTransparentDays = 0;
  for (let i = 0; i < 3; i++) {
    const d = new Date(nowDate);
    d.setDate(nowDate.getDate() - i);
    const dk = dateKey(d);
    const dayGoal = getEffectiveDailyGoal(state, dk);
    const dayTotal = getDayTotalMl(state, dk);
    const dayChecks = getDayUrineChecks(state, dk).filter((c) => !c.hasSupplements);
    const onlyTransparent =
      dayChecks.length > 0 && dayChecks.every((c) => c.level === 'transparent');
    if (dayTotal >= dayGoal && onlyTransparent) {
      consecutiveTransparentDays++;
    } else {
      break;
    }
  }

  if (consecutiveTransparentDays >= 3 && state.dailyGoal > 1200) {
    return {
      type: 'decrease',
      currentGoal: state.dailyGoal,
      suggestedBaseGoal: Math.max(1000, state.dailyGoal - 250)
    };
  }

  return null;
}

export function applyAdaptiveGoalAction(state, action) {
  const key = dateKey();
  const entry = ensureDayEntry(state, key);
  if (action === 'increase_base') {
    state.dailyGoal = Math.min(5000, state.dailyGoal + 300);
    entry.goalMl = state.dailyGoal;
    delete entry.goalOverrideMl;
    entry.adaptiveDismissed = true;
  } else if (action === 'increase_today') {
    const currentBase = entry.goalOverrideMl || entry.goalMl || state.dailyGoal;
    entry.goalOverrideMl = Math.min(6000, currentBase + 300);
    entry.adaptiveDismissed = true;
  } else if (action === 'decrease_base') {
    state.dailyGoal = Math.max(1000, state.dailyGoal - 250);
    entry.goalMl = state.dailyGoal;
    delete entry.goalOverrideMl;
    entry.adaptiveDismissed = true;
  } else {
    entry.adaptiveDismissed = true;
  }
  saveData(state);
}

export function getLevelMeta(levelNum) {
  return EVOLUTION_LEVELS.find((l) => l.level === Number(levelNum)) || EVOLUTION_LEVELS[0];
}

export function formatVolume(ml, unit = 'ml', includeUnit = true) {
  if (unit === 'oz') {
    const oz = Math.round((ml / 29.5735) * 10) / 10;
    const text = oz.toLocaleString('it-IT', { maximumFractionDigits: 1 });
    return includeUnit ? `${text} fl oz` : text;
  }
  const text = Math.round(ml).toLocaleString('it-IT');
  return includeUnit ? `${text} ml` : text;
}

export function getDayEntry(state, key = dateKey()) {
  return state.logs[key] || { totalMl: 0, sips: [] };
}

export function getDayLogs(state, key = dateKey()) {
  return getDayEntry(state, key).sips || [];
}

export function getDayTotalMl(state, key = dateKey()) {
  const entry = getDayEntry(state, key);
  if (typeof entry.totalMl === 'number') return entry.totalMl;
  return (entry.sips || []).reduce((sum, item) => sum + (item.effectiveMl ?? item.amountMl), 0);
}

/**
 * Controlla se è scattata la mezzanotte rispetto all'ultimo giorno attivo.
 * Il giorno precedente rimane salvato in state.logs[ieri], mentre Oggi riparte da 0 ml.
 */
export function syncDayRollover(state) {
  const today = dateKey();
  if (state.lastActiveDate && state.lastActiveDate !== today) {
    if (!state.logs[state.lastActiveDate]) {
      state.logs[state.lastActiveDate] = { totalMl: 0, sips: [] };
    }
    state.lastActiveDate = today;
    saveData(state);
    return true;
  }
  return false;
}

/**
 * Calcola i completedDays (anche non consecutivi) in cui totalMl >= dailyGoal
 * e aggiorna unlockedLevel / selectedMascot se si raggiunge un nuovo traguardo.
 */
export function getProgressionStats(state) {
  let completedDays = 0;

  for (const key of Object.keys(state.logs || {})) {
    const total = getDayTotalMl(state, key);
    const dayGoal = getEffectiveDailyGoal(state, key);
    if (total >= dayGoal) {
      completedDays += 1;
    }
  }

  let computedLevel = 0;
  for (const lvl of EVOLUTION_LEVELS) {
    if (completedDays >= lvl.daysRequired) {
      computedLevel = lvl.level;
    }
  }

  const unlockedLevel = Math.max(state.unlockedLevel || 0, computedLevel);
  const currentUnlockedMeta = getLevelMeta(unlockedLevel);
  const nextLevel = EVOLUTION_LEVELS.find((l) => l.level === unlockedLevel + 1) || null;

  let progressToNextPct = 100;
  if (nextLevel) {
    const prevReq = currentUnlockedMeta.daysRequired;
    const span = Math.max(1, nextLevel.daysRequired - prevReq);
    progressToNextPct = Math.min(100, Math.max(0, Math.round(((completedDays - prevReq) / span) * 100)));
  }

  return {
    completedDays,
    unlockedLevel,
    currentUnlockedMeta,
    nextLevel,
    progressToNextPct
  };
}

export function syncLevelUnlocks(state) {
  const prevLevel = state.unlockedLevel || 0;
  const stats = getProgressionStats(state);
  if (stats.unlockedLevel > prevLevel) {
    state.unlockedLevel = stats.unlockedLevel;
    state.selectedMascot = stats.unlockedLevel;
    saveData(state);
    return {
      leveledUp: true,
      newLevel: getLevelMeta(stats.unlockedLevel),
      stats
    };
  }
  return {
    leveledUp: false,
    newLevel: null,
    stats
  };
}

export function addDrinkLog(state, { amountMl, label, drinkId }) {
  syncDayRollover(state);
  const key = dateKey();
  const drink = getDrinkMeta(drinkId || state.settings.selectedDrink);
  const effectiveMl = Math.round(amountMl * drink.factor);
  const now = Date.now();
  const timeStr = new Date(now).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  const sip = {
    id: `log-${now}-${Math.random().toString(36).slice(2, 6)}`,
    amountMl,
    effectiveMl,
    drinkId: drink.id,
    label: label || drink.label,
    time: timeStr,
    timestamp: now
  };

  const entry = ensureDayEntry(state, key);
  entry.sips.push(sip);
  entry.totalMl = entry.sips.reduce(
    (sum, s) => sum + (s.effectiveMl ?? s.amountMl),
    0
  );

  saveData(state);
  return sip;
}

export function undoLastLog(state) {
  const key = dateKey();
  const day = state.logs[key];
  if (!day || !day.sips || day.sips.length === 0) return null;
  const removed = day.sips.pop();
  day.totalMl = day.sips.reduce((sum, s) => sum + (s.effectiveMl ?? s.amountMl), 0);
  saveData(state);
  return removed;
}

export function removeLogById(state, id, key = dateKey()) {
  const day = state.logs[key];
  if (!day || !day.sips) return null;
  const idx = day.sips.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  const [removed] = day.sips.splice(idx, 1);
  day.totalMl = day.sips.reduce((sum, s) => sum + (s.effectiveMl ?? s.amountMl), 0);
  saveData(state);
  return removed;
}

export function getDaysWindow(state, weekOffset = 0) {
  const safeOffset = Math.max(0, Math.floor(Number(weekOffset) || 0));
  const weekdays = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  const today = new Date();
  const todayKey = dateKey(today);
  const endDate = new Date(today);
  endDate.setDate(today.getDate() - safeOffset * 7);
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(endDate);
    d.setDate(endDate.getDate() - i);
    const key = dateKey(d);
    const totalMl = getDayTotalMl(state, key);
    const goalMl = getEffectiveDailyGoal(state, key);
    const urineCheck = getDayUrineCheck(state, key);
    days.push({
      key,
      dayShort: weekdays[d.getDay()],
      dateLabel: d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }),
      totalMl,
      goalMl,
      reached: totalMl >= goalMl,
      isToday: key === todayKey,
      urineCheck
    });
  }

  const rangeLabel =
    safeOffset === 0
      ? 'Ultimi 7 giorni'
      : `${days[0].dateLabel} – ${days[days.length - 1].dateLabel}`;

  return { days, rangeLabel, weekOffset: safeOffset, isCurrentWeek: safeOffset === 0 };
}

export function getLast7Days(state) {
  return getDaysWindow(state, 0).days;
}

export function calculateStreak(state) {
  let streak = 0;
  const today = new Date();
  const todayKey = dateKey(today);

  const todayReached = getDayTotalMl(state, todayKey) >= getEffectiveDailyGoal(state, todayKey);
  const startOffset = todayReached ? 0 : 1;

  for (let i = startOffset; i < 90; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dk = dateKey(d);
    const total = getDayTotalMl(state, dk);
    if (total >= getEffectiveDailyGoal(state, dk)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function calculateSmartGoal(weightKg, activity) {
  const base = weightKg * 32;
  const bonus = activity === 'active' ? 450 : activity === 'moderate' ? 200 : 0;
  const rounded = Math.round((base + bonus) / 50) * 50;
  return Math.min(3600, Math.max(1200, rounded));
}

export function formatRelativeTime(timestamp) {
  if (!timestamp) return 'Nessuno';
  const diffMin = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return 'Ora';
  if (diffMin < 60) return `${diffMin} min fa`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m > 0 ? `${h}h ${m}m fa` : `${h}h fa`;
}
