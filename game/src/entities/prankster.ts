export interface Prankster {
  x: number;
  y: number;
  animationLock: number;
}

export interface FloatingText {
  id: number;
  text: string;
  x: number;
  y: number;
  vy: number;
  alpha: number;
  color: string;
  size: number;
}

export function updatePrankster(p: Prankster, dt: number): void {
  if (p.animationLock > 0) {
    p.animationLock = Math.max(0, p.animationLock - dt);
  }
}

export function triggerAnimationLock(p: Prankster): void {
  p.animationLock = 0.5;
}

export function updateFloatingTexts(texts: FloatingText[], dt: number): void {}
