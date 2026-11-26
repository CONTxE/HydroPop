import {
  EVOLUTION_LEVELS,
  URINE_CHECK_LEVELS,
  calculateSmartGoal,
  formatVolume,
  getDayUrineCheck,
  getDrinkMeta,
  getLevelMeta,
  getProgressionStats,
  getTodayHasSupplements,
  getUrineCheckMeta,
  removeCustomPreset,
  resetData,
  saveCustomPreset,
  saveData,
  syncLevelUnlocks,
  updateBaseDailyGoal
} from '../state.js';
import { getFaceMarkup, renderMascotSVG } from '../mascots.js';
import { renderContainerSvg } from './drinkIcons.js';
import { escapeHtml } from '../utils/format.js';
import { showToast } from './toast.js';

let lastFocusedEl = null;
let initialized = false;

function getModalElements() {
  return {
    backdrop: document.getElementById('modal-backdrop'),
    sheet: document.getElementById('modal-sheet')
  };
}

function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  );
}

function handleModalKeydown(e) {
  const { backdrop, sheet } = getModalElements();
  if (!backdrop || backdrop.hidden) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    closeModal();
    return;
  }

  if (e.key === 'Tab') {
    const focusables = getFocusableElements(sheet);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

function ensureModalListeners() {
  if (initialized) return;
  initialized = true;

  const { backdrop } = getModalElements();
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', handleModalKeydown);
}

export function openModal(html, onBind, { labelledBy = '' } = {}) {
  ensureModalListeners();
  const { backdrop, sheet } = getModalElements();
  if (!backdrop || !sheet) return;

  lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  sheet.innerHTML = html;
  if (labelledBy) {
    sheet.setAttribute('aria-labelledby', labelledBy);
  } else {
    sheet.removeAttribute('aria-labelledby');
  }

  backdrop.hidden = false;
  document.body.classList.add('modal-open');

  if (onBind) onBind(sheet);

  const focusTarget = sheet.querySelector('[data-autofocus]') || getFocusableElements(sheet)[0];
  if (focusTarget) {
    requestAnimationFrame(() => focusTarget.focus());
  }
}

export function closeModal() {
  const { backdrop, sheet } = getModalElements();
  if (!backdrop || !sheet || backdrop.hidden) return;

  backdrop.hidden = true;
  sheet.innerHTML = '';
  document.body.classList.remove('modal-open');

  if (lastFocusedEl && lastFocusedEl.isConnected) {
    lastFocusedEl.focus();
  }
  lastFocusedEl = null;
}

export function renderEvolutionCardsHtml(state, prog) {
  return EVOLUTION_LEVELS.map((lvl) => {
    const unlocked = lvl.level <= prog.unlockedLevel;
    const selected = state.selectedMascot === lvl.level;
    const statusLabel = unlocked
      ? selected
        ? 'Attiva nella Home'
        : 'Tocca per selezionare'
      : lvl.hint;

    return `
      <button
        type="button"
        class="mascot-card ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}"
        data-mascot-level="${lvl.level}"
        data-unlocked="${unlocked}"
        aria-pressed="${selected}"
      >
        <span class="mascot-card__lvl">Lv. ${lvl.level}</span>
        ${
          selected
            ? `<span class="mascot-card__status mascot-card__status--active" aria-hidden="true"><span class="material-symbols-outlined">check</span></span>`
            : !unlocked
              ? `<span class="mascot-card__status mascot-card__status--locked" aria-hidden="true"><span class="material-symbols-outlined">lock</span></span>`
              : ''
        }
        <div class="mascot-card__preview">
          ${renderMascotSVG(lvl.level, unlocked ? 72 : 35, 'thumb')}
        </div>
        <span class="mascot-card__name">${escapeHtml(lvl.name)}</span>
        <span class="mascot-card__hint">${escapeHtml(statusLabel)}</span>
      </button>
    `;
  }).join('');
}

export function openLevelUnlockModal(levelMeta) {
  openModal(
    `
    <div class="unlock-modal">
      <div class="unlock-modal__badge">
        <span class="material-symbols-outlined icon-filled">auto_awesome</span>
        <span>Nuovo traguardo sbloccato</span>
      </div>
      <h3 class="headline-lg" id="modal-title-unlock">Livello ${levelMeta.level}: ${escapeHtml(levelMeta.name)}</h3>
      <div class="unlock-modal__stage">
        <div class="mascot-shadow"></div>
        ${renderMascotSVG(levelMeta.level, 100, 'modal')}
      </div>
      <p class="modal-copy">
        Hai completato <strong>${levelMeta.daysRequired} giorni</strong> al 100% del tuo obiettivo.
        La nuova mascotte è già attiva nella schermata Oggi.
      </p>
      <button type="button" class="btn-primary btn-full" id="btn-unlock-ok" data-autofocus>
        Continua
      </button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#btn-unlock-ok')?.addEventListener('click', closeModal);
    },
    { labelledBy: 'modal-title-unlock' }
  );
}

export function openCustomAmountModal(state, { onAddWater }) {
  const unit = state.settings.unit;
  const drink = getDrinkMeta(state.settings.selectedDrink);
  const isOz = unit === 'oz';
  const minVal = isOz ? 0.5 : 10;
  const maxVal = isOz ? 170 : 5000;
  const defaultVal = isOz ? '12' : '330';
  const stepVal = isOz ? '0.5' : '10';
  const unitLabel = isOz ? 'fl oz' : 'ml';

  const builtinPresets =
    drink.id === 'coca_zero'
      ? [
          { ml: 125, label: 'Mezzo bicchiere', kind: 'half_glass', drinkId: 'water' },
          { ml: 150, label: 'Cappuccino', kind: 'cappuccino', drinkId: 'coffee' },
          { ml: 250, label: 'Bicchiere', kind: 'glass', drinkId: 'water' },
          { ml: 1000, label: 'Bottiglia', kind: 'bottle_large', drinkId: 'water' },
          { ml: 1500, label: 'Caraffa', kind: 'bottle_large', drinkId: 'water' }
        ]
      : drink.id === 'tea'
        ? [
            { ml: 125, label: 'Mezzo bicchiere', kind: 'half_glass', drinkId: 'tea' },
            { ml: 150, label: 'Cappuccino', kind: 'cappuccino', drinkId: 'coffee' },
            { ml: 750, label: 'Borraccia', kind: 'borraccia', drinkId: 'tea' },
            { ml: 1000, label: 'Bottiglia', kind: 'bottle_large', drinkId: 'water' },
            { ml: 1500, label: 'Caraffa', kind: 'bottle_large', drinkId: 'water' }
          ]
        : drink.id === 'coffee'
          ? [
              { ml: 125, label: 'Mezzo bicchiere', kind: 'half_glass', drinkId: 'water' },
              { ml: 250, label: 'Bicchiere', kind: 'glass', drinkId: 'water' },
              { ml: 1000, label: 'Bottiglia', kind: 'bottle_large', drinkId: 'water' }
            ]
          : [
              { ml: 125, label: 'Mezzo bicchiere', kind: 'half_glass', drinkId: 'water' },
              { ml: 150, label: 'Cappuccino', kind: 'cappuccino', drinkId: 'coffee' },
              { ml: 200, label: 'Tazza', kind: 'mug', drinkId: 'tea' },
              { ml: 1000, label: 'Bottiglia', kind: 'bottle_large', drinkId: 'water' },
              { ml: 1500, label: 'Caraffa', kind: 'bottle_large', drinkId: 'water' }
            ];

  const renderPresetsStrip = () => {
    const saved = (state.customPresets || []).map((p) => ({
      ...p,
      isSaved: true,
      kind:
        p.drinkId === 'coffee'
          ? 'cappuccino'
          : p.ml <= 160
            ? 'half_glass'
            : p.ml <= 260
              ? 'glass'
              : p.ml <= 550
                ? 'bottle_small'
                : 'bottle_large'
    }));
    const all = [...saved, ...builtinPresets];
    return all
      .map(
        (p) => `
        <div class="custom-preset-item">
          <button
            type="button"
            class="custom-preset-btn"
            data-preset-ml="${p.ml}"
            data-preset-label="${escapeHtml(p.label)}"
            data-preset-drink-id="${escapeHtml(p.drinkId || drink.id)}"
          >
            <span class="custom-preset-btn__icon">${renderContainerSvg(p.kind, p.drinkId || drink.id, 'custom-preset-svg')}</span>
            <span class="custom-preset-btn__name">${escapeHtml(p.label)}</span>
            <span class="custom-preset-btn__vol tabular-num">${formatVolume(p.ml, unit)}</span>
          </button>
          ${
            p.isSaved
              ? `<button type="button" class="custom-preset-del" data-del-preset="${escapeHtml(p.id)}" aria-label="Rimuovi ${escapeHtml(p.label)}">×</button>`
              : ''
          }
        </div>
      `
      )
      .join('');
  };

  openModal(
    `
    <form class="modal-form" id="form-custom-amount" novalidate>
      <div class="modal-header">
        <h3 class="headline-md" id="modal-title-custom">Aggiungi quantità</h3>
        <p class="modal-copy">
          Bevanda attiva: <strong>${escapeHtml(drink.label)}</strong> (${Math.round(drink.factor * 100)}% idratazione)
        </p>
      </div>
      <div class="custom-presets-group">
        <span class="field-label">Scelte rapide</span>
        <div class="custom-presets-grid" id="custom-presets-strip">
          ${renderPresetsStrip()}
        </div>
      </div>
      <div class="field-group">
        <label class="field-label" for="custom-ml-input">Quantità (${unitLabel})</label>
        <input
          id="custom-ml-input"
          class="field-input"
          type="number"
          inputmode="decimal"
          min="${minVal}"
          max="${maxVal}"
          step="${stepVal}"
          value="${defaultVal}"
          aria-describedby="custom-ml-error"
          data-autofocus
          required
        />
        <span class="field-hint">Valore consentito: da ${minVal} a ${maxVal} ${unitLabel}</span>
        <span class="field-error" id="custom-ml-error" role="alert" hidden></span>
      </div>
      <div class="field-group">
        <label class="field-label" for="custom-label-input">Etichetta (opzionale)</label>
        <input
          id="custom-label-input"
          class="field-input"
          type="text"
          maxlength="40"
          placeholder="Es. Borraccia palestra"
        />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="modal-cancel">Annulla</button>
        <button type="submit" class="btn-primary">Aggiungi</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-custom-amount');
      const amountInput = sheet.querySelector('#custom-ml-input');
      const labelInput = sheet.querySelector('#custom-label-input');
      const errorEl = sheet.querySelector('#custom-ml-error');

      const clearError = () => {
        errorEl.hidden = true;
        errorEl.textContent = '';
        amountInput.removeAttribute('aria-invalid');
      };

      const presetsStrip = sheet.querySelector('#custom-presets-strip');
      let selectedBuiltin = false;
      let selectedPresetDrinkId = null;

      const bindPresetsStrip = () => {
        sheet.querySelectorAll('[data-preset-ml]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const ml = Number(btn.dataset.presetMl);
            amountInput.value = isOz ? String(Math.round((ml / 29.5735) * 10) / 10) : String(ml);
            labelInput.value = btn.dataset.presetLabel || '';
            selectedBuiltin = !btn.parentElement?.querySelector('[data-del-preset]');
            selectedPresetDrinkId = btn.dataset.presetDrinkId || drink.id;
            sheet.querySelectorAll('[data-preset-ml]').forEach((el) => {
              el.classList.toggle('is-active', el === btn);
            });
            clearError();
          });
        });

        sheet.querySelectorAll('[data-del-preset]').forEach((delBtn) => {
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            removeCustomPreset(state, delBtn.dataset.delPreset);
            if (presetsStrip) {
              presetsStrip.innerHTML = renderPresetsStrip();
              bindPresetsStrip();
            }
          });
        });
      };

      amountInput.addEventListener('input', () => {
        selectedBuiltin = false;
        clearError();
      });
      labelInput.addEventListener('input', () => {
        selectedBuiltin = false;
        selectedPresetDrinkId = null;
      });
      sheet.querySelector('#modal-cancel')?.addEventListener('click', closeModal);
      bindPresetsStrip();

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const rawVal = Number.parseFloat(amountInput.value.replace(',', '.'));
        if (!Number.isFinite(rawVal) || rawVal < minVal || rawVal > maxVal) {
          errorEl.textContent = `Inserisci una quantità tra ${minVal} e ${maxVal} ${unitLabel}.`;
          errorEl.hidden = false;
          amountInput.setAttribute('aria-invalid', 'true');
          amountInput.focus();
          return;
        }

        const ml = isOz ? Math.round(rawVal * 29.5735) : Math.round(rawVal);
        const clampedMl = Math.min(5000, Math.max(10, ml));
        const rawLabel = labelInput.value.trim().slice(0, 40);
        const effectiveDrinkId = selectedPresetDrinkId || drink.id;
        if (rawLabel && !selectedBuiltin) {
          saveCustomPreset(state, { label: rawLabel, ml: clampedMl, drinkId: effectiveDrinkId });
        }
        const label = rawLabel || `${getDrinkMeta(effectiveDrinkId).label} personalizzata`;
        closeModal();
        onAddWater(clampedMl, label, effectiveDrinkId);
      });
    },
    { labelledBy: 'modal-title-custom' }
  );
}

export function openEvolutionModal(state, { onSelectMascot }) {
  const prog = getProgressionStats(state);
  openModal(
    `
    <div class="modal-header modal-header--row">
      <h3 class="headline-md" id="modal-title-evo">Galleria Livelli</h3>
      <span class="pill-metric">${prog.completedDays} ${prog.completedDays === 1 ? 'giorno' : 'giorni'} al 100%</span>
    </div>
    <p class="modal-copy">
      Completa il tuo obiettivo giornaliero per sbloccare tutte e 6 le mascotte. Tocca una forma sbloccata per usarla nella schermata Oggi.
    </p>
    <div class="mascot-grid mascot-grid--modal">
      ${renderEvolutionCardsHtml(state, prog)}
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary btn-full" id="modal-close-evo" data-autofocus>Chiudi</button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#modal-close-evo')?.addEventListener('click', closeModal);
      sheet.querySelectorAll('[data-mascot-level]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lvlNum = Number(btn.dataset.mascotLevel);
          const unlocked = btn.dataset.unlocked === 'true';
          const lvl = getLevelMeta(lvlNum);
          if (!unlocked) {
            showToast(`Bloccata: completa ${lvl.hint.toLowerCase()}.`);
            return;
          }
          state.selectedMascot = lvlNum;
          saveData(state);
          closeModal();
          onSelectMascot(lvl);
        });
      });
    },
    { labelledBy: 'modal-title-evo' }
  );
}

export function openProfileModal(state, { onUpdated }) {
  openModal(
    `
    <form class="modal-form" id="form-profile" novalidate>
      <h3 class="headline-md" id="modal-title-profile">Modifica profilo</h3>
      <div class="field-group">
        <label class="field-label" for="profile-name-input">Il tuo nome</label>
        <input
          id="profile-name-input"
          class="field-input"
          type="text"
          maxlength="24"
          value="${escapeHtml(state.profile.name)}"
          aria-describedby="profile-name-error"
          data-autofocus
          required
        />
        <span class="field-error" id="profile-name-error" role="alert" hidden></span>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="modal-cancel">Annulla</button>
        <button type="submit" class="btn-primary">Salva nome</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-profile');
      const input = sheet.querySelector('#profile-name-input');
      const errorEl = sheet.querySelector('#profile-name-error');

      input.addEventListener('input', () => {
        errorEl.hidden = true;
        input.removeAttribute('aria-invalid');
      });

      sheet.querySelector('#modal-cancel')?.addEventListener('click', closeModal);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim().slice(0, 24);
        if (!name) {
          errorEl.textContent = 'Inserisci un nome di almeno 1 carattere.';
          errorEl.hidden = false;
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return;
        }
        state.profile.name = name;
        saveData(state);
        closeModal();
        onUpdated();
        showToast(`Profilo aggiornato: ${name}`);
      });
    },
    { labelledBy: 'modal-title-profile' }
  );
}

export function openLifestyleModal(state, { onUpdated }) {
  openModal(
    `
    <form class="modal-form" id="form-lifestyle" novalidate>
      <div class="modal-header">
        <h3 class="headline-md" id="modal-title-lifestyle">Calcolo idrico smart</h3>
        <p class="modal-copy">
          Stima il tuo obiettivo giornaliero consigliato in base a peso e livello di attività.
        </p>
      </div>
      <div class="field-group">
        <label class="field-label" for="calc-weight">Peso corporeo (kg)</label>
        <input
          id="calc-weight"
          class="field-input"
          type="number"
          inputmode="numeric"
          min="35"
          max="160"
          value="${state.profile.weightKg}"
          aria-describedby="calc-weight-error"
          data-autofocus
          required
        />
        <span class="field-error" id="calc-weight-error" role="alert" hidden></span>
      </div>
      <div class="field-group">
        <label class="field-label" for="calc-activity">Livello di attività</label>
        <select id="calc-activity" class="field-input">
          <option value="light" ${state.profile.activity === 'light' ? 'selected' : ''}>Leggera (ufficio o camminate)</option>
          <option value="moderate" ${state.profile.activity === 'moderate' ? 'selected' : ''}>Moderata (sport 2-3 volte a settimana)</option>
          <option value="active" ${state.profile.activity === 'active' ? 'selected' : ''}>Intensa (allenamento quotidiano)</option>
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="modal-cancel">Annulla</button>
        <button type="submit" class="btn-primary">Applica obiettivo</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-lifestyle');
      const weightInput = sheet.querySelector('#calc-weight');
      const activitySelect = sheet.querySelector('#calc-activity');
      const errorEl = sheet.querySelector('#calc-weight-error');

      weightInput.addEventListener('input', () => {
        errorEl.hidden = true;
        weightInput.removeAttribute('aria-invalid');
      });

      sheet.querySelector('#modal-cancel')?.addEventListener('click', closeModal);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const rawWeight = Number(weightInput.value);
        if (!Number.isFinite(rawWeight) || rawWeight < 35 || rawWeight > 160) {
          errorEl.textContent = 'Inserisci un peso compreso tra 35 e 160 kg.';
          errorEl.hidden = false;
          weightInput.setAttribute('aria-invalid', 'true');
          weightInput.focus();
          return;
        }

        const weight = Math.round(rawWeight);
        const activity = activitySelect.value;
        state.profile.weightKg = weight;
        state.profile.activity = activity;
        updateBaseDailyGoal(state, calculateSmartGoal(weight, activity));
        syncLevelUnlocks(state);
        closeModal();
        onUpdated();
        showToast(`Nuovo obiettivo: ${formatVolume(state.dailyGoal, state.settings.unit)}`);
      });
    },
    { labelledBy: 'modal-title-lifestyle' }
  );
}

function renderCheckDropSvg(level) {
  const uid = `chk-${level.id}`;
  return `
    <svg class="urine-drop-svg" viewBox="0 0 220 260" aria-hidden="true">
      <defs>
        <linearGradient id="drop-grad-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72"/>
          <stop offset="35%" stop-color="${level.color}" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="${level.color}" stop-opacity="1"/>
        </linearGradient>
      </defs>
      <path d="M110 20 C110 20 184 108 184 162 C184 206 151 242 110 242 C69 242 36 206 36 162 C36 108 110 20 110 20 Z" fill="url(#drop-grad-${uid})" stroke="rgba(11, 85, 76, 0.28)" stroke-width="5"/>
      <path d="M64 118 Q50 154 62 192" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round" opacity="0.65" fill="none"/>
      <g>${getFaceMarkup(level.facePercent, 18)}</g>
    </svg>
  `;
}

function bindSheetSwipeToClose(sheet, handle) {
  if (!sheet || !handle) return;
  let startY = 0;
  let deltaY = 0;
  let dragging = false;

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    startY = e.clientY;
    deltaY = 0;
    sheet.style.transition = 'none';
    handle.setPointerCapture?.(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    deltaY = Math.max(0, e.clientY - startY);
    sheet.style.transform = `translateY(${deltaY}px)`;
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = '';
    if (deltaY > 75) {
      sheet.style.transform = '';
      closeModal();
    } else {
      sheet.style.transform = '';
    }
  };

  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);
}

export function openUrineCheckModal(state, { onConfirm }) {
  const existingCheck = getDayUrineCheck(state);
  let selectedId = existingCheck ? existingCheck.level : 'light_yellow';
  let hasSupplements = getTodayHasSupplements(state);

  const renderFeedback = (lvl) => {
    const isAction = lvl.actionMl > 0;
    return `
      <div class="urine-feedback__top">
        <span class="urine-feedback__dot" style="background:${lvl.color}" aria-hidden="true"></span>
        <span class="urine-feedback__title">${escapeHtml(lvl.name)} — ${escapeHtml(lvl.status)}</span>
      </div>
      <p class="urine-feedback__desc">${escapeHtml(lvl.description)}</p>
      <label class="urine-supplements-row" for="toggle-urine-supplements">
        <span class="urine-supplements-text">Ho assunto multivitaminici / vitamine B oggi</span>
        <span class="switch">
          <input type="checkbox" id="toggle-urine-supplements" ${hasSupplements ? 'checked' : ''} />
          <span class="switch-track"></span>
        </span>
      </label>
      <button
        type="button"
        class="${isAction ? 'btn-primary' : 'btn-secondary'} btn-full urine-confirm-btn"
        id="btn-urine-confirm"
      >
        <span class="material-symbols-outlined ${isAction ? 'icon-filled' : ''}" aria-hidden="true">${isAction ? 'water_drop' : 'check_circle'}</span>
        <span>${escapeHtml(lvl.actionLabel)}</span>
      </button>
    `;
  };

  openModal(
    `
    <div class="urine-sheet">
      <div class="sheet-handle-wrap" id="urine-sheet-handle" aria-hidden="true">
        <div class="sheet-handle"></div>
      </div>

      <div class="modal-header modal-header--row">
        <div class="modal-header">
          <h3 class="headline-md" id="modal-title-urine">Check Idratazione</h3>
          <p class="muted-sm">Confronta solo se noti cambiamenti</p>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-urine-close" aria-label="Chiudi">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      <div class="urine-swatch-list" role="radiogroup" aria-label="Scala cromatica idratazione">
        ${URINE_CHECK_LEVELS.map((lvl) => {
          const isSelected = lvl.id === selectedId;
          const isDark = lvl.id === 'brown';
          return `
            <button
              type="button"
              class="urine-swatch ${isSelected ? 'is-selected' : ''} ${isDark ? 'is-dark' : ''}"
              style="--swatch-color:${lvl.color}"
              role="radio"
              aria-checked="${isSelected}"
              data-urine-id="${lvl.id}"
            >
              <span class="urine-swatch__drop">${renderCheckDropSvg(lvl)}</span>
              <span class="urine-swatch__text">
                <span class="urine-swatch__name">${escapeHtml(lvl.name)}</span>
                <span class="urine-swatch__status">${escapeHtml(lvl.status)}</span>
              </span>
              <span class="urine-swatch__check" aria-hidden="true">
                <span class="material-symbols-outlined icon-filled">check</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="urine-feedback-card" id="urine-feedback-card">
        ${renderFeedback(getUrineCheckMeta(selectedId))}
      </div>
    </div>
    `,
    (sheet) => {
      bindSheetSwipeToClose(sheet, sheet.querySelector('#urine-sheet-handle'));
      sheet.querySelector('#btn-urine-close')?.addEventListener('click', closeModal);

      const feedbackCard = sheet.querySelector('#urine-feedback-card');
      const bindFeedbackControls = () => {
        const supToggle = sheet.querySelector('#toggle-urine-supplements');
        supToggle?.addEventListener('change', () => {
          hasSupplements = Boolean(supToggle.checked);
        });
        sheet.querySelector('#btn-urine-confirm')?.addEventListener('click', () => {
          const level = getUrineCheckMeta(selectedId);
          closeModal();
          onConfirm({ level, hasSupplements });
        });
      };
      bindFeedbackControls();

      sheet.querySelectorAll('[data-urine-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedId = btn.dataset.urineId;
          sheet.querySelectorAll('[data-urine-id]').forEach((el) => {
            const active = el.dataset.urineId === selectedId;
            el.classList.toggle('is-selected', active);
            el.setAttribute('aria-checked', String(active));
          });
          if (feedbackCard) {
            feedbackCard.innerHTML = renderFeedback(getUrineCheckMeta(selectedId));
            bindFeedbackControls();
          }
        });
      });
    },
    { labelledBy: 'modal-title-urine' }
  );
}

export function openResetConfirmModal({ onReset }) {
  openModal(
    `
    <div class="modal-header">
      <h3 class="headline-md" id="modal-title-reset">Azzerare tutti i dati?</h3>
      <p class="modal-copy">
        Cancellerai lo storico, la serie attuale e ripartirai da 0 ml al Livello 0.
        Puoi esportare prima un backup JSON per salvare i progressi.
      </p>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="m-cancel-reset" data-autofocus>Annulla</button>
      <button type="button" class="btn-danger" id="m-confirm-reset">Azzera dati</button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#m-cancel-reset')?.addEventListener('click', closeModal);
      sheet.querySelector('#m-confirm-reset')?.addEventListener('click', () => {
        const fresh = resetData();
        closeModal();
        onReset(fresh);
        showToast('Dati azzerati. Pronto per ripartire.');
      });
    },
    { labelledBy: 'modal-title-reset' }
  );
}
