/**
 * Sistema di illustrazione SVG per le 6 mascotte HydroPop:
 * - Spessori di linea unificati (2.75px contorno principale, 2.5px dettagli strutturali)
 * - Clip-path esatti per ogni contenitore senza sbavature del liquido
 * - Faccina kawaii sempre ad alto contrasto grazie al profilo luminoso protettivo
 * - ID univoci per <defs> per evitare collisioni tra hero, modali e miniature
 */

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
  if (percent > 0) return 'thirsty';
  return 'super-thirsty';
}

export function getFaceMarkup(percent, yOffset = 0) {
  const y1 = 128 + yOffset;
  const y2 = 143 + yOffset;
  const yc = 141 + yOffset;
  const band = getFaceBand(percent);
  const scaleOriginY = 135 + yOffset;
  const scaleTransform = `translate(110, ${scaleOriginY}) scale(1.26) translate(-110, ${-scaleOriginY})`;

  // Halo outline keeps every kawaii expression crisp over both empty glass and dark liquid
  const haloAttr = 'paint-order="stroke" stroke="rgba(248, 253, 253, 0.88)" stroke-width="5.5" stroke-linejoin="round"';
  const haloStroke = 'rgba(248, 253, 253, 0.88)';

  if (band === 'celebrate') {
    return `
      <g class="mascot-face mascot-face--celebrate" transform="${scaleTransform}">
        <path d="M56 ${y2 + 6} L58 ${y2 + 11} L63 ${y2 + 13} L58 ${y2 + 15} L56 ${y2 + 20} L54 ${y2 + 15} L49 ${y2 + 13} L54 ${y2 + 11} Z" fill="#7fd4f7"/>
        <path d="M161 ${y1 - 22} L163.5 ${y1 - 15} L170.5 ${y1 - 12.5} L163.5 ${y1 - 10} L161 ${y1 - 3} L158.5 ${y1 - 10} L151.5 ${y1 - 12.5} L158.5 ${y1 - 15} Z" fill="#7fd4f7"/>
        <path d="M172 ${y1 - 7} L173.5 ${y1 - 3} L177.5 ${y1 - 1.5} L173.5 ${y1} L172 ${y1 + 4} L170.5 ${y1} L166.5 ${y1 - 1.5} L170.5 ${y1 - 3} Z" fill="#7fd4f7"/>
        <ellipse cx="64" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.82"/>
        <ellipse cx="156" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.82"/>
        <path d="M71 ${y1} Q79 ${y1 - 10} 87 ${y1}" fill="none" stroke="${haloStroke}" stroke-width="8.5" stroke-linecap="round"/>
        <path d="M133 ${y1} Q141 ${y1 - 10} 149 ${y1}" fill="none" stroke="${haloStroke}" stroke-width="8.5" stroke-linecap="round"/>
        <path d="M71 ${y1} Q79 ${y1 - 10} 87 ${y1}" fill="none" stroke="#08242c" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M133 ${y1} Q141 ${y1 - 10} 149 ${y1}" fill="none" stroke="#08242c" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M96 ${y2 - 3} H124 Q123 ${y2 + 14} 110 ${y2 + 14} Q97 ${y2 + 14} 96 ${y2 - 3} Z" fill="#08242c" ${haloAttr}/>
        <path d="M102 ${y2 + 6} Q110 ${y2 + 2} 118 ${y2 + 6} Q115 ${y2 + 13} 110 ${y2 + 13} Q105 ${y2 + 13} 102 ${y2 + 6} Z" fill="#fb7185"/>
      </g>
    `;
  }

  if (band === 'happy') {
    return `
      <g class="mascot-face mascot-face--happy" transform="${scaleTransform}">
        <ellipse cx="64" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.68"/>
        <ellipse cx="156" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.68"/>
        <circle cx="79" cy="${y1}" r="6.5" fill="#08242c" ${haloAttr}/>
        <circle cx="141" cy="${y1}" r="6.5" fill="#08242c" ${haloAttr}/>
        <circle cx="76.6" cy="${y1 - 2.3}" r="2.2" fill="#ffffff"/>
        <circle cx="138.6" cy="${y1 - 2.3}" r="2.2" fill="#ffffff"/>
        <path d="M102 ${y2 - 1} Q110 ${y2 + 7} 118 ${y2 - 1}" fill="none" stroke="${haloStroke}" stroke-width="7.8" stroke-linecap="round"/>
        <path d="M102 ${y2 - 1} Q110 ${y2 + 7} 118 ${y2 - 1}" fill="none" stroke="#08242c" stroke-width="4" stroke-linecap="round"/>
      </g>
    `;
  }

  if (band === 'neutral') {
    return `
      <g class="mascot-face mascot-face--neutral" transform="${scaleTransform}">
        <ellipse cx="64" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.58"/>
        <ellipse cx="156" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.58"/>
        <circle cx="79" cy="${y1}" r="6.5" fill="#08242c" ${haloAttr}/>
        <circle cx="141" cy="${y1}" r="6.5" fill="#08242c" ${haloAttr}/>
        <path d="M99 ${y2 + 2} L121 ${y2 + 2}" fill="none" stroke="${haloStroke}" stroke-width="7.8" stroke-linecap="round"/>
        <path d="M99 ${y2 + 2} L121 ${y2 + 2}" fill="none" stroke="#08242c" stroke-width="4" stroke-linecap="round"/>
      </g>
    `;
  }

  if (band === 'thirsty') {
    return `
      <g class="mascot-face mascot-face--thirsty" transform="${scaleTransform}">
        <ellipse cx="64" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.65"/>
        <ellipse cx="156" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.65"/>
        <path d="M70 ${y1 - 13} Q78 ${y1 - 11} 85 ${y1 - 17}" fill="none" stroke="${haloStroke}" stroke-width="6.8" stroke-linecap="round"/>
        <path d="M135 ${y1 - 17} Q142 ${y1 - 11} 150 ${y1 - 13}" fill="none" stroke="${haloStroke}" stroke-width="6.8" stroke-linecap="round"/>
        <path d="M70 ${y1 - 13} Q78 ${y1 - 11} 85 ${y1 - 17}" fill="none" stroke="#08242c" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M135 ${y1 - 17} Q142 ${y1 - 11} 150 ${y1 - 13}" fill="none" stroke="#08242c" stroke-width="3.6" stroke-linecap="round"/>
        <circle cx="79" cy="${y1}" r="6.5" fill="#08242c" ${haloAttr}/>
        <circle cx="141" cy="${y1}" r="6.5" fill="#08242c" ${haloAttr}/>
        <circle cx="76.6" cy="${y1 - 2.3}" r="2.2" fill="#ffffff"/>
        <circle cx="138.6" cy="${y1 - 2.3}" r="2.2" fill="#ffffff"/>
        <path d="M101 ${y2 + 5} Q110 ${y2 - 2} 119 ${y2 + 5}" fill="none" stroke="${haloStroke}" stroke-width="7.8" stroke-linecap="round"/>
        <path d="M101 ${y2 + 5} Q110 ${y2 - 2} 119 ${y2 + 5}" fill="none" stroke="#08242c" stroke-width="4" stroke-linecap="round"/>
      </g>
    `;
  }

  return `
    <g class="mascot-face mascot-face--super-thirsty" transform="${scaleTransform}">
      <path d="M167 ${y1 - 35} C167 ${y1 - 35} 173 ${y1 - 25} 173 ${y1 - 21} A6 6 0 1 1 161 ${y1 - 21} C161 ${y1 - 25} 167 ${y1 - 35} 167 ${y1 - 35} Z" fill="#7fd4f7"/>
      <circle cx="165" cy="${y1 - 21}" r="1.5" fill="#ffffff" opacity="0.85"/>
      <ellipse cx="64" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.72"/>
      <ellipse cx="156" cy="${yc}" rx="8.5" ry="4.5" fill="#fb8a7a" opacity="0.72"/>
      <path d="M69 ${y1 - 14} Q78 ${y1 - 12} 86 ${y1 - 18}" fill="none" stroke="${haloStroke}" stroke-width="6.8" stroke-linecap="round"/>
      <path d="M134 ${y1 - 18} Q142 ${y1 - 12} 151 ${y1 - 14}" fill="none" stroke="${haloStroke}" stroke-width="6.8" stroke-linecap="round"/>
      <path d="M69 ${y1 - 14} Q78 ${y1 - 12} 86 ${y1 - 18}" fill="none" stroke="#08242c" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M134 ${y1 - 18} Q142 ${y1 - 12} 151 ${y1 - 14}" fill="none" stroke="#08242c" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M70 ${y1 - 2} H88 A9 8 0 0 1 70 ${y1 - 2} Z" fill="#ffffff" stroke="#08242c" stroke-width="3.2" stroke-linejoin="round" ${haloAttr}/>
      <path d="M132 ${y1 - 2} H150 A9 8 0 0 1 132 ${y1 - 2} Z" fill="#ffffff" stroke="#08242c" stroke-width="3.2" stroke-linejoin="round" ${haloAttr}/>
      <path d="M74 ${y1 - 2} H84 A5 5 0 0 1 74 ${y1 - 2} Z" fill="#08242c"/>
      <path d="M136 ${y1 - 2} H146 A5 5 0 0 1 136 ${y1 - 2} Z" fill="#08242c"/>
      <path d="M69 ${y1 - 2} H89" fill="none" stroke="#08242c" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M131 ${y1 - 2} H151" fill="none" stroke="#08242c" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M97 ${y2 + 6} Q110 ${y2 - 5} 123 ${y2 + 6} Q122 ${y2 + 10} 118 ${y2 + 8} Q110 ${y2 + 4} 102 ${y2 + 8} Q98 ${y2 + 10} 97 ${y2 + 6} Z" fill="#08242c" ${haloAttr}/>
      <path d="M104 ${y2 + 5} H116 V${y2 + 13} A6 6 0 0 1 104 ${y2 + 13} Z" fill="#fb7185" stroke="#08242c" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M110 ${y2 + 6} V${y2 + 13}" stroke="#08242c" stroke-width="2" stroke-linecap="round"/>
    </g>
  `;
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

  if (numericPct <= 0) {
    return cfg.bottomY + 20;
  }
  if (numericPct >= 100) {
    return cfg.topY - 22;
  }

  const clamped = Math.max(1, Math.min(99, numericPct));
  const minVisualY = cfg.bottomY - 8;
  const maxVisualY = cfg.topY - 6;
  const span = minVisualY - maxVisualY;
  return Math.round(minVisualY - (clamped / 100) * span);
}

export function getFaceYOffset(mascotOrLevel) {
  return getContainerConfig(getMascotKey(mascotOrLevel)).faceY;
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
    percent >= 100 && size !== 'thumb'
      ? `
        <g class="mascot-sparkles" fill="#2ad1bc" opacity="0.9">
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
        ${getFaceMarkup(percent, cfg.faceY)}
      </g>
    </svg>
  `;
}
