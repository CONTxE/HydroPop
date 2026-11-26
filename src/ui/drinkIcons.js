/**
 * Illustrazioni SVG realistiche per i contenitori delle bevande HydroPop,
 * colorate dinamicamente in base alla bevanda attiva.
 */

export function getDrinkPalette(drinkId) {
  switch (drinkId) {
    case 'tea':
      return {
        liquidTop: '#fcd34d',
        liquidBot: '#d97706',
        accent: '#92400e',
        glassTint: '#fef3c7'
      };
    case 'infusion':
      return {
        liquidTop: '#ddd6fe',
        liquidBot: '#8b5cf6',
        accent: '#5b21b6',
        glassTint: '#f3e8ff'
      };
    case 'coffee':
      return {
        liquidTop: '#a47148',
        liquidBot: '#4a2c1d',
        accent: '#3e2314',
        glassTint: '#f5ebe0'
      };
    case 'coca_zero':
      return {
        liquidTop: '#3b3330',
        liquidBot: '#181414',
        accent: '#dc2626',
        glassTint: '#e5e7eb'
      };
    case 'water':
    default:
      return {
        liquidTop: '#74f7e4',
        liquidBot: '#14b8a6',
        accent: '#00695c',
        glassTint: '#e0f7fa'
      };
  }
}

export function renderContainerSvg(kind, drinkId = 'water', cls = 'drink-svg') {
  const p = getDrinkPalette(drinkId);

  switch (kind) {
    case 'cappuccino':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M18 9 Q17 6 19 4" fill="none" stroke="#9ca3af" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
          <path d="M25 8 Q24 5 26 3" fill="none" stroke="#9ca3af" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
          <path d="M33 21 H36.5 C39.5 21 41 23 41 25.5 C41 28 39.5 30 36.5 30 H33" fill="none" stroke="#1e293b" stroke-opacity="0.45" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M11 18 H34 L31.5 34.5 C30.8 38.2 27.5 40.5 22.5 40.5 C17.5 40.5 14.2 38.2 13.5 34.5 Z" fill="#f8fafc" stroke="#1e293b" stroke-opacity="0.45" stroke-width="2" stroke-linejoin="round"/>
          <ellipse cx="22.5" cy="18" rx="11.5" ry="3.5" fill="#8b5a2b"/>
          <ellipse cx="22.5" cy="17.2" rx="10" ry="2.8" fill="#fff7ed"/>
          <circle cx="20" cy="17" r="1.1" fill="#78350f" opacity="0.7"/>
          <circle cx="24" cy="16.4" r="0.9" fill="#78350f" opacity="0.7"/>
          <circle cx="25.5" cy="17.8" r="1" fill="#78350f" opacity="0.7"/>
          <ellipse cx="22.5" cy="41.8" rx="14" ry="2.2" fill="#e2e8f0" stroke="#1e293b" stroke-opacity="0.3" stroke-width="1.4"/>
        </svg>
      `;

    case 'mug':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M19 9 Q18 6 20 4" fill="none" stroke="#9ca3af" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
          <path d="M26 8 Q25 5 27 3" fill="none" stroke="#9ca3af" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
          <path d="M33 19 H37 C40 19 41.5 21 41.5 24 C41.5 27 40 29 37 29 H33" fill="none" stroke="#1e293b" stroke-opacity="0.48" stroke-width="2.3" stroke-linecap="round"/>
          <path d="M12 15 H34 V35 C34 38.8 30.8 41.5 26.5 41.5 H19.5 C15.2 41.5 12 38.8 12 35 Z" fill="#f8fafc" stroke="#1e293b" stroke-opacity="0.45" stroke-width="2" stroke-linejoin="round"/>
          <ellipse cx="23" cy="16" rx="10" ry="2.6" fill="${p.liquidBot}"/>
          <ellipse cx="23" cy="15.4" rx="8.5" ry="1.8" fill="${p.liquidTop}" opacity="0.85"/>
          <path d="M15.5 20 V34" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
        </svg>
      `;

    case 'half_glass':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M13 10 H35 L31.5 40 C31.2 41.5 29.8 42.5 28.2 42.5 H19.8 C18.2 42.5 16.8 41.5 16.5 40 Z" fill="${p.glassTint}" fill-opacity="0.55" stroke="#1e3a44" stroke-opacity="0.45" stroke-width="2" stroke-linejoin="round"/>
          <path d="M15.3 26 H32.7 L31.2 39.5 C31 40.5 30 41 28.8 41 H19.2 C18 41 17 40.5 16.8 39.5 Z" fill="${p.liquidBot}" fill-opacity="0.9"/>
          <ellipse cx="24" cy="26" rx="8.6" ry="2.1" fill="${p.liquidTop}"/>
          <path d="M17.5 14 L19.2 37" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.75"/>
          <ellipse cx="24" cy="10" rx="11" ry="2.2" fill="none" stroke="#1e3a44" stroke-opacity="0.35" stroke-width="1.6"/>
        </svg>
      `;

    case 'glass':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M12 8 H36 L32 40 C31.7 41.5 30.2 42.5 28.5 42.5 H19.5 C17.8 42.5 16.3 41.5 16 40 Z" fill="${p.glassTint}" fill-opacity="0.5" stroke="#1e3a44" stroke-opacity="0.45" stroke-width="2" stroke-linejoin="round"/>
          <path d="M13.8 17 H34.2 L31.6 39.5 C31.4 40.5 30.2 41 29 41 H19 C17.8 41 16.6 40.5 16.4 39.5 Z" fill="${p.liquidBot}" fill-opacity="0.92"/>
          <ellipse cx="24" cy="17" rx="10.2" ry="2.3" fill="${p.liquidTop}"/>
          <path d="M16.5 12 L18.5 37" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.78"/>
          <circle cx="28" cy="28" r="1.5" fill="#ffffff" opacity="0.55"/>
          <circle cx="22" cy="34" r="1.2" fill="#ffffff" opacity="0.5"/>
        </svg>
      `;

    case 'bottle_small':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="20" y="4" width="8" height="4.5" rx="1.5" fill="${p.accent}"/>
          <path d="M19.5 8.5 H28.5 L29.5 13 C32.5 15 34 17.5 34 21 V39 C34 41.5 32 43 29.5 43 H18.5 C16 43 14 41.5 14 39 V21 C14 17.5 15.5 15 18.5 13 Z" fill="${p.glassTint}" fill-opacity="0.6" stroke="#1e3a44" stroke-opacity="0.45" stroke-width="2" stroke-linejoin="round"/>
          <path d="M15 21 H33 V38.5 C33 40.4 31.5 41.5 29.5 41.5 H18.5 C16.5 41.5 15 40.4 15 38.5 Z" fill="${p.liquidBot}" fill-opacity="0.9"/>
          <ellipse cx="24" cy="21" rx="9" ry="1.8" fill="${p.liquidTop}"/>
          <rect x="14.8" y="26" width="18.4" height="7" rx="1" fill="#ffffff" fill-opacity="0.75"/>
          <line x1="18" y1="29.5" x2="30" y2="29.5" stroke="${p.accent}" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
          <path d="M17.5 18 V37" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
        </svg>
      `;

    case 'bottle_large':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="19.5" y="3" width="9" height="4.5" rx="1.5" fill="${p.accent}"/>
          <path d="M19 7.5 H29 L30.5 12 C34 14 36 17 36 21 V40 C36 42.5 34 44 31 44 H17 C14 44 12 42.5 12 40 V21 C12 17 14 14 17.5 12 Z" fill="${p.glassTint}" fill-opacity="0.6" stroke="#1e3a44" stroke-opacity="0.45" stroke-width="2" stroke-linejoin="round"/>
          <path d="M13 18 H35 V39.5 C35 41.4 33.4 42.5 31.2 42.5 H16.8 C14.6 42.5 13 41.4 13 39.5 Z" fill="${p.liquidBot}" fill-opacity="0.92"/>
          <ellipse cx="24" cy="18" rx="11" ry="2" fill="${p.liquidTop}"/>
          <rect x="12.8" y="25" width="22.4" height="8" rx="1" fill="#ffffff" fill-opacity="0.78"/>
          <line x1="17" y1="29" x2="31" y2="29" stroke="${p.accent}" stroke-width="2.2" stroke-linecap="round" opacity="0.75"/>
          <path d="M16 16 V38" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
        </svg>
      `;

    case 'borraccia':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M21 4.5 H27 A2.5 2.5 0 0 1 27 8.5 H21 A2.5 2.5 0 0 1 21 4.5 Z" fill="none" stroke="${p.accent}" stroke-width="2"/>
          <rect x="18" y="7.5" width="12" height="5" rx="2" fill="#1e3a44"/>
          <rect x="16" y="12.5" width="16" height="3" rx="1" fill="#cbd5e1"/>
          <path d="M14.5 15.5 H33.5 C34.5 15.5 35 16.5 35 18 V39 C35 42 32.8 44 29.8 44 H18.2 C15.2 44 13 42 13 39 V18 C13 16.5 13.5 15.5 14.5 15.5 Z" fill="${p.liquidBot}" stroke="#1e3a44" stroke-opacity="0.38" stroke-width="1.8"/>
          <rect x="13.5" y="26" width="21" height="5.5" fill="#ffffff" fill-opacity="0.28"/>
          <path d="M24 20 C24 20 27 23.5 27 25 A3 3 0 1 1 21 25 C21 23.5 24 20 24 20 Z" fill="#ffffff" fill-opacity="0.88"/>
          <path d="M16.5 18 V39" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
        </svg>
      `;

    case 'can':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="14" y="8" width="20" height="33" rx="3.5" fill="#1e2229" stroke="#111827" stroke-width="1.8"/>
          <path d="M14 11 H34" stroke="#cbd5e1" stroke-width="2.5"/>
          <path d="M14 38.5 H34" stroke="#cbd5e1" stroke-width="2"/>
          <ellipse cx="24" cy="8.5" rx="9" ry="1.8" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
          <rect x="14.5" y="19" width="19" height="9" fill="#dc2626"/>
          <line x1="17.5" y1="23.5" x2="30.5" y2="23.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
          <path d="M17.5 13 V36" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.35"/>
        </svg>
      `;

    case 'mc_medium':
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M27 3 L24.5 13" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M27 3 L24.5 13" stroke="#ffffff" stroke-width="1" stroke-dasharray="2 2" stroke-linecap="round"/>
          <path d="M13 15 H35 L31.5 41.5 C31.2 42.6 30.2 43.5 29 43.5 H19 C17.8 43.5 16.8 42.6 16.5 41.5 Z" fill="#f8fafc" stroke="#1e293b" stroke-opacity="0.45" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M14.2 21 H33.8 L32.2 35 H15.8 Z" fill="#1e2229"/>
          <path d="M14.8 25 H33.2 L32.7 29.5 H15.3 Z" fill="#dc2626"/>
          <path d="M21 27.5 Q22.5 25 24 27.5 Q25.5 25 27 27.5" fill="none" stroke="#facc15" stroke-width="1.8" stroke-linecap="round"/>
          <rect x="11.5" y="12" width="25" height="3.6" rx="1.8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
          <path d="M17 17 L18.5 39" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.5"/>
        </svg>
      `;

    case 'mc_large':
    default:
      return `
        <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M28 2 L25 11.5" stroke="#dc2626" stroke-width="2.8" stroke-linecap="round"/>
          <path d="M28 2 L25 11.5" stroke="#ffffff" stroke-width="1" stroke-dasharray="2 2" stroke-linecap="round"/>
          <path d="M11 13 H37 L32.5 42.2 C32.2 43.4 31.1 44.2 29.8 44.2 H18.2 C16.9 44.2 15.8 43.4 15.5 42.2 Z" fill="#f8fafc" stroke="#1e293b" stroke-opacity="0.45" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M12.5 19 H35.5 L33.5 36.5 H14.5 Z" fill="#1e2229"/>
          <path d="M13.2 24 H34.8 L34.2 29.5 H13.8 Z" fill="#dc2626"/>
          <path d="M20.5 27 Q22.2 24 24 27 Q25.8 24 27.5 27" fill="none" stroke="#facc15" stroke-width="2" stroke-linecap="round"/>
          <rect x="9.5" y="10" width="29" height="3.8" rx="1.9" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
          <path d="M15.5 15 L17.5 40" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.5"/>
        </svg>
      `;
  }
}
