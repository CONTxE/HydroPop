/**
 * Modulo unico per funzioni pure di formattazione, date ed escaping HTML.
 */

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
  if (unit === 'oz') {
    const oz = Math.round((ml / 29.5735) * 10) / 10;
    const text = oz.toLocaleString('it-IT', { maximumFractionDigits: 1 });
    return includeUnit ? `${text} fl oz` : text;
  }
  const text = Math.round(ml).toLocaleString('it-IT');
  return includeUnit ? `${text} ml` : text;
}

export function formatRelativeTime(timestamp, nowMs = Date.now()) {
  if (!timestamp) return 'Nessuno';
  const diffMin = Math.max(0, Math.floor((nowMs - timestamp) / 60000));
  if (diffMin < 1) return 'Ora';
  if (diffMin < 60) return `${diffMin} min fa`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m > 0 ? `${h}h ${m}m fa` : `${h}h fa`;
}

export function formatTodayDate(date = new Date()) {
  const formatted = date.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatTime(timestamp) {
  if (!Number.isFinite(Number(timestamp))) return '--:--';
  return new Date(timestamp).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit'
  });
}
