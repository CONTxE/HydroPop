---
name: HydroPop
description: Minimalist, tactile daily hydration tracker PWA built with a Mineral Water & Fresh Mint Liquid Glass UI.
colors:
  primary: "#00695c"
  primary-hover: "#00574c"
  primary-mint: "#2ad1bc"
  primary-mint-soft: "#cffaf2"
  on-primary-mint: "#003b34"
  secondary: "#b84a24"
  secondary-soft: "#ffe3d8"
  tertiary: "#6a3ba8"
  tertiary-soft: "#efe3ff"
  surface: "#f4f8fb"
  surface-card: "#ffffff"
  surface-tonal: "#e8f2f6"
  surface-strong: "#cde1ea"
  ink: "#0a1e2e"
  ink-secondary: "#435a68"
  ink-muted: "#536b78"
  danger: "#b42318"
  danger-soft: "#fee4e2"
  dark-surface: "#08131a"
  dark-primary: "#2ad1bc"
  dark-ink: "#eaf4f8"
  dark-ink-secondary: "#a8c4d1"
  dark-ink-muted: "#82a2b2"
  dark-danger: "#f97066"
typography:
  display:
    fontFamily: "Fredoka, Figtree, -apple-system, BlinkMacSystemFont, sans-serif"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  sm: "0.75rem"
  md: "1rem"
  lg: "1.375rem"
  xl: "1.75rem"
  full: "9999px"
spacing:
  space-1: "0.25rem"
  space-2: "0.5rem"
  space-3: "0.75rem"
  space-4: "1rem"
  space-5: "1.25rem"
  space-6: "1.5rem"
  gutter: "1.125rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.full}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  card-glass:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "1rem"
---

# Design System: HydroPop

## Overview

**Creative North Star: "Mineral Water & Smoked Liquid Glass"**

HydroPop is a daily hydration tracker PWA designed around clarity, tactile calm, and effortless one-handed logging. Its visual world combines mineral-water freshness with translucent frosted/smoked glass surfaces in both light and dark modes, paired with crisp, restrained micro-interactions.

**Motion Design Philosophy:**
HydroPop's UI controls feel immediate, crisp, and grounded—never spongy or cartoonish. Motion serves purely to confirm user intent and clarify state changes (theme transitions, modal entry, toggle feedback, water-level shifts) without delaying interaction or introducing visual noise.

**Key Characteristics:**
- Mobile-first single-column shell (`440px` max width) with safe-area awareness for iOS/Android PWAs.
- Frosted mineral glass in light mode and smoked optical glass in dark mode (`backdrop-filter: blur(12px–20px)`).
- High-legibility tabular numbers (`font-variant-numeric: tabular-nums`) for all volumes, percentages, and time counters.
- Crisp, non-elastic motion grammar (`cubic-bezier(0.2, 0, 0, 1)`, `180ms–240ms`, GPU-only `transform` and `opacity`, full `prefers-reduced-motion` support).

## Colors

HydroPop uses a Mineral Water & Fresh Mint palette with dedicated light and dark theme tokens defined in `styles.css`.

### Primary
- **Deep Mineral Teal (`primary`)**: Primary actions, active navigation accents, checked toggles, and primary brand emphasis.
- **Fresh Mint (`primary-mint` / `primary-mint-soft` / `on-primary-mint`)**: Positive hydration milestones, active goal chips, mascot level badges, and dark-mode primary accents (`dark-primary`).

### Secondary
- **Warm Terracotta (`secondary` / `secondary-soft`)**: Negative-delta indicators, pace warnings, and warm beverage accents (e.g. coffee/caffeine).

### Tertiary
- **Soft Amethyst (`tertiary` / `tertiary-soft`)**: Secondary beverage categories (thermos/tea) and backup import accents.

### Neutral
- **Ice Mist & Deep Abyss (`surface`, `surface-card`, `surface-tonal`, `surface-strong`)**: Layered backgrounds and tonal controls; dark mode shifts to deep oceanic slate (`dark-surface`) with translucent glass gradients.
- **Ocean Ink (`ink`, `ink-secondary`, `ink-muted`)**: High-contrast slate-navy typography in light mode and pale frost in dark mode (`dark-ink`, `dark-ink-secondary`, `dark-ink-muted`).
- **Semantic Danger (`danger`, `danger-soft`, `dark-danger`)**: Destructive hold-to-confirm actions and validation states.

### Named Rules
- **The Tonal Contrast Rule.** All foreground text and icons maintain >= 4.5:1 contrast in both light and dark themes; muted labels use slate-tinted ink (`ink-muted`), never raw neutral gray.

## Typography

**Display Font:** `Fredoka` (self-hosted WOFF2, weights 600–700) with `Figtree` fallback.
**Body Font:** `Figtree` (self-hosted WOFF2, weights 500–800) with system sans fallback.
**Icons:** `Material Symbols Outlined` (self-hosted variable WOFF2, filled variant `.icon-filled` for active/emphasized states).

**Character:** Friendly, rounded display accents (`Fredoka`) strictly reserved for brand wordmark and playful hydration readouts, anchored by crisp geometric `Figtree` for dense settings, history logs, and action labels.

### Hierarchy
- **Display** (700, `0.9375rem–2rem`, `line-height: 1.2`): Brand wordmark and hero hydration counters.
- **Headline** (800, `1.125rem`, `line-height: 1.25`, `letter-spacing: -0.02em`): Sticky page title and section headings.
- **Body** (500–700, `1rem`, `line-height: 1.45`): Cards, settings descriptions, and modal forms.
- **Label** (700, `0.75rem–0.8125rem`, `line-height: 1.2`): Chips, badges, segmented controls, and bottom nav labels.

### Named Rules
- **The Tabular Numerals Rule.** Every changing volume (`ml`, `fl oz`), percentage, or timestamp uses `.tabular-num` (`font-variant-numeric: tabular-nums`) to prevent layout jitter during live updates.

## Layout

- **App Shell & Safe Area:** Centered mobile column (`max-width: 440px`, `min-height: 100dvh`) managing `padding-top: env(safe-area-inset-top, 0px)` directly on `.app-shell` alongside a fixed status-bar surface shield (`.app-shell::after`) so sticky scrolling never exposes content behind the notch/Dynamic Island or introduces double safe-area padding.
- **Flush Header Alignment:** Sticky frosted header (`.app-header`, `top: env(safe-area-inset-top, 0px)`) eliminates redundant top padding; `.app-header__inner` (`min-height: 52px`, `padding: 4px var(--gutter) 6px`) sits nearly flush beneath the status bar with **`4px`** of visual breathing room and no empty bands or double borders.
- **Dynamic Status Bar (`theme-color`):** `<meta name="theme-color">` in `index.html` (`viewport-fit=cover`) is synchronized dynamically in `src/theme.js` (`syncThemeColor`) from two live inputs:
  1. Active theme top surface (`#f4f8fb` in Light mode, `#08131a` in Dark mode).
  2. Modal/sheet overlay state: when `.modal-backdrop` opens (`rgba(10, 30, 46, 0.48)` in Light, `rgba(2, 6, 10, 0.64)` in Dark), `theme-color` updates to the exact alpha-blended darkened status bar (`#848f99` Light, `#040b10` Dark) and restores the base surface color upon modal close.
- **Spacing Rhythm:** Base `0.25rem` (`4px`) progression (`space-1` through `space-6`), horizontal page gutter `1.125rem` (`18px`), bottom navigation clearance `calc(var(--nav-height) + 2.75rem + env(safe-area-inset-bottom, 0px))`.
- **Touch Targets:** All interactive controls enforce a minimum `44px` hit target height (or `44x44px` tap area via padding on compact switches).

## Elevation & Depth

HydroPop uses translucent Liquid Glass surfaces layered over subtle radial ambient gradients (`app-shell::before`) rather than heavy opaque drop shadows.

- **Glass Surface (`--glass-bg`, `--glass-border`, `--glass-shadow`)**: Subtle top highlight (`inset 0 1.5px 0`) with soft ambient shadow and `backdrop-filter: blur(12px–20px)`.
- **Navigation & Modals (`--shadow-nav`, `--shadow-modal`)**: Elevated floating surfaces use deeper soft-blur shadows to separate from scrolling content beneath.

## Shapes

- **Cards & Modals:** Generous rounded corners (`radius-lg: 1.375rem` for quick-add cards, `radius-xl: 1.75rem` for hero and modal sheets).
- **Controls & Inputs:** Softly rounded rectangles (`radius-sm: 0.75rem`, `radius-md: 1rem`) for inputs and stepper buttons.
- **Pills & Switches:** Full capsule (`radius-full: 9999px`) for primary buttons, theme pill switch, toggle switches, segmented pills, and status chips.

## Components

### Motion & Micro-Interactions
HydroPop enforces a strict, crisp motion standard across all interactive surfaces (`--ease-snappy: cubic-bezier(0.2, 0, 0, 1)`):
- **Easing:** Use `--ease-snappy` (`cubic-bezier(0.2, 0, 0, 1)`) for UI transitions, switches, modals, and tactile press feedback. Reserve `--ease-out` / `--ease-fluid` for continuous liquid-level or mascot ambient motion.
- **Duration Budget:** All UI micro-interactions, switches, and entrance transitions stay within **`180ms–240ms`** (always under **`250–300ms`**). Press (`:active`) compression resolves in **`90ms`** with subtle `scale(0.97)` feedback.
- **GPU-Only Properties:** Animate and transition **only** `transform` and `opacity` (plus lightweight color/border/shadow state changes when needed; never animate layout properties like `width`, `height`, `top`, or `left` on interactive controls).
- **No Rubbery Bounce:** Exaggerated elastic overshoots (`cubic-bezier(..., 1.56, ...)`), thumb squash-and-stretch (`scaleX(1.26)`), and bouncy scale overshoots are prohibited.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Mandatory global `@media (prefers-reduced-motion: reduce)` rule at the bottom of `styles.css` forces `animation-duration: 0.01ms !important`, `animation-iteration-count: 1 !important`, `transition-duration: 0.01ms !important`, `scroll-behavior: auto !important`, disables ambient wave/bubble/entry keyframe animations, and removes `:active` transform scaling.

### Theme Pill Switch & System Chip
- **Track:** `68x36px` smoked/frosted capsule (`--radius-full`) displaying subtle sun (`#d97706`) and moon (`#74f7e4`) glyphs.
- **Thumb:** `28x28px` circular knob translating cleanly (`translateX(0)` <-> `translateX(32px)`) over `200ms` with `cubic-bezier(0.2, 0, 0, 1)`—zero horizontal stretch or elastic bounce.
- **Icon Rotation:** Active sun/moon glyph inside the thumb performs a clean `220ms` rotation (`-90deg` -> `0deg`, `cubic-bezier(0.2, 0, 0, 1)`) on theme switch.
- **System Auto Chip:** Adjacent pill chip (`theme-auto-chip`) highlights active system preference with `180ms` color/transform transition.

### Toggle Switch
- **Track & Thumb:** `54x30px` pill track with `24x24px` circular thumb sliding smoothly via `transform: translateX(24px)` (`200ms var(--ease-snappy)`). No width stretching on `:active`.

### Buttons, Quick-Add Cards & Modals
- **Interactive Feedback:** Buttons (`.btn-primary`, `.btn-secondary`, `.btn-danger`), quick-add cards (`.quick-btn__surface`), segmented controls, and callout rows share uniform `180ms–200ms var(--ease-snappy)` transitions and subtle `scale(0.97)` active press compression.
- **Scroll-Safe Quick-Add Activation:** Quick-add beverage buttons (*glass*, *can*, *bottle*, *thermos*, chips, undo, intensity) must **never** trigger intake logging on `pointerdown` or `touchstart`. They rely on native `click` guarded by `bindScrollSafeClick` (`src/views/today.js`), which cancels activation on `pointercancel` or whenever pointer travel exceeds **`8px`** (`Math.hypot(dx, dy) > 8`), paired with `touch-action: pan-y` on `.app-main`, `.quick-grid`, `.quick-btn`, and `.modal-sheet`.
- **Modal Sheets:** Enter cleanly via `sheetPop` (`220ms var(--ease-snappy)`, `opacity: 0 -> 1` and `scale(0.97) translateY(8px) -> scale(1) translateY(0)`) while updating `<meta name="theme-color">` to match the darkened backdrop.
- **Hold-to-Delete:** `.hold-danger-btn` sweeps `.hold-danger-fill` (`scaleX(0 -> 1)` over `1.2s linear`) for intentional destructive confirmation, snapping back in `200ms var(--ease-snappy)` on early release.

## Do's and Don'ts

### Do:
- **Do** keep all UI micro-interaction durations between **`180ms` and `240ms`** (never exceeding `250–300ms`).
- **Do** use `cubic-bezier(0.2, 0, 0, 1)` (`--ease-snappy`) for switches, modals, chips, and button feedback.
- **Do** animate only GPU-composited properties (`transform`, `opacity`) for movement and state transitions.
- **Do** respect `@media (prefers-reduced-motion: reduce)` globally for every animation, transition, and active transform.
- **Do** synchronize `<meta name="theme-color">` with both the active Light/Dark top surface and modal backdrop open/close state.
- **Do** keep `env(safe-area-inset-top)` on `.app-shell` with `4px` header breathing room rather than duplicating safe-area offsets inside sticky children.
- **Do** bind quick-add water controls to native `click` with an `8px` drag-cancellation threshold (`bindScrollSafeClick`) and `touch-action: pan-y` on scrollable containers.
- **Do** bump `CACHE_NAME` in `sw.js` whenever `styles.css`, `index.html`, or any `APP_SHELL_ASSETS` file changes.

### Don't:
- **Don't** trigger water logging or destructive/mutating actions on `pointerdown` or `touchstart`.
- **Don't** use elastic/rubbery bounce curves (e.g. `cubic-bezier(0.34, 1.56, 0.64, 1)`) or `scaleX`/`scaleY` squash-and-stretch distortion on switches or UI controls.
- **Don't** animate layout-triggering properties (`width`, `height`, `margin`, `padding`, `left`, `top`) on interactive controls.
- **Don't** ship new animated states without verifying they collapse cleanly under `prefers-reduced-motion: reduce`.
