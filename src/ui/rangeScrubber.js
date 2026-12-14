/**
 * Attaches a floating Smoked Glass scrubber bubble above a range slider during drag/scrub.
 */
export function bindRangeScrubber(rangeEl, bubbleEl, formatValue = (v) => String(v)) {
  if (!rangeEl || !bubbleEl) return { sync: () => {} };

  let hideTimer = null;
  let scrubbing = false;

  const sync = () => {
    const min = Number(rangeEl.min) || 0;
    const max = Number(rangeEl.max) || 100;
    const val = Number(rangeEl.value);
    const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
    // Align bubble center with native thumb travel (~10px thumb half-width)
    const thumbOffsetPx = 10 - ratio * 20;
    bubbleEl.style.left = `calc(${(ratio * 100).toFixed(3)}% + ${thumbOffsetPx.toFixed(2)}px)`;
    bubbleEl.textContent = formatValue(val);
  };

  const show = () => {
    clearTimeout(hideTimer);
    scrubbing = true;
    sync();
    bubbleEl.classList.add('is-scrubbing');
  };

  const hide = (delayMs = 0) => {
    clearTimeout(hideTimer);
    if (delayMs > 0) {
      hideTimer = setTimeout(() => {
        scrubbing = false;
        bubbleEl.classList.remove('is-scrubbing');
      }, delayMs);
    } else {
      scrubbing = false;
      bubbleEl.classList.remove('is-scrubbing');
    }
  };

  sync();

  rangeEl.addEventListener('pointerdown', show);
  rangeEl.addEventListener('touchstart', show, { passive: true });
  rangeEl.addEventListener('input', () => {
    sync();
    if (!scrubbing) {
      show();
      hide(700);
    }
  });
  rangeEl.addEventListener('pointerup', () => hide(120));
  rangeEl.addEventListener('pointercancel', () => hide(0));
  rangeEl.addEventListener('touchend', () => hide(120), { passive: true });
  rangeEl.addEventListener('change', () => hide(140));
  rangeEl.addEventListener('blur', () => hide(0));

  return { sync };
}
