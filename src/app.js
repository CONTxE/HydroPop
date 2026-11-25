import {
  DRINK_TYPES,
  EVOLUTION_LEVELS,
  addDrinkLog,
  calculateSmartGoal,
  calculateStreak,
  dateKey,
  exportBackupJson,
  formatRelativeTime,
  formatVolume,
  getDayLogs,
  getDayTotalMl,
  getDrinkMeta,
  getLast7Days,
  getLevelMeta,
  getProgressionStats,
  importBackupJson,
  loadData,
  removeLogById,
  resetData,
  saveData,
  syncDayRollover,
  syncLevelUnlocks,
  undoLastLog
} from './state.js';
import { playBloop, playGoalCelebration } from './audio.js';
import { renderMascotSVG } from './mascots.js';
import { attachMascotInteractions, initLiquidPhysics, pulseLiquid, requestMotionPermissionIfNeeded } from './physics.js';

let state = loadData();
syncDayRollover(state);
syncLevelUnlocks(state);
initLiquidPhysics();

let currentTab = 'oggi';
let selectedHistoryDayKey = dateKey();
let deferredInstallPrompt = null;
let toastTimer = null;

const mainEl = document.getElementById('app-main');
const headerTitleEl = document.getElementById('header-title');
const toastEl = document.getElementById('toast');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalSheet = document.getElementById('modal-sheet');
const installBtn = document.getElementById('btn-install-pwa');

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2400);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTodayDate() {
  const formatted = new Date().toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long'
  });
  return `Oggi, ${formatted.replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function openModal(html, onBind) {
  modalSheet.innerHTML = html;
  modalBackdrop.hidden = false;
  if (onBind) onBind(modalSheet);
}

function closeModal() {
  modalBackdrop.hidden = true;
  modalSheet.innerHTML = '';
}

modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

function setTab(tab) {
  currentTab = tab;
  const titles = {
    oggi: 'Oggi',
    storico: 'Storico',
    impostazioni: 'Impostazioni'
  };
  headerTitleEl.textContent = titles[tab] || 'Oggi';

  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openLevelUnlockModal(levelMeta) {
  openModal(
    `
    <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:0.75rem;padding:0.5rem 0;">
      <span class="eyebrow eyebrow--primary">Nuovo traguardo sbloccato!</span>
      <h3 class="headline-lg">Livello ${levelMeta.level}: ${escapeHtml(levelMeta.name)}</h3>
      <div class="mascot-stage" style="height:190px;">
        <div class="mascot-shadow"></div>
        ${renderMascotSVG(levelMeta.level, 100, 'hero')}
      </div>
      <p class="muted-sm" style="margin:0;font-size:13.5px;line-height:20px;">
        Complimenti! Hai raggiunto <strong>${levelMeta.daysRequired} giorni</strong> al 100% del tuo obiettivo. La nuova mascotte è già attiva nella schermata Oggi!
      </p>
      <button type="button" class="btn-primary" id="btn-unlock-ok" style="width:100%;margin-top:0.4rem;">
        Fantastico! ✨
      </button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#btn-unlock-ok').addEventListener('click', closeModal);
    }
  );
}

function handleAddWater(amountMl, presetLabel) {
  const prevTotal = getDayTotalMl(state);
  const drink = getDrinkMeta(state.settings.selectedDrink);
  const entry = addDrinkLog(state, {
    amountMl,
    drinkId: drink.id,
    label: presetLabel || drink.label
  });

  const newTotal = getDayTotalMl(state);
  const goal = state.dailyGoal;
  const unlockResult = syncLevelUnlocks(state);

  if (state.settings.soundEnabled) {
    if (unlockResult.leveledUp || (prevTotal < goal && newTotal >= goal)) {
      playGoalCelebration();
    } else {
      playBloop();
    }
  }

  render();

  const stage = document.getElementById('mascot-stage');
  if (stage) {
    stage.classList.add('pop');
    setTimeout(() => stage.classList.remove('pop'), 260);
  }
  pulseLiquid(1.1);
  requestMotionPermissionIfNeeded();

  const addedText = formatVolume(entry.effectiveMl, state.settings.unit);
  if (unlockResult.leveledUp) {
    openLevelUnlockModal(unlockResult.newLevel);
  } else if (prevTotal < goal && newTotal >= goal) {
    showToast(`🎉 Obiettivo 100% completato oggi! (+${addedText})`);
  } else {
    showToast(`+${addedText} di ${drink.label} aggiunti 💧`);
  }
}

/* ==================== VIEW 1: OGGI ==================== */
function renderOggi() {
  const unit = state.settings.unit;
  const goalMl = state.dailyGoal;
  const todayLogs = getDayLogs(state);
  const totalMl = getDayTotalMl(state);
  const percent = Math.round((totalMl / goalMl) * 100);
  const remainingMl = Math.max(0, goalMl - totalMl);
  const streak = calculateStreak(state);
  const lastLog = todayLogs[todayLogs.length - 1] || null;
  const selectedDrink = getDrinkMeta(state.settings.selectedDrink);
  const prog = getProgressionStats(state);
  const activeLvl = getLevelMeta(state.selectedMascot);

  const levelProgressText = prog.nextLevel
    ? `Livello ${prog.unlockedLevel} • ${prog.completedDays}/${prog.nextLevel.daysRequired} giorni per ${prog.nextLevel.shortName}`
    : `Livello ${prog.unlockedLevel} • Tutti i livelli sbloccati! 🌍`;

  const messageHtml =
    remainingMl === 0
      ? `Fantastico! Hai raggiunto il tuo <strong>traguardo giornaliero</strong> 🎉`
      : `Ottimo ritmo! Solo <strong>${formatVolume(remainingMl, unit)}</strong> al traguardo ✨`;

  const quickPresets = [
    { ml: 250, name: 'Bicchiere', icon: 'water_full', cls: 'quick-btn--glass' },
    { ml: 500, name: 'Bottiglia', icon: 'water_bottle', cls: 'quick-btn--bottle', filled: true },
    { ml: 750, name: 'Termos', icon: 'local_drink', cls: 'quick-btn--thermos' }
  ];

  mainEl.innerHTML = `
    <div class="view-fade" style="display:flex;flex-direction:column;gap:1.35rem;">
      <!-- Saluto e Obiettivo -->
      <div class="greeting-row">
        <div>
          <div class="eyebrow">${formatTodayDate()}</div>
          <h2 class="headline-md">Ciao, ${escapeHtml(state.profile.name)}! 💧</h2>
        </div>
        <button type="button" class="goal-pill" id="btn-go-goal">
          <span class="material-symbols-outlined icon-filled">flag</span>
          <span>${formatVolume(goalMl, unit)}</span>
        </button>
      </div>

      <!-- Hero Mascotte Liquida 3D -->
      <section class="hero-card" aria-label="Progresso idratazione di oggi">
        <div class="hero-glow hero-glow--top"></div>
        <div class="hero-glow hero-glow--bottom"></div>

        <button type="button" class="hero-level-pill" id="btn-open-evolution">
          <span class="material-symbols-outlined icon-filled" style="font-size:14px">auto_awesome</span>
          <span>Lv. ${activeLvl.level} • ${activeLvl.name}</span>
          <span class="material-symbols-outlined" style="font-size:14px">expand_more</span>
        </button>

        <div class="mascot-stage" id="mascot-stage">
          <div class="mascot-shadow"></div>
          ${renderMascotSVG(state.selectedMascot, percent, 'hero')}
        </div>

        <div class="hero-metrics">
          <div class="hero-numbers">
            <span class="hero-current">${formatVolume(totalMl, unit, false)}</span>
            <span class="hero-target">/ ${formatVolume(goalMl, unit)}</span>
          </div>
          <div class="progress-badge">
            <span class="material-symbols-outlined icon-filled">water_drop</span>
            <span>${percent}% completato</span>
          </div>
          <p class="hero-message">${messageHtml}</p>
        </div>

        <!-- Barra discreta progresso livello nella card principale -->
        <button type="button" class="xp-card" id="btn-xp-evolution" style="margin-top:0.95rem;padding:0.65rem 0.85rem;gap:0.35rem;">
          <div class="xp-card__top">
            <span class="muted-sm" style="font-weight:700;color:var(--on-surface-variant);">${levelProgressText}</span>
            <span class="eyebrow eyebrow--primary">${prog.progressToNextPct}%</span>
          </div>
          <div class="xp-bar-track" style="height:6px;">
            <div class="xp-bar-fill" style="width:${prog.progressToNextPct}%"></div>
          </div>
        </button>
      </section>

      <!-- KPI Rapidi -->
      <section class="kpi-grid" aria-label="Statistiche rapide">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon--fire">
            <span class="material-symbols-outlined icon-filled">local_fire_department</span>
          </div>
          <div>
            <div class="kpi-value">${streak} ${streak === 1 ? 'Giorno' : 'Giorni'}</div>
            <div class="kpi-label">Serie attuale</div>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon--clock">
            <span class="material-symbols-outlined icon-filled">schedule</span>
          </div>
          <div>
            <div class="kpi-value">${formatRelativeTime(lastLog?.timestamp)}</div>
            <div class="kpi-label">Ultimo sorso</div>
          </div>
        </div>
      </section>

      <!-- Aggiungi Bevanda -->
      <section style="display:flex;flex-direction:column;gap:0.7rem;" aria-label="Aggiungi bevanda">
        <div class="quick-header">
          <h3 class="section-label">Aggiungi bevanda</h3>
          <span class="sips-count">
            <span class="material-symbols-outlined">history</span>
            ${todayLogs.length} ${todayLogs.length === 1 ? 'sorso' : 'sorsi'} oggi
          </span>
        </div>

        <div class="drink-chips" role="radiogroup" aria-label="Tipo di bevanda">
          ${DRINK_TYPES.map(
            (d) => `
            <button type="button" class="drink-chip ${d.id === selectedDrink.id ? 'is-active' : ''}" data-drink-id="${d.id}">
              <span class="material-symbols-outlined icon-filled">${d.icon}</span>
              <span>${d.label} ${Math.round(d.factor * 100)}%</span>
            </button>
          `
          ).join('')}
        </div>

        <div class="quick-grid">
          ${quickPresets
            .map(
              (p) => `
            <button type="button" class="quick-btn ${p.cls}" data-add-ml="${p.ml}" data-add-label="${p.name}">
              <div class="quick-btn__icon">
                <span class="material-symbols-outlined ${p.filled ? 'icon-filled' : ''}" style="font-size:26px">${p.icon}</span>
              </div>
              <span class="quick-btn__amount">+${formatVolume(p.ml, unit, false)}</span>
              <span class="quick-btn__name">${p.name}</span>
            </button>
          `
            )
            .join('')}
        </div>

        <div class="secondary-actions">
          <button type="button" class="pill-action" id="btn-custom-amount">
            <span class="material-symbols-outlined">add_circle</span>
            <span>Quantità personalizzata</span>
          </button>
          <button type="button" class="pill-action" id="btn-undo-sip" ${!lastLog ? 'disabled' : ''}>
            <span class="material-symbols-outlined">undo</span>
            <span>${lastLog ? `Annulla (${formatVolume(lastLog.effectiveMl, unit)})` : 'Annulla ultimo sorso'}</span>
          </button>
        </div>
      </section>
    </div>
  `;

  mainEl.querySelector('#btn-go-goal')?.addEventListener('click', () => setTab('impostazioni'));
  mainEl.querySelector('#btn-open-evolution')?.addEventListener('click', openEvolutionModal);
  mainEl.querySelector('#btn-xp-evolution')?.addEventListener('click', openEvolutionModal);
  attachMascotInteractions(mainEl.querySelector('#mascot-stage'));

  mainEl.querySelectorAll('[data-drink-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.selectedDrink = btn.dataset.drinkId;
      saveData(state);
      render();
    });
  });

  mainEl.querySelectorAll('[data-add-ml]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ml = Number(btn.dataset.addMl);
      const drink = getDrinkMeta(state.settings.selectedDrink);
      const label = drink.id === 'water' ? btn.dataset.addLabel : `${drink.label} (${btn.dataset.addLabel})`;
      handleAddWater(ml, label);
    });
  });

  mainEl.querySelector('#btn-undo-sip')?.addEventListener('click', () => {
    const removed = undoLastLog(state);
    if (removed) {
      render();
      showToast(`Rimosso ultimo sorso (-${formatVolume(removed.effectiveMl, unit)})`);
    }
  });

  mainEl.querySelector('#btn-custom-amount')?.addEventListener('click', openCustomAmountModal);
}

function openCustomAmountModal() {
  const unit = state.settings.unit;
  const drink = getDrinkMeta(state.settings.selectedDrink);
  openModal(
    `
    <h3 class="headline-md">Aggiungi quantità</h3>
    <p class="muted-sm" style="margin:0;">Bevanda selezionata: <strong>${drink.label}</strong> (${Math.round(drink.factor * 100)}% idratazione)</p>
    <div class="field-group">
      <label class="eyebrow" for="custom-ml-input">Quantità (${unit === 'oz' ? 'fl oz' : 'ml'})</label>
      <input id="custom-ml-input" class="field-input" type="number" min="10" max="2000" step="10" value="${unit === 'oz' ? '12' : '330'}" />
    </div>
    <div class="field-group">
      <label class="eyebrow" for="custom-label-input">Nome (opzionale)</label>
      <input id="custom-label-input" class="field-input" type="text" placeholder="Es. Borraccia palestra" />
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="modal-cancel">Annulla</button>
      <button type="button" class="btn-primary" id="modal-save">Aggiungi</button>
    </div>
  `,
    (sheet) => {
      sheet.querySelector('#modal-cancel').addEventListener('click', closeModal);
      sheet.querySelector('#modal-save').addEventListener('click', () => {
        const rawVal = parseFloat(sheet.querySelector('#custom-ml-input').value);
        if (!rawVal || rawVal <= 0) return;
        const ml = unit === 'oz' ? Math.round(rawVal * 29.5735) : Math.round(rawVal);
        const label = sheet.querySelector('#custom-label-input').value.trim() || `${drink.label} personalizzata`;
        closeModal();
        handleAddWater(ml, label);
      });
    }
  );
}

function renderEvolutionCardsHtml(prog) {
  return EVOLUTION_LEVELS.map((lvl) => {
    const unlocked = lvl.level <= prog.unlockedLevel;
    const selected = state.selectedMascot === lvl.level;
    return `
      <button type="button" class="mascot-card ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-mascot-level="${lvl.level}" data-unlocked="${unlocked}">
        <span class="mascot-card__lvl">Lv. ${lvl.level}</span>
        ${
          selected
            ? `<span class="mascot-card__check"><span class="material-symbols-outlined" style="font-size:16px">check</span></span>`
            : !unlocked
              ? `<span class="mascot-card__lock"><span class="material-symbols-outlined" style="font-size:15px">lock</span></span>`
              : ''
        }
        <div class="mascot-card__preview">
          ${renderMascotSVG(lvl.level, unlocked ? 68 : 40, 'thumb')}
        </div>
        <span class="mascot-card__name">${lvl.name}</span>
        <span class="muted-sm">${unlocked ? (selected ? 'In uso nella Home' : 'Sbloccato • Tocca') : lvl.hint}</span>
      </button>
    `;
  }).join('');
}

function openEvolutionModal() {
  const prog = getProgressionStats(state);
  openModal(
    `
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <h3 class="headline-md">Galleria Livelli</h3>
      <span class="eyebrow eyebrow--primary">${prog.completedDays} giorni al 100%</span>
    </div>
    <p class="muted-sm" style="margin:0;">
      Completa il tuo obiettivo giornaliero per sbloccare tutte e 6 le forme. Tocca una forma sbloccata per usarla nella schermata Oggi.
    </p>
    <div class="mascot-grid" style="max-height:56vh;overflow-y:auto;padding:2px;">
      ${renderEvolutionCardsHtml(prog)}
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary" id="modal-close-evo">Chiudi</button>
    </div>
  `,
    (sheet) => {
      sheet.querySelector('#modal-close-evo').addEventListener('click', closeModal);
      sheet.querySelectorAll('[data-mascot-level]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lvlNum = Number(btn.dataset.mascotLevel);
          const unlocked = btn.dataset.unlocked === 'true';
          const lvl = getLevelMeta(lvlNum);
          if (!unlocked) {
            showToast(`🔒 Sblocca con ${lvl.hint}`);
            return;
          }
          state.selectedMascot = lvlNum;
          saveData(state);
          closeModal();
          render();
          showToast(`Mascotte "${lvl.name}" selezionata ✨`);
        });
      });
    }
  );
}

/* ==================== VIEW 2: STORICO ==================== */
function renderStorico() {
  const unit = state.settings.unit;
  const goalMl = state.dailyGoal;
  const days = getLast7Days(state);
  const streak = calculateStreak(state);
  const prog = getProgressionStats(state);

  if (!days.some((d) => d.key === selectedHistoryDayKey)) {
    selectedHistoryDayKey = dateKey();
  }
  const selectedDay = days.find((d) => d.key === selectedHistoryDayKey) || days[days.length - 1];

  const maxChartMl = Math.max(goalMl * 1.25, ...days.map((d) => d.totalMl), 1000);
  const targetTopPercent = Math.max(12, Math.min(82, 100 - (goalMl / maxChartMl) * 100));

  const avgMl = Math.round(days.reduce((s, d) => s + d.totalMl, 0) / days.length);
  const reachedCount = days.filter((d) => d.reached).length;
  const reachedPct = Math.round((reachedCount / days.length) * 100);
  const bestDay = days.reduce((best, d) => (d.totalMl > best.totalMl ? d : best), days[0]);

  const selectedLogs = [...getDayLogs(state, selectedDay.key)].reverse();
  const remainingSelected = Math.max(0, goalMl - selectedDay.totalMl);

  mainEl.innerHTML = `
    <div class="view-fade" style="display:flex;flex-direction:column;gap:1.35rem;">
      <!-- Header & Streak -->
      <section style="display:flex;flex-direction:column;gap:0.85rem;">
        <div>
          <div class="eyebrow eyebrow--primary">Questa settimana</div>
          <h2 class="headline-lg">I tuoi Progressi</h2>
        </div>

        <div class="streak-card">
          <div class="streak-card__glow"></div>
          <div class="streak-icon">
            <span class="material-symbols-outlined icon-filled">local_fire_department</span>
          </div>
          <div class="streak-text">
            <div class="streak-title">
              <span class="streak-days">${streak} ${streak === 1 ? 'Giorno' : 'Giorni'}</span>
              <span class="muted-sm">${streak === 1 ? 'consecutivo!' : 'consecutivi!'}</span>
            </div>
            <p class="streak-sub">${
              prog.completedDays > 0
                ? `${prog.completedDays} giorni totali completati al 100% 💧`
                : 'Completa il tuo primo obiettivo giornaliero ✨'
            }</p>
          </div>
          <span class="record-badge">Lv. ${prog.unlockedLevel}</span>
        </div>
      </section>

      <!-- Grafico 7 Giorni -->
      <section class="card-surface" aria-label="Grafico idratazione ultimi 7 giorni">
        <div class="chart-header">
          <div class="chart-title-wrap">
            <span class="dot-primary"></span>
            <h3 class="section-heading">Idratazione giornaliera</h3>
          </div>
          <span class="muted-sm">Ultimi 7 giorni</span>
        </div>

        <div class="chart-area">
          <div class="chart-target-line" style="top:${targetTopPercent}%">
            <div class="chart-target-line__dash"></div>
            <div class="chart-target-line__label">Obiettivo ${formatVolume(goalMl, unit)}</div>
          </div>

          <div class="chart-bars">
            ${days
              .map((d) => {
                const heightPct = Math.max(10, Math.min(100, Math.round((d.totalMl / maxChartMl) * 100)));
                const isSelected = d.key === selectedDay.key;
                const barCls = d.isToday
                  ? 'bar-capsule--today'
                  : d.reached
                    ? 'bar-capsule--reached'
                    : '';
                return `
                  <button type="button" class="bar-col ${d.isToday ? 'bar-col--today' : ''} ${isSelected ? 'is-selected' : ''}" data-day-key="${d.key}" aria-label="${d.dayShort} ${d.dateLabel}: ${formatVolume(d.totalMl, unit)}">
                    ${
                      d.isToday
                        ? `<span class="bar-today-tag">Oggi</span>`
                        : `<span class="bar-star">${d.reached ? '<span class="material-symbols-outlined icon-filled" style="font-size:16px">stars</span>' : ''}</span>`
                    }
                    <div class="bar-track">
                      <div class="bar-capsule ${barCls}" style="height:${heightPct}%">
                        ${d.isToday ? '<span class="material-symbols-outlined" style="font-size:13px">water_drop</span>' : ''}
                      </div>
                    </div>
                    <span class="bar-day">${d.dayShort}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="chart-footer">
          <span class="muted-sm">${selectedDay.isToday ? 'Totale odierno' : selectedDay.dateLabel}: <strong>${formatVolume(selectedDay.totalMl, unit)}</strong></span>
          <span style="color:var(--primary);font-weight:700;">${
            remainingSelected === 0 ? 'Obiettivo raggiunto ✓' : `Mancano ${formatVolume(remainingSelected, unit)}`
          }</span>
        </div>
      </section>

      <!-- Riepilogo 3 Card -->
      <section style="display:flex;flex-direction:column;gap:0.65rem;">
        <h3 class="section-heading" style="padding:0 2px;">Riepilogo</h3>
        <div class="summary-grid">
          <div class="summary-card">
            <div class="summary-icon summary-icon--primary">
              <span class="material-symbols-outlined" style="font-size:18px">water_full</span>
            </div>
            <span class="eyebrow">Media die</span>
            <span class="summary-val">${formatVolume(avgMl, unit, false)}</span>
            <span class="muted-sm">${unit === 'oz' ? 'fl oz / g' : 'ml / giorno'}</span>
          </div>
          <div class="summary-card">
            <div class="summary-icon summary-icon--tertiary">
              <span class="material-symbols-outlined" style="font-size:18px">verified</span>
            </div>
            <span class="eyebrow">Obiettivo</span>
            <span class="summary-val summary-val--tertiary">${reachedCount}/7</span>
            <span class="muted-sm">giorni (${reachedPct}%)</span>
          </div>
          <div class="summary-card">
            <div class="summary-icon summary-icon--secondary">
              <span class="material-symbols-outlined" style="font-size:18px">emoji_events</span>
            </div>
            <span class="eyebrow">Migliore</span>
            <span class="summary-val summary-val--secondary">${bestDay.dayShort}</span>
            <span class="muted-sm">${formatVolume(bestDay.totalMl, unit)}</span>
          </div>
        </div>
      </section>

      <!-- Registro Bevute del Giorno Selezionato -->
      <section style="display:flex;flex-direction:column;gap:0.65rem;">
        <div class="quick-header">
          <h3 class="section-heading">${selectedDay.isToday ? 'Registro di Oggi' : `Registro del ${selectedDay.dateLabel}`}</h3>
          <span style="font-size:12px;font-weight:700;color:var(--primary);">${selectedLogs.length} ${selectedLogs.length === 1 ? 'bevuta' : 'bevute'}</span>
        </div>

        <div class="log-list">
          ${
            selectedLogs.length === 0
              ? `<div class="card-surface" style="text-align:center;padding:1.5rem;"><span class="muted-sm">Nessuna bevuta registrata in questa giornata.</span></div>`
              : selectedLogs
                  .map((item) => {
                    const dMeta = getDrinkMeta(item.drinkId);
                    return `
                      <div class="log-item">
                        <div class="log-item__left">
                          <div class="log-item__icon log-item__icon--${dMeta.tone}">
                            <span class="material-symbols-outlined">${dMeta.icon}</span>
                          </div>
                          <div style="min-width:0;">
                            <div class="log-item__title">${escapeHtml(item.label)}</div>
                            <div class="muted-sm">Ore ${item.time || formatTime(item.timestamp)} • ${dMeta.detail}</div>
                          </div>
                        </div>
                        <div class="log-item__right">
                          <span class="log-amount-pill">+${formatVolume(item.effectiveMl, unit)}</span>
                          <button type="button" class="log-delete-btn" data-delete-log="${item.id}" aria-label="Elimina bevuta">
                            <span class="material-symbols-outlined" style="font-size:18px">delete</span>
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </section>
    </div>
  `;

  mainEl.querySelectorAll('[data-day-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedHistoryDayKey = btn.dataset.dayKey;
      render();
    });
  });

  mainEl.querySelectorAll('[data-delete-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const removed = removeLogById(state, btn.dataset.deleteLog, selectedDay.key);
      if (removed) {
        render();
        showToast('Voce eliminata dal registro');
      }
    });
  });
}

/* ==================== VIEW 3: IMPOSTAZIONI ==================== */
function renderImpostazioni() {
  const { settings, profile } = state;
  const unit = settings.unit;
  const glassesApprox = Math.max(1, Math.round(state.dailyGoal / 250));
  const activityLabels = {
    light: 'Attività leggera',
    moderate: 'Attività moderata',
    active: 'Attività intensa'
  };
  const prog = getProgressionStats(state);

  mainEl.innerHTML = `
    <div class="view-fade" style="display:flex;flex-direction:column;gap:1.4rem;">
      <!-- Profilo -->
      <div class="profile-card">
        <div class="profile-card__left">
          <div class="profile-avatar">
            <span class="material-symbols-outlined icon-filled" style="font-size:30px">face_6</span>
            <div class="profile-avatar__leaf">
              <span class="material-symbols-outlined icon-filled" style="font-size:13px">eco</span>
            </div>
          </div>
          <div>
            <div style="font-size:17px;font-weight:700;">Ciao, ${escapeHtml(profile.name)}! ✨</div>
            <div class="muted-sm">Livello ${prog.unlockedLevel} • ${prog.completedDays} giorni al 100%</div>
          </div>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-edit-profile" aria-label="Modifica profilo">
          <span class="material-symbols-outlined" style="font-size:20px">edit</span>
        </button>
      </div>

      <!-- SEZIONE 1: OBIETTIVO -->
      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled" style="color:var(--primary);font-size:20px">water_full</span>
            <h2 class="section-heading">Obiettivo e Calcolo Idrico</h2>
          </div>
          <span class="eyebrow eyebrow--primary">Ottimale</span>
        </div>

        <div class="card-surface">
          <div class="goal-stepper-box">
            <span class="eyebrow">Target Giornaliero</span>
            <div class="stepper-controls">
              <button type="button" class="stepper-btn" id="btn-goal-dec" aria-label="Diminuisci obiettivo">
                <span class="material-symbols-outlined">remove</span>
              </button>
              <div>
                <div style="display:flex;align-items:baseline;justify-content:center;gap:4px;">
                  <span class="hero-current" id="settings-goal-val" style="font-size:32px;">${formatVolume(state.dailyGoal, unit, false)}</span>
                  <span style="font-size:16px;font-weight:700;color:var(--primary);">${unit === 'oz' ? 'fl oz' : 'ml'}</span>
                </div>
                <span class="muted-sm">circa ${glassesApprox} bicchieri d'acqua</span>
              </div>
              <button type="button" class="stepper-btn" id="btn-goal-inc" aria-label="Aumenta obiettivo">
                <span class="material-symbols-outlined">add</span>
              </button>
            </div>
            <input id="settings-goal-range" class="goal-range" type="range" min="1200" max="3600" step="50" value="${state.dailyGoal}" aria-label="Regola obiettivo giornaliero" />
          </div>

          <button type="button" class="callout-row" id="btn-smart-calc">
            <div class="callout-row__left">
              <div class="callout-badge">
                <span class="material-symbols-outlined" style="font-size:20px">magic_button</span>
              </div>
              <div>
                <div style="font-size:14px;font-weight:700;">Ricalcola con stile di vita</div>
                <div class="muted-sm">Basato su ${profile.weightKg} kg • ${activityLabels[profile.activity]}</div>
              </div>
            </div>
            <span class="material-symbols-outlined" style="color:var(--outline)">chevron_right</span>
          </button>

          <div style="display:flex;flex-direction:column;gap:0.45rem;">
            <span class="eyebrow">Bevande conteggiate</span>
            <div class="drink-chips">
              ${DRINK_TYPES.map(
                (d) => `
                <span class="drink-chip is-active" style="cursor:default;">
                  <span class="material-symbols-outlined icon-filled">${d.icon}</span>
                  <span>${d.label} ${Math.round(d.factor * 100)}%</span>
                </span>
              `
              ).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- SEZIONE 2: PROMEMORIA -->
      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled" style="color:var(--secondary);font-size:20px">schedule</span>
            <h2 class="section-heading">Promemoria e Ritmo</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="toggle-row">
            <div>
              <div style="font-size:15px;font-weight:700;">Promemoria Intelligenti</div>
              <div class="muted-sm">Notifiche dolci solo se sei in ritardo</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="toggle-reminders" ${settings.smartReminders ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>

          <div class="time-grid">
            <label class="time-card">
              <div style="display:flex;align-items:center;gap:5px;color:var(--secondary);">
                <span class="material-symbols-outlined icon-filled" style="font-size:18px">wb_sunny</span>
                <span class="eyebrow" style="color:var(--secondary);">Sveglia</span>
              </div>
              <input type="time" class="time-input" id="input-wake" value="${settings.wakeTime}" />
              <span class="muted-sm">Inizio idratazione</span>
            </label>
            <label class="time-card">
              <div style="display:flex;align-items:center;gap:5px;color:var(--tertiary);">
                <span class="material-symbols-outlined icon-filled" style="font-size:18px">bedtime</span>
                <span class="eyebrow" style="color:var(--tertiary);">Sonno</span>
              </div>
              <input type="time" class="time-input" id="input-sleep" value="${settings.sleepTime}" />
              <span class="muted-sm">Silenzioso</span>
            </label>
          </div>

          <div style="display:flex;flex-direction:column;gap:0.45rem;">
            <div class="quick-header">
              <span class="eyebrow">Intervallo Notifiche</span>
              <span style="font-size:12px;font-weight:700;color:var(--primary);">Consigliato</span>
            </div>
            <div class="segmented">
              ${[
                { min: 60, label: 'Ogni ora' },
                { min: 90, label: 'Ogni 90 min' },
                { min: 120, label: 'Ogni 2 ore' }
              ]
                .map(
                  (opt) => `
                <button type="button" class="segmented__btn ${settings.intervalMinutes === opt.min ? 'is-active' : ''}" data-interval="${opt.min}">
                  ${opt.label}
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="callout-row" style="background:var(--surface-container-low);cursor:default;">
            <div class="callout-row__left">
              <div class="callout-badge" style="background:var(--secondary-fixed);color:var(--on-secondary-fixed);">
                <span class="material-symbols-outlined" style="font-size:19px">music_note</span>
              </div>
              <div>
                <div style="font-size:14px;font-weight:700;">Goccia d'acqua giocosa 🎵</div>
                <div class="muted-sm">Effetto morbido "Bloop!"</div>
              </div>
            </div>
            <button type="button" class="icon-circle-btn" id="btn-test-sound" style="background:var(--surface-container-lowest);" aria-label="Riproduci anteprima suono">
              <span class="material-symbols-outlined">play_arrow</span>
            </button>
          </div>
        </div>
      </section>

      <!-- SEZIONE 3: GALLERIA LIVELLI E MASCOTTE -->
      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined icon-filled" style="color:var(--tertiary);font-size:20px">auto_awesome</span>
            <h2 class="section-heading">Galleria Livelli (0–5)</h2>
          </div>
          <span class="eyebrow eyebrow--primary">${prog.completedDays} giorni al 100%</span>
        </div>
        <p class="muted-sm" style="margin:0 4px;">
          Sblocca nuove forme raggiungendo il 100% del tuo obiettivo giornaliero (anche in giorni non consecutivi).
        </p>

        <div class="xp-card" style="cursor:default;">
          <div class="xp-card__top">
            <span class="eyebrow eyebrow--primary">
              ${
                prog.nextLevel
                  ? `Prossimo: Lv. ${prog.nextLevel.level} • ${prog.nextLevel.name}`
                  : 'Tutti i 6 livelli sbloccati! 🌍'
              }
            </span>
            <span style="font-size:12px;font-weight:800;color:var(--primary);">
              ${prog.nextLevel ? `${prog.completedDays} / ${prog.nextLevel.daysRequired} giorni` : `${prog.completedDays} giorni`}
            </span>
          </div>
          <div class="xp-bar-track">
            <div class="xp-bar-fill" style="width:${prog.progressToNextPct}%"></div>
          </div>
        </div>

        <div class="mascot-grid">
          ${renderEvolutionCardsHtml(prog)}
        </div>
      </section>

      <!-- SEZIONE 4: PREFERENZE GENERALI & BACKUP -->
      <section class="settings-section">
        <div class="settings-section__head">
          <div class="settings-section__title">
            <span class="material-symbols-outlined" style="color:var(--outline);font-size:20px">tune</span>
            <h2 class="section-heading">Preferenze e Backup</h2>
          </div>
        </div>

        <div class="card-surface">
          <div class="toggle-row">
            <div>
              <div style="font-size:14px;font-weight:700;">Unità di Misura</div>
              <div class="muted-sm">Standard per bevande e contenitori</div>
            </div>
            <div class="segmented segmented--2" style="width:136px;">
              <button type="button" class="segmented__btn ${unit === 'ml' ? 'is-active' : ''}" data-unit="ml">ml</button>
              <button type="button" class="segmented__btn ${unit === 'oz' ? 'is-active' : ''}" data-unit="oz">fl oz</button>
            </div>
          </div>

          <div class="toggle-row">
            <div>
              <div style="font-size:14px;font-weight:700;">Suoni interattivi</div>
              <div class="muted-sm">Feedback sonoro all'aggiunta bevande</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="toggle-sound" ${settings.soundEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>

          <button type="button" class="callout-row" id="btn-export-backup" style="background:var(--surface-container-low);">
            <div class="callout-row__left">
              <div class="callout-badge" style="background:var(--primary-fixed);color:var(--on-primary-fixed);">
                <span class="material-symbols-outlined" style="font-size:19px">download</span>
              </div>
              <div>
                <div style="font-size:14px;font-weight:700;">Esporta Backup (JSON)</div>
                <div class="muted-sm">Salva storico, livelli e preferenze</div>
              </div>
            </div>
            <span class="material-symbols-outlined" style="color:var(--outline)">chevron_right</span>
          </button>

          <button type="button" class="callout-row" id="btn-import-backup" style="background:var(--surface-container-low);">
            <div class="callout-row__left">
              <div class="callout-badge" style="background:var(--tertiary-fixed);color:var(--on-tertiary-fixed);">
                <span class="material-symbols-outlined" style="font-size:19px">upload_file</span>
              </div>
              <div>
                <div style="font-size:14px;font-weight:700;">Importa Backup (JSON)</div>
                <div class="muted-sm">Ripristina i progressi da un file salvato</div>
              </div>
            </div>
            <span class="material-symbols-outlined" style="color:var(--outline)">chevron_right</span>
          </button>
          <input type="file" id="input-import-file" accept="application/json,.json" hidden />

          <button type="button" class="callout-row" id="btn-reset-demo" style="background:var(--surface-container-low);">
            <div class="callout-row__left">
              <div class="callout-badge" style="background:var(--error-container);color:var(--error);">
                <span class="material-symbols-outlined" style="font-size:19px">restart_alt</span>
              </div>
              <div>
                <div style="font-size:14px;font-weight:700;">Azzera tutti i dati</div>
                <div class="muted-sm">Ultimo salvataggio: ${formatTime(state.lastSavedAt)}</div>
              </div>
            </div>
            <span class="material-symbols-outlined" style="color:var(--outline)">chevron_right</span>
          </button>
        </div>
      </section>

      <footer class="app-footer">
        <div class="footer-version">
          <span class="material-symbols-outlined" style="font-size:15px">bubble_chart</span>
          <span>HydroPop PWA v1.2 • WaterFlow</span>
        </div>
        <span class="muted-sm">Rimani idratato e splendi ogni giorno 💧</span>
      </footer>
    </div>
  `;

  const updateGoal = (nextMl) => {
    const clamped = Math.min(3600, Math.max(1200, Math.round(nextMl / 50) * 50));
    state.dailyGoal = clamped;
    saveData(state);
    syncLevelUnlocks(state);
    render();
  };

  mainEl.querySelector('#btn-goal-dec')?.addEventListener('click', () => updateGoal(state.dailyGoal - 100));
  mainEl.querySelector('#btn-goal-inc')?.addEventListener('click', () => updateGoal(state.dailyGoal + 100));
  mainEl.querySelector('#settings-goal-range')?.addEventListener('input', (e) => {
    state.dailyGoal = Number(e.target.value);
    saveData(state);
    const valEl = mainEl.querySelector('#settings-goal-val');
    if (valEl) valEl.textContent = formatVolume(state.dailyGoal, state.settings.unit, false);
  });
  mainEl.querySelector('#settings-goal-range')?.addEventListener('change', () => {
    syncLevelUnlocks(state);
    render();
  });

  mainEl.querySelector('#btn-edit-profile')?.addEventListener('click', openProfileModal);
  mainEl.querySelector('#btn-smart-calc')?.addEventListener('click', openLifestyleModal);

  mainEl.querySelector('#toggle-reminders')?.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    state.settings.smartReminders = enabled;
    saveData(state);
    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      const perm = await Notification.requestPermission().catch(() => 'denied');
      showToast(perm === 'granted' ? 'Promemoria attivati! 🔔' : 'Promemoria salvati (notifiche browser disattivate)');
    } else {
      showToast(enabled ? 'Promemoria intelligenti attivi 🔔' : 'Promemoria disattivati');
    }
  });

  mainEl.querySelector('#input-wake')?.addEventListener('change', (e) => {
    state.settings.wakeTime = e.target.value;
    saveData(state);
  });
  mainEl.querySelector('#input-sleep')?.addEventListener('change', (e) => {
    state.settings.sleepTime = e.target.value;
    saveData(state);
  });

  mainEl.querySelectorAll('[data-interval]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.intervalMinutes = Number(btn.dataset.interval);
      saveData(state);
      render();
      showToast(`Intervallo aggiornato: ogni ${state.settings.intervalMinutes} min`);
    });
  });

  mainEl.querySelector('#btn-test-sound')?.addEventListener('click', () => {
    playBloop();
    showToast('Bloop! 💧');
  });

  mainEl.querySelectorAll('[data-mascot-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvlNum = Number(btn.dataset.mascotLevel);
      const unlocked = btn.dataset.unlocked === 'true';
      const chosen = getLevelMeta(lvlNum);
      if (!unlocked) {
        showToast(`🔒 Sblocca con ${chosen.hint}`);
        return;
      }
      state.selectedMascot = lvlNum;
      saveData(state);
      render();
      showToast(`Mascotte "${chosen.name}" selezionata ✨`);
    });
  });

  mainEl.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.unit = btn.dataset.unit;
      saveData(state);
      render();
      showToast(`Unità cambiata in ${state.settings.unit === 'oz' ? 'fl oz' : 'ml'}`);
    });
  });

  mainEl.querySelector('#toggle-sound')?.addEventListener('change', (e) => {
    state.settings.soundEnabled = e.target.checked;
    saveData(state);
  });

  mainEl.querySelector('#btn-export-backup')?.addEventListener('click', () => {
    const json = exportBackupJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hydropop-backup-${dateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup JSON esportato! 💾');
  });

  const fileInput = mainEl.querySelector('#input-import-file');
  mainEl.querySelector('#btn-import-backup')?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      state = importBackupJson(text);
      syncDayRollover(state);
      syncLevelUnlocks(state);
      render();
      showToast('Backup importato con successo! ✅');
    } catch (err) {
      showToast(err?.message || 'Errore nella lettura del file JSON');
    } finally {
      fileInput.value = '';
    }
  });

  mainEl.querySelector('#btn-reset-demo')?.addEventListener('click', () => {
    openModal(
      `
      <h3 class="headline-md">Azzerare tutti i dati?</h3>
      <p class="muted-sm" style="margin:0;">Cancellerai lo storico e ripartirai da 0 ml e Livello 0. Puoi prima esportare un backup JSON.</p>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="m-cancel-reset">Annulla</button>
        <button type="button" class="btn-primary" id="m-confirm-reset" style="background:var(--error);">Azzera</button>
      </div>
      `,
      (sheet) => {
        sheet.querySelector('#m-cancel-reset').addEventListener('click', closeModal);
        sheet.querySelector('#m-confirm-reset').addEventListener('click', () => {
          state = resetData();
          closeModal();
          render();
          showToast('Dati azzerati. Pronto per iniziare!');
        });
      }
    );
  });
}

function openProfileModal() {
  openModal(
    `
    <h3 class="headline-md">Modifica profilo</h3>
    <div class="field-group">
      <label class="eyebrow" for="profile-name-input">Il tuo nome</label>
      <input id="profile-name-input" class="field-input" type="text" maxlength="24" value="${escapeHtml(state.profile.name)}" />
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="modal-cancel">Annulla</button>
      <button type="button" class="btn-primary" id="modal-save">Salva</button>
    </div>
  `,
    (sheet) => {
      sheet.querySelector('#modal-cancel').addEventListener('click', closeModal);
      sheet.querySelector('#modal-save').addEventListener('click', () => {
        const name = sheet.querySelector('#profile-name-input').value.trim();
        if (name) {
          state.profile.name = name;
          saveData(state);
          closeModal();
          render();
          showToast(`Ciao, ${name}! ✨`);
        }
      });
    }
  );
}

function openLifestyleModal() {
  openModal(
    `
    <h3 class="headline-md">Calcolo Idrico Smart</h3>
    <p class="muted-sm" style="margin:0;">Calcoliamo il tuo obiettivo giornaliero consigliato in base a peso e attività.</p>
    <div class="field-group">
      <label class="eyebrow" for="calc-weight">Peso corporeo (kg)</label>
      <input id="calc-weight" class="field-input" type="number" min="35" max="160" value="${state.profile.weightKg}" />
    </div>
    <div class="field-group">
      <label class="eyebrow" for="calc-activity">Livello di attività</label>
      <select id="calc-activity" class="field-input">
        <option value="light" ${state.profile.activity === 'light' ? 'selected' : ''}>Leggera (ufficio / camminate)</option>
        <option value="moderate" ${state.profile.activity === 'moderate' ? 'selected' : ''}>Moderata (sport 2-3 volte/sett)</option>
        <option value="active" ${state.profile.activity === 'active' ? 'selected' : ''}>Intensa (allenamento quotidiano)</option>
      </select>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="modal-cancel">Annulla</button>
      <button type="button" class="btn-primary" id="modal-save">Applica target</button>
    </div>
  `,
    (sheet) => {
      sheet.querySelector('#modal-cancel').addEventListener('click', closeModal);
      sheet.querySelector('#modal-save').addEventListener('click', () => {
        const weight = Math.min(160, Math.max(35, Number(sheet.querySelector('#calc-weight').value) || 68));
        const activity = sheet.querySelector('#calc-activity').value;
        state.profile.weightKg = weight;
        state.profile.activity = activity;
        state.dailyGoal = calculateSmartGoal(weight, activity);
        saveData(state);
        syncLevelUnlocks(state);
        closeModal();
        render();
        showToast(`Nuovo obiettivo: ${formatVolume(state.dailyGoal, state.settings.unit)} ✨`);
      });
    }
  );
}

function render() {
  if (currentTab === 'oggi') renderOggi();
  else if (currentTab === 'storico') renderStorico();
  else renderImpostazioni();
}

/* ==================== NAVIGATION, MIDNIGHT ROLLOVER & PWA ==================== */
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => setTab(btn.dataset.tab));
});

// Cliccando sull'icona profilo in alto a destra si apre la galleria dei 6 livelli
document.getElementById('btn-header-profile')?.addEventListener('click', openEvolutionModal);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && syncDayRollover(state)) {
    selectedHistoryDayKey = dateKey();
    render();
  }
});

setInterval(() => {
  if (syncDayRollover(state)) {
    selectedHistoryDayKey = dateKey();
    render();
  }
}, 30000);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  installBtn.hidden = false;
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
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
