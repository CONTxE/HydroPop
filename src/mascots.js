/**
 * Sistema di illustrazione SVG per le 6 mascotte HydroPop:
 * - Spessori di linea unificati (2.75px contorno principale, 2.5px dettagli strutturali)
 * - Clip-path esatti per ogni contenitore senza sbavature del liquido
 * - Faccina kawaii sempre ad alto contrasto grazie al profilo luminoso protettivo
 * - ID univoci per <defs> per evitare collisioni tra hero, modali e miniature
 */

import { computeGoalGradientPct } from './utils/format.js';

let svgInstanceSeq = 0;

const LEVEL_TO_MASCOT_KEY = {
  0: 'drop',
  1: 'dispenser',
  2: 'fishbowl',
  3: 'pool',
  4: 'aqueduct',
  5: 'earth'
};

export function getMascotKey(mascotOrLevel) {
  if (typeof mascotOrLevel === 'number') {
    return LEVEL_TO_MASCOT_KEY[mascotOrLevel] || 'drop';
  }
  return LEVEL_TO_MASCOT_KEY[Number(mascotOrLevel)] || mascotOrLevel || 'drop';
}

export function getFaceBand(percent) {
  if (percent >= 100) return 'celebrate';
  if (percent >= 75) return 'happy';
  if (percent >= 50) return 'neutral';
  if (percent >= 25) return 'thirsty';
  return 'super-thirsty';
}

export function getFaceMarkup(percent, yOffset = 0, scale = 1) {
  const band = getFaceBand(percent);
  const cy = 142 + yOffset;
  let inner = '';

  if (band === 'celebrate') {
    inner = `
      <g class="face-celebrate">
        <!-- Occhi felici ^ ^ -->
        <path d="M -39 -7 A 11.5 11.5 0 0 1 -16 -7" fill="none" stroke="#242B3D" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M 16 -7 A 11.5 11.5 0 0 1 39 -7" fill="none" stroke="#242B3D" stroke-width="5.2" stroke-linecap="round"/>
        <!-- Guancette rosa -->
        <ellipse cx="-39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.92"/>
        <ellipse cx="39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.92"/>
        <!-- Bocca aperta sorridente con linguetta -->
        <path d="M -17 7 L 17 7 C 17 30, -17 30, -17 7 Z" fill="#B8474B" stroke="#242B3D" stroke-width="4.4" stroke-linejoin="round"/>
        <path d="M -10 18 Q 0 13 10 18 C 8 25, -8 25, -10 18 Z" fill="#FF949D"/>
        <!-- Scintille azzurre -->
        <path d="M 52 -34 L 54.5 -25.5 L 63 -23 L 54.5 -20.5 L 52 -12 L 49.5 -20.5 L 41 -23 L 49.5 -25.5 Z" fill="#6CCBF4"/>
        <path d="M 56 -13 L 57.5 -8.5 L 62 -7 L 57.5 -5.5 L 56 -1 L 54.5 -5.5 L 50 -7 L 54.5 -8.5 Z" fill="#6CCBF4" opacity="0.9"/>
        <path d="M -52 13 L -50.5 18.5 L -45 20 L -50.5 21.5 L -52 27 L -53.5 21.5 L -59 20 L -53.5 18.5 Z" fill="#6CCBF4" opacity="0.85"/>
      </g>
    `;
  } else if (band === 'happy') {
    inner = `
      <g class="face-happy">
        <!-- Occhi tondi con riflesso -->
        <circle cx="-27" cy="-8" r="10.5" fill="#242B3D"/>
        <circle cx="-23.5" cy="-11.5" r="3.3" fill="#FFFFFF"/>
        <circle cx="27" cy="-8" r="10.5" fill="#242B3D"/>
        <circle cx="30.5" cy="-11.5" r="3.3" fill="#FFFFFF"/>
        <!-- Guancette rosa -->
        <ellipse cx="-39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.9"/>
        <ellipse cx="39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.9"/>
        <!-- Sorriso a U dolce -->
        <path d="M -11 9 C -11 26, 11 26, 11 9" fill="none" stroke="#242B3D" stroke-width="4.8" stroke-linecap="round"/>
      </g>
    `;
  } else if (band === 'neutral') {
    inner = `
      <g class="face-neutral">
        <!-- Occhi tondi pieni -->
        <circle cx="-27" cy="-9" r="10" fill="#242B3D"/>
        <circle cx="27" cy="-9" r="10" fill="#242B3D"/>
        <!-- Guancette rosa -->
        <ellipse cx="-39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.86"/>
        <ellipse cx="39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.86"/>
        <!-- Bocca orizzontale neutra -->
        <line x1="-16" y1="16" x2="16" y2="16" stroke="#242B3D" stroke-width="4.8" stroke-linecap="round"/>
      </g>
    `;
  } else if (band === 'thirsty') {
    inner = `
      <g class="face-thirsty">
        <!-- Sopracciglia preoccupate -->
        <path d="M -38 -25 Q -27 -26 -19 -33" fill="none" stroke="#242B3D" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M 38 -25 Q 27 -26 19 -33" fill="none" stroke="#242B3D" stroke-width="4.5" stroke-linecap="round"/>
        <!-- Occhi tondi con riflesso -->
        <circle cx="-27" cy="-8" r="10.5" fill="#242B3D"/>
        <circle cx="-23.5" cy="-11.5" r="3.3" fill="#FFFFFF"/>
        <circle cx="27" cy="-8" r="10.5" fill="#242B3D"/>
        <circle cx="30.5" cy="-11.5" r="3.3" fill="#FFFFFF"/>
        <!-- Guancette rosa -->
        <ellipse cx="-39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.88"/>
        <ellipse cx="39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.88"/>
        <!-- Boccuccia curva triste -->
        <path d="M -12 21 Q 0 11 12 21" fill="none" stroke="#242B3D" stroke-width="4.8" stroke-linecap="round"/>
      </g>
    `;
  } else {
    inner = `
      <g class="face-super-thirsty">
        <!-- Sopracciglia stanche -->
        <path d="M -40 -26 Q -28 -27 -20 -36" fill="none" stroke="#242B3D" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M 40 -26 Q 28 -27 20 -36" fill="none" stroke="#242B3D" stroke-width="4.5" stroke-linecap="round"/>
        <!-- Occhi > < ben definiti -->
        <path d="M -38 -15 L -20 -8 L -38 -1" fill="none" stroke="#242B3D" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 38 -15 L 20 -8 L 38 -1" fill="none" stroke="#242B3D" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Guancette rosa -->
        <ellipse cx="-39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.9"/>
        <ellipse cx="39" cy="9" rx="12" ry="6" fill="#F88E8E" opacity="0.9"/>
        <!-- Bocca ad arco con linguetta rosa -->
        <path d="M -10 18 L -10 29 A 10 10 0 0 0 10 29 L 10 18 Q 0 15 -10 18 Z" fill="#F47A88" stroke="#242B3D" stroke-width="4.2" stroke-linejoin="round"/>
        <line x1="0" y1="18" x2="0" y2="27" stroke="#242B3D" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M -18 22 Q 0 10 18 22" fill="none" stroke="#242B3D" stroke-width="4.6" stroke-linecap="round"/>
        <!-- Goccia di sudore azzurra in alto a destra -->
        <path d="M 52 -42 C 52 -42 61 -29 61 -23 A 9 9 0 1 1 43 -23 C 43 -29 52 -42 52 -42 Z" fill="#7EC8E3"/>
        <ellipse cx="55.5" cy="-23" rx="2.1" ry="4.4" fill="#FFFFFF" opacity="0.82"/>
      </g>
    `;
  }

  return `<g class="mascot-face mascot-face--${band}" transform="translate(110, ${cy}) scale(${scale})">${inner}</g>`;
}

function getContainerConfig(mascotId) {
  switch (mascotId) {
    case 'dispenser': // Livello 1: Boccione da ufficio
      return {
        faceY: 16,
        topY: 44,
        bottomY: 238,
        shape: `
          <path d="M94 28 H126 V46 C156 52 170 72 170 96 V218 C170 232 158 240 140 240 H80 C62 240 50 232 50 218 V96 C50 72 64 52 94 46 Z"/>
        `,
        highlight: `
          <path d="M64 98 V210" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity="0.58" fill="none"/>
        `,
        backDecor: `
          <rect x="88" y="18" width="44" height="12" rx="6" fill="#d9edf2" stroke="#5b7f8a" stroke-width="2.5"/>
        `,
        frontDecor: `
          <line x1="53" y1="116" x2="167" y2="116" stroke="#5b7f8a" stroke-width="2.5" stroke-opacity="0.45"/>
          <line x1="53" y1="184" x2="167" y2="184" stroke="#5b7f8a" stroke-width="2.5" stroke-opacity="0.45"/>
          <path d="M68 78 Q110 68 152 78" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" fill="none" opacity="0.72"/>
        `,
        colors: { top: '#74f7e4', mid: '#2ad1bc', bottom: '#0e8f81' }
      };

    case 'fishbowl': // Livello 2: Boccia del pesce rosso
      return {
        faceY: 4,
        topY: 56,
        bottomY: 232,
        shape: `
          <path d="M60 54 Q110 44 160 54 C192 86 200 144 180 188 C165 220 142 234 110 234 C78 234 55 220 40 188 C20 144 28 86 60 54 Z"/>
        `,
        highlight: `
          <path d="M50 100 Q40 140 54 180" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity="0.58" fill="none"/>
        `,
        backDecor: '',
        insideDecor: `
          <g class="fish-swim" transform="translate(116, 186)">
            <ellipse cx="0" cy="0" rx="15" ry="9.5" fill="#fb8a44" stroke="#9c4213" stroke-width="1.8"/>
            <path d="M13 0 L24 -7.5 L21 0 L24 7.5 Z" fill="#f97316" stroke="#9c4213" stroke-width="1.6" stroke-linejoin="round"/>
            <path d="M-4 -8.5 Q2 -15 7 -7.5" fill="#fdba74" stroke="#9c4213" stroke-width="1.4"/>
            <circle cx="-7" cy="-1.5" r="2.2" fill="#08242c"/>
            <circle cx="-7.6" cy="-2.2" r="0.8" fill="#ffffff"/>
          </g>
        `,
        frontDecor: `
          <ellipse cx="110" cy="54" rx="50" ry="9" fill="#e9f6f8" fill-opacity="0.55" stroke="#5b7f8a" stroke-width="2.5"/>
        `,
        colors: { top: '#74f7e4', mid: '#32d9c5', bottom: '#0e8f81' }
      };

    case 'pool': // Livello 3: Piscina gonfiabile
      return {
        faceY: 36,
        topY: 96,
        bottomY: 224,
        // Exact smooth inner cavity matching the 3 stacked inflatable rings
        shape: `
          <rect x="28" y="92" width="164" height="134" rx="34"/>
        `,
        highlight: `
          <path d="M40 116 V198" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity="0.55" fill="none"/>
        `,
        backDecor: `
          <ellipse cx="110" cy="96" rx="82" ry="18" fill="#dff3f6" stroke="#5b7f8a" stroke-width="2.5"/>
        `,
        insideDecor: `
          <g class="duck-float" transform="translate(148, 108)">
            <ellipse cx="0" cy="4" rx="12.5" ry="7.5" fill="#facc15" stroke="#a16207" stroke-width="1.8"/>
            <circle cx="-6" cy="-4.5" r="6.8" fill="#fde047" stroke="#a16207" stroke-width="1.8"/>
            <path d="M-12.5 -4.5 L-18.5 -2.5 L-12.5 -0.5 Z" fill="#f97316" stroke="#9c4213" stroke-width="1.3" stroke-linejoin="round"/>
            <circle cx="-7.8" cy="-5.8" r="1.4" fill="#08242c"/>
          </g>
        `,
        frontDecor: `
          <rect x="24" y="102" width="172" height="40" rx="20" fill="none" stroke="#5b7f8a" stroke-opacity="0.45" stroke-width="2.5"/>
          <rect x="24" y="144" width="172" height="40" rx="20" fill="none" stroke="#5b7f8a" stroke-opacity="0.45" stroke-width="2.5"/>
          <rect x="24" y="186" width="172" height="40" rx="20" fill="none" stroke="#5b7f8a" stroke-opacity="0.45" stroke-width="2.5"/>
        `,
        colors: { top: '#74f7e4', mid: '#2ad1bc', bottom: '#0e8f81' }
      };

    case 'aqueduct': // Livello 4: Acquedotto
      return {
        faceY: -10,
        topY: 42,
        bottomY: 184,
        shape: `
          <path d="M46 92 C46 56 72 38 110 38 C148 38 174 56 174 92 V170 C174 180 166 186 154 186 H66 C54 186 46 180 46 170 Z"/>
        `,
        highlight: `
          <path d="M60 88 V164" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity="0.56" fill="none"/>
        `,
        backDecor: `
          <g fill="#dce9ef" stroke="#5b7f8a" stroke-width="2.5" stroke-linejoin="round">
            <path d="M52 188 H168 V242 H148 V216 C148 205 138 198 128 198 C118 198 108 205 108 216 V242 H112 V216 C112 205 102 198 92 198 C82 198 72 205 72 216 V242 H52 Z"/>
          </g>
          <rect x="40" y="182" width="140" height="11" rx="5.5" fill="#e6f1f5" stroke="#5b7f8a" stroke-width="2.5"/>
        `,
        frontDecor: `
          <line x1="50" y1="90" x2="170" y2="90" stroke="#5b7f8a" stroke-width="2.5" stroke-opacity="0.32"/>
        `,
        colors: { top: '#74f7e4', mid: '#2ad1bc', bottom: '#0e8f81' }
      };

    case 'earth': // Livello 5: Pianeta Terra
      return {
        faceY: 4,
        topY: 42,
        bottomY: 226,
        shape: `
          <circle cx="110" cy="134" r="92"/>
        `,
        highlight: `
          <path d="M52 84 Q36 124 48 168" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity="0.56" fill="none"/>
        `,
        backDecor: '',
        insideDecor: `
          <g fill="#10b981" fill-opacity="0.3" stroke="#0d9488" stroke-opacity="0.22" stroke-width="1.5">
            <path d="M44 90 Q66 72 86 86 Q94 102 74 114 Q50 112 44 90 Z"/>
            <path d="M128 66 Q160 60 176 86 Q182 108 156 112 Q132 102 128 66 Z"/>
            <path d="M138 150 Q166 146 176 170 Q164 194 142 184 Q130 168 138 150 Z"/>
            <path d="M52 154 Q70 150 76 174 Q68 194 50 178 Z"/>
          </g>
        `,
        frontDecor: '',
        colors: { top: '#74f7e4', mid: '#2ad1bc', bottom: '#0e8f81' }
      };

    case 'drop': // Livello 0: Goccia
    default:
      return {
        faceY: 18,
        topY: 26,
        bottomY: 240,
        shape: `
          <path d="M110 20 C110 20 184 108 184 162 C184 206 151 242 110 242 C69 242 36 206 36 162 C36 108 110 20 110 20 Z"/>
        `,
        highlight: `
          <path d="M64 118 Q50 154 62 192" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" opacity="0.6" fill="none"/>
        `,
        backDecor: '',
        frontDecor: '',
        colors: { top: '#74f7e4', mid: '#2ad1bc', bottom: '#0e8f81' }
      };
  }
}

export function computeFillY(mascotOrLevel, percent) {
  const mascotId = getMascotKey(mascotOrLevel);
  const cfg = getContainerConfig(mascotId);
  const numericPct = Number.isFinite(percent) ? percent : 0;

  if (numericPct >= 100) {
    return cfg.topY - 22;
  }

  // Goal-Gradient 6% head start so empty containers still look primed
  const clamped = Math.min(99, computeGoalGradientPct(numericPct));
  const minVisualY = cfg.bottomY - 8;
  const maxVisualY = cfg.topY - 6;
  const span = minVisualY - maxVisualY;
  return Math.round(minVisualY - (clamped / 100) * span);
}

export function getFaceYOffset(mascotOrLevel) {
  return getContainerConfig(getMascotKey(mascotOrLevel)).faceY;
}

export function getFaceScale(mascotOrLevel) {
  const mascotId = getMascotKey(mascotOrLevel);
  if (mascotId === 'dispenser' || mascotId === 'aqueduct') return 0.85;
  if (mascotId === 'earth') return 1.04;
  return 0.98;
}

export function renderMascotSVG(mascotOrLevel, percent, size = 'hero') {
  const mascotId = getMascotKey(mascotOrLevel);
  const cfg = getContainerConfig(mascotId);
  const fillY = computeFillY(mascotId, percent);
  const isHero = size === 'hero';
  const uid = `${mascotId}-${size}-${++svgInstanceSeq}`;

  // Seamless 220px-period wave path from -440 to +660 so +-220px translate3d loops cleanly
  const waveBackPath =
    'M-440 12 Q-385 -4 -330 12 T-220 12 T-110 12 T0 12 T110 12 T220 12 T330 12 T440 12 T550 12 T660 12 L660 320 L-440 320 Z';
  const waveFrontPath =
    'M-440 16 Q-385 32 -330 16 T-220 16 T-110 16 T0 16 T110 16 T220 16 T330 16 T440 16 T550 16 T660 16 L660 320 L-440 320 Z';

  const overGoalSparkles =
    size !== 'thumb'
      ? `
        <g ${isHero ? 'id="mascot-sparkles"' : ''} class="mascot-sparkles ${percent >= 100 ? 'is-visible' : ''}" fill="#2ad1bc">
          <path d="M36 52 L39 43 L42 52 L51 55 L42 58 L39 67 L36 58 L27 55 Z"/>
          <path d="M180 42 L182.5 35 L185 42 L192 44.5 L185 47 L182.5 54 L180 47 L173 44.5 Z" fill="#fb8a67"/>
        </g>
      `
      : '';

  return `
    <svg class="mascot-svg mascot-svg--${size}" viewBox="0 0 220 260" aria-hidden="true" data-mascot-key="${mascotId}">
      <defs>
        <clipPath id="clip-${uid}">
          ${cfg.shape}
        </clipPath>
        <linearGradient id="glass-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#e3f1f5" stop-opacity="0.62"/>
        </linearGradient>
        <linearGradient id="liq-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${cfg.colors.top}"/>
          <stop offset="48%" stop-color="${cfg.colors.mid}"/>
          <stop offset="100%" stop-color="${cfg.colors.bottom}"/>
        </linearGradient>
      </defs>

      ${overGoalSparkles}
      ${cfg.backDecor || ''}

      <!-- Glass outer shell -->
      <g fill="url(#glass-${uid})" stroke="#ffffff" stroke-opacity="0.92" stroke-width="2.5" stroke-linejoin="round">
        ${cfg.shape}
      </g>

      <!-- Clipped liquid level + seamless animated waves + tilt/slosh -->
      <g clip-path="url(#clip-${uid})">
        <g ${isHero ? 'id="liquid-tilt-group"' : ''} class="liquid-tilt">
          <g ${isHero ? 'id="liquid-level-group"' : ''} class="liquid-level" style="transform: translateY(${fillY}px)">
            <g ${isHero ? 'id="liquid-slosh-group"' : ''} class="liquid-slosh">
              <path class="wave-back" d="${waveBackPath}" fill="${cfg.colors.top}" opacity="0.54"/>
              <path class="wave-front" d="${waveFrontPath}" fill="url(#liq-${uid})"/>
            </g>
            <circle class="bubble bubble-1" cx="76" cy="52" r="5" fill="#ffffff" opacity="0.55"/>
            <circle class="bubble bubble-2" cx="142" cy="82" r="4.2" fill="#ffffff" opacity="0.48"/>
            <circle class="bubble bubble-3" cx="104" cy="112" r="5.8" fill="#ffffff" opacity="0.34"/>
            <circle class="bubble bubble-4" cx="128" cy="40" r="3.4" fill="#ffffff" opacity="0.58"/>
          </g>
        </g>
        ${cfg.insideDecor || ''}
        ${cfg.highlight || ''}
      </g>

      <!-- Unified vessel stroke (soft aquamarine/petrol) -->
      <g fill="none" stroke="#1c8c80" stroke-opacity="0.48" stroke-width="3.25" stroke-linejoin="round" stroke-linecap="round">
        ${cfg.shape}
      </g>

      ${cfg.frontDecor || ''}
      <g ${isHero ? 'id="mascot-face-host"' : ''}>
        ${getFaceMarkup(percent, cfg.faceY, getFaceScale(mascotId))}
      </g>
    </svg>
  `;
}
