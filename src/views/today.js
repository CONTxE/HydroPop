import {
  DRINK_TYPES,
  formatLocalizedQuickSipLabel,
  getDrinkLabel,
  getDrinkMeta,
  getPresetLabel,
  getQuickPresets
} from '../drinks.js';
import { t } from '../i18n.js';
import {
  URINE_CHECK_LEVELS,
  getLocalizedLevelMeta,
  getLocalizedUrineCheck
} from '../state.js';
import { computeFillY, getFaceBand, getFaceMarkup, getFaceScale, getFaceYOffset, renderMascotSVG } from '../mascots.js';
import { attachMascotInteractions } from '../physics.js';
import { renderContainerSvg } from '../ui/drinkIcons.js';
import { computeGoalGradientPct, escapeHtml, formatRelativeTime, formatTime, formatTodayDate, formatVolume } from '../utils/format.js';

export const MAX_TAP_DRAG_PX = 8;

/**
 * Binds a scroll-safe click handler: never fires on pointerdown/touchstart,
 * relies on native click, and cancels activation if pointer moved > 8px or was cancelled.
 */
export function bindScrollSafeClick(el, onActivate, { maxDragPx = MAX_TAP_DRAG_PX } = {}) {
  if (!el || typeof onActivate !== 'function') return;
  let pointerStart = null;
  let hadPointerGesture = false;
  let movedTooFar = false;
  let resetTimer = null;

  const scheduleReset = () => {
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      hadPointerGesture = false;
      movedTooFar = false;
      pointerStart = null;
    }, 120);
  };

  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearTimeout(resetTimer);
    hadPointerGesture = true;
    movedTooFar = false;
    pointerStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });

  el.addEventListener('pointermove', (e) => {
    if (!pointerStart || e.pointerId !== pointerStart.id || movedTooFar) return;
    const dx = e.clientX - pointerStart.x;
    const dy = e.clientY - pointerStart.y;
    if (Math.hypot(dx, dy) > maxDragPx) {
      movedTooFar = true;
    }
  });

  el.addEventListener('pointercancel', (e) => {
    if (pointerStart && e.pointerId === pointerStart.id) {
      pointerStart = null;
      movedTooFar = true;
      scheduleReset();
    }
  });

  el.addEventListener('pointerup', (e) => {
    if (pointerStart && e.pointerId === pointerStart.id) {
      pointerStart = null;
      if (movedTooFar) scheduleReset();
    }
  });

  el.addEventListener('click', (e) => {
    clearTimeout(resetTimer);
    const cancelledByDrag = hadPointerGesture && movedTooFar;
    hadPointerGesture = false;
    movedTooFar = false;
    pointerStart = null;
    if (cancelledByDrag || el.disabled) return;
    onActivate(e);
  });
}

function renderQuickGridHtml(drinkId, unit) {
  return getQuickPresets(drinkId)
    .map((p) => {
      const pName = getPresetLabel(p);
      return `
      <button type="button" class="quick-btn ${p.cls}" data-add-ml="${p.ml}" data-add-label="${escapeHtml(pName)}">
        <span class="quick-btn__surface">
          <span class="quick-btn__icon" aria-hidden="true">
            ${renderContainerSvg(p.kind, drinkId, 'drink-svg')}
          </span>
          <span class="quick-btn__amount tabular-num">+${formatVolume(p.ml, unit, false)}</span>
          <span class="quick-btn__name">${escapeHtml(pName)}</span>
        </span>
      </button>
    `;
    })
    .join('');
}

function computeTodayMetrics(store) {
  const state = store.getState();
  const unit = state.settings.unit;
  const goalMl = Math.max(1, Number(store.getEffectiveDailyGoal()) || 2500);
  const todayLogs = store.getDayLogs();
  const rawTotalMl = Number(store.getDayTotalMl());
  const totalMl = Number.isFinite(rawTotalMl) && rawTotalMl > 0 ? rawTotalMl : 0;
  const percent = Math.max(0, Math.round((totalMl / goalMl) * 100));
  const remainingMl = Math.max(0, goalMl - totalMl);
  const surplusMl = Math.max(0, totalMl - goalMl);
  const streak = store.calculateStreak();
  const lastLog = todayLogs[todayLogs.length - 1] || null;
  const selectedDrink = getDrinkMeta(state.settings.selectedDrink);
  const todayCheck = store.getDayUrineCheck();
  const suggestion = store.getAdaptiveGoalSuggestion();
  const showPrompt = store.shouldShowUrinePrompt();
  const pace = store.getHydrationPace();
  const intensityActive = store.hasTodayIntensityBonus();
  const prog = store.getProgressionStats();
  const activeLvl = getLocalizedLevelMeta(state.selectedMascot);
  const nextLvl = prog.nextLevel ? getLocalizedLevelMeta(prog.nextLevel) : null;

  const levelProgressText = nextLvl
    ? t('today.xpProgress', {
        level: prog.unlockedLevel,
        done: prog.completedDays,
        req: nextLvl.daysRequired,
        next: nextLvl.shortName
      })
    : t('today.xpAllUnlocked', { level: prog.unlockedLevel });

  let messageHtml;
  if (totalMl === 0) {
    messageHtml = t('today.msgZero', { goal: escapeHtml(formatVolume(goalMl, unit)) });
  } else if (surplusMl > 0) {
    messageHtml = t('today.msgSurplus', { surplus: escapeHtml(formatVolume(surplusMl, unit)) });
  } else if (remainingMl === 0) {
    messageHtml = t('today.msgReached');
  } else {
    messageHtml = t('today.msgRemaining', { remaining: escapeHtml(formatVolume(remainingMl, unit)) });
  }

  return {
    unit,
    goalMl,
    todayLogs,
    totalMl,
    percent,
    remainingMl,
    surplusMl,
    streak,
    lastLog,
    selectedDrink,
    todayCheck,
    suggestion,
    showPrompt,
    pace,
    intensityActive,
    prog,
    activeLvl,
    levelProgressText,
    messageHtml
  };
}

export function renderTodayView(mainEl, store, handlers) {
  const state = store.getState();
  const m = computeTodayMetrics(store);
  const reached = m.percent >= 100;
  const displayName = state.profile.name === 'Ospite' ? t('common.guestName') : state.profile.name;
  const todayCheckMeta = m.todayCheck ? getLocalizedUrineCheck(m.todayCheck.level) : null;
  const followupMeta = handlers.pendingQuickRehydrate
    ? getLocalizedUrineCheck(handlers.pendingQuickRehydrate)
    : null;

  mainEl.innerHTML = `
    <div class="view-stack view-fade" data-view="oggi">
      <div class="greeting-row">
        <div class="greeting-copy">
          <p class="date-caption">${escapeHtml(formatTodayDate())}</p>
          <h2 class="headline-md">${escapeHtml(t('today.greeting', { name: displayName }))}</h2>
        </div>
        <button type="button" class="goal-pill" id="btn-go-goal" aria-label="${escapeHtml(t('today.goalPillAria', { goal: formatVolume(m.goalMl, m.unit) }))}">
          <span class="material-symbols-outlined icon-filled" aria-hidden="true">flag</span>
          <span class="tabular-num">${formatVolume(m.goalMl, m.unit)}</span>
        </button>
      </div>

      <section class="hero-card ${reached ? 'is-reached' : ''}" id="today-hero-card" aria-label="${escapeHtml(t('today.heroAria'))}">
        <div class="hero-top-row">
          <button type="button" class="hero-level-pill" id="btn-open-evolution">
            <span class="material-symbols-outlined icon-filled" aria-hidden="true">auto_awesome</span>
            <span>${escapeHtml(t('common.levelShort'))} ${m.activeLvl.level} ${escapeHtml(m.activeLvl.shortName)}</span>
            <span class="material-symbols-outlined" aria-hidden="true">expand_more</span>
          </button>
          <div class="progress-badge ${reached ? 'is-reached' : ''}" id="today-progress-badge">
            <span class="material-symbols-outlined icon-filled" aria-hidden="true">${reached ? 'verified' : 'water_drop'}</span>
            <span class="tabular-num" id="today-percent-text">${m.percent}%</span>
          </div>
        </div>

        <div class="mascot-stage" id="mascot-stage" data-face-band="${getFaceBand(m.percent)}" role="button" tabindex="0" aria-label="${escapeHtml(t('today.mascotAria', { name: m.activeLvl.name, percent: m.percent }))}">
          <div class="hero-celebration-ring" id="hero-celebration-ring" aria-hidden="true"></div>
          <div class="mascot-delta-host" id="mascot-delta-host" aria-hidden="true"></div>
          <div class="mascot-shadow" aria-hidden="true"></div>
          ${renderMascotSVG(state.selectedMascot, m.percent, 'hero')}
        </div>

        <div class="hero-metrics">
          <div class="hero-numbers">
            <span class="hero-current tabular-num" id="today-current">${formatVolume(m.totalMl, m.unit, false)}</span>
            <span class="hero-target tabular-num" id="today-target">/ ${formatVolume(m.goalMl, m.unit)}</span>
          </div>
          <div class="xp-bar-track hero-goal-track" aria-hidden="true">
            <div class="xp-bar-fill hero-goal-fill" id="today-goal-bar-fill" style="width:${computeGoalGradientPct(m.percent)}%"></div>
          </div>
          <p class="hero-message" id="today-message">${m.messageHtml}</p>
          <div
            class="pace-pill ${m.pace.inWindow && !reached ? (m.pace.status === 'behind' ? 'pace-pill--behind' : 'pace-pill--ok') : ''}"
            id="today-pace-pill"
            ${m.pace.inWindow && !reached ? '' : 'hidden'}
          >
            <span class="pace-pill__dot" aria-hidden="true"></span>
            <span id="today-pace-text">${escapeHtml(
              m.pace.status === 'behind'
                ? t('today.paceBehind', { behind: formatVolume(m.pace.behindMl, m.unit) })
                : t('today.paceOk')
            )}</span>
          </div>
        </div>

        <button type="button" class="xp-card" id="btn-xp-evolution">
          <div class="xp-card__top">
            <span class="xp-card__label" id="today-xp-label">${escapeHtml(m.levelProgressText)}</span>
            <span class="xp-card__pct tabular-num" id="today-xp-pct">${m.prog.progressToNextPct}%</span>
          </div>
          <div class="xp-bar-track" aria-hidden="true">
            <div class="xp-bar-fill" id="today-xp-fill" style="width:${computeGoalGradientPct(m.prog.progressToNextPct)}%"></div>
          </div>
        </button>
      </section>

      <section class="kpi-grid" aria-label="${escapeHtml(t('today.kpiAria'))}">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon--fire" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">local_fire_department</span>
          </div>
          <div class="kpi-body">
            <div class="kpi-value tabular-num" id="today-streak-val">${m.streak} ${escapeHtml(m.streak === 1 ? t('common.day') : t('common.days'))}</div>
            <div class="kpi-label">${escapeHtml(t('today.streakLabel'))}</div>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon--clock" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">schedule</span>
          </div>
          <div class="kpi-body">
            <div class="kpi-value" id="today-last-sip">${escapeHtml(formatRelativeTime(m.lastLog?.timestamp, store.now()))}</div>
            <div class="kpi-label">${escapeHtml(t('today.lastSipLabel'))}</div>
          </div>
        </div>
      </section>

      ${
        m.showPrompt && !followupMeta
          ? `
            <div class="urine-prompt-banner" id="urine-prompt-banner" role="region" aria-label="${escapeHtml(t('today.urinePromptAria'))}">
              <div class="urine-prompt-banner__head">
                <p class="urine-prompt-banner__text">${escapeHtml(t('today.urinePromptText'))}</p>
                <button type="button" class="urine-prompt-no-btn" id="btn-urine-prompt-no">${escapeHtml(t('today.urinePromptNo'))}</button>
              </div>
              <div class="urine-prompt-dots" role="group" aria-label="${escapeHtml(t('today.urinePromptColorsAria'))}">
                ${URINE_CHECK_LEVELS.map((rawLvl) => {
                  const lvl = getLocalizedUrineCheck(rawLvl);
                  return `
                  <button
                    type="button"
                    class="urine-prompt-dot-btn"
                    data-prompt-color="${lvl.id}"
                    aria-label="${escapeHtml(lvl.name)} (${escapeHtml(lvl.status)})"
                    title="${escapeHtml(lvl.name)}"
                  >
                    <span class="urine-prompt-dot" style="background:${lvl.color}"></span>
                  </button>
                `;
                }).join('')}
              </div>
            </div>
          `
          : ''
      }

      ${
        followupMeta
          ? `
            <div class="urine-followup-banner" id="urine-followup-banner">
              <div class="urine-followup-banner__copy">
                <span class="liquid-check-pill__dot" style="background:${followupMeta.color}" aria-hidden="true"></span>
                <span>${t('today.urineFollowupText', { status: escapeHtml(followupMeta.status) })}</span>
              </div>
              <div class="urine-followup-banner__actions">
                <button type="button" class="btn-primary btn-sm" id="btn-urine-quick-add">
                  +${followupMeta.actionMl} ml
                </button>
                <button type="button" class="icon-circle-btn" id="btn-urine-followup-close" aria-label="${escapeHtml(t('today.closeHintAria'))}">
                  <span class="material-symbols-outlined" aria-hidden="true">close</span>
                </button>
              </div>
            </div>
          `
          : ''
      }

      ${
        m.suggestion
          ? `
            <div class="adaptive-goal-card" id="adaptive-goal-card" role="region" aria-label="${escapeHtml(t('today.adaptiveAria'))}">
              <div class="adaptive-goal-card__head">
                <span class="adaptive-goal-card__icon" aria-hidden="true">
                  <span class="material-symbols-outlined icon-filled">auto_awesome</span>
                </span>
                <p class="adaptive-goal-card__msg">
                  ${
                    m.suggestion.type === 'increase'
                      ? t('today.adaptiveIncreaseMsg', { total: escapeHtml(formatVolume(m.suggestion.totalMl, m.unit)) })
                      : t('today.adaptiveDecreaseMsg')
                  }
                </p>
              </div>
              <div class="adaptive-goal-card__actions">
                ${
                  m.suggestion.type === 'increase'
                    ? `
                      <button type="button" class="btn-primary adaptive-btn" data-adaptive-action="increase_base">
                        ${escapeHtml(t('today.adaptiveIncreaseBase', { goal: formatVolume(m.suggestion.suggestedBaseGoal, m.unit) }))}
                      </button>
                      <button type="button" class="btn-secondary adaptive-btn" data-adaptive-action="increase_today">
                        ${escapeHtml(t('today.adaptiveIncreaseToday'))}
                      </button>
                      <button type="button" class="adaptive-dismiss-btn" data-adaptive-action="dismiss">
                        ${escapeHtml(t('common.ignore'))}
                      </button>
                    `
                    : `
                      <button type="button" class="btn-primary adaptive-btn" data-adaptive-action="decrease_base">
                        ${escapeHtml(t('today.adaptiveDecreaseBase', { goal: formatVolume(m.suggestion.suggestedBaseGoal, m.unit) }))}
                      </button>
                      <button type="button" class="adaptive-dismiss-btn" data-adaptive-action="dismiss">
                        ${escapeHtml(t('common.ignore'))}
                      </button>
                    `
                }
              </div>
            </div>
          `
          : ''
      }

      <section class="action-section" aria-label="${escapeHtml(t('today.logSectionAria'))}">
        <div class="section-row">
          <h3 class="section-heading">${escapeHtml(t('today.logSectionTitle'))}</h3>
          <span class="sips-count tabular-num" id="today-sips-count">
            <span class="material-symbols-outlined" aria-hidden="true">history</span>
            <span>${escapeHtml(t('today.sipsToday', { count: m.todayLogs.length, unit: m.todayLogs.length === 1 ? t('today.sipSingular') : t('today.sipPlural') }))}</span>
          </span>
        </div>

        <div class="drink-chips" role="radiogroup" aria-label="${escapeHtml(t('today.drinkTypeAria'))}">
          ${DRINK_TYPES.map((d) => {
            const active = d.id === m.selectedDrink.id;
            return `
              <button
                type="button"
                class="drink-chip ${active ? 'is-active' : ''}"
                role="radio"
                aria-checked="${active}"
                data-drink-id="${d.id}"
              >
                <span class="material-symbols-outlined icon-filled" aria-hidden="true">${d.icon}</span>
                <span>${escapeHtml(getDrinkLabel(d.id))} ${Math.round(d.factor * 100)}%</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="quick-grid" id="today-quick-grid">
          ${renderQuickGridHtml(m.selectedDrink.id, m.unit)}
        </div>

        <div class="secondary-actions">
          <button type="button" class="pill-action" id="btn-custom-amount">
            <span class="material-symbols-outlined" aria-hidden="true">add_circle</span>
            <span>${escapeHtml(t('today.customAmount'))}</span>
          </button>
          <button type="button" class="pill-action" id="btn-undo-sip" ${!m.lastLog ? 'disabled' : ''}>
            <span class="material-symbols-outlined" aria-hidden="true">undo</span>
            <span id="today-undo-label">${escapeHtml(
              m.lastLog
                ? t('today.undoWithAmount', { amount: formatVolume(m.lastLog.effectiveMl, m.unit) })
                : t('today.undoLast')
            )}</span>
          </button>
        </div>

        <div class="check-trigger-row">
          <button type="button" class="liquid-check-pill" id="btn-urine-check">
            <span class="liquid-check-pill__icon" aria-hidden="true">
              <span class="material-symbols-outlined icon-filled">opacity</span>
            </span>
            <span class="liquid-check-pill__label">${escapeHtml(t('today.checkColor'))}</span>
            ${
              todayCheckMeta
                ? `<span class="liquid-check-pill__status"><span class="liquid-check-pill__dot" style="background:${todayCheckMeta.color}" aria-hidden="true"></span>${escapeHtml(todayCheckMeta.status)} · ${escapeHtml(formatTime(m.todayCheck.timestamp))}</span>`
                : ''
            }
          </button>

          <button
            type="button"
            class="liquid-intensity-pill ${m.intensityActive ? 'is-active' : ''}"
            id="btn-intensity-toggle"
            aria-pressed="${m.intensityActive}"
          >
            <span class="liquid-intensity-pill__icon" aria-hidden="true">
              <span class="material-symbols-outlined icon-filled">local_fire_department</span>
            </span>
            <span class="liquid-intensity-pill__label">${escapeHtml(t('today.intenseDay'))}</span>
            <span class="liquid-intensity-pill__badge tabular-num">+500 ml</span>
          </button>
        </div>
      </section>
    </div>
  `;

  mainEl.querySelector('#btn-go-goal')?.addEventListener('click', () => handlers.onNavigate('impostazioni'));
  mainEl.querySelector('#btn-open-evolution')?.addEventListener('click', handlers.onOpenEvolution);
  mainEl.querySelector('#btn-xp-evolution')?.addEventListener('click', handlers.onOpenEvolution);
  mainEl.querySelector('#btn-urine-check')?.addEventListener('click', handlers.onOpenUrineCheck);
  bindScrollSafeClick(mainEl.querySelector('#btn-intensity-toggle'), handlers.onToggleIntensity);
  mainEl.querySelector('#btn-urine-prompt-no')?.addEventListener('click', handlers.onPromptSnooze);
  bindScrollSafeClick(mainEl.querySelector('#btn-urine-quick-add'), handlers.onQuickRehydrate);
  mainEl.querySelector('#btn-urine-followup-close')?.addEventListener('click', handlers.onDismissFollowup);

  mainEl.querySelectorAll('[data-prompt-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onPromptColorSelect(btn.dataset.promptColor);
    });
  });

  mainEl.querySelectorAll('[data-adaptive-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onAdaptiveAction(btn.dataset.adaptiveAction);
    });
  });

  const stageEl = mainEl.querySelector('#mascot-stage');
  attachMascotInteractions(stageEl);
  stageEl?.addEventListener('click', () => {
    handlers.onMascotTap({ fromClick: true });
  });
  stageEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handlers.onMascotTap({ fromClick: false });
    }
  });

  const bindQuickButtons = () => {
    mainEl.querySelectorAll('[data-add-ml]').forEach((btn) => {
      bindScrollSafeClick(btn, () => {
        const ml = Number(btn.dataset.addMl);
        const label = formatLocalizedQuickSipLabel(store.getState().settings.selectedDrink, btn.dataset.addLabel);

        btn.classList.remove('is-tapped');
        void btn.offsetWidth;
        btn.classList.add('is-tapped');
        clearTimeout(btn._tapTimer);
        btn._tapTimer = setTimeout(() => btn.classList.remove('is-tapped'), 320);

        handlers.onAddWater(ml, label);
      });
    });
  };

  mainEl.querySelectorAll('[data-drink-id]').forEach((btn) => {
    bindScrollSafeClick(btn, () => {
      const nextDrink = store.setSelectedDrink(btn.dataset.drinkId);
      mainEl.querySelectorAll('[data-drink-id]').forEach((chip) => {
        const isSelected = chip.dataset.drinkId === nextDrink;
        chip.classList.toggle('is-active', isSelected);
        chip.setAttribute('aria-checked', String(isSelected));
      });
      const quickGrid = mainEl.querySelector('#today-quick-grid');
      if (quickGrid) {
        quickGrid.innerHTML = renderQuickGridHtml(nextDrink, store.getState().settings.unit);
        bindQuickButtons();
      }
    });
  });

  bindQuickButtons();

  bindScrollSafeClick(mainEl.querySelector('#btn-undo-sip'), handlers.onUndoSip);
  mainEl.querySelector('#btn-custom-amount')?.addEventListener('click', handlers.onOpenCustomAmount);
}

/**
 * Aggiorna i valori e il livello del liquido in-place nella vista Oggi
 * evitando il reset della transizione SVG e delle onde continue.
 */
function updateTodayViewInPlace(mainEl, store, { addedEffectiveMl = 0, justReachedGoal = false } = {}) {
  const view = mainEl.querySelector('[data-view="oggi"]');
  if (!view) return false;

  const state = store.getState();
  const m = computeTodayMetrics(store);
  const reached = m.percent >= 100;

  const heroCard = view.querySelector('#today-hero-card');
  const currentEl = view.querySelector('#today-current');
  const targetEl = view.querySelector('#today-target');
  const badgeEl = view.querySelector('#today-progress-badge');
  const pctEl = view.querySelector('#today-percent-text');
  const msgEl = view.querySelector('#today-message');
  const xpLabel = view.querySelector('#today-xp-label');
  const xpPct = view.querySelector('#today-xp-pct');
  const xpFill = view.querySelector('#today-xp-fill');
  const goalBarFill = view.querySelector('#today-goal-bar-fill');
  const streakEl = view.querySelector('#today-streak-val');
  const lastSipEl = view.querySelector('#today-last-sip');
  const sipsCountEl = view.querySelector('#today-sips-count span:last-child');
  const undoBtn = view.querySelector('#btn-undo-sip');
  const undoLabel = view.querySelector('#today-undo-label');
  const levelGroup = view.querySelector('#liquid-level-group');
  const stageEl = view.querySelector('#mascot-stage');
  const faceHost = view.querySelector('#mascot-face-host');

  if (!levelGroup || !currentEl) return false;

  heroCard?.classList.toggle('is-reached', reached);
  currentEl.textContent = formatVolume(m.totalMl, m.unit, false);
  if (targetEl) targetEl.textContent = `/ ${formatVolume(m.goalMl, m.unit)}`;

  const goalPillVal = view.querySelector('#btn-go-goal .tabular-num');
  if (goalPillVal) goalPillVal.textContent = formatVolume(m.goalMl, m.unit);

  if (badgeEl) {
    badgeEl.classList.toggle('is-reached', reached);
    const badgeIcon = badgeEl.querySelector('.material-symbols-outlined');
    if (badgeIcon) badgeIcon.textContent = reached ? 'verified' : 'water_drop';
  }
  if (pctEl) pctEl.textContent = `${m.percent}%`;
  if (msgEl) msgEl.innerHTML = m.messageHtml;

  const pacePill = view.querySelector('#today-pace-pill');
  const paceText = view.querySelector('#today-pace-text');
  if (pacePill && paceText) {
    const showPace = m.pace.inWindow && !reached;
    pacePill.hidden = !showPace;
    pacePill.classList.toggle('pace-pill--ok', showPace && m.pace.status !== 'behind');
    pacePill.classList.toggle('pace-pill--behind', showPace && m.pace.status === 'behind');
    if (showPace) {
      paceText.textContent =
        m.pace.status === 'behind'
          ? t('today.paceBehind', { behind: formatVolume(m.pace.behindMl, m.unit) })
          : t('today.paceOk');
    }
  }

  const sparklesEl = view.querySelector('#mascot-sparkles');
  if (sparklesEl) {
    sparklesEl.classList.toggle('is-visible', reached);
  }

  const intensityBtn = view.querySelector('#btn-intensity-toggle');
  if (intensityBtn) {
    intensityBtn.classList.toggle('is-active', m.intensityActive);
    intensityBtn.setAttribute('aria-pressed', String(m.intensityActive));
  }

  if (xpLabel) xpLabel.textContent = m.levelProgressText;
  if (xpPct) xpPct.textContent = `${m.prog.progressToNextPct}%`;
  if (xpFill) xpFill.style.width = `${computeGoalGradientPct(m.prog.progressToNextPct)}%`;
  if (goalBarFill) goalBarFill.style.width = `${computeGoalGradientPct(m.percent)}%`;

  if (streakEl) streakEl.textContent = `${m.streak} ${m.streak === 1 ? t('common.day') : t('common.days')}`;
  if (lastSipEl) lastSipEl.textContent = formatRelativeTime(m.lastLog?.timestamp, store.now());
  if (sipsCountEl) {
    sipsCountEl.textContent = t('today.sipsToday', {
      count: m.todayLogs.length,
      unit: m.todayLogs.length === 1 ? t('today.sipSingular') : t('today.sipPlural')
    });
  }

  if (undoBtn && undoLabel) {
    undoBtn.disabled = !m.lastLog;
    undoLabel.textContent = m.lastLog
      ? t('today.undoWithAmount', { amount: formatVolume(m.lastLog.effectiveMl, m.unit) })
      : t('today.undoLast');
  }

  const checkBtn = view.querySelector('#btn-urine-check');
  if (checkBtn) {
    let statusSlot = checkBtn.querySelector('.liquid-check-pill__status');
    if (m.todayCheck) {
      const checkMeta = getLocalizedUrineCheck(m.todayCheck.level);
      if (!statusSlot) {
        statusSlot = document.createElement('span');
        statusSlot.className = 'liquid-check-pill__status';
        checkBtn.appendChild(statusSlot);
      }
      statusSlot.innerHTML = `<span class="liquid-check-pill__dot" style="background:${checkMeta.color}" aria-hidden="true"></span>${escapeHtml(checkMeta.status)} · ${escapeHtml(formatTime(m.todayCheck.timestamp))}`;
    } else if (statusSlot) {
      statusSlot.remove();
    }
  }

  // Smooth liquid level transition
  const fillY = computeFillY(state.selectedMascot, m.percent);
  levelGroup.style.transform = `translateY(${fillY}px)`;

  // Update kawaii expression only when crossing a threshold band
  const nextBand = getFaceBand(m.percent);
  if (stageEl && faceHost && stageEl.dataset.faceBand !== nextBand) {
    stageEl.dataset.faceBand = nextBand;
    faceHost.innerHTML = getFaceMarkup(
      m.percent,
      getFaceYOffset(state.selectedMascot),
      getFaceScale(state.selectedMascot)
    );
  }

  if (stageEl) {
    stageEl.setAttribute(
      'aria-label',
      t('today.mascotAria', { name: m.activeLvl.name, percent: m.percent })
    );
  }

  // Floating +ml delta badge above the mascot
  if (addedEffectiveMl > 0) {
    const deltaHost = view.querySelector('#mascot-delta-host');
    if (deltaHost) {
      const chip = document.createElement('span');
      chip.className = 'mascot-delta';
      chip.textContent = `+${formatVolume(addedEffectiveMl, m.unit)}`;
      deltaHost.appendChild(chip);
      setTimeout(() => chip.remove(), 900);
    }
  }

  // Celebratory pulse ring when hitting 100%
  if (justReachedGoal) {
    const ring = view.querySelector('#hero-celebration-ring');
    if (ring) {
      ring.classList.remove('is-bursting');
      void ring.offsetWidth;
      ring.classList.add('is-bursting');
      clearTimeout(ring._burstTimer);
      ring._burstTimer = setTimeout(() => ring.classList.remove('is-bursting'), 950);
    }
  }

  return true;
}

function triggerMascotPop(mainEl) {
  const stage = mainEl?.querySelector('#mascot-stage');
  if (!stage) return;
  stage.classList.remove('pop');
  void stage.offsetWidth;
  stage.classList.add('pop');
  clearTimeout(stage._popTimer);
  stage._popTimer = setTimeout(() => stage.classList.remove('pop'), 260);
}

function isUrinePromptActive(store, handlers) {
  return store.shouldShowUrinePrompt() && !handlers.pendingQuickRehydrate;
}

/**
 * Unico punto di ingresso per sincronizzare la vista Oggi dopo un'azione:
 * decide internamente tra patch in-place e full render, e gestisce `.pop` su `#mascot-stage`.
 */
export function syncTodayView(
  mainEl,
  store,
  handlers,
  { forceFullRender = false, addedEffectiveMl = 0, justReachedGoal = false, animatePop = false } = {}
) {
  const view = mainEl?.querySelector('[data-view="oggi"]');
  if (!view) {
    renderTodayView(mainEl, store, handlers);
    if (animatePop) triggerMascotPop(mainEl);
    return true;
  }

  const hadSuggestion = Boolean(view.querySelector('#adaptive-goal-card'));
  const hasSuggestionNow = Boolean(store.getAdaptiveGoalSuggestion());
  const hadPrompt = Boolean(view.querySelector('#urine-prompt-banner'));
  const hasPromptNow = isUrinePromptActive(store, handlers);
  const hadFollowup = Boolean(view.querySelector('#urine-followup-banner'));
  const hasFollowupNow = Boolean(handlers.pendingQuickRehydrate);

  const canPatch =
    !forceFullRender &&
    hadSuggestion === hasSuggestionNow &&
    hadPrompt === hasPromptNow &&
    hadFollowup === hasFollowupNow;

  const updated =
    canPatch &&
    updateTodayViewInPlace(mainEl, store, {
      addedEffectiveMl,
      justReachedGoal
    });

  if (!updated) {
    renderTodayView(mainEl, store, handlers);
  }

  if (animatePop) {
    triggerMascotPop(mainEl);
  }

  return true;
}

export function dismissUrinePromptBanner(mainEl, onDone) {
  const banner = mainEl?.querySelector('#urine-prompt-banner');
  if (banner) {
    banner.classList.add('is-closing');
    setTimeout(onDone, 180);
  } else {
    onDone();
  }
}

export function refreshTodayLastSip(mainEl, store) {
  const lastSipEl = mainEl?.querySelector('#today-last-sip');
  if (!lastSipEl) return;
  const todayLogs = store.getDayLogs();
  const lastLog = todayLogs[todayLogs.length - 1] || null;
  lastSipEl.textContent = formatRelativeTime(lastLog?.timestamp, store.now());
}

export function refreshTodayOnForeground(mainEl, store, handlers) {
  refreshTodayLastSip(mainEl, store);
  const hasBanner = Boolean(mainEl?.querySelector('#urine-prompt-banner'));
  if (isUrinePromptActive(store, handlers) && !hasBanner) {
    renderTodayView(mainEl, store, handlers);
  }
}
