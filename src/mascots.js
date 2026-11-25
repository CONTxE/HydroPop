function getFaceMarkup(percent, yOffset = 0) {
  const y1 = 128 + yOffset;
  const y2 = 142 + yOffset;
  const yc = 138 + yOffset;

  if (percent >= 100) {
    return `
      <g class="mascot-face" stroke="#0b1c30" stroke-linecap="round" fill="none">
        <path d="M76 ${y1} Q84 ${y1 - 10} 92 ${y1}" stroke-width="4.5"/>
        <path d="M128 ${y1} Q136 ${y1 - 10} 144 ${y1}" stroke-width="4.5"/>
        <path d="M98 ${y2} Q110 ${y2 + 13} 122 ${y2}" stroke-width="4.5"/>
        <circle cx="70" cy="${yc}" r="7" fill="#fd9e78" opacity="0.6" stroke="none"/>
        <circle cx="150" cy="${yc}" r="7" fill="#fd9e78" opacity="0.6" stroke="none"/>
      </g>
    `;
  }
  if (percent >= 35) {
    return `
      <g class="mascot-face">
        <circle cx="84" cy="${y1}" r="6" fill="#0b1c30"/>
        <circle cx="136" cy="${y1}" r="6" fill="#0b1c30"/>
        <circle cx="82" cy="${y1 - 2}" r="2" fill="#ffffff" opacity="0.85"/>
        <circle cx="134" cy="${y1 - 2}" r="2" fill="#ffffff" opacity="0.85"/>
        <path d="M100 ${y2 - 2} Q110 ${y2 + 8} 120 ${y2 - 2}" stroke="#0b1c30" stroke-width="4.5" stroke-linecap="round" fill="none"/>
        <circle cx="70" cy="${yc - 2}" r="5.5" fill="#fd9e78" opacity="0.45"/>
        <circle cx="150" cy="${yc - 2}" r="5.5" fill="#fd9e78" opacity="0.45"/>
      </g>
    `;
  }
  return `
    <g class="mascot-face" stroke="#0b1c30" stroke-linecap="round" fill="none">
      <line x1="77" y1="${y1 + 2}" x2="91" y2="${y1 + 2}" stroke-width="4.5"/>
      <line x1="129" y1="${y1 + 2}" x2="143" y2="${y1 + 2}" stroke-width="4.5"/>
      <circle cx="110" cy="${y2 + 2}" r="4.5" fill="#0b1c30" opacity="0.7" stroke="none"/>
    </g>
  `;
}

function getContainerConfig(mascotId) {
  switch (mascotId) {
    case 'dispenser': // Livello 1: Il Boccione
      return {
        faceY: 16,
        topY: 70,
        bottomY: 236,
        shape: `
          <path d="M95 26 H125 V44 C156 50 170 72 170 96 V218 C170 232 158 240 140 240 H80 C62 240 50 232 50 218 V96 C50 72 64 50 95 44 Z"/>
        `,
        backDecor: `
          <rect x="89" y="20" width="42" height="10" rx="5" fill="#d3e4fe" stroke="#9db2ce" stroke-width="2"/>
        `,
        frontDecor: `
          <path d="M52 114 H168 M52 182 H168" stroke="#9db2ce" stroke-width="3" stroke-opacity="0.6"/>
          <path d="M62 84 Q110 74 158 84" stroke="#ffffff" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.75"/>
        `,
        colors: { top: '#62fae3', mid: '#2dd4bf', bottom: '#006b5f' }
      };

    case 'fishbowl': // Livello 2: Boccia del Pesce Rosso
      return {
        faceY: 4,
        topY: 64,
        bottomY: 232,
        shape: `
          <path d="M56 54 Q82 46 110 54 Q138 62 164 54 C194 86 202 146 182 188 C166 220 142 234 110 234 C78 234 54 220 38 188 C18 146 26 86 56 54 Z"/>
        `,
        backDecor: '',
        insideDecor: `
          <g class="fish-swim" transform="translate(116, 182)">
            <ellipse cx="0" cy="0" rx="16" ry="10" fill="#fb923c"/>
            <path d="M14 0 L25 -8 L23 0 L25 8 Z" fill="#f97316"/>
            <path d="M-4 -9 Q2 -16 7 -8" fill="#fdba74"/>
            <circle cx="-8" cy="-2" r="2.2" fill="#0b1c30"/>
            <circle cx="-8.5" cy="-2.5" r="0.8" fill="#ffffff"/>
          </g>
        `,
        frontDecor: `
          <path d="M56 54 Q82 46 110 54 Q138 62 164 54" stroke="#9db2ce" stroke-width="4" stroke-linecap="round" fill="none"/>
        `,
        colors: { top: '#62fae3', mid: '#3cddc7', bottom: '#006b5f' }
      };

    case 'pool': // Livello 3: Piscina Gonfiabile
      return {
        faceY: 38,
        topY: 96,
        bottomY: 224,
        shape: `
          <rect x="24" y="84" width="172" height="144" rx="44"/>
        `,
        backDecor: `
          <ellipse cx="110" cy="96" rx="84" ry="22" fill="#e5eeff" stroke="#9db2ce" stroke-width="2.5"/>
        `,
        insideDecor: `
          <g class="duck-float" transform="translate(148, 96)">
            <ellipse cx="0" cy="4" rx="13" ry="8" fill="#facc15"/>
            <circle cx="-6" cy="-5" r="7" fill="#fde047"/>
            <path d="M-13 -5 L-19 -3 L-13 -1 Z" fill="#f97316"/>
            <circle cx="-8" cy="-6" r="1.4" fill="#0b1c30"/>
          </g>
        `,
        frontDecor: `
          <rect x="22" y="102" width="176" height="40" rx="20" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.85"/>
          <rect x="22" y="144" width="176" height="40" rx="20" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.85"/>
          <rect x="22" y="186" width="176" height="40" rx="20" fill="none" stroke="#9db2ce" stroke-width="2.5" opacity="0.6"/>
        `,
        colors: { top: '#62fae3', mid: '#2dd4bf', bottom: '#006b5f' }
      };

    case 'aqueduct': // Livello 4: L'Acquedotto
      return {
        faceY: -8,
        topY: 42,
        bottomY: 186,
        shape: `
          <path d="M52 96 C52 54 76 34 110 34 C144 34 168 54 168 96 V174 C168 184 158 190 146 190 H74 C62 190 52 184 52 174 Z"/>
        `,
        backDecor: `
          <g stroke="#8da2be" stroke-width="7" stroke-linecap="round">
            <line x1="66" y1="192" x2="54" y2="242"/>
            <line x1="94" y1="194" x2="90" y2="244"/>
            <line x1="126" y1="194" x2="130" y2="244"/>
            <line x1="154" y1="192" x2="166" y2="242"/>
          </g>
          <rect x="44" y="184" width="132" height="12" rx="6" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
        `,
        frontDecor: '',
        colors: { top: '#62fae3', mid: '#2dd4bf', bottom: '#006b5f' }
      };

    case 'earth': // Livello 5: Il Pianeta Terra
      return {
        faceY: 2,
        topY: 42,
        bottomY: 228,
        shape: `
          <circle cx="110" cy="134" r="92"/>
        `,
        backDecor: '',
        insideDecor: `
          <g fill="#5eead4" fill-opacity="0.45">
            <path d="M46 92 Q66 72 86 86 Q94 102 74 114 Q52 112 46 92 Z"/>
            <path d="M128 66 Q160 60 176 86 Q182 108 156 112 Q132 102 128 66 Z"/>
            <path d="M138 148 Q166 144 176 168 Q164 192 142 182 Q130 166 138 148 Z"/>
            <path d="M54 152 Q72 148 76 172 Q68 192 52 176 Z"/>
          </g>
        `,
        frontDecor: `
          <circle cx="110" cy="134" r="92" fill="none" stroke="#6b7a76" stroke-opacity="0.35" stroke-width="2.5"/>
        `,
        colors: { top: '#62fae3', mid: '#2dd4bf', bottom: '#006b5f' }
      };

    case 'drop': // Livello 0: La Goccia
    default:
      return {
        faceY: 16,
        topY: 42,
        bottomY: 242,
        shape: `
          <path d="M110 20 C110 20 184 108 184 162 C184 206 151 242 110 242 C69 242 36 206 36 162 C36 108 110 20 110 20 Z"/>
        `,
        backDecor: '',
        frontDecor: '',
        colors: { top: '#62fae3', mid: '#2dd4bf', bottom: '#006b5f' }
      };
  }
}

/**
 * Mappatura livelli -> forme segnaposto SVG animate.
 * Per sostituire un livello (1..5) con un'immagine personalizzata,
 * puoi aggiornare il case corrispondente in getContainerConfig() o restituire un <img> con clip-path.
 */
const LEVEL_TO_MASCOT_KEY = {
  0: 'drop',
  1: 'dispenser',
  2: 'fishbowl',
  3: 'pool',
  4: 'aqueduct',
  5: 'earth'
};

export function renderMascotSVG(mascotOrLevel, percent, size = 'hero') {
  const mascotId =
    typeof mascotOrLevel === 'number'
      ? LEVEL_TO_MASCOT_KEY[mascotOrLevel] || 'drop'
      : LEVEL_TO_MASCOT_KEY[Number(mascotOrLevel)] || mascotOrLevel || 'drop';
  const clamped = Math.max(0, Math.min(100, percent));
  const cfg = getContainerConfig(mascotId);
  const span = cfg.bottomY - cfg.topY;
  const fillY = Math.round(cfg.bottomY - (clamped / 100) * span);
  const uid = `${mascotId}-${size}`;
  const isHero = size === 'hero';

  // Seamless 220px-period wave path from -440 to +660 so ±220px translate3d loops with zero jump
  const waveBackPath =
    'M-440 12 Q-385 -4 -330 12 T-220 12 T-110 12 T0 12 T110 12 T220 12 T330 12 T440 12 T550 12 T660 12 L660 320 L-440 320 Z';
  const waveFrontPath =
    'M-440 16 Q-385 32 -330 16 T-220 16 T-110 16 T0 16 T110 16 T220 16 T330 16 T440 16 T550 16 T660 16 L660 320 L-440 320 Z';

  return `
    <svg class="mascot-svg mascot-svg--${size}" viewBox="0 0 220 260" aria-hidden="true">
      <defs>
        <clipPath id="clip-${uid}">
          ${cfg.shape}
        </clipPath>
        <linearGradient id="glass-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92"/>
          <stop offset="100%" stop-color="#e5eeff" stop-opacity="0.52"/>
        </linearGradient>
        <linearGradient id="liq-${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${cfg.colors.top}"/>
          <stop offset="45%" stop-color="${cfg.colors.mid}"/>
          <stop offset="100%" stop-color="${cfg.colors.bottom}"/>
        </linearGradient>
      </defs>

      ${cfg.backDecor || ''}

      <!-- Glass outer shell -->
      <g fill="url(#glass-${uid})" stroke="#ffffff" stroke-opacity="0.95" stroke-width="3">
        ${cfg.shape}
      </g>

      <!-- Clipped liquid level + seamless animated waves + tilt/slosh -->
      <g clip-path="url(#clip-${uid})">
        <g ${isHero ? 'id="liquid-tilt-group"' : ''} class="liquid-tilt">
          <g class="liquid-level" style="transform: translateY(${fillY}px)">
            <g ${isHero ? 'id="liquid-slosh-group"' : ''} class="liquid-slosh">
              <path class="wave-back" d="${waveBackPath}" fill="${cfg.colors.top}" opacity="0.52"/>
              <path class="wave-front" d="${waveFrontPath}" fill="url(#liq-${uid})"/>
            </g>
            <circle class="bubble bubble-1" cx="76" cy="52" r="5.5" fill="#ffffff" opacity="0.55"/>
            <circle class="bubble bubble-2" cx="142" cy="82" r="4.5" fill="#ffffff" opacity="0.5"/>
            <circle class="bubble bubble-3" cx="104" cy="112" r="6.5" fill="#ffffff" opacity="0.35"/>
            <circle class="bubble bubble-4" cx="128" cy="40" r="3.5" fill="#ffffff" opacity="0.6"/>
          </g>
        </g>
        ${cfg.insideDecor || ''}
        <path d="M62 82 Q52 126 58 172" stroke="#ffffff" stroke-width="7" stroke-linecap="round" opacity="0.52" fill="none"/>
      </g>

      <g fill="none" stroke="#006b5f" stroke-opacity="0.12" stroke-width="2">
        ${cfg.shape}
      </g>

      ${cfg.frontDecor || ''}
      ${getFaceMarkup(percent, cfg.faceY)}
    </svg>
  `;
}
