const LIGHT_TOP_SURFACE = '#f4f8fb';
const DARK_TOP_SURFACE = '#08131a';
const LIGHT_BACKDROP = { r: 10, g: 30, b: 46, a: 0.48 };
const DARK_BACKDROP = { r: 2, g: 6, b: 10, a: 0.64 };

function parseHex(hex) {
  const clean = String(hex).replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function toHex({ r, g, b }) {
  const ch = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

/**
 * Alpha-composites a semi-transparent backdrop color over an opaque surface hex.
 */
export function blendHexWithOverlay(baseHex, overlay) {
  const base = parseHex(baseHex);
  const inv = 1 - overlay.a;
  return toHex({
    r: base.r * inv + overlay.r * overlay.a,
    g: base.g * inv + overlay.g * overlay.a,
    b: base.b * inv + overlay.b * overlay.a
  });
}

/**
 * Computes the effective status bar theme-color for the active theme and modal state.
 */
export function computeThemeColor({ isDark = false, modalOpen = false } = {}) {
  const base = isDark ? DARK_TOP_SURFACE : LIGHT_TOP_SURFACE;
  if (!modalOpen) return base;
  return blendHexWithOverlay(base, isDark ? DARK_BACKDROP : LIGHT_BACKDROP);
}

/**
 * Checks whether a modal/sheet backdrop is currently visible in the document.
 */
export function isModalBackdropOpen(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return false;
  if (doc.body?.classList?.contains('modal-open')) return true;
  const backdrop = doc.getElementById?.('modal-backdrop');
  return Boolean(backdrop && !backdrop.hidden);
}

/**
 * Synchronizes <meta name="theme-color"> with the active theme and modal backdrop state.
 */
export function syncThemeColor(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return null;
  const isDark = doc.documentElement?.dataset?.theme === 'dark';
  const modalOpen = isModalBackdropOpen(doc);
  const color = computeThemeColor({ isDark, modalOpen });
  const metaTheme = doc.querySelector?.('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', color);
  }
  return color;
}
