import {
  DRINK_TYPES,
  formatQuickSipLabel,
  getDrinkMeta,
  getQuickPresets
} from '../drinks.js';
import {
  URINE_CHECK_LEVELS,
  getLevelMeta
} from '../state.js';
import { computeFillY, getFaceBand, getFaceMarkup, getFaceScale, getFaceYOffset, renderMascotSVG } from '../mascots.js';
import { attachMascotInteractions } from '../physics.js';
import { renderContainerSvg } from '../ui/drinkIcons.js';
import { escapeHtml, formatRelativeTime, formatTime, formatTodayDate, formatVolume } from '../utils/format.js';

function renderQuickGridHtml(drinkId, unit) {
  return getQuickPresets(drinkId)
    .map(
      (p) => `
      <button type="button" class="quick-btn ${p.cls}" data-add-ml="${p.ml}" data-add-label="${escapeHtml(p.name)}">
        <span class="quick-btn__surface">
          <span class="quick-btn__icon" aria-hidden="true">
            ${renderContainerSvg(p.kind, drinkId, 'drink-svg')}
          </span>
          <span class="quick-btn__amount tabular-num">+${formatVolume(p.ml, unit, false)}</span>
          <span class="quick-btn__name">${escapeHtml(p.name)}</span>
        </span>
      </button>
    `
    )
    .join('');
}

function computeTodayMetrics(store) {
  const state = store.getState();
  const unit = state.settings.unit;
  const goalMl = store.getEffectiveDailyGoal();
  const todayLogs = store.getDayLogs();
  const totalMl = store.getDayTotalMl();
  const percent = Math.round((totalMl / goalMl) * 100);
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
  const activeLvl = getLevelMeta(state.selectedMascot);

  const levelProgressText = prog.nextLevel
    ? `Livello ${prog.unlockedLevel} — ${prog.completedDays}/${prog.nextLevel.daysRequired} giorni per ${prog.nextLevel.shortName}`
    : `Livello ${prog.unlockedLevel} — Tutti i livelli sbloccati`;

  let messageHtml;
  if (totalMl === 0) {
    messageHtml = `Inizia la giornata: <strong>${formatVolume(goalMl, unit)}</strong> è il tuo traguardo.`;
  } else if (surplusMl > 0) {
    messageHtml = `Obiettivo superato di <strong>+${formatVolume(surplusMl, unit)}</strong>.`;
  } else if (remainingMl === 0) {
    messageHtml = `Traguardo giornaliero <strong>completato</strong>.`;
  } else {
    messageHtml = `Mancano <strong>${formatVolume(remainingMl, unit)}</strong> al traguardo.`;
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

  mainEl.innerHTML = `
    <div class="view-stack view-fade" data-view="oggi">
      <div class="greeting-row">
        <div class="greeting-copy">
          <p class="date-caption">${escapeHtml(formatTodayDate())}</p>
          <h2 class="headline-md">Ciao, ${escapeHtml(state.profile.name)}</h2>
        </div>
        <button type="button" class="goal-pill" id="btn-go-goal" aria-label="Modifica obiettivo giornaliero ${escapeHtml(formatVolume(m.goalMl, m.unit))}">
          <span class="material-symbols-outlined icon-filled" aria-hidden="true">flag</span>
          <span class="tabular-num">${formatVolume(m.goalMl, m.unit)}</span>
        </button>
      </div>

      <section class="hero-card ${reached ? 'is-reached' : ''}" id="today-hero-card" aria-label="Progresso idratazione di oggi">
        <div class="hero-top-row">
          <button type="button" class="hero-level-pill" id="btn-open-evolution">
            <span class="material-symbols-outlined icon-filled" aria-hidden="true">auto_awesome</span>
            <span>Lv. ${m.activeLvl.level} ${escapeHtml(m.activeLvl.shortName)}</span>
            <span class="material-symbols-outlined" aria-hidden="true">expand_more</span>
          </button>
          <div class="progress-badge ${reached ? 'is-reached' : ''}" id="today-progress-badge">
            <span class="material-symbols-outlined icon-filled" aria-hidden="true">${reached ? 'verified' : 'water_drop'}</span>
            <span class="tabular-num" id="today-percent-text">${m.percent}%</span>
          </div>
        </div>

        <div class="mascot-stage" id="mascot-stage" data-face-band="${getFaceBand(m.percent)}" role="button" tabindex="0" aria-label="Mascotte ${escapeHtml(m.activeLvl.name)} al ${m.percent}% dell'obiettivo. Tocca per muovere l'acqua.">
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
          <p class="hero-message" id="today-message">${m.messageHtml}</p>
          <div
            class="pace-pill ${m.pace.inWindow && !reached ? (m.pace.status === 'behind' ? 'pace-pill--behind' : 'pace-pill--ok') : ''}"
            id="today-pace-pill"
            ${m.pace.inWindow && !reached ? '' : 'hidden'}
          >
            <span class="pace-pill__dot" aria-hidden="true"></span>
            <span id="today-pace-text">${
              m.pace.status === 'behind'
                ? `Indietro di ${formatVolume(m.pace.behindMl, m.unit)} sul ritmo di oggi`
                : 'In linea col ritmo'
            }</span>
          </div>
        </div>

        <button type="button" class="xp-card" id="btn-xp-evolution">
          <div class="xp-card__top">
            <span class="xp-card__label" id="today-xp-label">${escapeHtml(m.levelProgressText)}</span>
            <span class="xp-card__pct tabular-num" id="today-xp-pct">${m.prog.progressToNextPct}%</span>
          </div>
          <div class="xp-bar-track" aria-hidden="true">
            <div class="xp-bar-fill" id="today-xp-fill" style="width:${m.prog.progressToNextPct}%"></div>
          </div>
        </button>
      </section>

      <section class="kpi-grid" aria-label="Statistiche rapide">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon--fire" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">local_fire_department</span>
          </div>
          <div class="kpi-body">
            <div class="kpi-value tabular-num" id="today-streak-val">${m.streak} ${m.streak === 1 ? 'giorno' : 'giorni'}</div>
            <div class="kpi-label">Serie attuale</div>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon--clock" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">schedule</span>
          </div>
          <div class="kpi-body">
            <div class="kpi-value" id="today-last-sip">${escapeHtml(formatRelativeTime(m.lastLog?.timestamp, store.now()))}</div>
            <div class="kpi-label">Ultimo sorso</div>
          </div>
        </div>
      </section>

      ${
        m.showPrompt && !handlers.pendingQuickRehydrate
          ? `
            <div class="urine-prompt-banner" id="urine-prompt-banner" role="region" aria-label="Promemoria check idratazione">
              <div class="urine-prompt-banner__head">
                <p class="urine-prompt-banner__text">Hai fatto pipì recentemente? Com'era il colore?</p>
                <button type="button" class="urine-prompt-no-btn" id="btn-urine-prompt-no">No</button>
              </div>
              <div class="urine-prompt-dots" role="group" aria-label="Seleziona il colore">
                ${URINE_CHECK_LEVELS.map(
                  (lvl) => `
                  <button
                    type="button"
                    class="urine-prompt-dot-btn"
                    data-prompt-color="${lvl.id}"
                    aria-label="${escapeHtml(lvl.name)} (${escapeHtml(lvl.status)})"
                    title="${escapeHtml(lvl.name)}"
                  >
                    <span class="urine-prompt-dot" style="background:${lvl.color}"></span>
                  </button>
                `
                ).join('')}
              </div>
            </div>
          `
          : ''
      }

      ${
        handlers.pendingQuickRehydrate
          ? `
            <div class="urine-followup-banner" id="urine-followup-banner">
              <div class="urine-followup-banner__copy">
                <span class="liquid-check-pill__dot" style="background:${handlers.pendingQuickRehydrate.color}" aria-hidden="true"></span>
                <span><strong>${escapeHtml(handlers.pendingQuickRehydrate.status)}</strong> · Bevi ora per reintegrare</span>
              </div>
              <div class="urine-followup-banner__actions">
                <button type="button" class="btn-primary btn-sm" id="btn-urine-quick-add">
                  +${handlers.pendingQuickRehydrate.actionMl} ml
                </button>
                <button type="button" class="icon-circle-btn" id="btn-urine-followup-close" aria-label="Chiudi suggerimento">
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
            <div class="adaptive-goal-card" id="adaptive-goal-card" role="region" aria-label="Suggerimento obiettivo idratazione">
              <div class="adaptive-goal-card__head">
                <span class="adaptive-goal-card__icon" aria-hidden="true">
                  <span class="material-symbols-outlined icon-filled">auto_awesome</span>
                </span>
                <p class="adaptive-goal-card__msg">
                  ${
                    m.suggestion.type === 'increase'
                      ? `Hai bevuto <strong>${formatVolume(m.suggestion.totalMl, m.unit)}</strong> ma risulti ancora disidratato. Il tuo fabbisogno oggi è più alto del previsto.`
                      : `Da 3 giorni raggiungi il 100% con urine molto chiare. Vuoi ridurre l'obiettivo base di 250 ml?`
                  }
                </p>
              </div>
              <div class="adaptive-goal-card__actions">
                ${
                  m.suggestion.type === 'increase'
                    ? `
                      <button type="button" class="btn-primary adaptive-btn" data-adaptive-action="increase_base">
                        Aumenta obiettivo a ${formatVolume(m.suggestion.suggestedBaseGoal, m.unit)}
                      </button>
                      <button type="button" class="btn-secondary adaptive-btn" data-adaptive-action="increase_today">
                        Aggiungi +300 ml solo oggi
                      </button>
                      <button type="button" class="adaptive-dismiss-btn" data-adaptive-action="dismiss">
                        Ignora
                      </button>
                    `
                    : `
                      <button type="button" class="btn-primary adaptive-btn" data-adaptive-action="decrease_base">
                        Riduci obiettivo a ${formatVolume(m.suggestion.suggestedBaseGoal, m.unit)}
                      </button>
                      <button type="button" class="adaptive-dismiss-btn" data-adaptive-action="dismiss">
                        Ignora
                      </button>
                    `
                }
              </div>
            </div>
          `
          : ''
      }

      <section class="action-section" aria-label="Registra una bevanda">
        <div class="section-row">
          <h3 class="section-heading">Registra bevanda</h3>
          <span class="sips-count tabular-num" id="today-sips-count">
            <span class="material-symbols-outlined" aria-hidden="true">history</span>
            <span>${m.todayLogs.length} ${m.todayLogs.length === 1 ? 'sorso' : 'sorsi'} oggi</span>
          </span>
        </div>

        <div class="drink-chips" role="radiogroup" aria-label="Tipo di bevanda">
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
                <span>${escapeHtml(d.label)} ${Math.round(d.factor * 100)}%</span>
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
            <span>Quantità personalizzata</span>
          </button>
          <button type="button" class="pill-action" id="btn-undo-sip" ${!m.lastLog ? 'disabled' : ''}>
            <span class="material-symbols-outlined" aria-hidden="true">undo</span>
            <span id="today-undo-label">${m.lastLog ? `Annulla (${formatVolume(m.lastLog.effectiveMl, m.unit)})` : 'Annulla ultimo sorso'}</span>
          </button>
        </div>

        <div class="check-trigger-row">
          <button type="button" class="liquid-check-pill" id="btn-urine-check">
            <span class="liquid-check-pill__icon" aria-hidden="true">
              <span class="material-symbols-outlined icon-filled">opacity</span>
            </span>
            <span class="liquid-check-pill__label">Check colore</span>
            ${
              m.todayCheck
                ? `<span class="liquid-check-pill__status"><span class="liquid-check-pill__dot" style="background:${m.todayCheck.color}" aria-hidden="true"></span>${escapeHtml(m.todayCheck.status)} · ${escapeHtml(formatTime(m.todayCheck.timestamp))}</span>`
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
            <span class="liquid-intensity-pill__label">Giornata intensa</span>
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
  mainEl.querySelector('#btn-intensity-toggle')?.addEventListener('click', handlers.onToggleIntensity);
  mainEl.querySelector('#btn-urine-prompt-no')?.addEventListener('click', handlers.onPromptSnooze);
  mainEl.querySelector('#btn-urine-quick-add')?.addEventListener('click', handlers.onQuickRehydrate);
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
      btn.addEventListener('click', () => {
        const ml = Number(btn.dataset.addMl);
        const label = formatQuickSipLabel(store.getState().settings.selectedDrink, btn.dataset.addLabel);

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
    btn.addEventListener('click', () => {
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

  mainEl.querySelector('#btn-undo-sip')?.addEventListener('click', handlers.onUndoSip);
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
          ? `Indietro di ${formatVolume(m.pace.behindMl, m.unit)} sul ritmo di oggi`
          : 'In linea col ritmo';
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
  if (xpFill) xpFill.style.width = `${m.prog.progressToNextPct}%`;

  if (streakEl) streakEl.textContent = `${m.streak} ${m.streak === 1 ? 'giorno' : 'giorni'}`;
  if (lastSipEl) lastSipEl.textContent = formatRelativeTime(m.lastLog?.timestamp, store.now());
  if (sipsCountEl) sipsCountEl.textContent = `${m.todayLogs.length} ${m.todayLogs.length === 1 ? 'sorso' : 'sorsi'} oggi`;

  if (undoBtn && undoLabel) {
    undoBtn.disabled = !m.lastLog;
    undoLabel.textContent = m.lastLog
      ? `Annulla (${formatVolume(m.lastLog.effectiveMl, m.unit)})`
      : 'Annulla ultimo sorso';
  }

  const checkBtn = view.querySelector('#btn-urine-check');
  if (checkBtn) {
    let statusSlot = checkBtn.querySelector('.liquid-check-pill__status');
    if (m.todayCheck) {
      if (!statusSlot) {
        statusSlot = document.createElement('span');
        statusSlot.className = 'liquid-check-pill__status';
        checkBtn.appendChild(statusSlot);
      }
      statusSlot.innerHTML = `<span class="liquid-check-pill__dot" style="background:${m.todayCheck.color}" aria-hidden="true"></span>${escapeHtml(m.todayCheck.status)} · ${escapeHtml(formatTime(m.todayCheck.timestamp))}`;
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
      `Mascotte ${m.activeLvl.name} al ${m.percent}% dell'obiettivo. Tocca per muovere l'acqua.`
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
