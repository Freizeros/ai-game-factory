// Screen Shake Utility - 3-5 frames, 4-8px on finale
// Respects prefers-reduced-motion

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
function prefersReducedMotion(): boolean {
  return reducedMotionQuery.matches;
}

interface ShakeState {
  intensity: number;
  duration: number;
  elapsed: number;
  offsetX: number;
  offsetY: number;
}

let shakeState: ShakeState = {
  intensity: 0,
  duration: 0,
  elapsed: 0,
  offsetX: 0,
  offsetY: 0
};

export function triggerScreenShake(intensity: number = 6, duration: number = 0.08): void {
  if (prefersReducedMotion()) return;
  shakeState.intensity = Math.max(shakeState.intensity, intensity);
  shakeState.duration = Math.max(shakeState.duration, duration);
  shakeState.elapsed = 0;
}

export function updateScreenShake(dt: number): void {
  if (prefersReducedMotion()) {
    shakeState.intensity = 0;
    shakeState.offsetX = 0;
    shakeState.offsetY = 0;
    return;
  }
  dt = Math.min(dt, 0.1);
  if (shakeState.intensity > 0) {
    shakeState.elapsed += dt;
    const progress = shakeState.elapsed / shakeState.duration;
    if (progress >= 1) {
      shakeState.intensity = 0;
      shakeState.offsetX = 0;
      shakeState.offsetY = 0;
    } else {
      const currentIntensity = shakeState.intensity * (1 - progress);
      shakeState.offsetX = (Math.random() - 0.5) * 2 * currentIntensity;
      shakeState.offsetY = (Math.random() - 0.5) * 2 * currentIntensity;
    }
  }
}

export function getScreenShakeOffset(): { x: number; y: number } {
  return { x: shakeState.offsetX, y: shakeState.offsetY };
}

export function resetScreenShake(): void {
  shakeState.intensity = 0;
  shakeState.duration = 0;
  shakeState.elapsed = 0;
  shakeState.offsetX = 0;
  shakeState.offsetY = 0;
}
