import { renderMascotSVG } from '../mascots.js';
import { calculateSmartGoal } from '../state.js';
import { escapeHtml, formatVolume } from '../utils/format.js';

const GOAL_MIN = 1000;
const GOAL_MAX = 4500;

export function renderOnboardingView(
  containerEl,
  { initialState, onThemePreview, onCompleteGuest, onOpenLogin, onOpenSignup, onOpenPrivacy }
) {
  let name = '';
  let weightKg = initialState?.profile?.weightKg || 68;
  let activity = initialState?.profile?.activity || 'moderate';
  let dailyGoal = calculateSmartGoal(weightKg, activity);
  let theme = initialState?.settings?.theme || 'system';
  let manualGoalTouched = false;

  const updateGoalDisplay = () => {
    const valEl = containerEl.querySelector('#ob-goal-val');
    const glassesEl = containerEl.querySelector('#ob-goal-glasses');
    const rangeEl = containerEl.querySelector('#ob-goal-range');
    const hintEl = containerEl.querySelector('#ob-smart-hint');

    if (valEl) valEl.textContent = formatVolume(dailyGoal, 'ml', false);
    if (glassesEl) {
      const glasses = Math.max(1, Math.round(dailyGoal / 250));
      glassesEl.textContent = `circa ${glasses} ${glasses === 1 ? 'bicchiere' : 'bicchieri'} da 250 ml`;
    }
    if (rangeEl) rangeEl.value = String(dailyGoal);
    if (hintEl) {
      const smart = calculateSmartGoal(weightKg, activity);
      hintEl.textContent =
        dailyGoal === smart
          ? `Calcolato dal tuo profilo (${smart} ml)`
          : `Consigliato per te: ${smart} ml`;
    }
  };

  containerEl.innerHTML = `
    <div class="onboarding-screen view-fade">
      <div class="onboarding-top-bar">
        <div class="brand-group">
          <div class="brand-badge" aria-hidden="true">
            <span class="material-symbols-outlined icon-filled">water_drop</span>
          </div>
          <span class="brand-name">HydroPop</span>
        </div>
        <button type="button" class="onboarding-login-chip" id="ob-btn-login">
          <span class="material-symbols-outlined" aria-hidden="true">login</span>
          <span>Accedi</span>
        </button>
      </div>

      <section class="onboarding-hero">
        <div class="onboarding-mascot" aria-hidden="true">
          ${renderMascotSVG(0, 78, 'onboarding')}
        </div>
        <h1 class="headline-lg">Benvenuto in HydroPop</h1>
        <p class="view-subtitle">
          Imposta il tuo profilo in 10 secondi. Potrai usarlo offline come ospite o sincronizzarlo su più dispositivi.
        </p>
      </section>

      <form class="card-surface onboarding-card" id="ob-form" novalidate>
        <div class="field-group">
          <label class="field-label" for="ob-name">Come ti chiami? (opzionale)</label>
          <input
            id="ob-name"
            class="field-input"
            type="text"
            maxlength="24"
            placeholder="Es. Giulia"
            autocomplete="given-name"
          />
        </div>

        <div class="onboarding-split">
          <div class="field-group">
            <label class="field-label" for="ob-weight">Peso (kg)</label>
            <input
              id="ob-weight"
              class="field-input tabular-num"
              type="number"
              inputmode="numeric"
              min="35"
              max="160"
              value="${weightKg}"
              required
            />
          </div>
          <div class="field-group">
            <span class="field-label">Attività fisica</span>
            <div class="segmented" role="radiogroup" aria-label="Livello di attività">
              ${[
                { id: 'light', label: 'Leggera' },
                { id: 'moderate', label: 'Moderata' },
                { id: 'active', label: 'Intensa' }
              ]
                .map(
                  (opt) => `
                  <button
                    type="button"
                    class="segmented__btn ${activity === opt.id ? 'is-active' : ''}"
                    role="radio"
                    aria-checked="${activity === opt.id}"
                    data-ob-activity="${opt.id}"
                  >${opt.label}</button>
                `
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="goal-stepper-box">
          <span class="field-label">Obiettivo giornaliero</span>
          <div class="stepper-controls">
            <button type="button" class="stepper-btn" id="ob-goal-dec" aria-label="Diminuisci obiettivo di 100 ml">
              <span class="material-symbols-outlined" aria-hidden="true">remove</span>
            </button>
            <div class="stepper-readout">
              <div class="stepper-value-row">
                <span class="hero-current hero-current--compact tabular-num" id="ob-goal-val">${formatVolume(dailyGoal, 'ml', false)}</span>
                <span class="stepper-unit">ml</span>
              </div>
              <span class="muted-sm tabular-num" id="ob-goal-glasses"></span>
            </div>
            <button type="button" class="stepper-btn" id="ob-goal-inc" aria-label="Aumenta obiettivo di 100 ml">
              <span class="material-symbols-outlined" aria-hidden="true">add</span>
            </button>
          </div>
          <input
            id="ob-goal-range"
            class="goal-range"
            type="range"
            min="${GOAL_MIN}"
            max="${GOAL_MAX}"
            step="50"
            value="${dailyGoal}"
            aria-label="Regola obiettivo giornaliero"
          />
          <span class="field-hint tabular-num" id="ob-smart-hint"></span>
        </div>

        <div class="field-group">
          <span class="field-label">Tema interfaccia</span>
          <div class="segmented" role="radiogroup" aria-label="Tema interfaccia">
            ${[
              { id: 'system', label: 'Sistema' },
              { id: 'light', label: 'Chiaro' },
              { id: 'dark', label: 'Scuro' }
            ]
              .map(
                (opt) => `
                <button
                  type="button"
                  class="segmented__btn ${theme === opt.id ? 'is-active' : ''}"
                  role="radio"
                  aria-checked="${theme === opt.id}"
                  data-ob-theme="${opt.id}"
                >${escapeHtml(opt.label)}</button>
              `
              )
              .join('')}
          </div>
        </div>

        <div class="onboarding-actions">
          <button type="submit" class="btn-primary btn-full" id="ob-btn-start">
            Inizia subito (senza account)
          </button>
          <button type="button" class="btn-secondary btn-full" id="ob-btn-signup">
            Crea account e sincronizza
          </button>
        </div>
      </form>

      <div class="onboarding-footer">
        <button type="button" class="text-link-btn" id="ob-btn-privacy">
          Privacy Policy e gestione dati
        </button>
      </div>
    </div>
  `;

  updateGoalDisplay();

  const nameInput = containerEl.querySelector('#ob-name');
  const weightInput = containerEl.querySelector('#ob-weight');
  const rangeEl = containerEl.querySelector('#ob-goal-range');

  nameInput?.addEventListener('input', () => {
    name = nameInput.value;
  });

  const syncSmartGoalIfAuto = () => {
    if (!manualGoalTouched) {
      dailyGoal = calculateSmartGoal(weightKg, activity);
    }
    updateGoalDisplay();
  };

  weightInput?.addEventListener('input', () => {
    const parsed = Number(weightInput.value);
    if (Number.isFinite(parsed) && parsed >= 35 && parsed <= 160) {
      weightKg = Math.round(parsed);
      syncSmartGoalIfAuto();
    }
  });

  containerEl.querySelectorAll('[data-ob-activity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activity = btn.dataset.obActivity;
      containerEl.querySelectorAll('[data-ob-activity]').forEach((el) => {
        const active = el.dataset.obActivity === activity;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-checked', String(active));
      });
      syncSmartGoalIfAuto();
    });
  });

  const setGoalClamped = (nextVal) => {
    manualGoalTouched = true;
    const rounded = Math.round(nextVal / 50) * 50;
    dailyGoal = Math.min(GOAL_MAX, Math.max(GOAL_MIN, rounded));
    updateGoalDisplay();
  };

  containerEl.querySelector('#ob-goal-dec')?.addEventListener('click', () => setGoalClamped(dailyGoal - 100));
  containerEl.querySelector('#ob-goal-inc')?.addEventListener('click', () => setGoalClamped(dailyGoal + 100));
  rangeEl?.addEventListener('input', () => setGoalClamped(Number(rangeEl.value)));

  containerEl.querySelectorAll('[data-ob-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      theme = btn.dataset.obTheme;
      containerEl.querySelectorAll('[data-ob-theme]').forEach((el) => {
        const active = el.dataset.obTheme === theme;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-checked', String(active));
      });
      onThemePreview?.(theme);
    });
  });

  const collectPayload = () => {
    const rawWeight = Number(weightInput?.value);
    const safeWeight = Number.isFinite(rawWeight)
      ? Math.min(160, Math.max(35, Math.round(rawWeight)))
      : weightKg;
    return {
      name: (nameInput?.value || name).trim(),
      weightKg: safeWeight,
      activity,
      dailyGoal,
      theme
    };
  };

  containerEl.querySelector('#ob-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    onCompleteGuest?.(collectPayload());
  });

  containerEl.querySelector('#ob-btn-signup')?.addEventListener('click', () => {
    onOpenSignup?.(collectPayload());
  });

  containerEl.querySelector('#ob-btn-login')?.addEventListener('click', () => {
    onOpenLogin?.();
  });

  containerEl.querySelector('#ob-btn-privacy')?.addEventListener('click', () => {
    onOpenPrivacy?.();
  });
}
