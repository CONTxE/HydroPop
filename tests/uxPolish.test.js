import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  GOAL_GRADIENT_MIN_PCT,
  computeGoalGradientPct,
  normalizeNumericInputDraft,
  parseTolerantNumber
} from '../src/utils/format.js';
import { computeFillY } from '../src/mascots.js';
import { shouldDismissSheetOnSwipe } from '../src/ui/modals.js';
import { SPINNER_DELAY_MS, beginDelayedAsyncAction } from '../src/ui/asyncButton.js';
import { bindRangeScrubber } from '../src/ui/rangeScrubber.js';

describe('Bottom sheet fling dismissal', () => {
  it('chiude immediatamente su flick rapido verso il basso anche sotto la soglia del 40%', () => {
    assert.equal(
      shouldDismissSheetOnSwipe({ deltaY: 42, sheetHeight: 500, velocityY: 0.72 }),
      true
    );
    assert.equal(
      shouldDismissSheetOnSwipe({ deltaY: 42, sheetHeight: 500, velocityY: 0.3 }),
      false
    );
    assert.equal(
      shouldDismissSheetOnSwipe({ deltaY: 210, sheetHeight: 500, velocityY: 0.1 }),
      true
    );
  });
});

describe('Delayed async spinner (300ms)', () => {
  it('disabilita subito il pulsante ma non mostra lo spinner se risolto entro 300ms', async () => {
    assert.equal(SPINNER_DELAY_MS, 300);
    const btn = {
      disabled: false,
      isConnected: true,
      innerHTML: '<span>Sincronizza</span>',
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      }
    };

    const ctrl = beginDelayedAsyncAction(btn, { pendingLabel: 'Sincronizzazione…', delayMs: 40 });
    assert.equal(btn.disabled, true);
    assert.equal(ctrl.isSpinnerShown(), false);
    assert.equal(btn.innerHTML.includes('btn-spinner'), false);

    ctrl.cancel('<span>Sincronizza</span>');
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(ctrl.isSpinnerShown(), false);
    assert.equal(btn.disabled, false);
    assert.equal(btn.innerHTML, '<span>Sincronizza</span>');
  });

  it('mostra lo spinner se l operazione supera la soglia di ritardo', async () => {
    const btn = {
      disabled: false,
      isConnected: true,
      innerHTML: '<span>Accedi</span>',
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      }
    };

    const ctrl = beginDelayedAsyncAction(btn, { pendingLabel: 'Attendere…', delayMs: 20 });
    assert.equal(ctrl.isSpinnerShown(), false);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(ctrl.isSpinnerShown(), true);
    assert.equal(btn.innerHTML.includes('btn-spinner'), true);
    ctrl.cancel('<span>Accedi</span>');
  });
});

describe("Postel's Law numeric parsing and draft normalization", () => {
  it('normalizza virgole e spazi preservando gli stati intermedi di digitazione', () => {
    assert.equal(normalizeNumericInputDraft('12,'), '12.');
    assert.equal(normalizeNumericInputDraft(' 12,5 '), '12.5');
    assert.equal(normalizeNumericInputDraft(''), '');
    assert.equal(normalizeNumericInputDraft('12.3.4'), '12.34');
  });

  it('parsa correttamente numeri con virgole, punti e spazi superflui', () => {
    assert.equal(parseTolerantNumber(' 330 '), 330);
    assert.equal(parseTolerantNumber('12,5'), 12.5);
    assert.equal(parseTolerantNumber('0.75'), 0.75);
    assert.equal(Number.isNaN(parseTolerantNumber('.')), true);
    assert.equal(Number.isNaN(parseTolerantNumber('abc')), true);
  });
});

describe('Range scrubber floating glass bubble', () => {
  it('mostra e posiziona la bolla durante il drag e la nasconde al rilascio', () => {
    const listeners = new Map();
    const rangeEl = {
      min: '1000',
      max: '4500',
      value: '2750',
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      emit(type) {
        for (const fn of listeners.get(type) || []) fn({});
      }
    };
    const bubbleClasses = new Set();
    const bubbleEl = {
      textContent: '',
      style: { left: '' },
      classList: {
        add: (c) => bubbleClasses.add(c),
        remove: (c) => bubbleClasses.delete(c),
        contains: (c) => bubbleClasses.has(c)
      }
    };

    bindRangeScrubber(rangeEl, bubbleEl, (v) => `${v} ml`);
    assert.equal(bubbleEl.textContent, '2750 ml');
    assert.equal(bubbleEl.style.left, 'calc(50.000% + 0.00px)');

    rangeEl.emit('pointerdown');
    assert.equal(bubbleClasses.has('is-scrubbing'), true);

    rangeEl.value = '4500';
    rangeEl.emit('input');
    assert.equal(bubbleEl.textContent, '4500 ml');
    assert.equal(bubbleEl.style.left, 'calc(100.000% + -10.00px)');

    rangeEl.emit('pointercancel');
    assert.equal(bubbleClasses.has('is-scrubbing'), false);
  });
});

describe('Goal-Gradient 6% head start', () => {
  it('applica un minimo visivo del 6% a 0% senza alterare valori >= 6%', () => {
    assert.equal(GOAL_GRADIENT_MIN_PCT, 6);
    assert.equal(computeGoalGradientPct(0), 6);
    assert.equal(computeGoalGradientPct(3), 6);
    assert.equal(computeGoalGradientPct(45), 45);
    assert.equal(computeGoalGradientPct(140), 100);
  });

  it('avvia la mascotte con livello visivo minimo 6% invece che completamente vuota', () => {
    const atZero = computeFillY('drop', 0);
    const atSix = computeFillY('drop', 6);
    const atFifty = computeFillY('drop', 50);
    assert.equal(atZero, atSix);
    assert.ok(atFifty < atZero);
  });
});
