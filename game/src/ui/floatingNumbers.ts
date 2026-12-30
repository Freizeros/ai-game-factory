// Floating Numbers System - Damage, Currency, Rage numbers with easing
// Respects prefers-reduced-motion

import { FloatingText } from '../entities/prankster';

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
function prefersReducedMotion(): boolean {
  return reducedMotionQuery.matches;
}

export interface FloatingNumberConfig {
  text: string;
  x: number;
  y: number;
  color: string;
  size: number;
  duration?: number;
  vy?: number;
  drift?: number;
}

export function spawnFloatingNumber(
  texts: FloatingText[],
  config: FloatingNumberConfig
): void {
  if (prefersReducedMotion()) return;
  if (texts.length >= 40) {
    texts.shift();
  }
  const {
    text,
    x,
    y,
    color,
    size,
    duration = 1.0,
    vy = -50,
    drift = 0
  } = config;

  texts.push({
    id: Date.now() + Math.random(),
    text,
    x: x + (Math.random() * 20 - 10),
    y,
    vy,
    alpha: 1.0,
    color,
    size,
    // Store extra config in a way that doesn't break FloatingText interface
    // We'll use a custom property approach via a Map or just keep it simple
  } as FloatingText & { duration: number; drift: number; startY: number });
}

export function spawnDamageNumber(texts: FloatingText[], x: number, y: number, amount: number, isCrit: boolean = false): void {
  spawnFloatingNumber(texts, {
    text: isCrit ? `CRIT! ${amount}` : `${amount}`,
    x,
    y: y - 60,
    color: isCrit ? '#ff3366' : '#ff6b6b',
    size: isCrit ? 24 : 18,
    duration: isCrit ? 1.2 : 0.8,
    vy: -60,
    drift: (Math.random() - 0.5) * 30
  });
}

export function spawnCurrencyNumber(texts: FloatingText[], x: number, y: number, amount: number): void {
  spawnFloatingNumber(texts, {
    text: `+${amount} 💰`,
    x,
    y: y - 80,
    color: '#ffcc00',
    size: 20,
    duration: 1.0,
    vy: -45,
    drift: (Math.random() - 0.5) * 20
  });
}

export function spawnRageNumber(texts: FloatingText[], x: number, y: number, amount: number): void {
  spawnFloatingNumber(texts, {
    text: `RAGE +${amount}`,
    x,
    y: y - 40,
    color: '#ff9900',
    size: 16,
    duration: 0.7,
    vy: -40,
    drift: (Math.random() - 0.5) * 15
  });
}

export function spawnAutoPrankNumber(texts: FloatingText[], x: number, y: number, amount: number): void {
  spawnFloatingNumber(texts, {
    text: `AUTO +${amount}`,
    x: x + (Math.random() * 40 - 20),
    y: y - 30,
    color: '#33ccff',
    size: 14,
    duration: 0.6,
    vy: -35,
    drift: (Math.random() - 0.5) * 10
  });
}

export function updateFloatingNumbers(texts: FloatingText[], dt: number): void {
  if (prefersReducedMotion()) {
    texts.length = 0;
    return;
  }
  dt = Math.min(dt, 0.1);
  for (let i = texts.length - 1; i >= 0; i--) {
    const ft = texts[i] as FloatingText & { duration?: number; drift?: number; startY?: number; elapsed?: number };
    if (ft.elapsed === undefined) {
      ft.elapsed = 0;
      ft.startY = ft.y;
    }
    ft.elapsed += dt;
    const progress = ft.duration ? Math.min(1, ft.elapsed / ft.duration) : Math.min(1, ft.elapsed * 1.2);
    
    // Easing: ease-out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    
    ft.y = (ft.startY || ft.y) + ft.vy * dt * (1 - progress * 0.3);
    if (ft.drift) {
      ft.x += ft.drift * dt * (1 - progress);
    }
    ft.alpha = 1 - eased;
    
    if (ft.alpha <= 0 || progress >= 1) {
      texts.splice(i, 1);
    }
  }
}
