import {
  EVOLUTION_LEVELS,
  calculateSmartGoal,
  formatVolume,
  getDrinkMeta,
  getLevelMeta,
  getProgressionStats,
  resetData,
  saveData,
  syncLevelUnlocks
} from '../state.js';
import { renderMascotSVG } from '../mascots.js';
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

  openModal(
    `
    <form class="modal-form" id="form-custom-amount" novalidate>
      <div class="modal-header">
        <h3 class="headline-md" id="modal-title-custom">Aggiungi quantità</h3>
        <p class="modal-copy">
          Bevanda attiva: <strong>${escapeHtml(drink.label)}</strong> (${Math.round(drink.factor * 100)}% idratazione)
        </p>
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

      amountInput.addEventListener('input', clearError);
      sheet.querySelector('#modal-cancel')?.addEventListener('click', closeModal);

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
        const label = labelInput.value.trim().slice(0, 40) || `${drink.label} personalizzata`;
        closeModal();
        onAddWater(clampedMl, label);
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
        state.dailyGoal = calculateSmartGoal(weight, activity);
        saveData(state);
        syncLevelUnlocks(state);
        closeModal();
        onUpdated();
        showToast(`Nuovo obiettivo: ${formatVolume(state.dailyGoal, state.settings.unit)}`);
      });
    },
    { labelledBy: 'modal-title-lifestyle' }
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
