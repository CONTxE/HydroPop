import {
  getDrinkMeta,
  getModalBuiltinPresets,
  inferContainerKind
} from '../drinks.js';
import {
  EVOLUTION_LEVELS,
  URINE_CHECK_LEVELS,
  getUrineCheckMeta
} from '../state.js';
import { getFaceMarkup, renderMascotSVG } from '../mascots.js';
import { renderContainerSvg } from './drinkIcons.js';
import { escapeHtml, formatVolume } from '../utils/format.js';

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

export function renderEvolutionCardsHtml({ selectedMascot }, prog) {
  return EVOLUTION_LEVELS.map((lvl) => {
    const unlocked = lvl.level <= prog.unlockedLevel;
    const selected = selectedMascot === lvl.level;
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
          ${renderMascotSVG(lvl.level, 75, 'thumb')}
        </div>
        <span class="mascot-card__name">${escapeHtml(lvl.name)}</span>
        <span class="mascot-card__hint">${escapeHtml(statusLabel)}</span>
      </button>
    `;
  }).join('');
}

export function bindEvolutionCards(container, { onSelectMascot }) {
  container?.querySelectorAll('[data-mascot-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectMascot(Number(btn.dataset.mascotLevel));
    });
  });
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

export function openCustomAmountModal(
  { unit, selectedDrink, getCustomPresets },
  { onAddWater, onSaveCustomPreset, onDeleteCustomPreset }
) {
  const drink = getDrinkMeta(selectedDrink);
  const isOz = unit === 'oz';
  const minVal = isOz ? 0.5 : 10;
  const maxVal = isOz ? 170 : 5000;
  const defaultVal = isOz ? '12' : '330';
  const stepVal = isOz ? '0.5' : '10';
  const unitLabel = isOz ? 'fl oz' : 'ml';

  const builtinPresets = getModalBuiltinPresets(drink.id);

  const renderPresetsStrip = () => {
    const saved = (getCustomPresets() || []).map((p) => ({
      ...p,
      isSaved: true,
      kind: inferContainerKind(p.ml, p.drinkId)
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
            onDeleteCustomPreset(delBtn.dataset.delPreset);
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
          onSaveCustomPreset({ label: rawLabel, ml: clampedMl, drinkId: effectiveDrinkId });
        }
        const label = rawLabel || `${getDrinkMeta(effectiveDrinkId).label} personalizzata`;
        closeModal();
        onAddWater(clampedMl, label, effectiveDrinkId);
      });
    },
    { labelledBy: 'modal-title-custom' }
  );
}

export function openEvolutionModal({ selectedMascot, prog }, { onSelectMascot }) {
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
      ${renderEvolutionCardsHtml({ selectedMascot }, prog)}
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary btn-full" id="modal-close-evo" data-autofocus>Chiudi</button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#modal-close-evo')?.addEventListener('click', closeModal);
      bindEvolutionCards(sheet, {
        onSelectMascot: (lvlNum) => {
          if (onSelectMascot(lvlNum)) {
            closeModal();
          }
        }
      });
    },
    { labelledBy: 'modal-title-evo' }
  );
}

export function openProfileModal({ name }, { onSaveProfile }) {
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
          value="${escapeHtml(name)}"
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
        const nextName = input.value.trim().slice(0, 24);
        if (!nextName) {
          errorEl.textContent = 'Inserisci un nome di almeno 1 carattere.';
          errorEl.hidden = false;
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return;
        }
        closeModal();
        onSaveProfile({ name: nextName });
      });
    },
    { labelledBy: 'modal-title-profile' }
  );
}

export function openLifestyleModal({ weightKg, activity }, { onSaveLifestyle }) {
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
          value="${weightKg}"
          aria-describedby="calc-weight-error"
          data-autofocus
          required
        />
        <span class="field-error" id="calc-weight-error" role="alert" hidden></span>
      </div>
      <div class="field-group">
        <label class="field-label" for="calc-activity">Livello di attività</label>
        <select id="calc-activity" class="field-input">
          <option value="light" ${activity === 'light' ? 'selected' : ''}>Leggera (ufficio o camminate)</option>
          <option value="moderate" ${activity === 'moderate' ? 'selected' : ''}>Moderata (sport 2-3 volte a settimana)</option>
          <option value="active" ${activity === 'active' ? 'selected' : ''}>Intensa (allenamento quotidiano)</option>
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

        const nextWeight = Math.round(rawWeight);
        const nextActivity = activitySelect.value;
        closeModal();
        onSaveLifestyle({ weightKg: nextWeight, activity: nextActivity });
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

export function openUrineCheckModal({ existingCheck, hasSupplements: initialSupplements }, { onConfirm }) {
  let selectedId = existingCheck ? existingCheck.level : 'light_yellow';
  let hasSupplements = Boolean(initialSupplements);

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

export function openResetConfirmModal({ onConfirmReset }) {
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
        closeModal();
        onConfirmReset();
      });
    },
    { labelledBy: 'modal-title-reset' }
  );
}

export function openPrivacyPolicyModal({ onBack = null } = {}) {
  openModal(
    `
    <div class="modal-header modal-header--row">
      <h3 class="headline-md" id="modal-title-privacy">Privacy Policy</h3>
      <button type="button" class="icon-circle-btn" id="btn-privacy-close" aria-label="Chiudi">
        <span class="material-symbols-outlined" aria-hidden="true">close</span>
      </button>
    </div>
    <div class="privacy-body">
      <div class="privacy-block">
        <h4 class="privacy-block__title">1. Modalità ospite locale</h4>
        <p class="modal-copy">
          Senza account, tutti i dati (sorsi, obiettivo giornaliero, peso, check idratazione e preferenze)
          restano salvati esclusivamente nella memoria locale del dispositivo (<code>localStorage</code>) e non lasciano mai il browser.
        </p>
      </div>
      <div class="privacy-block">
        <h4 class="privacy-block__title">2. Account &amp; Cloud Sync</h4>
        <p class="modal-copy">
          Se scegli di registrarti, la tua email e il documento dei tuoi progressi idrici vengono salvati
          su <strong>Supabase</strong> al solo scopo di sincronizzare l'app tra telefono, iPad e altri dispositivi.
          L'accesso è protetto da Row Level Security (RLS): solo il tuo account autenticato può leggere o modificare i tuoi dati.
        </p>
      </div>
      <div class="privacy-block">
        <h4 class="privacy-block__title">3. Nessun tracciamento</h4>
        <p class="modal-copy">
          HydroPop non utilizza pubblicità, cookie di profilazione o servizi di analytics di terze parti,
          né cede o vende alcun dato personale.
        </p>
      </div>
      <div class="privacy-block">
        <h4 class="privacy-block__title">4. Esportazione ed eliminazione</h4>
        <p class="modal-copy">
          Puoi esportare in ogni momento una copia completa dei tuoi dati in formato JSON dalle Impostazioni,
          oppure eliminare definitivamente l'account e tutti i dati salvati sul cloud tramite il pulsante
          <strong>Elimina account e dati</strong>.
        </p>
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary btn-full" id="btn-privacy-ok" data-autofocus>
        ${onBack ? 'Torna indietro' : 'Ho capito'}
      </button>
    </div>
    `,
    (sheet) => {
      const dismiss = () => {
        closeModal();
        onBack?.();
      };
      sheet.querySelector('#btn-privacy-close')?.addEventListener('click', dismiss);
      sheet.querySelector('#btn-privacy-ok')?.addEventListener('click', dismiss);
    },
    { labelledBy: 'modal-title-privacy' }
  );
}

export function openAuthModal(
  { initialMode = 'login', initialEmail = '', initialName = '' } = {},
  { onSignIn, onSignUp, onSendReset, onOpenPrivacy } = {}
) {
  let mode = initialMode === 'signup' || initialMode === 'reset' ? initialMode : 'login';
  let currentEmail = initialEmail || '';
  let showPassword = false;
  let busy = false;
  let errorMsg = '';
  let infoMsg = '';

  const renderContent = () => {
    const isLogin = mode === 'login';
    const isSignup = mode === 'signup';
    const isReset = mode === 'reset';

    const titleText = isReset
      ? 'Recupera password'
      : isSignup
        ? 'Crea account'
        : 'Accedi a HydroPop';
    const subtitleText = isReset
      ? 'Ti invieremo un link via email per impostare una nuova password.'
      : isSignup
        ? 'Sincronizza i tuoi dati tra telefono e iPad e salva gli eventuali progressi locali.'
        : 'Accedi per sincronizzare telefono e iPad. I dati locali verranno uniti automaticamente.';

    return `
      <div class="modal-header modal-header--row">
        <div class="modal-header">
          <h3 class="headline-md" id="modal-title-auth">${titleText}</h3>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-auth-close" aria-label="Chiudi" ${busy ? 'disabled' : ''}>
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      ${
        !isReset
          ? `
          <div class="segmented segmented--2" role="tablist" aria-label="Modalità account">
            <button type="button" class="segmented__btn ${isLogin ? 'is-active' : ''}" role="tab" aria-selected="${isLogin}" data-auth-mode="login" ${busy ? 'disabled' : ''}>Accedi</button>
            <button type="button" class="segmented__btn ${isSignup ? 'is-active' : ''}" role="tab" aria-selected="${isSignup}" data-auth-mode="signup" ${busy ? 'disabled' : ''}>Registrati</button>
          </div>
          `
          : ''
      }

      <p class="modal-copy">${subtitleText}</p>

      <form class="modal-form" id="form-auth" novalidate>
        <div class="field-group">
          <label class="field-label" for="auth-email">Email</label>
          <input
            id="auth-email"
            class="field-input"
            type="email"
            inputmode="email"
            autocomplete="email"
            placeholder="nome@esempio.com"
            value="${escapeHtml(currentEmail)}"
            data-autofocus
            required
          />
        </div>

        ${
          !isReset
            ? `
            <div class="field-group">
              <div class="field-label-row">
                <label class="field-label" for="auth-password">Password</label>
                ${
                  isLogin
                    ? `<button type="button" class="text-link-btn" id="btn-auth-forgot" ${busy ? 'disabled' : ''}>Password dimenticata?</button>`
                    : ''
                }
              </div>
              <div class="password-input-wrap">
                <input
                  id="auth-password"
                  class="field-input field-input--with-action"
                  type="${showPassword ? 'text' : 'password'}"
                  autocomplete="${isSignup ? 'new-password' : 'current-password'}"
                  minlength="6"
                  placeholder="${isSignup ? 'Almeno 6 caratteri' : 'La tua password'}"
                  required
                />
                <button
                  type="button"
                  class="input-trailing-btn"
                  id="btn-toggle-pw"
                  aria-label="${showPassword ? 'Nascondi password' : 'Mostra password'}"
                >
                  <span class="material-symbols-outlined" aria-hidden="true">${showPassword ? 'visibility_off' : 'visibility'}</span>
                </button>
              </div>
            </div>
            `
            : ''
        }

        ${errorMsg ? `<div class="auth-alert auth-alert--error" role="alert">${escapeHtml(errorMsg)}</div>` : ''}
        ${infoMsg ? `<div class="auth-alert auth-alert--info" role="status">${escapeHtml(infoMsg)}</div>` : ''}

        ${
          isSignup
            ? `<p class="field-hint">Creando un account accetti la <button type="button" class="text-link-btn" id="btn-auth-privacy">Privacy Policy</button> di HydroPop.</p>`
            : ''
        }

        <div class="modal-actions">
          ${
            isReset
              ? `<button type="button" class="btn-secondary" id="btn-auth-back-login" ${busy ? 'disabled' : ''}>Torna al login</button>`
              : `<button type="button" class="btn-secondary" id="btn-auth-cancel" ${busy ? 'disabled' : ''}>Annulla</button>`
          }
          <button type="submit" class="btn-primary" id="btn-auth-submit" ${busy ? 'disabled' : ''}>
            ${
              busy
                ? 'Attendere…'
                : isReset
                  ? 'Invia email'
                  : isSignup
                    ? 'Crea account'
                    : 'Accedi'
            }
          </button>
        </div>
      </form>
    `;
  };

  const mount = (sheet) => {
    sheet.innerHTML = renderContent();

    const emailInput = sheet.querySelector('#auth-email');
    const pwInput = sheet.querySelector('#auth-password');

    emailInput?.addEventListener('input', () => {
      currentEmail = emailInput.value;
      if (errorMsg) {
        errorMsg = '';
        sheet.querySelector('.auth-alert--error')?.remove();
      }
    });

    pwInput?.addEventListener('input', () => {
      if (errorMsg) {
        errorMsg = '';
        sheet.querySelector('.auth-alert--error')?.remove();
      }
    });

    sheet.querySelector('#btn-auth-close')?.addEventListener('click', () => {
      if (!busy) closeModal();
    });
    sheet.querySelector('#btn-auth-cancel')?.addEventListener('click', () => {
      if (!busy) closeModal();
    });

    sheet.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (busy) return;
        mode = btn.dataset.authMode;
        errorMsg = '';
        infoMsg = '';
        mount(sheet);
      });
    });

    sheet.querySelector('#btn-auth-forgot')?.addEventListener('click', () => {
      if (busy) return;
      mode = 'reset';
      errorMsg = '';
      infoMsg = '';
      mount(sheet);
    });

    sheet.querySelector('#btn-auth-back-login')?.addEventListener('click', () => {
      if (busy) return;
      mode = 'login';
      errorMsg = '';
      infoMsg = '';
      mount(sheet);
    });

    sheet.querySelector('#btn-toggle-pw')?.addEventListener('click', () => {
      const currentPw = pwInput?.value || '';
      showPassword = !showPassword;
      mount(sheet);
      const nextPw = sheet.querySelector('#auth-password');
      if (nextPw) {
        nextPw.value = currentPw;
        nextPw.focus();
      }
    });

    sheet.querySelector('#btn-auth-privacy')?.addEventListener('click', () => {
      if (onOpenPrivacy) {
        onOpenPrivacy(() =>
          openAuthModal(
            { initialMode: mode, initialEmail: currentEmail, initialName },
            { onSignIn, onSignUp, onSendReset, onOpenPrivacy }
          )
        );
      } else {
        openPrivacyPolicyModal();
      }
    });

    sheet.querySelector('#form-auth')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const email = (emailInput?.value || '').trim();
      const password = pwInput?.value || '';
      currentEmail = email;

      if (!email || !email.includes('@')) {
        errorMsg = 'Inserisci un indirizzo email valido.';
        mount(sheet);
        sheet.querySelector('#auth-email')?.focus();
        return;
      }

      if (mode !== 'reset' && password.length < 6) {
        errorMsg = 'La password deve avere almeno 6 caratteri.';
        mount(sheet);
        sheet.querySelector('#auth-password')?.focus();
        return;
      }

      busy = true;
      errorMsg = '';
      infoMsg = '';
      mount(sheet);

      try {
        if (mode === 'login') {
          await onSignIn?.({ email, password });
          closeModal();
        } else if (mode === 'signup') {
          await onSignUp?.({ email, password, name: initialName });
          closeModal();
        } else {
          await onSendReset?.(email);
          busy = false;
          infoMsg = 'Email inviata! Controlla la tua casella di posta per impostare la nuova password.';
          mount(sheet);
        }
      } catch (err) {
        busy = false;
        errorMsg = err?.message || 'Si è verificato un errore. Riprova.';
        mount(sheet);
      }
    });
  };

  openModal('', (sheet) => mount(sheet), { labelledBy: 'modal-title-auth' });
}

export function openPasswordRecoveryModal({ onUpdatePassword }) {
  openModal(
    `
    <form class="modal-form" id="form-recovery" novalidate>
      <div class="modal-header">
        <h3 class="headline-md" id="modal-title-recovery">Imposta nuova password</h3>
        <p class="modal-copy">Inserisci la nuova password per il tuo account HydroPop.</p>
      </div>
      <div class="field-group">
        <label class="field-label" for="recovery-password">Nuova password</label>
        <input
          id="recovery-password"
          class="field-input"
          type="password"
          autocomplete="new-password"
          minlength="6"
          placeholder="Almeno 6 caratteri"
          data-autofocus
          required
        />
      </div>
      <div class="field-group">
        <label class="field-label" for="recovery-password-confirm">Conferma password</label>
        <input
          id="recovery-password-confirm"
          class="field-input"
          type="password"
          autocomplete="new-password"
          minlength="6"
          placeholder="Ripeti la password"
          required
        />
      </div>
      <div class="auth-alert auth-alert--error" id="recovery-error" role="alert" hidden></div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="btn-recovery-cancel">Annulla</button>
        <button type="submit" class="btn-primary" id="btn-recovery-submit">Salva password</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-recovery');
      const pw1 = sheet.querySelector('#recovery-password');
      const pw2 = sheet.querySelector('#recovery-password-confirm');
      const errEl = sheet.querySelector('#recovery-error');
      const submitBtn = sheet.querySelector('#btn-recovery-submit');

      sheet.querySelector('#btn-recovery-cancel')?.addEventListener('click', closeModal);
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const v1 = pw1?.value || '';
        const v2 = pw2?.value || '';
        if (v1.length < 6) {
          errEl.textContent = 'La password deve avere almeno 6 caratteri.';
          errEl.hidden = false;
          pw1?.focus();
          return;
        }
        if (v1 !== v2) {
          errEl.textContent = 'Le due password non coincidono.';
          errEl.hidden = false;
          pw2?.focus();
          return;
        }
        errEl.hidden = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Salvataggio…';
        }
        try {
          await onUpdatePassword?.(v1);
          closeModal();
        } catch (err) {
          errEl.textContent = err?.message || 'Impossibile aggiornare la password.';
          errEl.hidden = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Salva password';
          }
        }
      });
    },
    { labelledBy: 'modal-title-recovery' }
  );
}

export function openLogoutConfirmModal({ email, hasPendingChanges, isOnline }, { onConfirmLogout }) {
  const offlineWarning = hasPendingChanges && !isOnline;
  openModal(
    `
    <div class="modal-header">
      <h3 class="headline-md" id="modal-title-logout">Uscire dall'account?</h3>
      <p class="modal-copy">
        Disconnetterai <strong>${escapeHtml(email || 'questo account')}</strong> e i dati locali su questo dispositivo verranno azzerati per proteggere la tua privacy.
        I tuoi progressi restano salvati nel cloud.
      </p>
      ${
        offlineWarning
          ? `<div class="auth-alert auth-alert--error" role="alert">Attenzione: sei offline e hai modifiche recenti non ancora sincronizzate sul cloud. Uscendo ora andranno perse su questo dispositivo.</div>`
          : ''
      }
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="m-cancel-logout" data-autofocus>Annulla</button>
      <button type="button" class="${offlineWarning ? 'btn-danger' : 'btn-primary'}" id="m-confirm-logout">Esci</button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#m-cancel-logout')?.addEventListener('click', closeModal);
      const confirmBtn = sheet.querySelector('#m-confirm-logout');
      confirmBtn?.addEventListener('click', async () => {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Uscita…';
        await onConfirmLogout();
        closeModal();
      });
    },
    { labelledBy: 'modal-title-logout' }
  );
}

export function openDeleteAccountModal({ email, isOnline }, { onConfirmDelete }) {
  openModal(
    `
    <form class="modal-form" id="form-delete-account" novalidate>
      <div class="modal-header">
        <h3 class="headline-md" id="modal-title-delete-account">Eliminare account e dati?</h3>
        <p class="modal-copy">
          Questa azione è <strong>irreversibile</strong>: cancellerà definitivamente l'account
          <strong>${escapeHtml(email || '')}</strong>, lo storico idrico nel cloud e i dati su questo dispositivo.
        </p>
      </div>
      ${
        !isOnline
          ? `<div class="auth-alert auth-alert--error" role="alert">Serve una connessione internet per eliminare l'account e i dati dal cloud.</div>`
          : `
          <div class="field-group">
            <label class="field-label" for="delete-confirm-word">Scrivi <strong>ELIMINA</strong> per confermare</label>
            <input
              id="delete-confirm-word"
              class="field-input"
              type="text"
              autocomplete="off"
              autocapitalize="characters"
              placeholder="ELIMINA"
              data-autofocus
              required
            />
            <span class="field-error" id="delete-confirm-error" role="alert" hidden></span>
          </div>
          `
      }
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="m-cancel-delete">Annulla</button>
        <button type="submit" class="btn-danger" id="m-confirm-delete" ${!isOnline ? 'disabled' : ''}>Elimina tutto</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-delete-account');
      const wordInput = sheet.querySelector('#delete-confirm-word');
      const errorEl = sheet.querySelector('#delete-confirm-error');
      const submitBtn = sheet.querySelector('#m-confirm-delete');

      sheet.querySelector('#m-cancel-delete')?.addEventListener('click', closeModal);
      wordInput?.addEventListener('input', () => {
        if (errorEl) errorEl.hidden = true;
        wordInput.removeAttribute('aria-invalid');
      });

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isOnline) return;
        const val = (wordInput?.value || '').trim().toUpperCase();
        if (val !== 'ELIMINA') {
          if (errorEl) {
            errorEl.textContent = 'Digita esattamente ELIMINA per confermare.';
            errorEl.hidden = false;
          }
          wordInput?.setAttribute('aria-invalid', 'true');
          wordInput?.focus();
          return;
        }
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Eliminazione…';
        }
        try {
          await onConfirmDelete();
          closeModal();
        } catch (err) {
          if (errorEl) {
            errorEl.textContent = err?.message || 'Impossibile eliminare l’account. Riprova.';
            errorEl.hidden = false;
          }
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Elimina tutto';
          }
        }
      });
    },
    { labelledBy: 'modal-title-delete-account' }
  );
}
