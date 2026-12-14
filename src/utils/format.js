/**
 * Modulo unico per funzioni pure di formattazione, date ed escaping HTML.
 */

import { getLocale, t } from '../i18n.js';

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatVolume(ml, unit = 'ml', includeUnit = true) {
  const locale = getLocale();
  const numMl = Number(ml);
  const safeMl = Number.isFinite(numMl) && numMl > 0 ? numMl : 0;
  if (unit === 'oz') {
    const oz = Math.round((safeMl / 29.5735) * 10) / 10;
    const text = oz.toLocaleString(locale, { maximumFractionDigits: 1 });
    return includeUnit ? `${text} fl oz` : text;
  }
  const text = Math.round(safeMl).toLocaleString(locale);
  return includeUnit ? `${text} ml` : text;
}

export function formatRelativeTime(timestamp, nowMs = Date.now()) {
  if (!timestamp) return t('time.none');
  const diffMin = Math.max(0, Math.floor((nowMs - timestamp) / 60000));
  if (diffMin < 1) return t('time.now');
  if (diffMin < 60) return t('time.minAgo', { min: diffMin });
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m > 0 ? t('time.hoursMinAgo', { h, m }) : t('time.hoursAgo', { h });
}

export function formatTodayDate(date = new Date()) {
  const formatted = date.toLocaleDateString(getLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatTime(timestamp) {
  if (!Number.isFinite(Number(timestamp))) return '--:--';
  return new Date(timestamp).toLocaleTimeString(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

export const GOAL_GRADIENT_MIN_PCT = 6;

/**
 * Goal-Gradient head start: ensures progress bars show at least 6% visual fill at 0%.
 */
export function computeGoalGradientPct(percent, minPct = GOAL_GRADIENT_MIN_PCT) {
  const num = Number(percent);
  const clamped = Number.isFinite(num) ? Math.max(0, Math.min(100, num)) : 0;
  return Math.max(minPct, clamped);
}

/**
 * Postel's Law numeric normalizer for intermediate typing states (keeps "." or "12." intact).
 */
export function normalizeNumericInputDraft(raw, { allowDecimal = true } = {}) {
  let cleaned = String(raw ?? '').replace(/\s+/g, '').replace(/,/g, '.');
  if (!allowDecimal) {
    return cleaned.replace(/[^0-9]/g, '');
  }
  cleaned = cleaned.replace(/[^0-9.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx !== -1) {
    cleaned = cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, '');
  }
  return cleaned;
}

/**
 * Parses tolerant user numeric strings (e.g. " 330 ", "12,5", "12.5") into a finite Number or NaN.
 */
export function parseTolerantNumber(raw) {
  const normalized = String(raw ?? '').trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return NaN;
  return Number.parseFloat(normalized);
}

/**
 * Attaches tolerant live input normalization without discarding intermediate typing states.
 */
export function bindTolerantNumericInput(inputEl, { allowDecimal = true } = {}) {
  if (!inputEl) return;
  inputEl.addEventListener('input', () => {
    const raw = inputEl.value;
    const next = normalizeNumericInputDraft(raw, { allowDecimal });
    if (next !== raw) {
      const pos = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : next.length;
      const diff = raw.length - next.length;
      inputEl.value = next;
      const nextPos = Math.max(0, pos - Math.max(0, diff));
      inputEl.setSelectionRange?.(nextPos, nextPos);
    }
  });
  inputEl.addEventListener('blur', () => {
    const parsed = parseTolerantNumber(inputEl.value);
    if (Number.isFinite(parsed)) {
      inputEl.value = String(parsed);
    }
  });
}
