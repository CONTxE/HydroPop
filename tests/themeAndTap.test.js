import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { computeThemeColor, syncThemeColor } from '../src/theme.js';
import { bindScrollSafeClick } from '../src/views/today.js';

function createMockMetaDocument({ theme = 'light', modalOpen = false } = {}) {
  let content = '';
  const classes = new Set(modalOpen ? ['modal-open'] : []);
  const backdrop = { hidden: !modalOpen };
  return {
    documentElement: { dataset: { theme } },
    body: {
      classList: {
        contains: (name) => classes.has(name),
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name)
      }
    },
    getElementById: (id) => (id === 'modal-backdrop' ? backdrop : null),
    querySelector: (selector) =>
      selector === 'meta[name="theme-color"]'
        ? {
            setAttribute: (_attr, val) => {
              content = val;
            },
            getAttribute: () => content
          }
        : null,
    setModalOpen: (open) => {
      backdrop.hidden = !open;
      if (open) classes.add('modal-open');
      else classes.delete('modal-open');
    }
  };
}

function createMockTarget() {
  const listeners = new Map();
  return {
    disabled: false,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    emit(type, event = {}) {
      for (const fn of listeners.get(type) || []) {
        fn(event);
      }
    }
  };
}

describe('Dynamic theme-color synchronization', () => {
  it('abbina esattamente il colore di sfondo superiore per Light e Dark mode', () => {
    assert.equal(computeThemeColor({ isDark: false, modalOpen: false }), '#f4f8fb');
    assert.equal(computeThemeColor({ isDark: true, modalOpen: false }), '#08131a');
  });

  it('scurisce e ripristina meta[name="theme-color"] su apertura/chiusura modale', () => {
    const doc = createMockMetaDocument({ theme: 'light', modalOpen: false });
    assert.equal(syncThemeColor(doc), '#f4f8fb');

    doc.setModalOpen(true);
    assert.equal(syncThemeColor(doc), '#848f99');

    doc.documentElement.dataset.theme = 'dark';
    assert.equal(syncThemeColor(doc), '#040b10');

    doc.setModalOpen(false);
    assert.equal(syncThemeColor(doc), '#08131a');
  });
});

describe('Scroll-safe click guard on quick-add buttons', () => {
  it('non attiva mai su pointerdown/touchstart ma solo su click pulito', () => {
    const btn = createMockTarget();
    let activations = 0;
    bindScrollSafeClick(btn, () => {
      activations += 1;
    });

    btn.emit('pointerdown', { isPrimary: true, pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 200 });
    assert.equal(activations, 0);

    btn.emit('pointermove', { pointerId: 1, clientX: 103, clientY: 204 }); // ~5px <= 8px
    btn.emit('pointerup', { pointerId: 1, clientX: 103, clientY: 204 });
    btn.emit('click', { detail: 1 });
    assert.equal(activations, 1);
  });

  it('annulla il click se lo spostamento supera 8px durante lo scroll', () => {
    const btn = createMockTarget();
    let activations = 0;
    bindScrollSafeClick(btn, () => {
      activations += 1;
    });

    btn.emit('pointerdown', { isPrimary: true, pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 200 });
    btn.emit('pointermove', { pointerId: 1, clientX: 100, clientY: 212 }); // 12px > 8px
    btn.emit('pointerup', { pointerId: 1, clientX: 100, clientY: 212 });
    btn.emit('click', { detail: 1 });
    assert.equal(activations, 0);

    // Successivo tap da tastiera (senza pointerdown) resta funzionante
    btn.emit('click', { detail: 0 });
    assert.equal(activations, 1);
  });

  it('annulla il click su pointercancel', () => {
    const btn = createMockTarget();
    let activations = 0;
    bindScrollSafeClick(btn, () => {
      activations += 1;
    });

    btn.emit('pointerdown', { isPrimary: true, pointerType: 'touch', pointerId: 2, clientX: 50, clientY: 50 });
    btn.emit('pointercancel', { pointerId: 2 });
    btn.emit('click', { detail: 1 });
    assert.equal(activations, 0);
  });
});
