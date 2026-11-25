/**
 * Fisica fluida per la mascotte HydroPop:
 * - Inclinazione (DeviceOrientationEvent) con smorzamento elastico
 * - Scuotimento (DeviceMotionEvent) + tap/aggiunta acqua -> impulso onda armonico smorzato
 * - Sospensione automatica del loop RAF quando la scheda è nascosta o in reduced-motion
 */

let currentTiltDeg = 0;
let targetTiltDeg = 0;
let sloshEnergy = 0;
let sloshPhase = 0;
let crestBounce = 0;
let lastShakeTime = 0;
let lastAccel = { x: 0, y: 0, z: 0, hasPrev: false };
let rafId = null;
let sensorsBound = false;
let physicsEnabled = true;

const reducedMotionQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

function prefersReducedMotion() {
  return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function shouldRunLoop() {
  if (!physicsEnabled || document.hidden || prefersReducedMotion()) return false;
  return Boolean(document.getElementById('liquid-tilt-group'));
}

function ensureLoopRunning() {
  if (!rafId && shouldRunLoop()) {
    rafId = requestAnimationFrame(stepPhysics);
  }
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function triggerSlosh(power = 1) {
  if (prefersReducedMotion()) return;

  sloshEnergy = clamp(sloshEnergy + power * 9.5, 0, 17);
  crestBounce = clamp(crestBounce + power * 4.5, 0, 9);

  const stage = document.getElementById('mascot-stage');
  if (stage) {
    stage.classList.remove('is-splashing');
    // Force reflow so rapid consecutive taps re-trigger the splash pulse cleanly
    void stage.offsetWidth;
    stage.classList.add('is-splashing');
    clearTimeout(stage._splashTimer);
    stage._splashTimer = setTimeout(() => stage.classList.remove('is-splashing'), 780);
  }

  ensureLoopRunning();
}

function stepPhysics() {
  rafId = null;
  if (!shouldRunLoop()) return;

  // Smooth spring interpolation toward target tilt
  currentTiltDeg += (targetTiltDeg - currentTiltDeg) * 0.13;

  // Damped harmonic slosh oscillation + subtle vertical crest ripple
  sloshPhase += 0.21;
  sloshEnergy *= 0.942;
  crestBounce *= 0.9;
  if (sloshEnergy < 0.03) sloshEnergy = 0;
  if (crestBounce < 0.03) crestBounce = 0;

  const sloshAngle = Math.sin(sloshPhase) * sloshEnergy;
  const totalAngle = clamp(currentTiltDeg + sloshAngle, -22, 22);
  const waveStretchY = 1 + Math.min(0.42, sloshEnergy * 0.026);
  const crestOffsetY = -Math.sin(sloshPhase * 1.15) * crestBounce;

  const tiltEl = document.getElementById('liquid-tilt-group');
  if (tiltEl) {
    tiltEl.style.transform = `rotate(${totalAngle.toFixed(2)}deg)`;
  }

  const sloshEl = document.getElementById('liquid-slosh-group');
  if (sloshEl) {
    sloshEl.style.transform = `translateY(${crestOffsetY.toFixed(2)}px) scaleY(${waveStretchY.toFixed(3)})`;
  }

  // Keep running only while motion or tilt is active (saves mobile battery at rest)
  const isAtRest =
    sloshEnergy === 0 &&
    crestBounce === 0 &&
    Math.abs(targetTiltDeg - currentTiltDeg) < 0.04 &&
    Math.abs(currentTiltDeg) < 0.04;

  if (!isAtRest) {
    rafId = requestAnimationFrame(stepPhysics);
  } else if (tiltEl && sloshEl) {
    tiltEl.style.transform = 'rotate(0deg)';
    sloshEl.style.transform = 'translateY(0px) scaleY(1)';
  }
}

function handleOrientation(e) {
  if (typeof e.gamma !== 'number' || prefersReducedMotion()) return;
  const clampedGamma = clamp(e.gamma, -45, 45);
  targetTiltDeg = -clampedGamma * 0.4;
  if (Math.abs(targetTiltDeg - currentTiltDeg) > 0.15) {
    ensureLoopRunning();
  }
}

function handleMotion(e) {
  if (prefersReducedMotion()) return;
  const acc = e.accelerationIncludingGravity || e.acceleration;
  if (!acc || typeof acc.x !== 'number') return;

  if (!lastAccel.hasPrev) {
    lastAccel = { x: acc.x, y: acc.y || 0, z: acc.z || 0, hasPrev: true };
    return;
  }

  const dx = Math.abs(acc.x - lastAccel.x);
  const dy = Math.abs((acc.y || 0) - lastAccel.y);
  const dz = Math.abs((acc.z || 0) - lastAccel.z);
  lastAccel = { x: acc.x, y: acc.y || 0, z: acc.z || 0, hasPrev: true };

  const delta = dx + dy + dz;
  const now = Date.now();
  if (delta > 16 && now - lastShakeTime > 380) {
    lastShakeTime = now;
    triggerSlosh(Math.min(1.4, delta / 22));
  }
}

export async function requestMotionPermissionIfNeeded() {
  try {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res === 'granted') bindSensors();
    }
    if (
      typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function'
    ) {
      await DeviceMotionEvent.requestPermission();
    }
  } catch {
    // Ignore permission errors
  }
}

function bindSensors() {
  if (sensorsBound) return;
  sensorsBound = true;
  window.addEventListener('deviceorientation', handleOrientation, { passive: true });
  window.addEventListener('devicemotion', handleMotion, { passive: true });
}

export function setPhysicsActive(active) {
  physicsEnabled = Boolean(active);
  if (!physicsEnabled) {
    stopLoop();
  } else {
    ensureLoopRunning();
  }
}

export function initLiquidPhysics() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLoop();
    } else if (physicsEnabled && (sloshEnergy > 0 || Math.abs(targetTiltDeg) > 0.1)) {
      ensureLoopRunning();
    }
  });

  reducedMotionQuery?.addEventListener?.('change', () => {
    if (prefersReducedMotion()) {
      stopLoop();
      sloshEnergy = 0;
      crestBounce = 0;
      currentTiltDeg = 0;
      targetTiltDeg = 0;
      const tiltEl = document.getElementById('liquid-tilt-group');
      const sloshEl = document.getElementById('liquid-slosh-group');
      if (tiltEl) tiltEl.style.transform = 'rotate(0deg)';
      if (sloshEl) sloshEl.style.transform = 'translateY(0px) scaleY(1)';
    }
  });

  if (
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission !== 'function'
  ) {
    bindSensors();
  }
}

export function attachMascotInteractions(stageEl) {
  if (!stageEl) return;

  const resetTilt = () => {
    targetTiltDeg = 0;
    ensureLoopRunning();
  };

  stageEl.addEventListener('pointerdown', () => {
    requestMotionPermissionIfNeeded();
    triggerSlosh(0.95);
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !prefersReducedMotion()) {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width > 0) {
        const relX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        targetTiltDeg = clamp(-relX * 9, -11, 11);
        ensureLoopRunning();
      }
    }
  });

  stageEl.addEventListener('pointerleave', resetTilt);
  stageEl.addEventListener('pointercancel', resetTilt);
}

export function pulseLiquid(power = 0.9) {
  triggerSlosh(power);
}
