import { getDrinkMeta } from './drinks.js';
import {
  createHydrationStore,
  getUrineCheckMeta
} from './state.js';
import { createBrowserStorageAdapter, needsOnboarding } from './storage.js';
import { createCloudSyncManager } from './cloudSync.js';
import { formatVolume } from './utils/format.js';
import { playBloop, playGoalCelebration, playLevelUp, playUndoTick } from './audio.js';
import { initLiquidPhysics, pulseLiquid, requestMotionPermissionIfNeeded, setPhysicsActive } from './physics.js';
import { showToast } from './ui/toast.js';
import {
  openAuthModal,
  openCustomAmountModal,
  openDeleteAccountModal,
  openEvolutionModal,
  openLevelUnlockModal,
  openLifestyleModal,
  openLogoutConfirmModal,
  openPasswordRecoveryModal,
  openPrivacyPolicyModal,
  openProfileModal,
  openResetConfirmModal,
  openUrineCheckModal
} from './ui/modals.js';
import { renderOnboardingView } from './views/onboarding.js';
import {
  dismissUrinePromptBanner,
  refreshTodayLastSip,
  refreshTodayOnForeground,
  renderTodayView,
  syncTodayView
} from './views/today.js';
import { renderHistoryView } from './views/history.js';
import { renderSettingsView } from './views/settings.js';

const browserStorage = createBrowserStorageAdapter();
let isOnboardingPending = needsOnboarding(browserStorage);

const store = createHydrationStore({
  storage: browserStorage,
  persistDefaultsOnInit: !isOnboardingPending
});
if (!isOnboardingPending) {
  store.syncDayRollover();
  store.syncLevelUnlocks();
}
initLiquidPhysics();

let currentTab = 'oggi';
let selectedHistoryDayKey = store.todayKey();
let historyWeekOffset = 0;
let deferredInstallPrompt = null;
let lastAddTimestamp = 0;
let pendingQuickRehydrate = null;
let motionPermissionRequested = false;

const ADD_TAP_COOLDOWN_MS = 220;

const darkMediaQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

function applyTheme(themePref = store.getState().settings?.theme || 'system') {
  const prefersDark = Boolean(darkMediaQuery && darkMediaQuery.matches);
  const resolved = themePref === 'dark' || (themePref === 'system' && prefersDark) ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#08131a' : '#00695c');
  }
}

darkMediaQuery?.addEventListener?.('change', () => {
  if ((store.getState().settings?.theme || 'system') === 'system') {
    applyTheme('system');
  }
});

applyTheme();

const mainEl = document.getElementById('app-main');
const onboardingRootEl = document.getElementById('onboarding-root');
const headerTitleEl = document.getElementById('header-title');
const installBtn = document.getElementById('btn-install-pwa');

const cloudSync = createCloudSyncManager({
  store,
  storage: browserStorage,
  onStatusChange: () => {
    if (!isOnboardingPending && currentTab === 'impostazioni') {
      render();
    }
  },
  onRemoteDataApplied: () => {
    selectedHistoryDayKey = store.todayKey();
    applyTheme(store.getState().settings?.theme || 'system');
    if (!isOnboardingPending) {
      render();
    }
  },
  onPasswordRecovery: () => {
    openPasswordRecoveryModal({
      onUpdatePassword: async (newPassword) => {
        await cloudSync.updatePassword(newPassword);
        showToast('Password aggiornata correttamente');
      }
    });
  }
});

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

function getTodayHandlers() {
  return {
    pendingQuickRehydrate,
    onNavigate: setTab,
    onOpenEvolution: handleOpenEvolution,
    onAddWater: handleAddWater,
    onUndoSip: handleUndoSip,
    onMascotTap: ({ fromClick = false } = {}) => {
      if (!fromClick) pulseLiquid(0.95);
      playBloop(Boolean(store.getState().settings.soundEnabled));
      navigator.vibrate?.(12);
    },
    onOpenCustomAmount: handleOpenCustomAmount,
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
  };
}

function syncCurrentView(todayOptions = {}) {
  if (currentTab === 'oggi') {
    syncTodayView(mainEl, store, getTodayHandlers(), todayOptions);
  } else {
    render();
  }
}

function handleSelectMascot(lvlNum) {
  const { ok, levelMeta } = store.selectMascot(lvlNum);
  if (!ok) {
    showToast(`Bloccata: completa ${levelMeta.hint.toLowerCase()}.`);
    return false;
  }
  render();
  showToast(`Mascotte "${levelMeta.name}" selezionata`);
  return true;
}

function handleAddWater(amountMl, presetLabel, overrideDrinkId = null) {
  const now = performance.now();
  if (now - lastAddTimestamp < ADD_TAP_COOLDOWN_MS) {
    return;
  }
  lastAddTimestamp = now;

  const state = store.getState();
  const prevTotal = store.getDayTotalMl();
  const drink = getDrinkMeta(overrideDrinkId || state.settings.selectedDrink);
  const entry = store.addDrink({
    amountMl,
    drinkId: drink.id,
    label: presetLabel || drink.label
  });

  const newTotal = store.getDayTotalMl();
  const goal = store.getEffectiveDailyGoal();
  const justReachedGoal = prevTotal < goal && newTotal >= goal;
  const unlockResult = store.syncLevelUnlocks();

  const soundOn = Boolean(store.getState().settings.soundEnabled);
  if (unlockResult.leveledUp) {
    playLevelUp(soundOn);
  } else if (justReachedGoal) {
    playGoalCelebration(soundOn);
  } else {
    playBloop(soundOn);
  }

  syncCurrentView({
    forceFullRender: unlockResult.leveledUp,
    addedEffectiveMl: entry.effectiveMl,
    justReachedGoal,
    animatePop: true
  });

  pulseLiquid(justReachedGoal || unlockResult.leveledUp ? 1.35 : 1.0);
  navigator.vibrate?.(12);
  if (!motionPermissionRequested) {
    motionPermissionRequested = true;
    requestMotionPermissionIfNeeded();
  }

  const addedText = formatVolume(entry.effectiveMl, store.getState().settings.unit);
  if (unlockResult.leveledUp) {
    openLevelUnlockModal(unlockResult.newLevel);
  } else if (justReachedGoal) {
    showToast(`Obiettivo 100% completato (+${addedText})`);
  } else {
    showToast(`+${addedText} di ${drink.label}`);
  }
}

function handleUndoSip() {
  const removed = store.undoLastDrink();
  if (!removed) return;

  const { settings } = store.getState();
  playUndoTick(Boolean(settings.soundEnabled));
  syncCurrentView();

  pulseLiquid(0.65);
  showToast(`Rimosso ultimo sorso (-${formatVolume(removed.effectiveMl, settings.unit)})`);
}

function handleOpenCustomAmount() {
  const state = store.getState();
  openCustomAmountModal(
    {
      unit: state.settings.unit,
      selectedDrink: state.settings.selectedDrink,
      getCustomPresets: () => store.getState().customPresets
    },
    {
      onAddWater: handleAddWater,
      onSaveCustomPreset: (preset) => store.saveCustomPreset(preset),
      onDeleteCustomPreset: (presetId) => store.removeCustomPreset(presetId)
    }
  );
}

function handleOpenEvolution() {
  openEvolutionModal(
    {
      selectedMascot: store.getState().selectedMascot,
      prog: store.getProgressionStats()
    },
    {
      onSelectMascot: handleSelectMascot
    }
  );
}

function handleOpenUrineCheck() {
  openUrineCheckModal(
    {
      existingCheck: store.getDayUrineCheck(),
      hasSupplements: store.getTodayHasSupplements()
    },
    {
      onConfirm: ({ level, hasSupplements }) => {
        pendingQuickRehydrate = null;
        store.saveUrineCheck(level.id, hasSupplements);
        if (level.actionMl > 0) {
          handleAddWater(level.actionMl, `Check: ${level.name}`, 'water');
        } else {
          playBloop(Boolean(store.getState().settings.soundEnabled));
          render();
          showToast(`Check salvato: ${level.name}`);
        }
      }
    }
  );
}

function handlePromptColorSelect(levelId) {
  const level = getUrineCheckMeta(levelId);
  const hasSupplements = store.getTodayHasSupplements();
  store.saveUrineCheck(level.id, hasSupplements);
  playBloop(Boolean(store.getState().settings.soundEnabled));
  pendingQuickRehydrate = level.actionMl > 0 ? level : null;
  render();
  showToast(`Check salvato: ${level.name}`);
}

function handlePromptSnooze() {
  store.snoozeUrinePrompt(2);
  pendingQuickRehydrate = null;
  dismissUrinePromptBanner(mainEl, () => render());
}

function handleAdaptiveAction(action) {
  store.applyAdaptiveGoalAction(action);
  const state = store.getState();
  if (action === 'increase_base') {
    showToast(`Obiettivo aggiornato a ${formatVolume(state.dailyGoal, state.settings.unit)}`);
  } else if (action === 'increase_today') {
    showToast(`Obiettivo di oggi: ${formatVolume(store.getEffectiveDailyGoal(), state.settings.unit)}`);
  } else if (action === 'decrease_base') {
    showToast(`Obiettivo ridotto a ${formatVolume(state.dailyGoal, state.settings.unit)}`);
  }
  render();
}

function handleToggleIntensity() {
  const active = store.toggleTodayIntensityBonus(500);
  playBloop(Boolean(store.getState().settings.soundEnabled));
  navigator.vibrate?.(12);
  syncCurrentView();
  pulseLiquid(0.75);
  showToast(active ? 'Giornata intensa attiva (+500 ml oggi)' : 'Bonus giornata intensa rimosso');
}

function checkSmartReminder() {
  if (document.hidden) return;
  const { due, pace } = store.consumeSmartReminderIfDue();
  if (!due || !pace) return;

  const behindText = formatVolume(pace.behindMl, store.getState().settings.unit);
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

function openAuthFlow({ initialMode = 'login', onboardingPayload = null } = {}) {
  openAuthModal(
    {
      initialMode,
      initialName: onboardingPayload?.name || store.getState().profile.name
    },
    {
      onSignIn: async ({ email, password }) => {
        await cloudSync.signIn({ email, password });
        selectedHistoryDayKey = store.todayKey();
        historyWeekOffset = 0;
        applyTheme(store.getState().settings?.theme || 'system');
        if (isOnboardingPending) {
          enterAppFromOnboarding();
        } else {
          render();
        }
        showToast('Accesso effettuato e dati sincronizzati');
      },
      onSignUp: async ({ email, password, name }) => {
        await cloudSync.signUp({
          email,
          password,
          name,
          beforeInitialSync: onboardingPayload
            ? () => store.completeOnboarding(onboardingPayload)
            : null
        });
        selectedHistoryDayKey = store.todayKey();
        historyWeekOffset = 0;
        applyTheme(store.getState().settings?.theme || 'system');
        if (isOnboardingPending) {
          enterAppFromOnboarding();
        } else {
          render();
        }
        showToast('Account creato! Cloud sync attivo');
      },
      onSendReset: (email) => cloudSync.sendPasswordReset(email),
      onOpenPrivacy: (onBack) => openPrivacyPolicyModal({ onBack })
    }
  );
}

function enterAppFromOnboarding() {
  isOnboardingPending = false;
  document.body.classList.remove('is-onboarding');
  if (onboardingRootEl) {
    onboardingRootEl.hidden = true;
    onboardingRootEl.innerHTML = '';
  }
  store.syncDayRollover();
  store.syncLevelUnlocks();
  applyTheme(store.getState().settings?.theme || 'system');
  setTab(currentTab);
}

function showOnboardingScreen() {
  isOnboardingPending = true;
  document.body.classList.add('is-onboarding');
  setPhysicsActive(false);
  if (!onboardingRootEl) return;
  onboardingRootEl.hidden = false;
  renderOnboardingView(onboardingRootEl, {
    initialState: store.getState(),
    onThemePreview: (theme) => applyTheme(theme),
    onCompleteGuest: (payload) => {
      store.completeOnboarding(payload);
      applyTheme(store.getState().settings?.theme || 'system');
      enterAppFromOnboarding();
      showToast('Tutto pronto! Modalità ospite attiva');
    },
    onOpenLogin: () => openAuthFlow({ initialMode: 'login' }),
    onOpenSignup: (payload) => {
      applyTheme(payload.theme);
      openAuthFlow({ initialMode: 'signup', onboardingPayload: payload });
    },
    onOpenPrivacy: () => openPrivacyPolicyModal()
  });
}

function render() {
  if (isOnboardingPending || !mainEl) return;

  if (currentTab === 'oggi') {
    renderTodayView(mainEl, store, getTodayHandlers());
  } else if (currentTab === 'storico') {
    renderHistoryView(mainEl, store, selectedHistoryDayKey, historyWeekOffset, {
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
    renderSettingsView(mainEl, store, {
      getSyncSnapshot: () => cloudSync.getSnapshot(),
      onRefresh: () => render(),
      onSelectMascot: handleSelectMascot,
      onThemeChange: (theme) => applyTheme(theme),
      onOpenAuth: (mode = 'login') => openAuthFlow({ initialMode: mode }),
      onManualSync: async () => {
        const res = await cloudSync.syncNow({ reason: 'manual' });
        if (res.ok) {
          showToast('Dati sincronizzati con il cloud');
        } else if (res.reason === 'offline') {
          showToast('Sei offline: le modifiche verranno sincronizzate al ritorno della rete');
        } else if (res.error) {
          showToast(res.error, 'error');
        }
      },
      onOpenLogout: () => {
        const snap = cloudSync.getSnapshot();
        openLogoutConfirmModal(
          {
            email: snap.userEmail,
            hasPendingChanges: snap.pendingChanges,
            isOnline: snap.isOnline
          },
          {
            onConfirmLogout: async () => {
              await cloudSync.logout();
              currentTab = 'oggi';
              selectedHistoryDayKey = store.todayKey();
              historyWeekOffset = 0;
              pendingQuickRehydrate = null;
              applyTheme(store.getState().settings.theme);
              showOnboardingScreen();
              showToast('Disconnesso. Dati locali rimossi.');
            }
          }
        );
      },
      onOpenDeleteAccount: () => {
        const snap = cloudSync.getSnapshot();
        openDeleteAccountModal(
          { email: snap.userEmail, isOnline: snap.isOnline },
          {
            onConfirmDelete: async () => {
              await cloudSync.deleteAccount();
              currentTab = 'oggi';
              selectedHistoryDayKey = store.todayKey();
              historyWeekOffset = 0;
              pendingQuickRehydrate = null;
              applyTheme(store.getState().settings.theme);
              showOnboardingScreen();
              showToast('Account e dati cloud eliminati definitivamente.');
            }
          }
        );
      },
      onOpenPrivacy: () => openPrivacyPolicyModal(),
      onOpenProfile: () =>
        openProfileModal(
          { name: store.getState().profile.name },
          {
            onSaveProfile: ({ name }) => {
              store.updateProfile({ name });
              render();
              showToast(`Profilo aggiornato: ${name}`);
            }
          }
        ),
      onOpenLifestyle: () => {
        const { weightKg, activity } = store.getState().profile;
        openLifestyleModal(
          { weightKg, activity },
          {
            onSaveLifestyle: ({ weightKg: nextWeight, activity: nextActivity }) => {
              const { dailyGoal } = store.applySmartLifestyleGoal({
                weightKg: nextWeight,
                activity: nextActivity
              });
              render();
              showToast(`Nuovo obiettivo: ${formatVolume(dailyGoal, store.getState().settings.unit)}`);
            }
          }
        );
      },
      onOpenReset: () =>
        openResetConfirmModal({
          onConfirmReset: () => {
            store.reset();
            selectedHistoryDayKey = store.todayKey();
            historyWeekOffset = 0;
            applyTheme(store.getState().settings.theme);
            render();
            showToast('Dati azzerati. Pronto per ripartire.');
          }
        }),
      onStateReplaced: () => {
        selectedHistoryDayKey = store.todayKey();
        historyWeekOffset = 0;
        applyTheme(store.getState().settings.theme);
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
  if (isOnboardingPending) return;
  if (store.syncDayRollover()) {
    selectedHistoryDayKey = store.todayKey();
    render();
  }
}

function handleAppForeground() {
  if (isOnboardingPending) return;
  checkMidnightRollover();
  if (currentTab === 'oggi') {
    refreshTodayOnForeground(mainEl, store, getTodayHandlers());
  }
  checkSmartReminder();
  if (cloudSync.getSnapshot().hasSessionHint) {
    cloudSync.syncNow({ reason: 'foreground' });
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) handleAppForeground();
});

window.addEventListener('focus', handleAppForeground);

setInterval(() => {
  if (isOnboardingPending) return;
  checkMidnightRollover();
  if (currentTab === 'oggi') {
    refreshTodayLastSip(mainEl, store);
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

if (isOnboardingPending) {
  showOnboardingScreen();
} else {
  setPhysicsActive(true);
  render();
}

cloudSync.init().then((snap) => {
  if (snap?.isAuthenticated && isOnboardingPending) {
    enterAppFromOnboarding();
  }
});

// Handle PWA shortcut query (?quickAdd=250 or ?quickAdd=500)
if (!isOnboardingPending) {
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
}
