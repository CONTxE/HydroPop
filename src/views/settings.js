import { DRINK_TYPES, getDrinkLabel } from '../drinks.js';
import { LANGUAGE_OPTIONS, getLanguage, setLanguage, t } from '../i18n.js';
import { getLocalizedLevelMeta } from '../state.js';
import { playBloop } from '../audio.js';
import { computeGoalGradientPct, escapeHtml, formatRelativeTime, formatTime, formatVolume } from '../utils/format.js';
import { showToast } from '../ui/toast.js';
import { beginDelayedAsyncAction, SPINNER_DELAY_MS } from '../ui/asyncButton.js';
import { bindRangeScrubber } from '../ui/rangeScrubber.js';
import { bindEvolutionCards, renderEvolutionCardsHtml } from '../ui/modals.js';
import {
  canShowLocalNotification,
  enablePush,
  getPushStatus,
  sendTestPush,
  showLocalTestNotification
} from '../push.js';
import { MAX_BACKUP_BYTES } from '../storage.js';

const MAX_IMPORT_BYTES = MAX_BACKUP_BYTES; // 5 MB guard against malformed oversized files
const GOAL_MIN = 1000;
const GOAL_MAX = 4500;

let syncSuccessUntil = 0;
let syncSuccessTimer = null;
let syncLoadingStartedAt = 0;
let syncSpinnerTimer = null;

function isSyncSuccessActive() {
  return Date.now() < syncSuccessUntil;
}

function renderAccountSyncSection(sync) {
  if (!sync || !sync.hasSessionHint) {
    return `
      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--primary" aria-hidden="true">cloud_sync</span>
            <h2 class="section-heading">${escapeHtml(t('settings.accountTitle'))}</h2>
          </div>
          <span class="sync-pill sync-pill--guest">${escapeHtml(t('settings.guestBadge'))}</span>
        </div>

        <div class="card-surface account-card">
          <p class="muted-sm">
            ${escapeHtml(t('settings.guestDesc'))}
          </p>
          <button type="button" class="btn-primary btn-full" id="btn-account-auth">
            ${escapeHtml(t('settings.guestBtn'))}
          </button>
          <button
            type="button"
            class="btn-secondary btn-full is-muted-disabled"
            id="btn-account-sync"
            aria-disabled="true"
            data-sync-disabled-reason="guest"
          >
            ${escapeHtml(t('settings.syncNowBtn'))}
          </button>
          <div class="accordion-reveal" id="sync-why-hint" role="status" aria-live="polite">
            <div class="accordion-reveal__inner">
              <p class="sync-why-hint" id="sync-why-hint-text"></p>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  const statusMap = {
    synced: { label: t('settings.syncSynced'), cls: 'sync-pill--synced', icon: 'cloud_done' },
    syncing: { label: t('settings.syncSyncing'), cls: 'sync-pill--syncing', icon: 'sync' },
    pending: { label: t('settings.syncPending'), cls: 'sync-pill--pending', icon: 'cloud_upload' },
    offline: { label: t('settings.syncOffline'), cls: 'sync-pill--offline', icon: 'cloud_off' },
    error: { label: t('settings.syncError'), cls: 'sync-pill--error', icon: 'sync_problem' },
    guest: { label: t('settings.guestBadge'), cls: 'sync-pill--guest', icon: 'cloud_off' }
  };
  const badge = statusMap[sync.status] || statusMap.pending;
  const lastSyncedLabel = sync.lastSyncedAt
    ? t('settings.lastSync', { time: formatRelativeTime(sync.lastSyncedAt) })
    : t('settings.firstSyncPending');
  const subText =
    sync.status === 'error' && sync.lastError
      ? sync.lastError
      : sync.status === 'offline'
        ? t('settings.offlineSyncHint')
        : lastSyncedLabel;
  const isOffline = sync.status === 'offline' || sync.isOnline === false;
  const isSyncing = sync.status === 'syncing';
  if (isSyncing) {
    if (!syncLoadingStartedAt) syncLoadingStartedAt = Date.now();
  } else {
    syncLoadingStartedAt = 0;
    clearTimeout(syncSpinnerTimer);
  }
  const showSpinnerNow = isSyncing && Date.now() - syncLoadingStartedAt >= SPINNER_DELAY_MS;
  const showSuccess = !isSyncing && !isOffline && isSyncSuccessActive();

  const syncBtnClass = [
    'btn-secondary',
    'action-feedback-btn',
    showSpinnerNow ? 'is-loading' : '',
    showSuccess ? 'is-success' : '',
    isOffline ? 'is-muted-disabled' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const syncBtnInner = isSyncing
    ? `${showSpinnerNow ? '<span class="btn-spinner" aria-hidden="true"></span>' : ''}<span>${escapeHtml(t('settings.syncingBtn'))}</span>`
    : showSuccess
      ? `<span class="material-symbols-outlined icon-filled" aria-hidden="true">check_circle</span><span>${escapeHtml(t('settings.syncedBtn'))}</span>`
      : `<span>${escapeHtml(t('settings.syncNowBtn'))}</span>`;

  return `
    <section class="settings-section">
      <div class="settings-section__head">
        <div class="settings-section__title">
          <span class="material-symbols-outlined icon-filled icon--primary" aria-hidden="true">${badge.icon}</span>
          <h2 class="section-heading">${escapeHtml(t('settings.accountTitle'))}</h2>
        </div>
        <span class="sync-pill ${badge.cls}">${escapeHtml(badge.label)}</span>
      </div>

      <div class="card-surface account-card">
        <div class="account-meta">
          <div class="account-email">${escapeHtml(sync.userEmail || t('settings.linkedAccount'))}</div>
          <div class="muted-sm">${escapeHtml(subText)}</div>
        </div>

        <div class="account-actions-row">
          <button
            type="button"
            class="${syncBtnClass}"
            id="btn-account-sync"
            ${isSyncing ? 'disabled' : ''}
            ${isOffline ? 'aria-disabled="true" data-sync-disabled-reason="offline"' : ''}
          >
            ${syncBtnInner}
          </button>
          <button type="button" class="btn-secondary" id="btn-account-logout">
            ${escapeHtml(t('settings.logoutBtn'))}
          </button>
        </div>
        <div class="accordion-reveal" id="sync-why-hint" role="status" aria-live="polite">
          <div class="accordion-reveal__inner">
            <p class="sync-why-hint" id="sync-why-hint-text"></p>
          </div>
        </div>

        <button type="button" class="callout-row callout-row--subtle hold-danger-btn" id="btn-account-delete">
          <span class="hold-danger-fill" aria-hidden="true"></span>
          <div class="callout-row__left">
            <div class="callout-badge callout-badge--danger" aria-hidden="true">
              <span class="material-symbols-outlined">delete_forever</span>
            </div>
            <div class="callout-row__text">
              <div class="callout-row__title">${escapeHtml(t('settings.deleteAccountTitle'))}</div>
              <div class="muted-sm" data-hold-sub>${escapeHtml(t('settings.deleteAccountSub'))}</div>
            </div>
          </div>
          <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
        </button>
      </div>
    </section>
  `;
}

function bindHoldToConfirm(btn, onConfirm, durationMs = 1200) {
  if (!btn || typeof onConfirm !== 'function') return;
  let holdTimer = null;
  let hintTimer = null;
  let startedAt = 0;
  let triggered = false;
  const subEl = btn.querySelector('[data-hold-sub]');
  const origSub = subEl?.textContent || '';

  const cancelHold = (showHint = false) => {
    clearTimeout(holdTimer);
    holdTimer = null;
    btn.classList.remove('is-holding');
    if (showHint && !triggered && subEl && Date.now() - startedAt < durationMs) {
      subEl.textContent = t('settings.holdToConfirm');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => {
        if (subEl.isConnected) subEl.textContent = origSub;
      }, 1400);
    }
  };

  const startHold = () => {
    if (holdTimer) return;
    triggered = false;
    startedAt = Date.now();
    clearTimeout(hintTimer);
    if (subEl) subEl.textContent = t('settings.holdToConfirm');
    btn.classList.remove('is-holding');
    void btn.offsetWidth;
    btn.classList.add('is-holding');
    holdTimer = setTimeout(() => {
      holdTimer = null;
      triggered = true;
      btn.classList.remove('is-holding');
      if (subEl) subEl.textContent = origSub;
      navigator.vibrate?.(18);
      onConfirm();
    }, durationMs);
  };

  btn.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startHold();
  });
  btn.addEventListener('pointerup', () => cancelHold(true));
  btn.addEventListener('pointerleave', () => cancelHold(false));
  btn.addEventListener('pointercancel', () => cancelHold(false));

  btn.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
      e.preventDefault();
      startHold();
    }
  });
  btn.addEventListener('keyup', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      cancelHold(true);
    }
  });
  btn.addEventListener('blur', () => cancelHold(false));
}

function bindAccountSyncActions(container, handlers) {
  const syncBtn = container.querySelector('#btn-account-sync');
  if (syncLoadingStartedAt && syncBtn?.disabled && !syncBtn.querySelector('.btn-spinner')) {
    const remaining = Math.max(0, SPINNER_DELAY_MS - (Date.now() - syncLoadingStartedAt));
    clearTimeout(syncSpinnerTimer);
    syncSpinnerTimer = setTimeout(() => {
      const liveSlot = document.getElementById('settings-account-sync-slot');
      const liveBtn = liveSlot?.querySelector('#btn-account-sync');
      if (syncLoadingStartedAt && liveBtn?.disabled && !liveBtn.querySelector('.btn-spinner')) {
        liveBtn.classList.add('is-loading');
        liveBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(t('settings.syncingBtn'))}</span>`;
      }
    }, remaining);
  }

  container.querySelector('#btn-account-auth')?.addEventListener('click', () => handlers.onOpenAuth?.('login'));
  syncBtn?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const reason = btn.dataset.syncDisabledReason;
    if (reason) {
      const hintWrap = container.querySelector('#sync-why-hint');
      const hintText = container.querySelector('#sync-why-hint-text');
      if (hintWrap && hintText) {
        hintText.textContent =
          reason === 'guest' ? t('settings.syncWhyGuest') : t('settings.syncWhyOffline');
        hintWrap.classList.add('is-open');
      }
      return;
    }

    syncLoadingStartedAt = Date.now();
    const asyncCtrl = beginDelayedAsyncAction(btn, { pendingLabel: t('settings.syncingBtn') });

    const res = await handlers.onManualSync?.();
    syncLoadingStartedAt = 0;
    clearTimeout(syncSpinnerTimer);
    if (res?.ok) {
      asyncCtrl.cancel();
      syncSuccessUntil = Date.now() + 1500;
      clearTimeout(syncSuccessTimer);
      const slot = document.getElementById('settings-account-sync-slot');
      const liveBtn = slot?.querySelector('#btn-account-sync');
      if (liveBtn) {
        liveBtn.disabled = false;
        liveBtn.classList.remove('is-loading');
        liveBtn.classList.add('is-success');
        liveBtn.innerHTML = `<span class="material-symbols-outlined icon-filled" aria-hidden="true">check_circle</span><span>${escapeHtml(t('settings.syncedBtn'))}</span>`;
      }
      syncSuccessTimer = setTimeout(() => {
        syncSuccessUntil = 0;
        const currentSlot = document.getElementById('settings-account-sync-slot');
        const currentBtn = currentSlot?.querySelector('#btn-account-sync');
        if (currentBtn && !currentBtn.classList.contains('is-loading') && !currentBtn.dataset.syncDisabledReason) {
          currentBtn.classList.remove('is-success');
          currentBtn.innerHTML = `<span>${escapeHtml(t('settings.syncNowBtn'))}</span>`;
        }
      }, 1500);
    } else if (btn.isConnected && !btn.dataset.syncDisabledReason) {
      asyncCtrl.cancel(`<span>${escapeHtml(t('settings.syncNowBtn'))}</span>`);
    }
  });
  container.querySelector('#btn-account-logout')?.addEventListener('click', () => handlers.onOpenLogout?.());
  bindHoldToConfirm(container.querySelector('#btn-account-delete'), () => handlers.onOpenDeleteAccount?.());
}

export function updateSettingsAccountSync(mainEl, sync, handlers) {
  const slot = mainEl?.querySelector('#settings-account-sync-slot');
  if (!slot) return false;
  slot.innerHTML = renderAccountSyncSection(sync);
  bindAccountSyncActions(slot, handlers);
  return true;
}

export function renderSettingsView(mainEl, store, handlers) {
  const state = store.getState();
  const { settings, profile } = state;
  const unit = settings.unit;
  const glassesApprox = Math.max(1, Math.round(state.dailyGoal / 250));
  const activityLabels = {
    light: t('settings.activityLightFull'),
    moderate: t('settings.activityModerateFull'),
    active: t('settings.activityActiveFull')
  };
  const prog = store.getProgressionStats();
  const nextLvl = prog.nextLevel ? getLocalizedLevelMeta(prog.nextLevel) : null;
  const sliderMin = Math.min(GOAL_MIN, state.dailyGoal);
  const sliderMax = Math.max(GOAL_MAX, state.dailyGoal);
  const sync = handlers.getSyncSnapshot?.() || null;
  const displayName = profile.name === 'Ospite' ? t('common.guestName') : profile.name;
  const currentLang = getLanguage();
  const glassesWord = glassesApprox === 1 ? t('onboarding.glassSingular') : t('onboarding.glassPlural');
  const isSameView = Boolean(mainEl.querySelector('[data-view="impostazioni"]'));

  mainEl.innerHTML = `
    <div class="view-stack${isSameView ? '' : ' view-fade'}" data-view="impostazioni">
      <div class="profile-card">
        <div class="profile-card__left">
          <div class="profile-avatar" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">face_6</span>
            <div class="profile-avatar__leaf">
              <span class="material-symbols-outlined icon-filled">eco</span>
            </div>
          </div>
          <div class="profile-card__body">
            <div class="profile-card__name">${escapeHtml(displayName)}</div>
            <div class="muted-sm tabular-num">${escapeHtml(t('settings.profileSub', {
              level: prog.unlockedLevel,
              days: prog.completedDays,
              dayWord: prog.completedDays === 1 ? t('common.day') : t('common.days')
            }))}</div>
          </div>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-edit-profile" aria-label="${escapeHtml(t('settings.editProfileAria'))}">
          <span class="material-symbols-outlined" aria-hidden="true">edit</span>
        </button>
      </div>

      <div id="settings-account-sync-slot">${renderAccountSyncSection(sync)}</div>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--primary" aria-hidden="true">water_full</span>
            <h2 class="section-heading">${escapeHtml(t('settings.goalSection'))}</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="goal-stepper-box">
            <span class="field-label">${escapeHtml(t('settings.dailyTarget'))}</span>
            <div class="stepper-controls">
              <button type="button" class="stepper-btn" id="btn-goal-dec" aria-label="${escapeHtml(t('onboarding.decGoalAria'))}">
                <span class="material-symbols-outlined" aria-hidden="true">remove</span>
              </button>
              <div class="stepper-readout">
                <div class="stepper-value-row">
                  <span class="hero-current hero-current--compact tabular-num" id="settings-goal-val">${formatVolume(state.dailyGoal, unit, false)}</span>
                  <span class="stepper-unit">${unit === 'oz' ? 'fl oz' : 'ml'}</span>
                </div>
                <span class="muted-sm tabular-num" id="settings-goal-glasses">${escapeHtml(t('onboarding.glassesApprox', { count: glassesApprox, word: glassesWord }))}</span>
              </div>
              <button type="button" class="stepper-btn" id="btn-goal-inc" aria-label="${escapeHtml(t('onboarding.incGoalAria'))}">
                <span class="material-symbols-outlined" aria-hidden="true">add</span>
              </button>
            </div>
            <div class="range-scrubber-wrap">
              <div class="range-scrubber-bubble tabular-num" id="settings-goal-bubble" aria-hidden="true"></div>
              <input
                id="settings-goal-range"
                class="goal-range"
                type="range"
                min="${sliderMin}"
                max="${sliderMax}"
                step="50"
                value="${state.dailyGoal}"
                aria-label="${escapeHtml(t('onboarding.rangeAria'))}"
              />
            </div>
          </div>

          <button type="button" class="callout-row" id="btn-smart-calc">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--primary" aria-hidden="true">
                <span class="material-symbols-outlined">magic_button</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">${escapeHtml(t('settings.recalcTitle'))}</div>
                <div class="muted-sm tabular-num">${profile.weightKg} kg — ${escapeHtml(activityLabels[profile.activity] || activityLabels.moderate)}</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>

          <details class="glass-accordion drink-factors-accordion">
            <summary class="glass-accordion__summary">
              <span class="field-label">${escapeHtml(t('settings.drinkFactors'))}</span>
              <span class="material-symbols-outlined glass-accordion__chevron" aria-hidden="true">expand_more</span>
            </summary>
            <div class="glass-accordion__inner">
              <div class="drink-chips drink-chips--static">
                ${DRINK_TYPES.map(
                  (d) => `
                  <span class="drink-chip drink-chip--info">
                    <span class="material-symbols-outlined icon-filled" aria-hidden="true">${d.icon}</span>
                    <span>${escapeHtml(getDrinkLabel(d.id))} ${Math.round(d.factor * 100)}%</span>
                  </span>
                `
                ).join('')}
              </div>
            </div>
          </details>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--secondary" aria-hidden="true">schedule</span>
            <h2 class="section-heading">${escapeHtml(t('settings.remindersSection'))}</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="toggle-row">
            <div class="toggle-row__text">
              <label class="toggle-row__title" for="toggle-reminders">${escapeHtml(t('settings.smartRemindersTitle'))}</label>
              <div class="muted-sm">${escapeHtml(t('settings.smartRemindersDesc'))}</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="toggle-reminders" ${settings.smartReminders ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>

          <div class="push-card" id="push-card" aria-live="polite">
            <div class="push-card__text">
              <div class="toggle-row__title">${escapeHtml(t('settings.pushTitle'))}</div>
              <div class="muted-sm" id="push-status-text">…</div>
            </div>
            <div class="account-actions-row">
              <button type="button" class="btn-secondary" id="btn-push-enable" hidden>
                ${escapeHtml(t('settings.pushEnableBtn'))}
              </button>
              <button type="button" class="btn-secondary" id="btn-push-local-test" hidden>
                ${escapeHtml(t('settings.pushLocalTestBtn'))}
              </button>
              <button type="button" class="btn-secondary" id="btn-push-test" hidden>
                ${escapeHtml(t('settings.pushTestBtn'))}
              </button>
            </div>
          </div>

          <div class="time-grid">
            <label class="time-card">
              <span class="time-card__head time-card__head--wake">
                <span class="material-symbols-outlined icon-filled" aria-hidden="true">wb_sunny</span>
                <span>${escapeHtml(t('settings.wake'))}</span>
              </span>
              <input type="time" class="time-input tabular-num" id="input-wake" value="${escapeHtml(settings.wakeTime)}" />
              <span class="muted-sm">${escapeHtml(t('settings.wakeSub'))}</span>
            </label>
            <label class="time-card">
              <span class="time-card__head time-card__head--sleep">
                <span class="material-symbols-outlined icon-filled" aria-hidden="true">bedtime</span>
                <span>${escapeHtml(t('settings.sleep'))}</span>
              </span>
              <input type="time" class="time-input tabular-num" id="input-sleep" value="${escapeHtml(settings.sleepTime)}" />
              <span class="muted-sm">${escapeHtml(t('settings.sleepSub'))}</span>
            </label>
          </div>

          <div class="field-group">
            <span class="field-label">${escapeHtml(t('settings.intervalLabel'))}</span>
            <div class="segmented" role="radiogroup" aria-label="${escapeHtml(t('settings.intervalAria'))}">
              ${[
                { min: 60, label: t('settings.interval60') },
                { min: 90, label: t('settings.interval90') },
                { min: 120, label: t('settings.interval120') }
              ]
                .map((opt) => {
                  const active = settings.intervalMinutes === opt.min;
                  return `
                    <button
                      type="button"
                      class="segmented__btn ${active ? 'is-active' : ''}"
                      role="radio"
                      aria-checked="${active}"
                      data-interval="${opt.min}"
                    >
                      ${escapeHtml(opt.label)}
                    </button>
                  `;
                })
                .join('')}
            </div>
            <span class="field-hint">${escapeHtml(t('settings.mobileHint'))}</span>
          </div>

          <div class="callout-row callout-row--static">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--secondary" aria-hidden="true">
                <span class="material-symbols-outlined">music_note</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">${escapeHtml(t('settings.soundTitle'))}</div>
                <div class="muted-sm">${escapeHtml(settings.soundEnabled ? t('settings.soundActiveSub') : t('settings.soundOffSub'))}</div>
              </div>
            </div>
            <button type="button" class="icon-circle-btn icon-circle-btn--surface" id="btn-test-sound" aria-label="${escapeHtml(t('settings.soundPreviewAria'))}">
              <span class="material-symbols-outlined" aria-hidden="true">play_arrow</span>
            </button>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled icon--tertiary" aria-hidden="true">auto_awesome</span>
            <h2 class="section-heading">${escapeHtml(t('settings.galleryTitle'))}</h2>
          </div>
          <span class="pill-metric tabular-num">${prog.completedDays} ${escapeHtml(prog.completedDays === 1 ? t('common.day') : t('common.days'))}</span>
        </div>
        <p class="section-caption">
          ${escapeHtml(t('settings.galleryDesc'))}
        </p>

        <div class="xp-card xp-card--static">
          <div class="xp-card__top">
            <span class="xp-card__label">
              ${escapeHtml(
                nextLvl
                  ? t('settings.nextMascot', { level: nextLvl.level, name: nextLvl.name })
                  : t('settings.allMascotsUnlocked')
              )}
            </span>
            <span class="xp-card__pct tabular-num">
              ${escapeHtml(nextLvl ? t('settings.daysShortCount', { done: prog.completedDays, req: nextLvl.daysRequired }) : t('settings.daysShortTotal', { done: prog.completedDays }))}
            </span>
          </div>
          <div class="xp-bar-track" aria-hidden="true">
            <div class="xp-bar-fill" style="width:${computeGoalGradientPct(prog.progressToNextPct)}%"></div>
          </div>
        </div>

        <div class="mascot-grid">
          ${renderEvolutionCardsHtml(state, prog)}
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon--muted" aria-hidden="true">tune</span>
            <h2 class="section-heading">${escapeHtml(t('settings.prefsSection'))}</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="toggle-row toggle-row--stack">
            <div class="toggle-row__text">
              <label class="toggle-row__title" for="select-language">${escapeHtml(t('settings.languageTitle'))}</label>
              <div class="muted-sm">${escapeHtml(t('settings.languageDesc'))}</div>
            </div>
            <select id="select-language" class="field-input" aria-label="${escapeHtml(t('settings.languageAria'))}">
              ${LANGUAGE_OPTIONS.map(
                (opt) => `<option value="${opt.code}" ${currentLang === opt.code ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
              ).join('')}
            </select>
          </div>

          <div class="toggle-row">
            <div class="toggle-row__text">
              <div class="toggle-row__title">${escapeHtml(t('settings.themeTitle'))}</div>
              <div class="muted-sm">${escapeHtml(t('settings.themeDesc'))}</div>
            </div>
            <div class="theme-switch-group">
              ${(() => {
                const themePref = settings.theme || 'system';
                const isDarkActive =
                  themePref === 'dark' ||
                  (themePref === 'system' &&
                    typeof document !== 'undefined' &&
                    document.documentElement.dataset.theme === 'dark');
                return `
                  <button
                    type="button"
                    class="theme-pill-switch ${isDarkActive ? 'is-dark' : ''}"
                    id="btn-theme-pill"
                    role="switch"
                    aria-checked="${isDarkActive}"
                    aria-label="${escapeHtml(t('settings.themeTitle'))}"
                  >
                    <span class="theme-pill-switch__track" aria-hidden="true">
                      <span class="theme-pill-switch__icon theme-pill-switch__icon--sun material-symbols-outlined icon-filled">light_mode</span>
                      <span class="theme-pill-switch__icon theme-pill-switch__icon--moon material-symbols-outlined icon-filled">dark_mode</span>
                      <span class="theme-pill-switch__thumb">
                        <span class="material-symbols-outlined icon-filled">${isDarkActive ? 'dark_mode' : 'light_mode'}</span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="theme-auto-chip ${themePref === 'system' ? 'is-active' : ''}"
                    data-theme-opt="system"
                    aria-pressed="${themePref === 'system'}"
                  >
                    ${escapeHtml(t('onboarding.themeSystem'))}
                  </button>
                `;
              })()}
            </div>
          </div>

          <div class="toggle-row">
            <div class="toggle-row__text">
              <div class="toggle-row__title">${escapeHtml(t('settings.unitTitle'))}</div>
              <div class="muted-sm">${escapeHtml(t('settings.unitDesc'))}</div>
            </div>
            <div class="segmented segmented--2 segmented--compact" role="radiogroup" aria-label="${escapeHtml(t('settings.unitTitle'))}">
              <button type="button" class="segmented__btn ${unit === 'ml' ? 'is-active' : ''}" role="radio" aria-checked="${unit === 'ml'}" data-unit="ml">ml</button>
              <button type="button" class="segmented__btn ${unit === 'oz' ? 'is-active' : ''}" role="radio" aria-checked="${unit === 'oz'}" data-unit="oz">fl oz</button>
            </div>
          </div>

          <div class="toggle-row">
            <div class="toggle-row__text">
              <label class="toggle-row__title" for="toggle-sound">${escapeHtml(t('settings.soundsTitle'))}</label>
              <div class="muted-sm">${escapeHtml(t('settings.soundsDesc'))}</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="toggle-sound" ${settings.soundEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>

          <button type="button" class="callout-row callout-row--subtle liquid-copy-btn" id="btn-export-backup">
            <span class="liquid-copy-fill" aria-hidden="true"></span>
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--mint" aria-hidden="true">
                <span class="material-symbols-outlined">download</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">${escapeHtml(t('settings.exportTitle'))}</div>
                <div class="muted-sm">${escapeHtml(t('settings.exportSub'))}</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>

          <button type="button" class="callout-row callout-row--subtle" id="btn-import-backup">
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--tertiary" aria-hidden="true">
                <span class="material-symbols-outlined">upload_file</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">${escapeHtml(t('settings.importTitle'))}</div>
                <div class="muted-sm">${escapeHtml(t('settings.importSub'))}</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>
          <input type="file" id="input-import-file" accept="application/json,.json" hidden />

          <button type="button" class="callout-row callout-row--subtle hold-danger-btn" id="btn-reset-demo">
            <span class="hold-danger-fill" aria-hidden="true"></span>
            <div class="callout-row__left">
              <div class="callout-badge callout-badge--danger" aria-hidden="true">
                <span class="material-symbols-outlined">restart_alt</span>
              </div>
              <div class="callout-row__text">
                <div class="callout-row__title">${escapeHtml(t('settings.resetTitle'))}</div>
                <div class="muted-sm tabular-num" data-hold-sub>${escapeHtml(t('settings.lastSaved', { time: formatTime(state.lastSavedAt) }))}</div>
              </div>
            </div>
            <span class="material-symbols-outlined callout-row__chevron" aria-hidden="true">chevron_right</span>
          </button>
        </div>
      </section>

      <footer class="app-footer">
        <div class="footer-version">
          <span class="material-symbols-outlined" aria-hidden="true">water_drop</span>
          <span>HydroPop PWA</span>
        </div>
        <span class="muted-sm">${escapeHtml(t('settings.footerTagline'))}</span>
        <button type="button" class="text-link-btn footer-privacy-link" id="btn-open-privacy">
          ${escapeHtml(t('settings.privacyPolicy'))}
        </button>
      </footer>
    </div>
  `;

  const updateGoal = (nextMl) => {
    const rounded = Math.round(nextMl / 50) * 50;
    store.setBaseDailyGoal(rounded);
    store.syncLevelUnlocks();
    handlers.onRefresh();
  };

  mainEl.querySelector('#btn-goal-dec')?.addEventListener('click', () => updateGoal(store.getState().dailyGoal - 100));
  mainEl.querySelector('#btn-goal-inc')?.addEventListener('click', () => updateGoal(store.getState().dailyGoal + 100));

  const rangeEl = mainEl.querySelector('#settings-goal-range');
  const bubbleEl = mainEl.querySelector('#settings-goal-bubble');
  bindRangeScrubber(rangeEl, bubbleEl, (val) => formatVolume(val, store.getState().settings.unit));
  rangeEl?.addEventListener('input', (e) => {
    const nextGoal = store.setBaseDailyGoal(Number(e.target.value));
    const valEl = mainEl.querySelector('#settings-goal-val');
    const glassesEl = mainEl.querySelector('#settings-goal-glasses');
    if (valEl) valEl.textContent = formatVolume(nextGoal, store.getState().settings.unit, false);
    if (glassesEl) {
      const g = Math.max(1, Math.round(nextGoal / 250));
      const word = g === 1 ? t('onboarding.glassSingular') : t('onboarding.glassPlural');
      glassesEl.textContent = t('onboarding.glassesApprox', { count: g, word });
    }
  });
  rangeEl?.addEventListener('change', () => {
    store.syncLevelUnlocks();
    handlers.onRefresh();
  });

  mainEl.querySelector('#btn-edit-profile')?.addEventListener('click', handlers.onOpenProfile);
  mainEl.querySelector('#btn-smart-calc')?.addEventListener('click', handlers.onOpenLifestyle);

  const isLoggedIn = () => Boolean(handlers.getSyncSnapshot?.()?.hasSessionHint);

  async function refreshPushCard() {
    const textEl = mainEl.querySelector('#push-status-text');
    const enableBtn = mainEl.querySelector('#btn-push-enable');
    const testBtn = mainEl.querySelector('#btn-push-test');
    const localBtn = mainEl.querySelector('#btn-push-local-test');
    if (!textEl || !enableBtn || !testBtn || !localBtn) return;
    const deviceStatus = await getPushStatus();
    const status = isLoggedIn() ? deviceStatus : 'guest';
    localBtn.hidden = !canShowLocalNotification();
    const textKey = {
      guest: 'settings.pushStatusGuest',
      'needs-install': 'settings.pushStatusNeedsInstall',
      unsupported: 'settings.pushStatusUnsupported',
      denied: 'settings.pushStatusDenied',
      default: 'settings.pushStatusOff',
      'granted-unsubscribed': 'settings.pushStatusOff',
      subscribed: 'settings.pushStatusOn'
    }[status];
    textEl.textContent = t(textKey);
    enableBtn.hidden = !(status === 'default' || status === 'granted-unsubscribed');
    testBtn.hidden = status !== 'subscribed';
  }

  async function handleEnablePush() {
    // enablePush chiama requestPermission come primo await: resta dentro il gesto (iOS).
    const res = await enablePush();
    if (res.ok) showToast(t('toast.pushEnabled'));
    else if (res.reason === 'denied') showToast(t('toast.pushDenied'), 'error');
    else if (res.reason === 'needs-install') showToast(t('settings.pushStatusNeedsInstall'));
    else if (res.reason === 'unsupported') showToast(t('settings.pushStatusUnsupported'));
    else showToast(t('toast.pushError'), 'error');
    await refreshPushCard();
    return res.ok;
  }

  refreshPushCard();

  mainEl.querySelector('#btn-push-enable')?.addEventListener('click', handleEnablePush);

  mainEl.querySelector('#btn-push-local-test')?.addEventListener('click', async () => {
    const res = await showLocalTestNotification(t('toast.pushLocalTitle'), t('toast.pushLocalBody'));
    if (!res.ok) {
      if (res.reason === 'denied') showToast(t('toast.pushDenied'), 'error');
      else if (res.reason === 'needs-install') showToast(t('settings.pushStatusNeedsInstall'));
      else showToast(t('toast.pushError'), 'error');
    }
    refreshPushCard();
  });

  mainEl.querySelector('#btn-push-test')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await sendTestPush({ delaySeconds: 10 });
      const ok = Boolean(res?.scheduled || res?.sent);
      showToast(ok ? t('toast.pushTestScheduled') : t('toast.pushTestFailed'), ok ? undefined : 'error');
    } catch (err) {
      console.warn('[HydroPop push] test failed', err);
      showToast(t('toast.pushTestFailed'), 'error');
    } finally {
      btn.disabled = false;
      refreshPushCard();
    }
  });

  mainEl.querySelector('#toggle-reminders')?.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    store.updateSettings({ smartReminders: enabled });
    if (enabled && isLoggedIn() && 'Notification' in window) {
      // Permesso da chiedere: niente await prima, così su iOS resta dentro il gesto.
      if (Notification.permission === 'default') {
        await handleEnablePush();
        return;
      }
      if (Notification.permission === 'granted' && (await getPushStatus()) !== 'subscribed') {
        await handleEnablePush();
        return;
      }
    }
    showToast(enabled ? t('toast.remindersActive') : t('toast.remindersOff'));
  });

  mainEl.querySelector('#input-wake')?.addEventListener('change', (e) => {
    if (e.target.value) {
      store.updateSettings({ wakeTime: e.target.value });
    }
  });
  mainEl.querySelector('#input-sleep')?.addEventListener('change', (e) => {
    if (e.target.value) {
      store.updateSettings({ sleepTime: e.target.value });
    }
  });

  mainEl.querySelectorAll('[data-interval]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = store.updateSettings({ intervalMinutes: Number(btn.dataset.interval) });
      handlers.onRefresh();
      showToast(t('toast.intervalUpdated', { min: updated.intervalMinutes }));
    });
  });

  mainEl.querySelector('#btn-test-sound')?.addEventListener('click', () => {
    playBloop(true);
    showToast(
      store.getState().settings.soundEnabled
        ? t('toast.soundPlayed')
        : t('toast.soundPlayedMuted')
    );
  });

  bindEvolutionCards(mainEl, {
    onSelectMascot: handlers.onSelectMascot
  });

  mainEl.querySelector('#select-language')?.addEventListener('change', (e) => {
    const nextLang = setLanguage(e.target.value);
    const opt = LANGUAGE_OPTIONS.find((item) => item.code === nextLang);
    handlers.onLanguageChange?.(nextLang);
    showToast(t('toast.languageSet', { language: opt ? opt.label : nextLang }));
  });

  const themePill = mainEl.querySelector('#btn-theme-pill');
  const autoChip = mainEl.querySelector('[data-theme-opt="system"]');
  const syncThemePillVisual = (isDark, isSystem) => {
    if (themePill) {
      themePill.classList.toggle('is-dark', isDark);
      themePill.setAttribute('aria-checked', String(isDark));
      themePill.classList.remove('is-switching');
      void themePill.offsetWidth;
      themePill.classList.add('is-switching');
      clearTimeout(themePill._switchTimer);
      themePill._switchTimer = setTimeout(() => themePill.classList.remove('is-switching'), 220);
      const thumbIcon = themePill.querySelector('.theme-pill-switch__thumb .material-symbols-outlined');
      if (thumbIcon) thumbIcon.textContent = isDark ? 'dark_mode' : 'light_mode';
    }
    if (autoChip) {
      autoChip.classList.toggle('is-active', isSystem);
      autoChip.setAttribute('aria-pressed', String(isSystem));
    }
  };

  themePill?.addEventListener('click', () => {
    const currentlyDark = document.documentElement.dataset.theme === 'dark';
    const nextTheme = currentlyDark ? 'light' : 'dark';
    const updated = store.updateSettings({ theme: nextTheme });
    handlers.onThemeChange?.(updated.theme);
    syncThemePillVisual(nextTheme === 'dark', false);
    showToast(
      t('toast.themeSet', {
        theme: nextTheme === 'dark' ? t('onboarding.themeDark') : t('onboarding.themeLight')
      })
    );
  });

  autoChip?.addEventListener('click', () => {
    const updated = store.updateSettings({ theme: 'system' });
    handlers.onThemeChange?.(updated.theme);
    const resolvedDark = document.documentElement.dataset.theme === 'dark';
    syncThemePillVisual(resolvedDark, true);
    showToast(t('toast.themeSet', { theme: t('onboarding.themeSystem') }));
  });

  mainEl.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = store.updateSettings({ unit: btn.dataset.unit });
      handlers.onRefresh();
      showToast(t('toast.unitSet', { unit: updated.unit === 'oz' ? 'fl oz' : 'ml' }));
    });
  });

  mainEl.querySelector('#toggle-sound')?.addEventListener('change', (e) => {
    const updated = store.updateSettings({ soundEnabled: e.target.checked });
    handlers.onRefresh();
    showToast(updated.soundEnabled ? t('toast.soundsOn') : t('toast.soundsOff'));
  });

  mainEl.querySelector('#btn-export-backup')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.exportBusy === '1') return;
    btn.dataset.exportBusy = '1';

    const badgeEl = btn.querySelector('.callout-badge');
    const titleEl = btn.querySelector('.callout-row__title');
    const origBadgeHtml = badgeEl?.innerHTML || '';
    const origTitle = titleEl?.textContent || t('settings.exportTitle');

    const json = store.exportBackupJson();
    navigator.clipboard?.writeText?.(json).catch(() => {});
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hydropop-backup-${store.todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(t('toast.backupExported'));

    btn.classList.add('is-copied');
    if (badgeEl) {
      badgeEl.innerHTML = '<span class="material-symbols-outlined icon-filled" aria-hidden="true">check_circle</span>';
    }
    if (titleEl) titleEl.textContent = t('settings.copiedBtn');

    clearTimeout(btn._exportTimer);
    btn._exportTimer = setTimeout(() => {
      btn.classList.remove('is-copied');
      if (badgeEl) badgeEl.innerHTML = origBadgeHtml;
      if (titleEl) titleEl.textContent = origTitle;
      delete btn.dataset.exportBusy;
    }, 1500);
  });

  const fileInput = mainEl.querySelector('#input-import-file');
  mainEl.querySelector('#btn-import-backup')?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error(t('toast.backupTooLarge'));
      }
      const text = await file.text();
      store.importBackupJson(text);
      handlers.onStateReplaced();
      showToast(t('toast.backupImported'));
    } catch (err) {
      showToast(err?.message || t('toast.backupReadError'), 'error');
    } finally {
      fileInput.value = '';
    }
  });

  bindHoldToConfirm(mainEl.querySelector('#btn-reset-demo'), () => handlers.onOpenReset?.());
  bindAccountSyncActions(mainEl, handlers);
  mainEl.querySelector('#btn-open-privacy')?.addEventListener('click', () => handlers.onOpenPrivacy?.());
}
