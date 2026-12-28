// game/src/particles.ts

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  vy: number;
  life: number;
}

const MAX_PARTICLES = 120;
const MAX_FLOATING_TEXTS = 40;

let particles: Particle[] = [];
let floatingTexts: FloatingText[] = [];

export function spawnExplosion(x: number, y: number, color: string = '#38bdf8', count: number = 14): void {
  const safeCount = Math.max(0, Math.min(MAX_PARTICLES, Math.floor(count)));
  for (let i = 0; i < safeCount; i++) {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 5.5;
    particles.push({
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
      vx: Number.isFinite(Math.cos(angle) * speed) ? Math.cos(angle) * speed : 1,
      vy: Number.isFinite(Math.sin(angle) * speed) ? Math.sin(angle) * speed : 1,
      radius: Math.max(1, Math.min(18, 2 + Math.random() * 3.5)),
      color,
      alpha: 1,
      decay: 0.02 + Math.random() * 0.03,
    });
  }
}

export function spawnFloatingText(x: number, y: number, text: string, color: string = '#facc15'): void {
  if (floatingTexts.length >= MAX_FLOATING_TEXTS) {
    floatingTexts.shift();
  }
  floatingTexts.push({
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    text,
    color,
    alpha: 1,
    vy: -1.2,
    life: 0.9,
  });
}

export function updateParticles(): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (!p) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx;
    p.y += p.vy;
    p.alpha -= p.decay;
    if (p.alpha <= 0 || p.radius <= 0 || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      particles.splice(i, 1);
    }
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    if (!ft) {
      floatingTexts.splice(i, 1);
      continue;
    }
    ft.y += ft.vy;
    ft.life -= 0.025;
    ft.alpha = Math.max(0, Math.min(1, ft.life));
    if (ft.life <= 0 || !Number.isFinite(ft.x) || !Number.isFinite(ft.y)) {
      floatingTexts.splice(i, 1);
    }
  }

  if (particles.length > MAX_PARTICLES) {
    particles = particles.slice(particles.length - MAX_PARTICLES);
  }
  if (floatingTexts.length > MAX_FLOATING_TEXTS) {
    floatingTexts = floatingTexts.slice(floatingTexts.length - MAX_FLOATING_TEXTS);
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D): void {
  for (const p of particles) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.5, p.radius), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const ft of floatingTexts) {
    if (!ft || !Number.isFinite(ft.x) || !Number.isFinite(ft.y)) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.alpha));
    ctx.fillStyle = ft.color;
    ctx.shadowColor = ft.color;
    ctx.shadowBlur = 6;
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

export function clearParticles(): void {
  particles = [];
  floatingTexts = [];
}
