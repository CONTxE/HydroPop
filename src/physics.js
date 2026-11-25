/**
 * Fisica fluida per la mascotte HydroPop:
 * - Inclinazione (DeviceOrientationEvent) con smorzamento elastico
 * - Scuotimento (DeviceMotionEvent) + tap sulla mascotte -> effetto slosh/onde
 * - Fallback interattivo con pointer/touch drag su desktop e dispositivi senza giroscopio
 */

let currentTiltDeg = 0;
let targetTiltDeg = 0;
let sloshEnergy = 0;
let sloshPhase = 0;
let lastShakeTime = 0;
let lastAccel = { x: 0, y: 0, z: 0, hasPrev: false };
let rafId = null;
let sensorsBound = false;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function triggerSlosh(power = 1) {
  sloshEnergy = clamp(sloshEnergy + power * 10, 0, 18);
  const stage = document.getElementById('mascot-stage');
  if (stage) {
    stage.classList.add('is-splashing');
    clearTimeout(stage._splashTimer);
    stage._splashTimer = setTimeout(() => stage.classList.remove('is-splashing'), 900);
  }
}

function stepPhysics() {
  // Smooth spring interpolation toward target tilt
  currentTiltDeg += (targetTiltDeg - currentTiltDeg) * 0.12;

  // Damped harmonic slosh oscillation
  sloshPhase += 0.22;
  sloshEnergy *= 0.945;
  if (sloshEnergy < 0.04) sloshEnergy = 0;

  const sloshAngle = Math.sin(sloshPhase) * sloshEnergy;
  const totalAngle = clamp(currentTiltDeg + sloshAngle, -24, 24);
  const waveStretchY = 1 + Math.min(0.45, sloshEnergy * 0.028);

  const tiltEl = document.getElementById('liquid-tilt-group');
  if (tiltEl) {
    tiltEl.style.transform = `rotate(${totalAngle.toFixed(2)}deg)`;
  }

  const sloshEl = document.getElementById('liquid-slosh-group');
  if (sloshEl) {
    sloshEl.style.transform = `scaleY(${waveStretchY.toFixed(3)})`;
  }

  rafId = requestAnimationFrame(stepPhysics);
}

function handleOrientation(e) {
  if (typeof e.gamma !== 'number') return;
  // gamma: -90..90 (inclinazione sinistra/destra). Ruotiamo il liquido in senso opposto per simulare la gravità.
  const clampedGamma = clamp(e.gamma, -45, 45);
  targetTiltDeg = -clampedGamma * 0.42;
}

function handleMotion(e) {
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
    triggerSlosh(Math.min(1.5, delta / 22));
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

export function initLiquidPhysics() {
  if (!rafId) {
    rafId = requestAnimationFrame(stepPhysics);
  }
  if (
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission !== 'function'
  ) {
    bindSensors();
  }
}

export function attachMascotInteractions(stageEl) {
  if (!stageEl) return;

  stageEl.addEventListener('pointerdown', () => {
    requestMotionPermissionIfNeeded();
    triggerSlosh(1.0);
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      const rect = stageEl.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
      targetTiltDeg = clamp(-relX * 10, -12, 12);
    }
  });

  stageEl.addEventListener('pointerleave', () => {
    targetTiltDeg = 0;
  });
}

export function pulseLiquid(power = 0.85) {
  triggerSlosh(power);
}
