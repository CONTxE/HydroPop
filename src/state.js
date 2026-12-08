import { getDrinkMeta } from './drinks.js';
import { getLocale, t } from './i18n.js';
import { dateKey } from './utils/format.js';
import {
  DEFAULT_PROFILE_NAME,
  LAST_REMINDER_KEY,
  TIME_RE,
  URINE_SNOOZE_KEY,
  VALID_ACTIVITIES,
  VALID_INTERVALS,
  VALID_THEMES,
  VALID_UNITS,
  createBrowserStorageAdapter,
  createSystemClock,
  exportBackupJson as serializeBackupJson,
  loadData,
  markOnboardingDone,
  parseBackupJson,
  resetStorage,
  sanitizeLoadedData,
  sanitizeTombstones,
  saveData,
  sumEffectiveMl,
  wipeAllLocalData
} from './storage.js';

export const GOAL_LIMITS = Object.freeze({
  MIN_BASE: 500,
  MAX_BASE: 5000,
  MIN_ADAPTIVE_BASE: 1000,
  MAX_EFFECTIVE: 6000,
  MIN_SMART: 1200,
  MAX_SMART: 3600
});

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

const DEHYDRATION_LEVELS = new Set(['dark_yellow', 'amber', 'brown']);

export function getUrineCheckMeta(checkId) {
  return URINE_CHECK_LEVELS.find((c) => c.id === checkId) || URINE_CHECK_LEVELS[2];
}

export function getLocalizedUrineCheck(checkOrId) {
  const base = typeof checkOrId === 'string' ? getUrineCheckMeta(checkOrId) : checkOrId || URINE_CHECK_LEVELS[2];
  return {
    ...base,
    name: t(`urine.${base.id}.name`),
    status: t(`urine.${base.id}.status`),
    description: t(`urine.${base.id}.desc`),
    actionLabel: t(`urine.${base.id}.action`)
  };
}

export function getLevelMeta(levelNum) {
  return EVOLUTION_LEVELS.find((l) => l.level === Number(levelNum)) || EVOLUTION_LEVELS[0];
}

export function getLocalizedLevelMeta(levelOrMeta) {
  const base =
    typeof levelOrMeta === 'object' && levelOrMeta !== null
      ? levelOrMeta
      : getLevelMeta(levelOrMeta);
  return {
    ...base,
    name: t(`mascot.${base.key}.name`),
    shortName: t(`mascot.${base.key}.short`),
    hint: t(`mascot.${base.key}.hint`)
  };
}

export function calculateSmartGoal(weightKg, activity) {
  const numWeight = Number(weightKg);
  const safeWeight = Number.isFinite(numWeight) ? Math.min(160, Math.max(35, numWeight)) : 68;
  const base = safeWeight * 32;
  const bonus = activity === 'active' ? 450 : activity === 'moderate' ? 200 : 0;
  const rounded = Math.round((base + bonus) / 50) * 50;
  return Math.min(GOAL_LIMITS.MAX_SMART, Math.max(GOAL_LIMITS.MIN_SMART, rounded));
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

/**
 * Unica fonte di verità per la finestra di veglia (gestisce sia orari diurni sia overnight).
 */
function getAwakeWindowProgress(settings, nowDate) {
  const wakeMin = parseTimeMinutes(settings?.wakeTime, 7 * 60 + 30);
  const sleepMin = parseTimeMinutes(settings?.sleepTime, 23 * 60);
  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  if (sleepMin > wakeMin) {
    if (nowMin < wakeMin || nowMin >= sleepMin) {
      return { inWindow: false, elapsedMin: -1, spanMin: sleepMin - wakeMin };
    }
    return { inWindow: true, elapsedMin: nowMin - wakeMin, spanMin: sleepMin - wakeMin };
  }

  const spanMin = 24 * 60 - wakeMin + sleepMin;
  if (nowMin >= wakeMin) {
    return { inWindow: true, elapsedMin: nowMin - wakeMin, spanMin };
  }
  if (nowMin < sleepMin) {
    return { inWindow: true, elapsedMin: 24 * 60 - wakeMin + nowMin, spanMin };
  }
  return { inWindow: false, elapsedMin: -1, spanMin };
}

/**
 * Modulo profondo di dominio HydroPop.
 * Incapsula stato, rollover di mezzanotte, persistenza (tutte e 3 le chiavi) e orologio dietro adapter.
 */
export function createHydrationStore({
  storage = createBrowserStorageAdapter(),
  clock = createSystemClock(),
  onMutate = null,
  persistDefaultsOnInit = true
} = {}) {
  let state = loadData(storage, clock, { persistOnEmpty: persistDefaultsOnInit });
  const mutationListeners = new Set();
  if (typeof onMutate === 'function') mutationListeners.add(onMutate);

  const todayKey = () => dateKey(clock.date());

  function notifyMutation(reason = 'mutation') {
    for (const listener of mutationListeners) {
      try {
        listener({ reason, state });
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  function persist({ silent = false, preserveTimestamp = false, reason = 'mutation' } = {}) {
    saveData(state, storage, clock, { preserveTimestamp });
    if (!silent) {
      notifyMutation(reason);
    }
  }

  function touchSection(sectionKey) {
    if (!state.sectionTimestamps || typeof state.sectionTimestamps !== 'object') {
      state.sectionTimestamps = {};
    }
    state.sectionTimestamps[sectionKey] = clock.now();
  }

  function recordDeletedSip(sipId) {
    if (!sipId) return;
    if (!state.deletedSipIds || typeof state.deletedSipIds !== 'object') {
      state.deletedSipIds = {};
    }
    state.deletedSipIds[sipId] = clock.now();
    state.deletedSipIds = sanitizeTombstones(state.deletedSipIds, clock);
  }

  function ensureDayEntry(key = todayKey()) {
    if (!state.logs[key]) {
      state.logs[key] = {
        totalMl: 0,
        sips: [],
        goalMl: Math.max(GOAL_LIMITS.MIN_BASE, state.dailyGoal)
      };
    } else if (!Number.isFinite(state.logs[key].goalMl) || state.logs[key].goalMl < GOAL_LIMITS.MIN_BASE) {
      state.logs[key].goalMl = Math.max(GOAL_LIMITS.MIN_BASE, state.dailyGoal);
    }
    return state.logs[key];
  }

  function applyRolloverIfNeeded() {
    const today = todayKey();
    if (state.lastActiveDate && state.lastActiveDate !== today) {
      if (!state.logs[state.lastActiveDate]) {
        state.logs[state.lastActiveDate] = {
          totalMl: 0,
          sips: [],
          goalMl: Math.max(GOAL_LIMITS.MIN_BASE, state.dailyGoal)
        };
      }
      state.lastActiveDate = today;
      return true;
    }
    if (!state.lastActiveDate) {
      state.lastActiveDate = today;
    }
    return false;
  }

  function getDayEntry(key = todayKey()) {
    return state.logs[key] || { totalMl: 0, sips: [] };
  }

  function getDayLogs(key = todayKey()) {
    return getDayEntry(key).sips || [];
  }

  function getDayTotalMl(key = todayKey()) {
    const entry = getDayEntry(key);
    if (typeof entry.totalMl === 'number') return entry.totalMl;
    return sumEffectiveMl(entry.sips);
  }

  function getEffectiveDailyGoal(key = todayKey()) {
    const entry = state.logs?.[key];
    let base;
    if (entry && Number.isFinite(entry.goalOverrideMl) && entry.goalOverrideMl >= GOAL_LIMITS.MIN_BASE) {
      base = entry.goalOverrideMl;
    } else if (entry && Number.isFinite(entry.goalMl) && entry.goalMl >= GOAL_LIMITS.MIN_BASE) {
      base = entry.goalMl;
    } else {
      base = Math.max(GOAL_LIMITS.MIN_BASE, state.dailyGoal);
    }
    const bonus =
      entry && Number.isFinite(entry.intensityBonusMl) && entry.intensityBonusMl > 0
        ? entry.intensityBonusMl
        : 0;
    return base + bonus;
  }

  function hasTodayIntensityBonus(key = todayKey()) {
    const entry = state.logs?.[key];
    return Boolean(entry && Number.isFinite(entry.intensityBonusMl) && entry.intensityBonusMl > 0);
  }

  function getDayUrineChecks(key = todayKey()) {
    const entry = state.logs?.[key];
    if (!entry) return [];
    if (Array.isArray(entry.urineChecks)) return entry.urineChecks;
    if (entry.urineCheck) {
      return [
        {
          level: entry.urineCheck.id || entry.urineCheck.level,
          label: entry.urineCheck.label,
          timestamp: entry.urineCheck.timestamp,
          hasSupplements: Boolean(entry.urineCheck.hasSupplements)
        }
      ];
    }
    return [];
  }

  function getDayUrineCheck(key = todayKey()) {
    const checks = getDayUrineChecks(key);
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

  function getTodayHasSupplements(key = todayKey()) {
    return getDayUrineChecks(key).some((c) => Boolean(c.hasSupplements));
  }

  function getHydrationPace(nowDate = clock.date()) {
    const key = dateKey(nowDate);
    const goalMl = getEffectiveDailyGoal(key);
    const totalMl = getDayTotalMl(key);
    if (totalMl >= goalMl) {
      return {
        inWindow: false,
        reached: true,
        expectedMl: goalMl,
        totalMl,
        diffMl: totalMl - goalMl,
        behindMl: 0,
        status: 'reached'
      };
    }

    const win = getAwakeWindowProgress(state.settings, nowDate);
    if (!win.inWindow || win.spanMin < 60 || win.elapsedMin < 30) {
      return {
        inWindow: false,
        reached: false,
        expectedMl: 0,
        totalMl,
        diffMl: 0,
        behindMl: 0,
        status: 'outside'
      };
    }

    const fraction = Math.min(1, Math.max(0, win.elapsedMin / win.spanMin));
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

  function shouldShowUrinePrompt(nowDate = clock.date()) {
    const win = getAwakeWindowProgress(state.settings, nowDate);
    if (!win.inWindow) return false;

    const nowMs = nowDate.getTime();
    const snoozeUntil = Number(storage.getItem(URINE_SNOOZE_KEY) || 0);
    if (nowMs < snoozeUntil) return false;

    const checks = getDayUrineChecks(dateKey(nowDate));
    if (checks.length === 0) {
      return win.elapsedMin >= 60;
    }

    const lastTs = checks[checks.length - 1].timestamp || 0;
    return nowMs - lastTs >= 3.5 * 3600 * 1000;
  }

  function getAdaptiveGoalSuggestion(nowDate = clock.date()) {
    const key = dateKey(nowDate);
    const entry = state.logs?.[key];
    if (entry?.adaptiveDismissed) return null;

    const effectiveGoal = getEffectiveDailyGoal(key);
    const totalMl = getDayTotalMl(key);
    const checks = getDayUrineChecks(key).filter((c) => !c.hasSupplements);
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
          suggestedBaseGoal: Math.min(GOAL_LIMITS.MAX_BASE, state.dailyGoal + 300),
          suggestedTodayGoal: Math.min(GOAL_LIMITS.MAX_EFFECTIVE, effectiveGoal + 300)
        };
      }
    }

    let consecutiveTransparentDays = 0;
    for (let i = 0; i < 3; i++) {
      const d = new Date(nowDate);
      d.setDate(nowDate.getDate() - i);
      const dk = dateKey(d);
      const dayGoal = getEffectiveDailyGoal(dk);
      const dayTotal = getDayTotalMl(dk);
      const dayChecks = getDayUrineChecks(dk).filter((c) => !c.hasSupplements);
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
        suggestedBaseGoal: Math.max(GOAL_LIMITS.MIN_ADAPTIVE_BASE, state.dailyGoal - 250)
      };
    }

    return null;
  }

  function getProgressionStats() {
    let completedDays = 0;

    for (const key of Object.keys(state.logs || {})) {
      const total = getDayTotalMl(key);
      const dayGoal = getEffectiveDailyGoal(key);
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

  function getDaysWindow(weekOffset = 0, { maxDays = null } = {}) {
    const rawOffset = Number(weekOffset);
    const hasMaxDays = Number.isFinite(Number(maxDays)) && Number(maxDays) > 0;
    const maxWeekOffset = hasMaxDays
      ? Math.min(520, Math.max(0, Math.floor((Math.floor(Number(maxDays)) - 1) / 7)))
      : 520;
    const safeOffset = Number.isFinite(rawOffset)
      ? Math.min(maxWeekOffset, Math.max(0, Math.floor(rawOffset)))
      : 0;
    const locale = getLocale();
    const today = clock.date();
    const tKey = dateKey(today);
    const endDate = new Date(today);
    endDate.setDate(today.getDate() - safeOffset * 7);
    const days = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(endDate);
      d.setDate(endDate.getDate() - i);
      const key = dateKey(d);
      const totalMl = getDayTotalMl(key);
      const goalMl = getEffectiveDailyGoal(key);
      const urineCheck = getDayUrineCheck(key);
      const rawShort = d.toLocaleDateString(locale, { weekday: 'short' }).replace(/\.$/, '');
      const dayShort = rawShort.charAt(0).toUpperCase() + rawShort.slice(1);
      days.push({
        key,
        dayShort,
        dateLabel: d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
        totalMl,
        goalMl,
        reached: totalMl >= goalMl,
        isToday: key === tKey,
        urineCheck
      });
    }

    const rangeLabel =
      safeOffset === 0
        ? t('history.last7Days')
        : `${days[0].dateLabel} – ${days[days.length - 1].dateLabel}`;

    return {
      days,
      rangeLabel,
      weekOffset: safeOffset,
      maxWeekOffset,
      isCurrentWeek: safeOffset === 0
    };
  }

  function hasSavedDaysOlderThan(daysLimit = 60) {
    const safeLimit = Number.isFinite(Number(daysLimit)) ? Math.max(1, Math.floor(Number(daysLimit))) : 60;
    const cutoff = clock.date();
    cutoff.setDate(cutoff.getDate() - (safeLimit - 1));
    const cutoffKey = dateKey(cutoff);
    const logs = state.logs || {};
    for (const key of Object.keys(logs)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
      if (key >= cutoffKey) continue;
      const entry = logs[key];
      if (!entry) continue;
      const hasSips = Array.isArray(entry.sips) && entry.sips.length > 0;
      const hasTotal = typeof entry.totalMl === 'number' && entry.totalMl > 0;
      const hasChecks =
        (Array.isArray(entry.urineChecks) && entry.urineChecks.length > 0) || Boolean(entry.urineCheck);
      if (hasSips || hasTotal || hasChecks) {
        return true;
      }
    }
    return false;
  }

  function calculateStreak() {
    let streak = 0;
    const today = clock.date();
    const tKey = dateKey(today);

    const todayReached = getDayTotalMl(tKey) >= getEffectiveDailyGoal(tKey);
    const startOffset = todayReached ? 0 : 1;

    for (let i = startOffset; i < 90; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dk = dateKey(d);
      const total = getDayTotalMl(dk);
      if (total >= getEffectiveDailyGoal(dk)) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  }

  /* ==================== COMANDI DI SCRITTURA (SINGLE WRITE-PATH) ==================== */

  function syncDayRollover() {
    if (applyRolloverIfNeeded()) {
      persist({ reason: 'rollover' });
      return true;
    }
    return false;
  }

  function syncLevelUnlocks() {
    const prevLevel = state.unlockedLevel || 0;
    const stats = getProgressionStats();
    if (stats.unlockedLevel > prevLevel) {
      state.unlockedLevel = stats.unlockedLevel;
      state.selectedMascot = stats.unlockedLevel;
      touchSection('mascot');
      persist({ reason: 'level_unlock' });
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

  function addDrink({ amountMl, label, drinkId }) {
    const rawAmount = Math.round(Number(amountMl));
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return null;
    }
    const cleanAmount = Math.min(10000, Math.max(1, rawAmount));

    applyRolloverIfNeeded();
    const key = todayKey();
    const drink = getDrinkMeta(drinkId || state.settings.selectedDrink);
    const effectiveMl = Math.max(1, Math.round(cleanAmount * drink.factor));
    const now = clock.now();
    const timeStr = new Date(now).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const cleanLabel =
      typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : drink.label;

    const sip = {
      id: `log-${now}-${Math.random().toString(36).slice(2, 6)}`,
      amountMl: cleanAmount,
      effectiveMl,
      drinkId: drink.id,
      label: cleanLabel,
      time: timeStr,
      timestamp: now
    };

    const entry = ensureDayEntry(key);
    entry.sips.push(sip);
    entry.totalMl = sumEffectiveMl(entry.sips);
    entry.updatedAt = now;

    persist({ reason: 'add_drink' });
    return sip;
  }

  function undoLastDrink() {
    applyRolloverIfNeeded();
    const key = todayKey();
    const day = state.logs[key];
    if (!day || !day.sips || day.sips.length === 0) return null;
    const removed = day.sips.pop();
    day.totalMl = sumEffectiveMl(day.sips);
    day.updatedAt = clock.now();
    recordDeletedSip(removed.id);
    persist({ reason: 'undo_drink' });
    return removed;
  }

  function removeDrinkById(id, key = todayKey()) {
    const day = state.logs[key];
    if (!day || !day.sips) return null;
    const idx = day.sips.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const [removed] = day.sips.splice(idx, 1);
    day.totalMl = sumEffectiveMl(day.sips);
    day.updatedAt = clock.now();
    recordDeletedSip(removed.id);
    persist({ reason: 'remove_drink' });
    return removed;
  }

  function setSelectedDrink(drinkId) {
    applyRolloverIfNeeded();
    state.settings.selectedDrink = getDrinkMeta(drinkId).id;
    touchSection('settings');
    persist({ reason: 'settings' });
    return state.settings.selectedDrink;
  }

  function updateSettings(patch = {}) {
    applyRolloverIfNeeded();
    if (typeof patch.smartReminders === 'boolean') {
      state.settings.smartReminders = patch.smartReminders;
    }
    if (typeof patch.wakeTime === 'string' && TIME_RE.test(patch.wakeTime)) {
      state.settings.wakeTime = patch.wakeTime;
    }
    if (typeof patch.sleepTime === 'string' && TIME_RE.test(patch.sleepTime)) {
      state.settings.sleepTime = patch.sleepTime;
    }
    if (patch.intervalMinutes !== undefined && VALID_INTERVALS.has(Number(patch.intervalMinutes))) {
      state.settings.intervalMinutes = Number(patch.intervalMinutes);
    }
    if (typeof patch.soundEnabled === 'boolean') {
      state.settings.soundEnabled = patch.soundEnabled;
    }
    if (typeof patch.theme === 'string' && VALID_THEMES.has(patch.theme)) {
      state.settings.theme = patch.theme;
    }
    if (typeof patch.unit === 'string' && VALID_UNITS.has(patch.unit)) {
      state.settings.unit = patch.unit;
    }
    if (patch.selectedDrink !== undefined) {
      state.settings.selectedDrink = getDrinkMeta(patch.selectedDrink).id;
    }
    touchSection('settings');
    persist({ reason: 'settings' });
    return state.settings;
  }

  function updateProfile(patch = {}) {
    applyRolloverIfNeeded();
    if (typeof patch.name === 'string') {
      const trimmed = patch.name.trim().slice(0, 24);
      state.profile.name = trimmed || DEFAULT_PROFILE_NAME;
    }
    if (patch.weightKg !== undefined) {
      const w = Number(patch.weightKg);
      if (Number.isFinite(w)) {
        state.profile.weightKg = Math.min(160, Math.max(35, Math.round(w)));
      }
    }
    if (typeof patch.activity === 'string' && VALID_ACTIVITIES.has(patch.activity)) {
      state.profile.activity = patch.activity;
    }
    touchSection('profile');
    persist({ reason: 'profile' });
    return state.profile;
  }

  function selectMascot(levelNum) {
    applyRolloverIfNeeded();
    const num = Number(levelNum);
    const prog = getProgressionStats();
    const levelMeta = getLevelMeta(num);
    if (!Number.isInteger(num) || num < 0 || num > prog.unlockedLevel) {
      return { ok: false, levelMeta };
    }
    state.selectedMascot = num;
    touchSection('mascot');
    persist({ reason: 'mascot' });
    return { ok: true, levelMeta };
  }

  function setBaseDailyGoal(nextMl) {
    applyRolloverIfNeeded();
    const parsed = Number(nextMl);
    if (!Number.isFinite(parsed)) {
      return state.dailyGoal;
    }
    const clamped = Math.min(GOAL_LIMITS.MAX_BASE, Math.max(GOAL_LIMITS.MIN_BASE, Math.round(parsed)));
    state.dailyGoal = clamped;
    const today = todayKey();
    if (state.logs?.[today]) {
      state.logs[today].goalMl = clamped;
      state.logs[today].updatedAt = clock.now();
    }
    touchSection('dailyGoal');
    persist({ reason: 'daily_goal' });
    return clamped;
  }

  function applySmartLifestyleGoal({ weightKg, activity }) {
    applyRolloverIfNeeded();
    const rawW = Number(weightKg);
    const w = Number.isFinite(rawW) ? Math.min(160, Math.max(35, Math.round(rawW))) : state.profile.weightKg;
    const act = VALID_ACTIVITIES.has(activity) ? activity : state.profile.activity;
    state.profile.weightKg = w;
    state.profile.activity = act;
    touchSection('profile');
    const smartGoal = calculateSmartGoal(w, act);
    setBaseDailyGoal(smartGoal);
    const unlockResult = syncLevelUnlocks();
    return { dailyGoal: state.dailyGoal, unlockResult };
  }

  function toggleTodayIntensityBonus(bonusMl = 500) {
    applyRolloverIfNeeded();
    const rawBonus = Number(bonusMl);
    const safeBonus = Number.isFinite(rawBonus) && rawBonus > 0 ? Math.min(2000, Math.round(rawBonus)) : 500;
    const key = todayKey();
    const entry = ensureDayEntry(key);
    if (entry.intensityBonusMl > 0) {
      delete entry.intensityBonusMl;
    } else {
      entry.intensityBonusMl = safeBonus;
    }
    entry.updatedAt = clock.now();
    persist({ reason: 'intensity_bonus' });
    return hasTodayIntensityBonus(key);
  }

  function saveUrineCheck(checkId, hasSupplements = false) {
    applyRolloverIfNeeded();
    const key = todayKey();
    const meta = getUrineCheckMeta(checkId);
    const entry = ensureDayEntry(key);
    const checks = getDayUrineChecks(key).slice();
    const now = clock.now();
    checks.push({
      level: meta.id,
      label: meta.name,
      timestamp: now,
      hasSupplements: Boolean(hasSupplements)
    });
    entry.urineChecks = checks;
    entry.updatedAt = now;
    delete entry.urineCheck;
    persist({ reason: 'urine_check' });
    return getDayUrineCheck(key);
  }

  function snoozeUrinePrompt(hours = 2) {
    const rawHours = Number(hours);
    const safeHours = Number.isFinite(rawHours) && rawHours > 0 ? Math.min(24, rawHours) : 2;
    storage.setItem(URINE_SNOOZE_KEY, String(clock.now() + safeHours * 3600 * 1000));
  }

  function applyAdaptiveGoalAction(action) {
    applyRolloverIfNeeded();
    const key = todayKey();
    const entry = ensureDayEntry(key);
    const now = clock.now();
    if (action === 'increase_base') {
      state.dailyGoal = Math.min(GOAL_LIMITS.MAX_BASE, state.dailyGoal + 300);
      entry.goalMl = state.dailyGoal;
      delete entry.goalOverrideMl;
      entry.adaptiveDismissed = true;
      touchSection('dailyGoal');
    } else if (action === 'increase_today') {
      const currentBase = entry.goalOverrideMl || entry.goalMl || state.dailyGoal;
      entry.goalOverrideMl = Math.min(GOAL_LIMITS.MAX_EFFECTIVE, currentBase + 300);
      entry.adaptiveDismissed = true;
    } else if (action === 'decrease_base') {
      state.dailyGoal = Math.max(GOAL_LIMITS.MIN_ADAPTIVE_BASE, state.dailyGoal - 250);
      entry.goalMl = state.dailyGoal;
      delete entry.goalOverrideMl;
      entry.adaptiveDismissed = true;
      touchSection('dailyGoal');
    } else {
      entry.adaptiveDismissed = true;
    }
    entry.updatedAt = now;
    persist({ reason: 'adaptive_goal' });
  }

  function saveCustomPreset({ label, ml, drinkId }) {
    applyRolloverIfNeeded();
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
      id: existingIdx >= 0 ? state.customPresets[existingIdx].id : `cp-${clock.now().toString(36)}`,
      label: cleanLabel,
      ml: cleanMl,
      drinkId: getDrinkMeta(drinkId).id
    };
    if (existingIdx >= 0) {
      state.customPresets.splice(existingIdx, 1);
    }
    state.customPresets.unshift(entry);
    state.customPresets = state.customPresets.slice(0, 12);
    touchSection('customPresets');
    persist({ reason: 'custom_presets' });
    return entry;
  }

  function removeCustomPreset(presetId) {
    applyRolloverIfNeeded();
    if (!Array.isArray(state.customPresets)) return;
    state.customPresets = state.customPresets.filter((p) => p.id !== presetId);
    touchSection('customPresets');
    persist({ reason: 'custom_presets' });
  }

  function consumeSmartReminderIfDue() {
    if (!state.settings?.smartReminders) return { due: false, pace: null };
    const pace = getHydrationPace(clock.date());
    if (!pace.inWindow || pace.status !== 'behind') return { due: false, pace };

    const intervalMs = Math.max(60, Number(state.settings.intervalMinutes) || 90) * 60 * 1000;
    const nowMs = clock.now();
    const lastAt = Number(storage.getItem(LAST_REMINDER_KEY) || 0);
    if (nowMs - lastAt < intervalMs) return { due: false, pace };

    storage.setItem(LAST_REMINDER_KEY, String(nowMs));
    return { due: true, pace };
  }

  function exportBackupJson() {
    return serializeBackupJson(state, clock);
  }

  function importBackupJson(jsonText) {
    const clean = parseBackupJson(jsonText, clock);
    state = clean;
    applyRolloverIfNeeded();
    const unlockResult = syncLevelUnlocks();
    if (!unlockResult.leveledUp) {
      persist({ reason: 'import_backup' });
    }
    return state;
  }

  function replaceState(nextRaw, { fromCloud = false, silent = fromCloud } = {}) {
    state = sanitizeLoadedData(nextRaw, clock);
    applyRolloverIfNeeded();
    const stats = getProgressionStats();
    if (stats.unlockedLevel > (state.unlockedLevel || 0)) {
      state.unlockedLevel = stats.unlockedLevel;
    }
    persist({
      silent,
      preserveTimestamp: fromCloud,
      reason: fromCloud ? 'cloud_pull' : 'replace_state'
    });
    return state;
  }

  function completeOnboarding({ name, weightKg, activity, dailyGoal, theme } = {}) {
    applyRolloverIfNeeded();
    const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 24) : DEFAULT_PROFILE_NAME;
    const w = Number.isFinite(Number(weightKg))
      ? Math.min(160, Math.max(35, Math.round(Number(weightKg))))
      : state.profile.weightKg;
    const act = VALID_ACTIVITIES.has(activity) ? activity : state.profile.activity;
    const goal = Number.isFinite(Number(dailyGoal))
      ? Math.min(GOAL_LIMITS.MAX_BASE, Math.max(GOAL_LIMITS.MIN_BASE, Math.round(Number(dailyGoal))))
      : calculateSmartGoal(w, act);
    const nextTheme = VALID_THEMES.has(theme) ? theme : state.settings.theme;

    state.profile = { name: cleanName, weightKg: w, activity: act };
    state.dailyGoal = goal;
    state.settings.theme = nextTheme;
    const today = todayKey();
    if (state.logs?.[today]) {
      state.logs[today].goalMl = goal;
      state.logs[today].updatedAt = clock.now();
    }
    touchSection('profile');
    touchSection('dailyGoal');
    touchSection('settings');
    markOnboardingDone(storage);
    persist({ reason: 'onboarding' });
    return state;
  }

  function reset() {
    state = resetStorage(storage, clock);
    notifyMutation('reset');
    return state;
  }

  function wipeForLogout() {
    state = wipeAllLocalData(storage, clock);
    return state;
  }

  function subscribeMutations(fn) {
    if (typeof fn !== 'function') return () => {};
    mutationListeners.add(fn);
    return () => mutationListeners.delete(fn);
  }

  return {
    getState: () => state,
    todayKey,
    now: () => clock.now(),
    getDayEntry,
    getDayLogs,
    getDayTotalMl,
    getEffectiveDailyGoal,
    hasTodayIntensityBonus,
    getDayUrineChecks,
    getDayUrineCheck,
    getTodayHasSupplements,
    getHydrationPace,
    shouldShowUrinePrompt,
    getAdaptiveGoalSuggestion,
    getProgressionStats,
    getDaysWindow,
    hasSavedDaysOlderThan,
    calculateStreak,
    syncDayRollover,
    syncLevelUnlocks,
    addDrink,
    undoLastDrink,
    removeDrinkById,
    setSelectedDrink,
    updateSettings,
    updateProfile,
    selectMascot,
    setBaseDailyGoal,
    applySmartLifestyleGoal,
    toggleTodayIntensityBonus,
    saveUrineCheck,
    snoozeUrinePrompt,
    applyAdaptiveGoalAction,
    saveCustomPreset,
    removeCustomPreset,
    consumeSmartReminderIfDue,
    exportBackupJson,
    importBackupJson,
    replaceState,
    completeOnboarding,
    reset,
    wipeForLogout,
    subscribeMutations
  };
}
