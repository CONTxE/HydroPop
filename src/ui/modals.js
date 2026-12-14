import {
  getDrinkLabel,
  getDrinkMeta,
  getModalBuiltinPresets,
  getPresetLabel,
  inferContainerKind
} from '../drinks.js';
import { t } from '../i18n.js';
import {
  EVOLUTION_LEVELS,
  URINE_CHECK_LEVELS,
  getLocalizedLevelMeta,
  getLocalizedUrineCheck
} from '../state.js';
import { getFaceMarkup, renderMascotSVG } from '../mascots.js';
import { renderContainerSvg } from './drinkIcons.js';
import { bindTolerantNumericInput, escapeHtml, formatVolume, parseTolerantNumber } from '../utils/format.js';
import { beginDelayedAsyncAction, SPINNER_DELAY_MS } from './asyncButton.js';
import { syncThemeColor } from '../theme.js';

let lastFocusedEl = null;
let initialized = false;
let lastPointerOrigin = null;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.isPrimary) {
        lastPointerOrigin = { x: e.clientX, y: e.clientY, ts: Date.now() };
      }
    },
    { passive: true, capture: true }
  );
}

function triggerShake(el) {
  if (!el) return;
  el.classList.remove('is-shaking');
  void el.offsetWidth;
  el.classList.add('is-shaking');
  clearTimeout(el._shakeTimer);
  el._shakeTimer = setTimeout(() => el.classList.remove('is-shaking'), 260);
}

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

function resolveOriginPoint(triggerEl) {
  if (triggerEl && triggerEl.isConnected && triggerEl !== document.body) {
    const rect = triggerEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  if (lastPointerOrigin && Date.now() - lastPointerOrigin.ts < 1200) {
    return { x: lastPointerOrigin.x, y: lastPointerOrigin.y };
  }
  return null;
}

export function openModal(html, onBind, { labelledBy = '' } = {}) {
  ensureModalListeners();
  const { backdrop, sheet } = getModalElements();
  if (!backdrop || !sheet) return;

  lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const originPoint = resolveOriginPoint(lastFocusedEl);

  sheet.innerHTML = html;
  if (labelledBy) {
    sheet.setAttribute('aria-labelledby', labelledBy);
  } else {
    sheet.removeAttribute('aria-labelledby');
  }

  backdrop.hidden = false;
  document.body.classList.add('modal-open');
  syncThemeColor(document);

  if (originPoint) {
    const sheetRect = sheet.getBoundingClientRect();
    if (sheetRect.width > 0 && sheetRect.height > 0) {
      const ox = Math.max(0, Math.min(sheetRect.width, originPoint.x - sheetRect.left));
      const oy = Math.max(0, Math.min(sheetRect.height, originPoint.y - sheetRect.top));
      sheet.style.transformOrigin = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
    }
  } else {
    sheet.style.transformOrigin = '50% 100%';
  }

  sheet.classList.remove('is-opening');
  void sheet.offsetWidth;
  sheet.classList.add('is-opening');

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
  sheet.classList.remove('is-opening');
  sheet.style.transformOrigin = '';
  document.body.classList.remove('modal-open');
  syncThemeColor(document);

  if (lastFocusedEl && lastFocusedEl.isConnected) {
    lastFocusedEl.focus();
  }
  lastFocusedEl = null;
}

export function renderEvolutionCardsHtml({ selectedMascot }, prog) {
  return EVOLUTION_LEVELS.map((rawLvl) => {
    const lvl = getLocalizedLevelMeta(rawLvl);
    const unlocked = lvl.level <= prog.unlockedLevel;
    const selected = selectedMascot === lvl.level;
    const statusLabel = unlocked
      ? selected
        ? t('modal.evoActive')
        : t('modal.evoSelect')
      : lvl.hint;

    return `
      <button
        type="button"
        class="mascot-card ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}"
        data-mascot-level="${lvl.level}"
        data-unlocked="${unlocked}"
        aria-pressed="${selected}"
      >
        <span class="mascot-card__lvl">${escapeHtml(t('common.levelShort'))} ${lvl.level}</span>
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
  const lvl = getLocalizedLevelMeta(levelMeta);
  openModal(
    `
    <div class="unlock-modal">
      <div class="unlock-modal__badge">
        <span class="material-symbols-outlined icon-filled">auto_awesome</span>
        <span>${escapeHtml(t('modal.unlockBadge'))}</span>
      </div>
      <h3 class="headline-lg" id="modal-title-unlock">${escapeHtml(t('modal.unlockTitle', { level: lvl.level, name: lvl.name }))}</h3>
      <div class="unlock-modal__stage">
        <div class="mascot-shadow"></div>
        ${renderMascotSVG(lvl.level, 100, 'modal')}
      </div>
      <p class="modal-copy">
        ${t('modal.unlockCopy', { days: lvl.daysRequired })}
      </p>
      <button type="button" class="btn-primary btn-full" id="btn-unlock-ok" data-autofocus>
        ${escapeHtml(t('common.continue'))}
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
  const drinkLabel = getDrinkLabel(drink.id);
  const isOz = unit === 'oz';
  const minVal = isOz ? 0.5 : 10;
  const maxVal = isOz ? 170 : 5000;
  const defaultVal = isOz ? '12' : '330';
  const stepVal = isOz ? '0.5' : '10';
  const unitLabel = isOz ? 'fl oz' : 'ml';

  const builtinPresets = getModalBuiltinPresets(drink.id).map((p) => ({
    ...p,
    label: getPresetLabel(p)
  }));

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
              ? `<button type="button" class="custom-preset-del" data-del-preset="${escapeHtml(p.id)}" aria-label="${escapeHtml(t('modal.customRemoveAria', { label: p.label }))}">×</button>`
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
        <h3 class="headline-md" id="modal-title-custom">${escapeHtml(t('modal.customTitle'))}</h3>
        <p class="modal-copy">
          ${t('modal.customActiveDrink', { drink: escapeHtml(drinkLabel), pct: Math.round(drink.factor * 100) })}
        </p>
      </div>
      <div class="custom-presets-group">
        <span class="field-label">${escapeHtml(t('modal.customQuickChoices'))}</span>
        <div class="custom-presets-grid" id="custom-presets-strip">
          ${renderPresetsStrip()}
        </div>
      </div>
      <div class="field-group">
        <label class="field-label" for="custom-ml-input">${escapeHtml(t('modal.customAmountLabel', { unit: unitLabel }))}</label>
        <div class="ml-stepper-wrap" id="custom-ml-stepper">
          <button
            type="button"
            class="ml-stepper-btn"
            id="btn-custom-dec"
            aria-label="-${isOz ? '1' : '50'} ${escapeHtml(unitLabel)}"
          >
            <span class="material-symbols-outlined" aria-hidden="true">remove</span>
          </button>
          <div class="ml-stepper-field">
            <input
              id="custom-ml-input"
              class="field-input ml-stepper-input tabular-num"
              type="text"
              inputmode="decimal"
              value="${defaultVal}"
              aria-describedby="custom-ml-error"
              data-autofocus
              required
            />
            <span class="ml-stepper-delta-host" id="custom-ml-delta-host" aria-hidden="true"></span>
          </div>
          <button
            type="button"
            class="ml-stepper-btn"
            id="btn-custom-inc"
            aria-label="+${isOz ? '1' : '50'} ${escapeHtml(unitLabel)}"
          >
            <span class="material-symbols-outlined" aria-hidden="true">add</span>
          </button>
        </div>
        <span class="field-hint">${escapeHtml(t('modal.customAllowedRange', { min: minVal, max: maxVal, unit: unitLabel }))}</span>
        <span class="field-error" id="custom-ml-error" role="alert" hidden></span>
      </div>
      <div class="field-group">
        <label class="field-label" for="custom-label-input">${escapeHtml(t('modal.customLabelOpt'))}</label>
        <input
          id="custom-label-input"
          class="field-input"
          type="text"
          maxlength="40"
          placeholder="${escapeHtml(t('modal.customLabelPlaceholder'))}"
        />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="modal-cancel">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" class="btn-primary">${escapeHtml(t('common.add'))}</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-custom-amount');
      const stepperWrap = sheet.querySelector('#custom-ml-stepper');
      const deltaHost = sheet.querySelector('#custom-ml-delta-host');
      const amountInput = sheet.querySelector('#custom-ml-input');
      const labelInput = sheet.querySelector('#custom-label-input');
      const errorEl = sheet.querySelector('#custom-ml-error');

      const clearError = () => {
        errorEl.hidden = true;
        errorEl.textContent = '';
        amountInput.removeAttribute('aria-invalid');
      };

      const stepAmount = (dir) => {
        const stepDelta = (isOz ? 1 : 50) * dir;
        const parsed = parseTolerantNumber(amountInput.value);
        const baseVal = Number.isFinite(parsed) ? parsed : Number(defaultVal);
        const nextVal = Math.min(maxVal, Math.max(minVal, Math.round((baseVal + stepDelta) * 10) / 10));
        amountInput.value = String(nextVal);
        selectedBuiltin = false;
        selectedPresetDrinkId = null;
        clearError();

        if (stepperWrap) {
          stepperWrap.classList.remove('is-nudge-left', 'is-nudge-right');
          void stepperWrap.offsetWidth;
          stepperWrap.classList.add(dir < 0 ? 'is-nudge-left' : 'is-nudge-right');
          clearTimeout(stepperWrap._nudgeTimer);
          stepperWrap._nudgeTimer = setTimeout(() => {
            stepperWrap.classList.remove('is-nudge-left', 'is-nudge-right');
          }, 220);
        }

        if (deltaHost) {
          const badge = document.createElement('span');
          badge.className = `ml-stepper-delta ${dir < 0 ? 'is-neg' : 'is-pos'}`;
          badge.textContent = dir > 0 ? `+${Math.abs(stepDelta)}` : `-${Math.abs(stepDelta)}`;
          deltaHost.appendChild(badge);
          setTimeout(() => badge.remove(), 400);
        }
      };

      sheet.querySelector('#btn-custom-dec')?.addEventListener('click', () => stepAmount(-1));
      sheet.querySelector('#btn-custom-inc')?.addEventListener('click', () => stepAmount(1));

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

      bindTolerantNumericInput(amountInput, { allowDecimal: true });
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
        const rawVal = parseTolerantNumber(amountInput.value);
        if (!Number.isFinite(rawVal) || rawVal < minVal || rawVal > maxVal) {
          errorEl.textContent = t('modal.customErrRange', { min: minVal, max: maxVal, unit: unitLabel });
          errorEl.hidden = false;
          amountInput.setAttribute('aria-invalid', 'true');
          triggerShake(amountInput);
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
        const label = rawLabel || t('modal.customFallbackLabel', { drink: getDrinkLabel(effectiveDrinkId) });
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
      <h3 class="headline-md" id="modal-title-evo">${escapeHtml(t('modal.evoTitle'))}</h3>
      <span class="pill-metric">${prog.completedDays} ${escapeHtml(prog.completedDays === 1 ? t('common.day') : t('common.days'))} 100%</span>
    </div>
    <p class="modal-copy">
      ${escapeHtml(t('modal.evoDesc'))}
    </p>
    <div class="mascot-grid mascot-grid--modal">
      ${renderEvolutionCardsHtml({ selectedMascot }, prog)}
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary btn-full" id="modal-close-evo" data-autofocus>${escapeHtml(t('common.close'))}</button>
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
  const displayName = name === 'Ospite' ? t('common.guestName') : name;
  openModal(
    `
    <form class="modal-form" id="form-profile" novalidate>
      <h3 class="headline-md" id="modal-title-profile">${escapeHtml(t('modal.profileTitle'))}</h3>
      <div class="field-group">
        <label class="field-label" for="profile-name-input">${escapeHtml(t('modal.profileNameLabel'))}</label>
        <input
          id="profile-name-input"
          class="field-input"
          type="text"
          maxlength="24"
          value="${escapeHtml(displayName)}"
          aria-describedby="profile-name-error"
          data-autofocus
          required
        />
        <span class="field-error" id="profile-name-error" role="alert" hidden></span>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="modal-cancel">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" class="btn-primary">${escapeHtml(t('modal.profileSave'))}</button>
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
          errorEl.textContent = t('modal.profileErrEmpty');
          errorEl.hidden = false;
          input.setAttribute('aria-invalid', 'true');
          triggerShake(input);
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
        <h3 class="headline-md" id="modal-title-lifestyle">${escapeHtml(t('modal.lifestyleTitle'))}</h3>
        <p class="modal-copy">
          ${escapeHtml(t('modal.lifestyleCopy'))}
        </p>
      </div>
      <div class="field-group">
        <label class="field-label" for="calc-weight">${escapeHtml(t('modal.lifestyleWeight'))}</label>
        <input
          id="calc-weight"
          class="field-input tabular-num"
          type="text"
          inputmode="decimal"
          value="${weightKg}"
          aria-describedby="calc-weight-error"
          data-autofocus
          required
        />
        <span class="field-error" id="calc-weight-error" role="alert" hidden></span>
      </div>
      <div class="field-group">
        <label class="field-label" for="calc-activity">${escapeHtml(t('modal.lifestyleActivity'))}</label>
        <select id="calc-activity" class="field-input">
          <option value="light" ${activity === 'light' ? 'selected' : ''}>${escapeHtml(t('modal.lifestyleLightOpt'))}</option>
          <option value="moderate" ${activity === 'moderate' ? 'selected' : ''}>${escapeHtml(t('modal.lifestyleModerateOpt'))}</option>
          <option value="active" ${activity === 'active' ? 'selected' : ''}>${escapeHtml(t('modal.lifestyleActiveOpt'))}</option>
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="modal-cancel">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" class="btn-primary">${escapeHtml(t('modal.lifestyleApply'))}</button>
      </div>
    </form>
    `,
    (sheet) => {
      const form = sheet.querySelector('#form-lifestyle');
      const weightInput = sheet.querySelector('#calc-weight');
      const activitySelect = sheet.querySelector('#calc-activity');
      const errorEl = sheet.querySelector('#calc-weight-error');

      bindTolerantNumericInput(weightInput, { allowDecimal: true });
      weightInput.addEventListener('input', () => {
        errorEl.hidden = true;
        weightInput.removeAttribute('aria-invalid');
      });

      sheet.querySelector('#modal-cancel')?.addEventListener('click', closeModal);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const rawWeight = parseTolerantNumber(weightInput.value);
        if (!Number.isFinite(rawWeight) || rawWeight < 35 || rawWeight > 160) {
          errorEl.textContent = t('modal.lifestyleErrWeight');
          errorEl.hidden = false;
          weightInput.setAttribute('aria-invalid', 'true');
          triggerShake(weightInput);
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

export function shouldDismissSheetOnSwipe({ deltaY, sheetHeight = 0, velocityY = 0 } = {}) {
  if (velocityY > 0.55 && deltaY > 36) return true;
  const threshold = sheetHeight > 0 ? sheetHeight * 0.4 : 75;
  return deltaY >= threshold;
}

function bindSheetSwipeToClose(sheet, handle) {
  if (!sheet || !handle) return;
  let startY = 0;
  let lastY = 0;
  let lastTime = 0;
  let velocityY = 0;
  let deltaY = 0;
  let dragging = false;

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    startY = e.clientY;
    lastY = e.clientY;
    lastTime = performance.now();
    velocityY = 0;
    deltaY = 0;
    sheet.style.transition = 'none';
    handle.setPointerCapture?.(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = now - lastTime;
    const dy = e.clientY - lastY;
    if (dt >= 4) {
      const instantVelocity = dy / dt;
      velocityY = velocityY === 0 ? instantVelocity : velocityY * 0.35 + instantVelocity * 0.65;
      lastY = e.clientY;
      lastTime = now;
    }
    deltaY = Math.max(0, e.clientY - startY);
    sheet.style.transform = `translateY(${deltaY}px)`;
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    const now = performance.now();
    const idleMs = now - lastTime;
    const effectiveVelocity = e?.type === 'pointercancel' || idleMs > 120 ? 0 : velocityY;
    const sheetHeight = sheet.getBoundingClientRect?.().height || 0;

    if (e?.type !== 'pointercancel' && shouldDismissSheetOnSwipe({ deltaY, sheetHeight, velocityY: effectiveVelocity })) {
      sheet.style.transition = '';
      sheet.style.transform = '';
      closeModal();
    } else {
      sheet.style.transition = 'transform 200ms var(--ease-snappy)';
      sheet.style.transform = '';
      setTimeout(() => {
        if (sheet.isConnected && !dragging) sheet.style.transition = '';
      }, 210);
    }
  };

  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);
}

export function openUrineCheckModal({ existingCheck, hasSupplements: initialSupplements }, { onConfirm }) {
  let selectedId = existingCheck ? existingCheck.level : 'light_yellow';
  let hasSupplements = Boolean(initialSupplements);

  const renderFeedback = (rawLvl) => {
    const lvl = getLocalizedUrineCheck(rawLvl);
    const isAction = lvl.actionMl > 0;
    return `
      <div class="urine-feedback__top">
        <span class="urine-feedback__dot" style="background:${lvl.color}" aria-hidden="true"></span>
        <span class="urine-feedback__title">${escapeHtml(lvl.name)} — ${escapeHtml(lvl.status)}</span>
      </div>
      <p class="urine-feedback__desc">${escapeHtml(lvl.description)}</p>
      <label class="urine-supplements-row" for="toggle-urine-supplements">
        <span class="urine-supplements-text">${escapeHtml(t('modal.urineSupplements'))}</span>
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
          <h3 class="headline-md" id="modal-title-urine">${escapeHtml(t('modal.urineTitle'))}</h3>
          <p class="muted-sm">${escapeHtml(t('modal.urineSubtitle'))}</p>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-urine-close" aria-label="${escapeHtml(t('common.close'))}">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      <div class="urine-swatch-list" role="radiogroup" aria-label="${escapeHtml(t('modal.urineScaleAria'))}">
        ${URINE_CHECK_LEVELS.map((rawLvl) => {
          const lvl = getLocalizedUrineCheck(rawLvl);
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
        ${renderFeedback(getLocalizedUrineCheck(selectedId))}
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
          const level = getLocalizedUrineCheck(selectedId);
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
            feedbackCard.innerHTML = renderFeedback(getLocalizedUrineCheck(selectedId));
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
      <h3 class="headline-md" id="modal-title-reset">${escapeHtml(t('modal.resetTitle'))}</h3>
      <p class="modal-copy">
        ${escapeHtml(t('modal.resetCopy'))}
      </p>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="m-cancel-reset" data-autofocus>${escapeHtml(t('common.cancel'))}</button>
      <button type="button" class="btn-danger" id="m-confirm-reset">${escapeHtml(t('modal.resetConfirm'))}</button>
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
      <h3 class="headline-md" id="modal-title-privacy">${escapeHtml(t('modal.privacyTitle'))}</h3>
      <button type="button" class="icon-circle-btn" id="btn-privacy-close" aria-label="${escapeHtml(t('common.close'))}">
        <span class="material-symbols-outlined" aria-hidden="true">close</span>
      </button>
    </div>
    <div class="privacy-body">
      <div class="privacy-block">
        <h4 class="privacy-block__title">${escapeHtml(t('modal.privacy1Title'))}</h4>
        <p class="modal-copy">
          ${t('modal.privacy1Copy')}
        </p>
      </div>
      <div class="privacy-block">
        <h4 class="privacy-block__title">${escapeHtml(t('modal.privacy2Title'))}</h4>
        <p class="modal-copy">
          ${t('modal.privacy2Copy')}
        </p>
      </div>
      <div class="privacy-block">
        <h4 class="privacy-block__title">${escapeHtml(t('modal.privacy3Title'))}</h4>
        <p class="modal-copy">
          ${t('modal.privacy3Copy')}
        </p>
      </div>
      <div class="privacy-block">
        <h4 class="privacy-block__title">${escapeHtml(t('modal.privacy4Title'))}</h4>
        <p class="modal-copy">
          ${t('modal.privacy4Copy')}
        </p>
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-primary btn-full" id="btn-privacy-ok" data-autofocus>
        ${escapeHtml(onBack ? t('modal.privacyBack') : t('modal.privacyGotIt'))}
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

const GOOGLE_G_SVG = `
  <svg class="google-oauth-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.31h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.67Z"/>
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24Z"/>
    <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28a12 12 0 0 0 0 10.78l4-3.11Z"/>
    <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11c.95-2.84 3.6-4.95 6.72-4.95Z"/>
  </svg>
`;

export function openAuthModal(
  { initialMode = 'login', initialEmail = '', initialName = '' } = {},
  { onSignIn, onSignUp, onSignInWithGoogle, onSendReset, onOpenPrivacy } = {}
) {
  let mode = initialMode === 'signup' || initialMode === 'reset' ? initialMode : 'login';
  let currentEmail = initialEmail || '';
  let showPassword = false;
  let busy = false;
  let busySource = null; // 'form' | 'google'
  let showSpinner = false;
  let spinnerTimer = null;
  let errorMsg = '';
  let infoMsg = '';

  const renderContent = () => {
    const isLogin = mode === 'login';
    const isSignup = mode === 'signup';
    const isReset = mode === 'reset';

    const titleText = isReset
      ? t('auth.titleReset')
      : isSignup
        ? t('auth.titleSignup')
        : t('auth.titleLogin');
    const subtitleText = isReset
      ? t('auth.subReset')
      : isSignup
        ? t('auth.subSignup')
        : t('auth.subLogin');

    return `
      <div class="modal-header modal-header--row">
        <div class="modal-header">
          <h3 class="headline-md" id="modal-title-auth">${escapeHtml(titleText)}</h3>
        </div>
        <button type="button" class="icon-circle-btn" id="btn-auth-close" aria-label="${escapeHtml(t('common.close'))}" ${busy ? 'disabled' : ''}>
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      ${
        !isReset
          ? `
          <div class="segmented segmented--2" role="tablist" aria-label="${escapeHtml(t('auth.modeAria'))}">
            <button type="button" class="segmented__btn ${isLogin ? 'is-active' : ''}" role="tab" aria-selected="${isLogin}" data-auth-mode="login" ${busy ? 'disabled' : ''}>${escapeHtml(t('auth.tabLogin'))}</button>
            <button type="button" class="segmented__btn ${isSignup ? 'is-active' : ''}" role="tab" aria-selected="${isSignup}" data-auth-mode="signup" ${busy ? 'disabled' : ''}>${escapeHtml(t('auth.tabSignup'))}</button>
          </div>
          `
          : ''
      }

      <p class="modal-copy">${escapeHtml(subtitleText)}</p>

      ${
        !isReset
          ? `
          <button
            type="button"
            class="btn-google-oauth action-feedback-btn"
            id="btn-auth-google"
            ${busy ? 'disabled' : ''}
          >
            ${
              busy && busySource === 'google' && showSpinner
                ? `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(t('auth.continueGoogle'))}</span>`
                : `${GOOGLE_G_SVG}<span>${escapeHtml(t('auth.continueGoogle'))}</span>`
            }
          </button>
          <div class="auth-divider" aria-hidden="true">
            <span>${escapeHtml(t('auth.orDivider'))}</span>
          </div>
          `
          : ''
      }

      <form class="modal-form" id="form-auth" novalidate>
        <div class="field-group">
          <label class="field-label" for="auth-email">${escapeHtml(t('auth.emailLabel'))}</label>
          <input
            id="auth-email"
            class="field-input"
            type="email"
            inputmode="email"
            autocomplete="email"
            placeholder="${escapeHtml(t('auth.emailPlaceholder'))}"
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
                <label class="field-label" for="auth-password">${escapeHtml(t('auth.pwLabel'))}</label>
                ${
                  isLogin
                    ? `<button type="button" class="text-link-btn" id="btn-auth-forgot" ${busy ? 'disabled' : ''}>${escapeHtml(t('auth.forgotPw'))}</button>`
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
                  placeholder="${escapeHtml(isSignup ? t('auth.pwPlaceholderSignup') : t('auth.pwPlaceholderLogin'))}"
                  required
                />
                <button
                  type="button"
                  class="input-trailing-btn"
                  id="btn-toggle-pw"
                  aria-label="${escapeHtml(showPassword ? t('auth.pwHideAria') : t('auth.pwShowAria'))}"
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
            ? `<p class="field-hint">${escapeHtml(t('auth.privacyConsentPrefix'))} <button type="button" class="text-link-btn" id="btn-auth-privacy">${escapeHtml(t('settings.privacyPolicy'))}</button> ${escapeHtml(t('auth.privacyConsentSuffix'))}</p>`
            : ''
        }

        <div class="modal-actions">
          ${
            isReset
              ? `<button type="button" class="btn-secondary" id="btn-auth-back-login" ${busy ? 'disabled' : ''}>${escapeHtml(t('auth.backToLogin'))}</button>`
              : `<button type="button" class="btn-secondary" id="btn-auth-cancel" ${busy ? 'disabled' : ''}>${escapeHtml(t('common.cancel'))}</button>`
          }
          <button type="submit" class="btn-primary action-feedback-btn" id="btn-auth-submit" ${busy ? 'disabled' : ''}>
            ${
              busy && busySource === 'form' && showSpinner
                ? `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(t('auth.wait'))}</span>`
                : `<span>${escapeHtml(
                    busy && busySource === 'form'
                      ? t('auth.wait')
                      : isReset
                        ? t('auth.sendEmail')
                        : isSignup
                          ? t('auth.createAccount')
                          : t('auth.tabLogin')
                  )}</span>`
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
            { onSignIn, onSignUp, onSignInWithGoogle, onSendReset, onOpenPrivacy }
          )
        );
      } else {
        openPrivacyPolicyModal();
      }
    });

    sheet.querySelector('#btn-auth-google')?.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      busySource = 'google';
      showSpinner = false;
      clearTimeout(spinnerTimer);
      errorMsg = '';
      infoMsg = '';
      mount(sheet);
      spinnerTimer = setTimeout(() => {
        if (!busy || busySource !== 'google' || !sheet.isConnected) return;
        showSpinner = true;
        const googleBtn = sheet.querySelector('#btn-auth-google');
        if (googleBtn) {
          googleBtn.classList.add('is-loading');
          googleBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(t('auth.continueGoogle'))}</span>`;
        }
      }, SPINNER_DELAY_MS);

      try {
        await onSignInWithGoogle?.();
      } catch (err) {
        clearTimeout(spinnerTimer);
        busy = false;
        busySource = null;
        showSpinner = false;
        errorMsg = err?.message || t('auth.errGeneric');
        mount(sheet);
        triggerShake(sheet.querySelector('#btn-auth-google'));
      }
    });

    sheet.querySelector('#form-auth')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const email = (emailInput?.value || '').trim();
      const password = pwInput?.value || '';
      currentEmail = email;

      if (!email || !email.includes('@')) {
        errorMsg = t('auth.errInvalidEmail');
        mount(sheet);
        const badEmail = sheet.querySelector('#auth-email');
        badEmail?.setAttribute('aria-invalid', 'true');
        badEmail?.focus();
        triggerShake(badEmail);
        return;
      }

      if (mode !== 'reset' && password.length < 6) {
        errorMsg = t('auth.errShortPw');
        mount(sheet);
        const badPw = sheet.querySelector('#auth-password');
        badPw?.setAttribute('aria-invalid', 'true');
        badPw?.focus();
        triggerShake(badPw);
        return;
      }

      busy = true;
      busySource = 'form';
      showSpinner = false;
      clearTimeout(spinnerTimer);
      errorMsg = '';
      infoMsg = '';
      mount(sheet);
      spinnerTimer = setTimeout(() => {
        if (!busy || busySource !== 'form' || !sheet.isConnected) return;
        showSpinner = true;
        const submitBtn = sheet.querySelector('#btn-auth-submit');
        if (submitBtn) {
          submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(t('auth.wait'))}</span>`;
        }
      }, SPINNER_DELAY_MS);

      try {
        if (mode === 'login') {
          await onSignIn?.({ email, password });
          clearTimeout(spinnerTimer);
          closeModal();
        } else if (mode === 'signup') {
          await onSignUp?.({ email, password, name: initialName });
          clearTimeout(spinnerTimer);
          closeModal();
        } else {
          await onSendReset?.(email);
          clearTimeout(spinnerTimer);
          busy = false;
          busySource = null;
          showSpinner = false;
          infoMsg = t('auth.resetSentInfo');
          mount(sheet);
        }
      } catch (err) {
        clearTimeout(spinnerTimer);
        busy = false;
        busySource = null;
        showSpinner = false;
        errorMsg = err?.message || t('auth.errGeneric');
        mount(sheet);
        triggerShake(sheet.querySelector('#auth-password') || sheet.querySelector('#auth-email'));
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
        <h3 class="headline-md" id="modal-title-recovery">${escapeHtml(t('recovery.title'))}</h3>
        <p class="modal-copy">${escapeHtml(t('recovery.copy'))}</p>
      </div>
      <div class="field-group">
        <label class="field-label" for="recovery-password">${escapeHtml(t('recovery.newPw'))}</label>
        <input
          id="recovery-password"
          class="field-input"
          type="password"
          autocomplete="new-password"
          minlength="6"
          placeholder="${escapeHtml(t('auth.pwPlaceholderSignup'))}"
          data-autofocus
          required
        />
      </div>
      <div class="field-group">
        <label class="field-label" for="recovery-password-confirm">${escapeHtml(t('recovery.confirmPw'))}</label>
        <input
          id="recovery-password-confirm"
          class="field-input"
          type="password"
          autocomplete="new-password"
          minlength="6"
          placeholder="${escapeHtml(t('recovery.repeatPlaceholder'))}"
          required
        />
      </div>
      <div class="auth-alert auth-alert--error" id="recovery-error" role="alert" hidden></div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="btn-recovery-cancel">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" class="btn-primary" id="btn-recovery-submit">${escapeHtml(t('recovery.savePw'))}</button>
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
          errEl.textContent = t('auth.errShortPw');
          errEl.hidden = false;
          pw1?.setAttribute('aria-invalid', 'true');
          pw1?.focus();
          triggerShake(pw1);
          return;
        }
        if (v1 !== v2) {
          errEl.textContent = t('recovery.errMismatch');
          errEl.hidden = false;
          pw2?.setAttribute('aria-invalid', 'true');
          pw2?.focus();
          triggerShake(pw2);
          return;
        }
        errEl.hidden = true;
        const asyncCtrl = beginDelayedAsyncAction(submitBtn, { pendingLabel: t('recovery.saving') });
        try {
          await onUpdatePassword?.(v1);
          asyncCtrl.cancel();
          closeModal();
        } catch (err) {
          asyncCtrl.cancel(`<span>${escapeHtml(t('recovery.savePw'))}</span>`);
          errEl.textContent = err?.message || t('recovery.errUpdate');
          errEl.hidden = false;
        }
      });
    },
    { labelledBy: 'modal-title-recovery' }
  );
}

export function openLogoutConfirmModal({ email, hasPendingChanges, isOnline, hasSyncError = false }, { onConfirmLogout }) {
  const offlineWarning = Boolean(hasPendingChanges && (!isOnline || hasSyncError));
  openModal(
    `
    <div class="modal-header">
      <h3 class="headline-md" id="modal-title-logout">${escapeHtml(t('logout.title'))}</h3>
      <p class="modal-copy">
        ${t('logout.copy', { email: escapeHtml(email || t('logout.thisAccount')) })}
      </p>
      ${
        offlineWarning
          ? `<div class="auth-alert auth-alert--error" role="alert">${escapeHtml(t('logout.offlineWarn'))}</div>`
          : ''
      }
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" id="m-cancel-logout" data-autofocus>${escapeHtml(t('common.cancel'))}</button>
      <button type="button" class="${offlineWarning ? 'btn-danger' : 'btn-primary'}" id="m-confirm-logout">${escapeHtml(t('logout.confirm'))}</button>
    </div>
    `,
    (sheet) => {
      sheet.querySelector('#m-cancel-logout')?.addEventListener('click', closeModal);
      const confirmBtn = sheet.querySelector('#m-confirm-logout');
      confirmBtn?.addEventListener('click', async () => {
        const asyncCtrl = beginDelayedAsyncAction(confirmBtn, { pendingLabel: t('logout.signingOut') });
        try {
          await onConfirmLogout();
          asyncCtrl.cancel();
          closeModal();
        } catch (err) {
          asyncCtrl.cancel(`<span>${escapeHtml(t('logout.confirm'))}</span>`);
          throw err;
        }
      });
    },
    { labelledBy: 'modal-title-logout' }
  );
}

export function openDeleteAccountModal({ email, isOnline }, { onConfirmDelete }) {
  const confirmWord = t('delete.confirmWord');
  openModal(
    `
    <form class="modal-form" id="form-delete-account" novalidate>
      <div class="modal-header">
        <h3 class="headline-md" id="modal-title-delete-account">${escapeHtml(t('delete.title'))}</h3>
        <p class="modal-copy">
          ${t('delete.copy', { email: escapeHtml(email || '') })}
        </p>
      </div>
      ${
        !isOnline
          ? `<div class="auth-alert auth-alert--error" role="alert">${escapeHtml(t('delete.offlineErr'))}</div>`
          : `
          <div class="field-group">
            <label class="field-label" for="delete-confirm-word">${t('delete.confirmPrompt', { word: escapeHtml(confirmWord) })}</label>
            <input
              id="delete-confirm-word"
              class="field-input"
              type="text"
              autocomplete="off"
              autocapitalize="characters"
              placeholder="${escapeHtml(confirmWord)}"
              data-autofocus
              required
            />
            <span class="field-error" id="delete-confirm-error" role="alert" hidden></span>
          </div>
          `
      }
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="m-cancel-delete">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" class="btn-danger" id="m-confirm-delete" ${!isOnline ? 'disabled' : ''}>${escapeHtml(t('delete.confirmBtn'))}</button>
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
        if (val !== confirmWord.toUpperCase()) {
          if (errorEl) {
            errorEl.textContent = t('delete.errExactWord', { word: confirmWord });
            errorEl.hidden = false;
          }
          wordInput?.setAttribute('aria-invalid', 'true');
          wordInput?.focus();
          triggerShake(wordInput);
          return;
        }
        const asyncCtrl = beginDelayedAsyncAction(submitBtn, { pendingLabel: t('delete.deleting') });
        try {
          await onConfirmDelete();
          asyncCtrl.cancel();
          closeModal();
        } catch (err) {
          asyncCtrl.cancel(`<span>${escapeHtml(t('delete.confirmBtn'))}</span>`);
          if (errorEl) {
            errorEl.textContent = err?.message || t('delete.errFailed');
            errorEl.hidden = false;
          }
        }
      });
    },
    { labelledBy: 'modal-title-delete-account' }
  );
}
