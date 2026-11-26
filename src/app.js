import {
  addDrinkLog,
  applyAdaptiveGoalAction,
  dateKey,
  formatVolume,
  getAdaptiveGoalSuggestion,
  getDayTotalMl,
  getDrinkMeta,
  getEffectiveDailyGoal,
  getHydrationPace,
  getTodayHasSupplements,
  getUrineCheckMeta,
  loadData,
  saveUrineCheck,
  shouldShowUrinePrompt,
  snoozeUrinePrompt,
  syncDayRollover,
  syncLevelUnlocks,
  toggleTodayIntensityBonus,
  undoLastLog
} from './state.js';
import { playBloop, playGoalCelebration, playLevelUp, playUndoTick } from './audio.js';
import { initLiquidPhysics, pulseLiquid, requestMotionPermissionIfNeeded, setPhysicsActive } from './physics.js';
import { showToast } from './ui/toast.js';
import {
  openCustomAmountModal,
  openEvolutionModal,
  openLevelUnlockModal,
  openLifestyleModal,
  openProfileModal,
  openResetConfirmModal,
  openUrineCheckModal
} from './ui/modals.js';
import { refreshTodayLastSip, renderTodayView, updateTodayViewInPlace } from './views/today.js';
import { renderHistoryView } from './views/history.js';
import { renderSettingsView } from './views/settings.js';

let state = loadData();
syncDayRollover(state);
syncLevelUnlocks(state);
initLiquidPhysics();

let currentTab = 'oggi';
let selectedHistoryDayKey = dateKey();
let historyWeekOffset = 0;
let deferredInstallPrompt = null;
let lastAddTimestamp = 0;
let pendingQuickRehydrate = null;
let motionPermissionRequested = false;

const ADD_TAP_COOLDOWN_MS = 220;
const LAST_REMINDER_KEY = 'hydropop_last_reminder_at';

const darkMediaQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

function applyTheme(themePref = state.settings?.theme || 'system') {
  const prefersDark = Boolean(darkMediaQuery && darkMediaQuery.matches);
  const resolved = themePref === 'dark' || (themePref === 'system' && prefersDark) ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#08131a' : '#00695c');
  }
}

darkMediaQuery?.addEventListener?.('change', () => {
  if ((state.settings?.theme || 'system') === 'system') {
    applyTheme('system');
  }
});

applyTheme();

const mainEl = document.getElementById('app-main');
const headerTitleEl = document.getElementById('header-title');
const installBtn = document.getElementById('btn-install-pwa');

const TAB_TITLES = {
  oggi: 'Oggi',
  storico: 'Storico',
  impostazioni: 'Impostazioni'
};

function setTab(tab) {
  if (!TAB_TITLES[tab]) return;
  currentTab = tab;
  if (headerTitleEl) headerTitleEl.textContent = TAB_TITLES[tab];

  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  setPhysicsActive(tab === 'oggi');
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function handleAddWater(amountMl, presetLabel, overrideDrinkId = null) {
  const now = performance.now();
  if (now - lastAddTimestamp < ADD_TAP_COOLDOWN_MS) {
    return;
  }
  lastAddTimestamp = now;

  const prevTotal = getDayTotalMl(state);
  const drink = getDrinkMeta(overrideDrinkId || state.settings.selectedDrink);
  const entry = addDrinkLog(state, {
    amountMl,
    drinkId: drink.id,
    label: presetLabel || drink.label
  });

  const newTotal = getDayTotalMl(state);
  const goal = getEffectiveDailyGoal(state);
  const justReachedGoal = prevTotal < goal && newTotal >= goal;
  const unlockResult = syncLevelUnlocks(state);

  const soundOn = Boolean(state.settings.soundEnabled);
  if (unlockResult.leveledUp) {
    playLevelUp(soundOn);
  } else if (justReachedGoal) {
    playGoalCelebration(soundOn);
  } else {
    playBloop(soundOn);
  }

  const hadSuggestion = Boolean(document.getElementById('adaptive-goal-card'));
  const hasSuggestionNow = Boolean(getAdaptiveGoalSuggestion(state));
  const hadPrompt = Boolean(document.getElementById('urine-prompt-banner'));
  const hasPromptNow = shouldShowUrinePrompt(state);

  // Re-render completely if mascot changed, or adaptive/prompt cards appeared/disappeared
  const updatedInPlace =
    !unlockResult.leveledUp &&
    hadSuggestion === hasSuggestionNow &&
    hadPrompt === hasPromptNow &&
    currentTab === 'oggi' &&
    updateTodayViewInPlace(mainEl, state, {
      addedEffectiveMl: entry.effectiveMl,
      justReachedGoal
    });

  if (!updatedInPlace) {
    render();
  }

  const stage = document.getElementById('mascot-stage');
  if (stage) {
    stage.classList.remove('pop');
    void stage.offsetWidth;
    stage.classList.add('pop');
    clearTimeout(stage._popTimer);
    stage._popTimer = setTimeout(() => stage.classList.remove('pop'), 260);
  }

  pulseLiquid(justReachedGoal || unlockResult.leveledUp ? 1.35 : 1.0);
  navigator.vibrate?.(12);
  if (!motionPermissionRequested) {
    motionPermissionRequested = true;
    requestMotionPermissionIfNeeded();
  }

  const addedText = formatVolume(entry.effectiveMl, state.settings.unit);
  if (unlockResult.leveledUp) {
    openLevelUnlockModal(unlockResult.newLevel);
  } else if (justReachedGoal) {
    showToast(`Obiettivo 100% completato (+${addedText})`);
  } else {
    showToast(`+${addedText} di ${drink.label}`);
  }
}

function handleUndoSip() {
  const removed = undoLastLog(state);
  if (!removed) return;

  playUndoTick(Boolean(state.settings.soundEnabled));
  const updatedInPlace = currentTab === 'oggi' && updateTodayViewInPlace(mainEl, state);
  if (!updatedInPlace) render();

  pulseLiquid(0.65);
  showToast(`Rimosso ultimo sorso (-${formatVolume(removed.effectiveMl, state.settings.unit)})`);
}

function handleOpenEvolution() {
  openEvolutionModal(state, {
    onSelectMascot: (lvl) => {
      render();
      showToast(`Mascotte "${lvl.name}" selezionata`);
    }
  });
}

function handleOpenUrineCheck() {
  openUrineCheckModal(state, {
    onConfirm: ({ level, hasSupplements }) => {
      pendingQuickRehydrate = null;
      saveUrineCheck(state, level.id, hasSupplements);
      if (level.actionMl > 0) {
        handleAddWater(level.actionMl, `Check: ${level.name}`, 'water');
      } else {
        playBloop(Boolean(state.settings.soundEnabled));
        render();
        showToast(`Check salvato: ${level.name}`);
      }
    }
  });
}

function handlePromptColorSelect(levelId) {
  const level = getUrineCheckMeta(levelId);
  const hasSupplements = getTodayHasSupplements(state);
  saveUrineCheck(state, level.id, hasSupplements);
  playBloop(Boolean(state.settings.soundEnabled));
  pendingQuickRehydrate = level.actionMl > 0 ? level : null;
  render();
  showToast(`Check salvato: ${level.name}`);
}

function handlePromptSnooze() {
  snoozeUrinePrompt(2);
  pendingQuickRehydrate = null;
  const banner = document.getElementById('urine-prompt-banner');
  if (banner) {
    banner.classList.add('is-closing');
    setTimeout(() => render(), 180);
  } else {
    render();
  }
}

function handleAdaptiveAction(action) {
  applyAdaptiveGoalAction(state, action);
  if (action === 'increase_base') {
    showToast(`Obiettivo aggiornato a ${formatVolume(state.dailyGoal, state.settings.unit)}`);
  } else if (action === 'increase_today') {
    showToast(`Obiettivo di oggi: ${formatVolume(getEffectiveDailyGoal(state), state.settings.unit)}`);
  } else if (action === 'decrease_base') {
    showToast(`Obiettivo ridotto a ${formatVolume(state.dailyGoal, state.settings.unit)}`);
  }
  render();
}

function handleToggleIntensity() {
  const active = toggleTodayIntensityBonus(state, 500);
  playBloop(Boolean(state.settings.soundEnabled));
  navigator.vibrate?.(12);
  const updatedInPlace = currentTab === 'oggi' && updateTodayViewInPlace(mainEl, state);
  if (!updatedInPlace) render();
  pulseLiquid(0.75);
  showToast(active ? 'Giornata intensa attiva (+500 ml oggi)' : 'Bonus giornata intensa rimosso');
}

function checkSmartReminder() {
  if (!state.settings?.smartReminders || document.hidden) return;
  const pace = getHydrationPace(state);
  if (!pace.inWindow || pace.status !== 'behind') return;

  const intervalMs = Math.max(60, Number(state.settings.intervalMinutes) || 90) * 60 * 1000;
  try {
    const lastAt = Number(localStorage.getItem(LAST_REMINDER_KEY) || 0);
    if (Date.now() - lastAt < intervalMs) return;
    localStorage.setItem(LAST_REMINDER_KEY, String(Date.now()));
  } catch {
    return;
  }

  const behindText = formatVolume(pace.behindMl, state.settings.unit);
  const body = `Sei indietro di ${behindText} sul ritmo di oggi. Bevi un bicchiere d'acqua!`;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('HydroPop · Promemoria idratazione', { body, icon: './icons/icon-192.png' });
      return;
    } catch {
      // Fallback to in-app toast
    }
  }
  showToast(`Indietro di ${behindText} sul ritmo di oggi`);
}

function render() {
  if (!mainEl) return;

  if (currentTab === 'oggi') {
    renderTodayView(mainEl, state, {
      pendingQuickRehydrate,
      onNavigate: setTab,
      onOpenEvolution: handleOpenEvolution,
      onAddWater: handleAddWater,
      onUndoSip: handleUndoSip,
      onMascotTap: ({ fromClick = false } = {}) => {
        if (!fromClick) pulseLiquid(0.95);
        playBloop(Boolean(state.settings.soundEnabled));
        navigator.vibrate?.(12);
      },
      onOpenCustomAmount: () => openCustomAmountModal(state, { onAddWater: handleAddWater }),
      onOpenUrineCheck: handleOpenUrineCheck,
      onToggleIntensity: handleToggleIntensity,
      onPromptColorSelect: handlePromptColorSelect,
      onPromptSnooze: handlePromptSnooze,
      onQuickRehydrate: () => {
        const lvl = pendingQuickRehydrate;
        pendingQuickRehydrate = null;
        if (lvl && lvl.actionMl > 0) {
          handleAddWater(lvl.actionMl, `Check: ${lvl.name}`, 'water');
        } else {
          render();
        }
      },
      onDismissFollowup: () => {
        pendingQuickRehydrate = null;
        render();
      },
      onAdaptiveAction: handleAdaptiveAction
    });
  } else if (currentTab === 'storico') {
    renderHistoryView(mainEl, state, selectedHistoryDayKey, historyWeekOffset, {
      onNavigate: setTab,
      onSelectDay: (dayKey) => {
        selectedHistoryDayKey = dayKey;
        render();
      },
      onChangeWeek: (nextOffset) => {
        historyWeekOffset = Math.max(0, nextOffset);
        render();
      },
      onLogDeleted: () => render()
    });
  } else {
    renderSettingsView(mainEl, state, {
      onRefresh: () => render(),
      onThemeChange: (theme) => applyTheme(theme),
      onOpenProfile: () => openProfileModal(state, { onUpdated: () => render() }),
      onOpenLifestyle: () => openLifestyleModal(state, { onUpdated: () => render() }),
      onOpenReset: () =>
        openResetConfirmModal({
          onReset: (freshState) => {
            state = freshState;
            selectedHistoryDayKey = dateKey();
            historyWeekOffset = 0;
            applyTheme(state.settings.theme);
            render();
          }
        }),
      onStateReplaced: (nextState) => {
        state = nextState;
        selectedHistoryDayKey = dateKey();
        historyWeekOffset = 0;
        applyTheme(state.settings.theme);
        render();
      }
    });
  }
}

/* ==================== NAVIGATION, MIDNIGHT ROLLOVER & PWA ==================== */
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => setTab(btn.dataset.tab));
});

document.getElementById('btn-header-profile')?.addEventListener('click', handleOpenEvolution);

function checkMidnightRollover() {
  if (syncDayRollover(state)) {
    selectedHistoryDayKey = dateKey();
    render();
  }
}

function handleAppForeground() {
  checkMidnightRollover();
  if (currentTab === 'oggi') {
    refreshTodayLastSip(mainEl, state);
    if (shouldShowUrinePrompt(state) && !document.getElementById('urine-prompt-banner')) {
      render();
    }
  }
  checkSmartReminder();
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) handleAppForeground();
});

window.addEventListener('focus', handleAppForeground);

setInterval(() => {
  checkMidnightRollover();
  if (currentTab === 'oggi') {
    refreshTodayLastSip(mainEl, state);
  }
  checkSmartReminder();
}, 30000);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installBtn) installBtn.hidden = false;
});

installBtn?.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installBtn.hidden = true;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

setPhysicsActive(true);
render();

// Handle PWA shortcut query (?quickAdd=250 or ?quickAdd=500)
try {
  const params = new URLSearchParams(window.location.search);
  const rawQuick = params.get('quickAdd');
  if (rawQuick !== null) {
    const qty = Math.round(Number(rawQuick));
    if (Number.isFinite(qty) && qty >= 50 && qty <= 2000) {
      handleAddWater(qty, 'Accesso rapido', 'water');
    }
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);
  }
} catch {
  // Ignore invalid URL state
}
