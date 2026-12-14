import { getDrinkLabel, getDrinkMeta } from './drinks.js';
import { applyTranslations, initI18n, t } from './i18n.js';
import {
  createHydrationStore,
  getLocalizedLevelMeta,
  getLocalizedUrineCheck
} from './state.js';
import { createBrowserStorageAdapter, needsOnboarding } from './storage.js';
import { createCloudSyncManager } from './cloudSync.js';
import { disablePush, isPushFlagActive, refreshPushSubscription } from './push.js';
import { formatVolume } from './utils/format.js';
import { playBloop, playGoalCelebration, playLevelUp, playUndoTick } from './audio.js';
import { initLiquidPhysics, pulseLiquid, requestMotionPermissionIfNeeded, setPhysicsActive } from './physics.js';
import { showToast } from './ui/toast.js';
import { syncThemeColor } from './theme.js';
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
import { INITIAL_HISTORY_DAYS_LIMIT, renderHistoryView } from './views/history.js';
import { renderSettingsView, updateSettingsAccountSync } from './views/settings.js';

const browserStorage = createBrowserStorageAdapter();
initI18n({ storage: browserStorage });
applyTranslations(document);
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
let historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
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
  syncThemeColor(document);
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
  onStatusChange: (snap) => {
    if (!isOnboardingPending && currentTab === 'impostazioni') {
      if (!updateSettingsAccountSync(mainEl, snap, getSettingsAccountHandlers())) {
        render();
      }
    }
  },
  onRemoteDataApplied: () => {
    selectedHistoryDayKey = store.todayKey();
    applyTheme(store.getState().settings?.theme || 'system');
    if (!isOnboardingPending) {
      render();
    }
  },
  onSignedIn: () => {
    selectedHistoryDayKey = store.todayKey();
    applyTheme(store.getState().settings?.theme || 'system');
    if (isOnboardingPending) {
      enterAppFromOnboarding();
    } else {
      render();
    }
    refreshPushSubscription();
  },
  onPasswordRecovery: () => {
    openPasswordRecoveryModal({
      onUpdatePassword: async (newPassword) => {
        await cloudSync.updatePassword(newPassword);
        showToast(t('toast.pwUpdated'));
      }
    });
  }
});

const TAB_TITLE_KEYS = {
  oggi: 'nav.today',
  storico: 'nav.history',
  impostazioni: 'nav.settings'
};

function setTab(tab) {
  if (!TAB_TITLE_KEYS[tab]) return;
  currentTab = tab;
  if (headerTitleEl) headerTitleEl.textContent = t(TAB_TITLE_KEYS[tab]);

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
  const locMeta = getLocalizedLevelMeta(levelMeta);
  if (!ok) {
    showToast(t('toast.mascotLocked', { hint: locMeta.hint.toLowerCase() }));
    return false;
  }
  render();
  showToast(t('toast.mascotSelected', { name: locMeta.name }));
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
  if (!entry) return;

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
    showToast(t('toast.goalCompleted', { added: addedText }));
  } else {
    showToast(t('toast.addedDrink', { added: addedText, drink: getDrinkLabel(drink.id) }));
  }
}

function handleUndoSip() {
  const removed = store.undoLastDrink();
  if (!removed) return;

  const { settings } = store.getState();
  playUndoTick(Boolean(settings.soundEnabled));
  syncCurrentView();

  pulseLiquid(0.65);
  showToast(t('toast.undoSip', { amount: formatVolume(removed.effectiveMl, settings.unit) }));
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
          showToast(t('toast.checkSaved', { name: level.name }));
        }
      }
    }
  );
}

function handlePromptColorSelect(levelId) {
  const level = getLocalizedUrineCheck(levelId);
  const hasSupplements = store.getTodayHasSupplements();
  store.saveUrineCheck(level.id, hasSupplements);
  playBloop(Boolean(store.getState().settings.soundEnabled));
  pendingQuickRehydrate = level.actionMl > 0 ? level : null;
  render();
  showToast(t('toast.checkSaved', { name: level.name }));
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
    showToast(t('toast.goalUpdated', { goal: formatVolume(state.dailyGoal, state.settings.unit) }));
  } else if (action === 'increase_today') {
    showToast(t('toast.todayGoalUpdated', { goal: formatVolume(store.getEffectiveDailyGoal(), state.settings.unit) }));
  } else if (action === 'decrease_base') {
    showToast(t('toast.goalReduced', { goal: formatVolume(state.dailyGoal, state.settings.unit) }));
  }
  render();
}

function handleToggleIntensity() {
  const active = store.toggleTodayIntensityBonus(500);
  playBloop(Boolean(store.getState().settings.soundEnabled));
  navigator.vibrate?.(12);
  syncCurrentView();
  pulseLiquid(0.75);
  showToast(active ? t('toast.intenseOn') : t('toast.intenseOff'));
}

function checkSmartReminder() {
  if (document.hidden) return;
  const { due, pace } = store.consumeSmartReminderIfDue();
  if (!due || !pace) return;

  const behindText = formatVolume(pace.behindMl, store.getState().settings.unit);
  // Con le push attive i promemoria arrivano dal server: niente doppioni.
  if (isPushFlagActive() && cloudSync.getSnapshot().hasSessionHint) return;
  showToast(t('toast.reminderShort', { behind: behindText }));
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
        historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
        applyTheme(store.getState().settings?.theme || 'system');
        if (isOnboardingPending) {
          enterAppFromOnboarding();
        } else {
          render();
        }
        showToast(t('toast.signedIn'));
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
        historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
        applyTheme(store.getState().settings?.theme || 'system');
        if (isOnboardingPending) {
          enterAppFromOnboarding();
        } else {
          render();
        }
        showToast(t('toast.signedUp'));
      },
      onSignInWithGoogle: () => cloudSync.signInWithGoogle(),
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
      showToast(t('toast.onboardingGuest'));
    },
    onOpenLogin: () => openAuthFlow({ initialMode: 'login' }),
    onOpenSignup: (payload) => {
      applyTheme(payload.theme);
      openAuthFlow({ initialMode: 'signup', onboardingPayload: payload });
    },
    onOpenPrivacy: () => openPrivacyPolicyModal()
  });
}

function getSettingsAccountHandlers() {
  return {
    onOpenAuth: (mode = 'login') => openAuthFlow({ initialMode: mode }),
    onManualSync: async () => {
      const res = await cloudSync.syncNow({ reason: 'manual' });
      if (res.ok) {
        showToast(t('toast.cloudSynced'));
      } else if (res.reason === 'offline') {
        showToast(t('toast.offlineQueued'));
      } else if (res.error) {
        showToast(res.error, 'error');
      }
      return res;
    },
    onOpenLogout: () => {
      const snap = cloudSync.getSnapshot();
      openLogoutConfirmModal(
        {
          email: snap.userEmail,
          hasPendingChanges: snap.pendingChanges,
          isOnline: snap.isOnline,
          hasSyncError: snap.status === 'error'
        },
        {
          onConfirmLogout: async () => {
            await disablePush();
            await cloudSync.logout();
            currentTab = 'oggi';
            selectedHistoryDayKey = store.todayKey();
            historyWeekOffset = 0;
        historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
            pendingQuickRehydrate = null;
            applyTheme(store.getState().settings.theme);
            showOnboardingScreen();
            showToast(t('toast.loggedOut'));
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
            await disablePush();
            currentTab = 'oggi';
            selectedHistoryDayKey = store.todayKey();
            historyWeekOffset = 0;
        historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
            pendingQuickRehydrate = null;
            applyTheme(store.getState().settings.theme);
            showOnboardingScreen();
            showToast(t('toast.accountDeleted'));
          }
        }
      );
    }
  };
}

function render() {
  if (isOnboardingPending || !mainEl) return;

  if (currentTab === 'oggi') {
    renderTodayView(mainEl, store, getTodayHandlers());
  } else if (currentTab === 'storico') {
    renderHistoryView(mainEl, store, selectedHistoryDayKey, historyWeekOffset, {
      historyDaysLimit,
      onNavigate: setTab,
      onSelectDay: (dayKey) => {
        selectedHistoryDayKey = dayKey;
        render();
      },
      onChangeWeek: (nextOffset) => {
        historyWeekOffset = Math.max(0, nextOffset);
        render();
      },
      onShowMoreHistory: () => {
        historyDaysLimit += INITIAL_HISTORY_DAYS_LIMIT;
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
      onLanguageChange: () => {
        if (headerTitleEl) headerTitleEl.textContent = t(TAB_TITLE_KEYS[currentTab]);
        render();
      },
      ...getSettingsAccountHandlers(),
      onOpenPrivacy: () => openPrivacyPolicyModal(),
      onOpenProfile: () =>
        openProfileModal(
          { name: store.getState().profile.name },
          {
            onSaveProfile: ({ name }) => {
              store.updateProfile({ name });
              render();
              showToast(t('toast.profileUpdated', { name }));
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
              showToast(t('toast.newGoal', { goal: formatVolume(dailyGoal, store.getState().settings.unit) }));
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
        historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
            applyTheme(store.getState().settings.theme);
            render();
            showToast(t('toast.dataReset'));
          }
        }),
      onStateReplaced: () => {
        selectedHistoryDayKey = store.todayKey();
        historyWeekOffset = 0;
        historyDaysLimit = INITIAL_HISTORY_DAYS_LIMIT;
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
  let swRegistration = null;
  let swRefreshing = false;
  const hadControllerOnLoad = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerOnLoad || swRefreshing) return;
    swRefreshing = true;
    window.location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && swRegistration) {
      swRegistration.update().catch(() => {});
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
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
  // Aggiorna fuso orario/lingua/endpoint del dispositivo sul server.
  if (snap?.isAuthenticated) refreshPushSubscription();
});

// Handle PWA shortcut query (?quickAdd=250 or ?quickAdd=500)
if (!isOnboardingPending) {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawQuick = params.get('quickAdd');
    if (rawQuick !== null) {
      const qty = Math.round(Number(rawQuick));
      if (Number.isFinite(qty) && qty >= 50 && qty <= 2000) {
        handleAddWater(qty, t('today.quickAccess'), 'water');
      }
      window.history.replaceState({}, '', window.location.pathname + window.location.hash);
    }
  } catch {
    // Ignore invalid URL state
  }
}
