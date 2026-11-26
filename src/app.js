import {
  addDrinkLog,
  dateKey,
  formatVolume,
  getDayTotalMl,
  getDrinkMeta,
  loadData,
  saveUrineCheck,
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
  const goal = state.dailyGoal;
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

  // Re-render completely only if the mascot itself changed (level-up) or we're not on Today
  const updatedInPlace =
    !unlockResult.leveledUp &&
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
    onConfirm: (level) => {
      saveUrineCheck(state, level.id);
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

function render() {
  if (!mainEl) return;

  if (currentTab === 'oggi') {
    renderTodayView(mainEl, state, {
      onNavigate: setTab,
      onOpenEvolution: handleOpenEvolution,
      onAddWater: handleAddWater,
      onUndoSip: handleUndoSip,
      onMascotTap: () => {
        pulseLiquid(0.95);
        playBloop(Boolean(state.settings.soundEnabled));
      },
      onOpenCustomAmount: () => openCustomAmountModal(state, { onAddWater: handleAddWater }),
      onOpenUrineCheck: handleOpenUrineCheck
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

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkMidnightRollover();
});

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
