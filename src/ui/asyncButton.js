import { escapeHtml } from '../utils/format.js';

export const SPINNER_DELAY_MS = 300;

/**
 * Disables an async button immediately to prevent double-taps, while delaying
 * the visible spinner by 300ms so fast responses avoid a spinner flash.
 */
export function beginDelayedAsyncAction(btn, { pendingLabel, delayMs = SPINNER_DELAY_MS } = {}) {
  if (!btn) {
    return { cancel: () => {}, isSpinnerShown: () => false };
  }

  const origHtml = btn.innerHTML;
  let spinnerShown = false;
  let finished = false;

  btn.disabled = true;
  if (pendingLabel) {
    btn.innerHTML = `<span>${escapeHtml(pendingLabel)}</span>`;
  }

  const timer = setTimeout(() => {
    if (finished || !btn.isConnected) return;
    spinnerShown = true;
    btn.classList.add('is-loading');
    const labelHtml = pendingLabel ? `<span>${escapeHtml(pendingLabel)}</span>` : origHtml;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span>${labelHtml}`;
  }, delayMs);

  return {
    isSpinnerShown: () => spinnerShown,
    cancel: (restoreHtml = origHtml) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (btn.isConnected) {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        if (typeof restoreHtml === 'string') {
          btn.innerHTML = restoreHtml;
        }
      }
    }
  };
}
