import {
  addDrinkLog,
  applyAdaptiveGoalAction,
  dateKey,
  formatVolume,
  getAdaptiveGoalSuggestion,
  getDayTotalMl,
  getDrinkMeta,
  getEffectiveDailyGoal,
  getTodayHasSupplements,
  getUrineCheckMeta,
  loadData,
  saveUrineCheck,
  shouldShowUrinePrompt,
  snoozeUrinePrompt,
  syncDayRollover,
  syncLevelUnlocks,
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
import { renderTodayView, updateTodayViewInPlace } from './views/today.js';
import { renderHistoryView } from './views/history.js';
import { renderSettingsView } from './views/settings.js';

let state = loadData();
syncDayRollover(state);
syncLevelUnlocks(state);
initLiquidPhysics();

let currentTab = 'oggi';
let selectedHistoryDayKey = dateKey();
let deferredInstallPrompt = null;
let lastAddTimestamp = 0;
let pendingQuickRehydrate = null;

const ADD_TAP_COOLDOWN_MS = 220;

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
  requestMotionPermissionIfNeeded();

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

function render() {
  if (!mainEl) return;

  if (currentTab === 'oggi') {
    renderTodayView(mainEl, state, {
      pendingQuickRehydrate,
      onNavigate: setTab,
      onOpenEvolution: handleOpenEvolution,
      onAddWater: handleAddWater,
      onUndoSip: handleUndoSip,
      onMascotTap: () => {
        pulseLiquid(0.95);
        playBloop(Boolean(state.settings.soundEnabled));
      },
      onOpenCustomAmount: () => openCustomAmountModal(state, { onAddWater: handleAddWater }),
      onOpenUrineCheck: handleOpenUrineCheck,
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
    renderHistoryView(mainEl, state, selectedHistoryDayKey, {
      onNavigate: setTab,
      onSelectDay: (dayKey) => {
        selectedHistoryDayKey = dayKey;
        render();
      },
      onLogDeleted: () => render()
    });
  } else {
    renderSettingsView(mainEl, state, {
      onRefresh: () => render(),
      onOpenProfile: () => openProfileModal(state, { onUpdated: () => render() }),
      onOpenLifestyle: () => openLifestyleModal(state, { onUpdated: () => render() }),
      onOpenReset: () =>
        openResetConfirmModal({
          onReset: (freshState) => {
            state = freshState;
            selectedHistoryDayKey = dateKey();
            render();
          }
        }),
      onStateReplaced: (nextState) => {
        state = nextState;
        selectedHistoryDayKey = dateKey();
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
  if (currentTab === 'oggi' && shouldShowUrinePrompt(state) && !document.getElementById('urine-prompt-banner')) {
    render();
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) handleAppForeground();
});

window.addEventListener('focus', handleAppForeground);

setInterval(checkMidnightRollover, 30000);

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
