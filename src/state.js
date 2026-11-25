const STORAGE_KEY = 'hydropop_pwa_state_v1';

export const DRINK_TYPES = [
  { id: 'water', label: 'Acqua', detail: 'Acqua naturale', factor: 1.0, icon: 'water_drop', tone: 'primary' },
  { id: 'tea', label: 'Tè', detail: 'Tè leggero', factor: 0.9, icon: 'emoji_food_beverage', tone: 'secondary' },
  { id: 'infusion', label: 'Tisane', detail: 'Infuso caldo', factor: 0.95, icon: 'spa', tone: 'tertiary' },
  { id: 'electrolytes', label: 'Elettroliti', detail: 'Acqua + sali', factor: 1.0, icon: 'bolt', tone: 'neutral' }
];

export const EVOLUTION_LEVELS = [
  {
    level: 0,
    id: 'drop',
    name: 'La Goccia',
    subtitle: 'Livello 0 • Inizio',
    xpTargetL: 0,
    daysTarget: 0,
    hint: 'Disponibile subito al primo avvio'
  },
  {
    level: 1,
    id: 'dispenser',
    name: 'Il Boccione',
    subtitle: 'Livello 1 • 5 L XP',
    xpTargetL: 5,
    daysTarget: 2,
    hint: '5 L XP o 2 giorni al 100%'
  },
  {
    level: 2,
    id: 'fishbowl',
    name: 'Boccia del Pesce Rosso',
    subtitle: 'Livello 2 • 18 L XP',
    xpTargetL: 18,
    daysTarget: 7,
    hint: '18 L XP o 7 giorni al 100%'
  },
  {
    level: 3,
    id: 'pool',
    name: 'Piscina Gonfiabile',
    subtitle: 'Livello 3 • 40 L XP',
    xpTargetL: 40,
    daysTarget: 15,
    hint: '40 L XP o 15 giorni al 100%'
  },
  {
    level: 4,
    id: 'aqueduct',
    name: "L'Acquedotto",
    subtitle: 'Livello 4 • 75 L XP',
    xpTargetL: 75,
    daysTarget: 30,
    hint: '75 L XP o 30 giorni al 100%'
  },
  {
    level: 5,
    id: 'earth',
    name: 'Il Pianeta Terra',
    subtitle: 'Livello 5 • 150 L XP',
    xpTargetL: 150,
    daysTarget: 60,
    hint: '150 L XP o 60 giorni al 100%'
  }
];

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDrinkMeta(drinkId) {
  return DRINK_TYPES.find((d) => d.id === drinkId) || DRINK_TYPES[0];
}

function buildInitialHistory() {
  const history = {};
  const sampleTotals = [2100, 2300, 1900, 2400, 2200, 2050];
  const now = new Date();

  for (let i = 6; i >= 1; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = dateKey(d);
    const total = sampleTotals[6 - i];
    history[key] = [
      {
        id: `seed-${key}-1`,
        amountMl: Math.round(total * 0.35),
        effectiveMl: Math.round(total * 0.35),
        drinkId: 'water',
        label: 'Bottiglia mattino',
        timestamp: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 15).getTime()
      },
      {
        id: `seed-${key}-2`,
        amountMl: Math.round(total * 0.35),
        effectiveMl: Math.round(total * 0.35),
        drinkId: 'water',
        label: 'Bottiglia pranzo',
        timestamp: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 13, 30).getTime()
      },
      {
        id: `seed-${key}-3`,
        amountMl: total - 2 * Math.round(total * 0.35),
        effectiveMl: total - 2 * Math.round(total * 0.35),
        drinkId: 'infusion',
        label: 'Tisana pomeridiana',
        timestamp: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 17, 45).getTime()
      }
    ];
  }

  const today = dateKey(now);
  const t1 = new Date(now.getTime() - 1000 * 60 * 195).getTime();
  const t2 = new Date(now.getTime() - 1000 * 60 * 95).getTime();
  const t3 = new Date(now.getTime() - 1000 * 60 * 42).getTime();

  history[today] = [
    {
      id: `seed-${today}-1`,
      amountMl: 250,
      effectiveMl: 238,
      drinkId: 'infusion',
      label: 'Tisana al limone',
      timestamp: t1
    },
    {
      id: `seed-${today}-2`,
      amountMl: 500,
      effectiveMl: 500,
      drinkId: 'water',
      label: 'Bottiglia fresca',
      timestamp: t2
    },
    {
      id: `seed-${today}-3`,
      amountMl: 500,
      effectiveMl: 500,
      drinkId: 'water',
      label: 'Bottiglia grande',
      timestamp: t3
    }
  ];

  return history;
}

function getDefaultState() {
  return {
    profile: {
      name: 'Marco',
      weightKg: 68,
      activity: 'moderate'
    },
    settings: {
      goalMl: 2200,
      unit: 'ml',
      mascot: 'drop',
      selectedDrink: 'water',
      smartReminders: true,
      wakeTime: '07:30',
      sleepTime: '23:00',
      intervalMinutes: 90,
      soundEnabled: true
    },
    history: buildInitialHistory(),
    lastSavedAt: Date.now()
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getDefaultState();
      saveState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    const defaults = getDefaultState();
    const merged = {
      ...defaults,
      ...parsed,
      profile: { ...defaults.profile, ...(parsed.profile || {}) },
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      history: parsed.history || defaults.history
    };
    if (!EVOLUTION_LEVELS.some((l) => l.id === merged.settings.mascot)) {
      merged.settings.mascot = 'drop';
    }
    return merged;
  } catch {
    return getDefaultState();
  }
}

export function saveState(state) {
  state.lastSavedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function resetState() {
  const fresh = getDefaultState();
  saveState(fresh);
  return fresh;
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

export function getDayLogs(state, key = dateKey()) {
  return state.history[key] || [];
}

export function getDayTotalMl(state, key = dateKey()) {
  return getDayLogs(state, key).reduce((sum, item) => sum + (item.effectiveMl ?? item.amountMl), 0);
}

export function getProgressionStats(state) {
  const goal = state.settings.goalMl;
  let totalRawMl = 0;
  let totalXpMl = 0;
  let completedDays = 0;

  for (const key of Object.keys(state.history || {})) {
    const dayMl = getDayTotalMl(state, key);
    totalRawMl += dayMl;
    if (dayMl >= goal) {
      completedDays += 1;
      totalXpMl += dayMl * 1.2; // +20% bonus chiusura obiettivo al 100%
    } else {
      totalXpMl += dayMl;
    }
  }

  const totalXpL = Math.round((totalXpMl / 1000) * 10) / 10;
  const totalRawL = Math.round((totalRawMl / 1000) * 10) / 10;

  const unlockedLevels = EVOLUTION_LEVELS.filter(
    (lvl) => totalXpL >= lvl.xpTargetL || completedDays >= lvl.daysTarget
  );
  const highestLevel = unlockedLevels[unlockedLevels.length - 1] || EVOLUTION_LEVELS[0];
  const nextLevel = EVOLUTION_LEVELS.find((lvl) => lvl.level === highestLevel.level + 1) || null;

  let progressToNextPct = 100;
  if (nextLevel) {
    const prevXp = highestLevel.xpTargetL;
    const span = Math.max(0.1, nextLevel.xpTargetL - prevXp);
    const xpPct = Math.min(100, Math.max(0, ((totalXpL - prevXp) / span) * 100));
    const daysSpan = Math.max(1, nextLevel.daysTarget - highestLevel.daysTarget);
    const dayPct = Math.min(100, Math.max(0, ((completedDays - highestLevel.daysTarget) / daysSpan) * 100));
    progressToNextPct = Math.round(Math.max(xpPct, dayPct));
  }

  return {
    totalXpL,
    totalRawL,
    completedDays,
    highestLevel,
    nextLevel,
    progressToNextPct,
    unlockedIds: new Set(unlockedLevels.map((l) => l.id))
  };
}

export function addDrinkLog(state, { amountMl, label, drinkId }) {
  const key = dateKey();
  const drink = getDrinkMeta(drinkId || state.settings.selectedDrink);
  const effectiveMl = Math.round(amountMl * drink.factor);
  const entry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    amountMl,
    effectiveMl,
    drinkId: drink.id,
    label: label || drink.label,
    timestamp: Date.now()
  };
  if (!state.history[key]) {
    state.history[key] = [];
  }
  state.history[key].push(entry);
  saveState(state);
  return entry;
}

export function undoLastLog(state) {
  const key = dateKey();
  const logs = state.history[key] || [];
  if (logs.length === 0) return null;
  const removed = logs.pop();
  saveState(state);
  return removed;
}

export function removeLogById(state, id, key = dateKey()) {
  const logs = state.history[key] || [];
  const idx = logs.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  const [removed] = logs.splice(idx, 1);
  saveState(state);
  return removed;
}

export function getLast7Days(state) {
  const weekdays = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  const today = new Date();
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = dateKey(d);
    const totalMl = getDayTotalMl(state, key);
    days.push({
      key,
      dayShort: weekdays[d.getDay()],
      dateLabel: d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }),
      totalMl,
      reached: totalMl >= state.settings.goalMl,
      isToday: i === 0
    });
  }
  return days;
}

export function calculateStreak(state) {
  const goal = state.settings.goalMl;
  let streak = 0;
  const today = new Date();

  const todayReached = getDayTotalMl(state, dateKey(today)) >= goal;
  const startOffset = todayReached ? 0 : 1;

  for (let i = startOffset; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const total = getDayTotalMl(state, dateKey(d));
    if (total >= goal) {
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
