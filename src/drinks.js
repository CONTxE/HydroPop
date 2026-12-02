/**
 * Modulo profondo "Catalogo Bevande & Preset".
 * Unica fonte di verità per metadati bevande, normalizzazione alias legacy,
 * preset rapidi, preset modale, euristica contenitore e palette colori SVG.
 */

import { t } from './i18n.js';

const DRINK_ALIASES = Object.freeze({
  infusion: 'tea'
});

const MODAL_PRESET = Object.freeze({
  halfGlassWater: Object.freeze({ ml: 125, label: 'Mezzo bicchiere', labelKey: 'preset.half_glass', kind: 'half_glass', drinkId: 'water' }),
  halfGlassTea: Object.freeze({ ml: 125, label: 'Mezzo bicchiere', labelKey: 'preset.half_glass', kind: 'half_glass', drinkId: 'tea' }),
  cappuccino: Object.freeze({ ml: 150, label: 'Cappuccino', labelKey: 'preset.cappuccino', kind: 'cappuccino', drinkId: 'coffee' }),
  mugTea: Object.freeze({ ml: 200, label: 'Tazza', labelKey: 'preset.mug', kind: 'mug', drinkId: 'tea' }),
  glassWater: Object.freeze({ ml: 250, label: 'Bicchiere', labelKey: 'preset.glass', kind: 'glass', drinkId: 'water' }),
  borracciaTea: Object.freeze({ ml: 750, label: 'Borraccia', labelKey: 'preset.borraccia', kind: 'borraccia', drinkId: 'tea' }),
  bottleWater: Object.freeze({ ml: 1000, label: 'Bottiglia', labelKey: 'preset.bottle', kind: 'bottle_large', drinkId: 'water' }),
  carafeWater: Object.freeze({ ml: 1500, label: 'Caraffa', labelKey: 'preset.carafe', kind: 'bottle_large', drinkId: 'water' })
});

export const DRINK_TYPES = Object.freeze([
  Object.freeze({
    id: 'water',
    label: 'Acqua',
    detail: 'Acqua naturale',
    factor: 1.0,
    icon: 'water_drop',
    tone: 'primary',
    includeDrinkInQuickLabel: false,
    palette: Object.freeze({
      liquidTop: '#74f7e4',
      liquidBot: '#14b8a6',
      accent: '#00695c',
      glassTint: '#e0f7fa'
    }),
    quickPresets: Object.freeze([
      Object.freeze({ ml: 250, name: 'Bicchiere', nameKey: 'preset.glass', kind: 'glass', cls: 'quick-btn--glass' }),
      Object.freeze({ ml: 500, name: 'Bottiglietta', nameKey: 'preset.bottle_small', kind: 'bottle_small', cls: 'quick-btn--bottle' }),
      Object.freeze({ ml: 750, name: 'Borraccia', nameKey: 'preset.borraccia', kind: 'borraccia', cls: 'quick-btn--thermos' })
    ]),
    modalPresets: Object.freeze([
      MODAL_PRESET.halfGlassWater,
      MODAL_PRESET.cappuccino,
      MODAL_PRESET.mugTea,
      MODAL_PRESET.bottleWater,
      MODAL_PRESET.carafeWater
    ])
  }),
  Object.freeze({
    id: 'coca_zero',
    label: 'Coca Zero',
    detail: 'Bibita senza zuccheri',
    factor: 0.85,
    icon: 'local_drink',
    tone: 'neutral',
    includeDrinkInQuickLabel: false,
    palette: Object.freeze({
      liquidTop: '#3b3330',
      liquidBot: '#181414',
      accent: '#dc2626',
      glassTint: '#e5e7eb'
    }),
    quickPresets: Object.freeze([
      Object.freeze({ ml: 330, name: 'Lattina', nameKey: 'preset.can', kind: 'can', cls: 'quick-btn--coca' }),
      Object.freeze({ ml: 400, name: 'Coca zero media', nameKey: 'preset.mc_medium', kind: 'mc_medium', cls: 'quick-btn--coca-featured' }),
      Object.freeze({ ml: 500, name: 'Coca zero grande', nameKey: 'preset.mc_large', kind: 'mc_large', cls: 'quick-btn--coca' })
    ]),
    modalPresets: Object.freeze([
      MODAL_PRESET.halfGlassWater,
      MODAL_PRESET.cappuccino,
      MODAL_PRESET.glassWater,
      MODAL_PRESET.bottleWater,
      MODAL_PRESET.carafeWater
    ])
  }),
  Object.freeze({
    id: 'tea',
    label: 'Tè e Tisane',
    detail: 'Tè o infuso',
    factor: 0.95,
    icon: 'emoji_food_beverage',
    tone: 'secondary',
    includeDrinkInQuickLabel: true,
    palette: Object.freeze({
      liquidTop: '#fcd34d',
      liquidBot: '#d97706',
      accent: '#92400e',
      glassTint: '#fef3c7'
    }),
    quickPresets: Object.freeze([
      Object.freeze({ ml: 200, name: 'Tazza', nameKey: 'preset.mug', kind: 'mug', cls: 'quick-btn--tea' }),
      Object.freeze({ ml: 250, name: 'Bicchiere', nameKey: 'preset.glass', kind: 'glass', cls: 'quick-btn--tea-featured' }),
      Object.freeze({ ml: 500, name: 'Bottiglietta', nameKey: 'preset.bottle_small', kind: 'bottle_small', cls: 'quick-btn--tea' })
    ]),
    modalPresets: Object.freeze([
      MODAL_PRESET.halfGlassTea,
      MODAL_PRESET.cappuccino,
      MODAL_PRESET.borracciaTea,
      MODAL_PRESET.bottleWater,
      MODAL_PRESET.carafeWater
    ])
  }),
  Object.freeze({
    id: 'coffee',
    label: 'Caffè / Cappuccino',
    detail: 'Espresso o cappuccino',
    factor: 0.8,
    icon: 'local_cafe',
    tone: 'neutral',
    includeDrinkInQuickLabel: false,
    palette: Object.freeze({
      liquidTop: '#a47148',
      liquidBot: '#4a2c1d',
      accent: '#3e2314',
      glassTint: '#f5ebe0'
    }),
    quickPresets: Object.freeze([
      Object.freeze({ ml: 40, name: 'Espresso', nameKey: 'preset.espresso', kind: 'mug', cls: 'quick-btn--coffee' }),
      Object.freeze({ ml: 150, name: 'Cappuccino', nameKey: 'preset.cappuccino', kind: 'cappuccino', cls: 'quick-btn--coffee-featured' }),
      Object.freeze({ ml: 220, name: 'Caffè lungo', nameKey: 'preset.long_coffee', kind: 'mug', cls: 'quick-btn--coffee' })
    ]),
    modalPresets: Object.freeze([
      MODAL_PRESET.halfGlassWater,
      MODAL_PRESET.glassWater,
      MODAL_PRESET.bottleWater
    ])
  })
]);

const DRINK_BY_ID = new Map(DRINK_TYPES.map((d) => [d.id, d]));

export function normalizeDrinkId(drinkId, fallback = 'water') {
  const mapped = typeof drinkId === 'string' ? (DRINK_ALIASES[drinkId] || drinkId) : '';
  return DRINK_BY_ID.has(mapped) ? mapped : fallback;
}

export function getDrinkMeta(drinkId) {
  return DRINK_BY_ID.get(normalizeDrinkId(drinkId)) || DRINK_TYPES[0];
}

export function getDrinkPalette(drinkId) {
  return getDrinkMeta(drinkId).palette;
}

export function getQuickPresets(drinkId) {
  return getDrinkMeta(drinkId).quickPresets;
}

export function getModalBuiltinPresets(drinkId) {
  return getDrinkMeta(drinkId).modalPresets;
}

export function formatQuickSipLabel(drinkId, presetName) {
  const meta = getDrinkMeta(drinkId);
  return meta.includeDrinkInQuickLabel ? `${meta.label} (${presetName})` : presetName;
}

export function getDrinkLabel(drinkId) {
  const meta = getDrinkMeta(drinkId);
  return t(`drink.${meta.id}.label`);
}

export function getDrinkDetail(drinkId) {
  const meta = getDrinkMeta(drinkId);
  return t(`drink.${meta.id}.detail`);
}

export function getPresetLabel(preset) {
  if (!preset) return '';
  if (preset.nameKey) return t(preset.nameKey);
  if (preset.labelKey) return t(preset.labelKey);
  return preset.name || preset.label || '';
}

export function formatLocalizedQuickSipLabel(drinkId, presetName) {
  const meta = getDrinkMeta(drinkId);
  return meta.includeDrinkInQuickLabel ? `${getDrinkLabel(meta.id)} (${presetName})` : presetName;
}

export function inferContainerKind(ml, drinkId = 'water') {
  const id = normalizeDrinkId(drinkId);
  if (id === 'coffee') return 'cappuccino';
  const vol = Number(ml) || 0;
  if (vol <= 160) return 'half_glass';
  if (vol <= 260) return 'glass';
  if (vol <= 550) return 'bottle_small';
  return 'bottle_large';
}
