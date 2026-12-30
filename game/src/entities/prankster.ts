export interface PrankObject {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  speed: number;
  type: 'hammer' | 'confetti' | 'horn' | 'megaphone';
  rageValue: number;
  isCrit: boolean;
  scale: number;
}

let nextPrankId = 1;

export function spawnPrank(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  type: 'hammer' | 'confetti' | 'horn' | 'megaphone',
  rageValue: number,
  isCrit: boolean
): PrankObject {
  return {
    id: nextPrankId++,
    x: startX,
    y: startY,
    startX,
    startY,
    targetX,
    targetY,
    progress: 0,
    speed: 2.2 + Math.random() * 0.8,
    type,
    rageValue,
    isCrit,
    scale: isCrit ? 1.4 : 1.0
  };
}

export function updatePranks(pranks: PrankObject[], dt: number): PrankObject[] {
  const active: PrankObject[] = [];
  for (const p of pranks) {
    p.progress += dt * p.speed;
    if (p.progress >= 1) {
      p.progress = 1;
    }
    // Quadratic bezier arc or straight interpolation with bounce
    const t = p.progress;
    p.x = p.startX + (p.targetX - p.startX) * t;
    p.y = p.startY + (p.targetY - p.startY) * t - Math.sin(t * Math.PI) * 60;

    if (p.progress < 1) {
      active.push(p);
    }
  }
  return active;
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

let nextTextId = 1;

export function spawnFloatingText(texts: FloatingText[], text: string, x: number, y: number, color = '#ffcc00', size = 18): void {
  if (texts.length >= 40) {
    texts.shift();
  }
  texts.push({
    id: nextTextId++,
    text,
    x: x + (Math.random() * 40 - 20),
    y,
    vy: -45,
    alpha: 1.0,
    color,
    size
  });
}

export function updateFloatingTexts(texts: FloatingText[], dt: number): void {
  for (let i = texts.length - 1; i >= 0; i--) {
    const ft = texts[i];
    ft.y += ft.vy * dt;
    ft.alpha -= dt * 1.2;
    if (ft.alpha <= 0) {
      texts.splice(i, 1);
    }
  }
}
