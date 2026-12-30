// Particle System for Karma World Pranks
// Procedural particles with typed shapes, color from balance, respects reduced motion

import { balance } from './state';

export type ParticleShape = 'circle' | 'square' | 'triangle' | 'star' | 'confetti';

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: ParticleShape;
  rotation: number;
  rotationSpeed: number;
  gravity: number;
  fadeRate: number;
}

let nextParticleId = 1;
const MAX_PARTICLES = 120;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
function prefersReducedMotion(): boolean {
  return reducedMotionQuery.matches;
}

function randomColorFromPalette(): string {
  // Colors inspired by balance.json palette: retro pastel cartoon
  const palette = [
    '#ffcc00', // gold/yellow
    '#e43f5a', // rage red
    '#33ccff', // cyan
    '#ff9900', // orange
    '#68d391', // green
    '#ff6b9d', // pink
    '#a855f7', // purple
    '#ffffff', // white
  ];
  return palette[Math.floor(Math.random() * palette.length)];
}

function randomShape(): ParticleShape {
  const shapes: ParticleShape[] = ['circle', 'square', 'triangle', 'star', 'confetti'];
  return shapes[Math.floor(Math.random() * shapes.length)];
}

export function spawnPrankImpactParticles(
  particles: Particle[],
  x: number,
  y: number,
  count: number = 15,
  isCrit: boolean = false
): void {
  if (prefersReducedMotion()) return;
  if (particles.length >= MAX_PARTICLES) return;

  const actualCount = Math.min(count, MAX_PARTICLES - particles.length);
  for (let i = 0; i < actualCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 120;
    const life = 0.5 + Math.random() * 0.6;
    particles.push({
      id: nextParticleId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      life,
      maxLife: life,
      size: isCrit ? 6 + Math.random() * 4 : 4 + Math.random() * 3,
      color: isCrit ? '#ff3366' : randomColorFromPalette(),
      shape: randomShape(),
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 8,
      gravity: 200 + Math.random() * 100,
      fadeRate: 1.5 + Math.random() * 0.5
    });
  }
}

export function spawnFinaleParticles(
  particles: Particle[],
  x: number,
  y: number,
  count: number = 60
): void {
  if (prefersReducedMotion()) return;
  if (particles.length >= MAX_PARTICLES) return;

  const actualCount = Math.min(count, MAX_PARTICLES - particles.length);
  for (let i = 0; i < actualCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 80 + Math.random() * 200;
    const life = 0.8 + Math.random() * 1.0;
    particles.push({
      id: nextParticleId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life,
      maxLife: life,
      size: 5 + Math.random() * 5,
      color: randomColorFromPalette(),
      shape: randomShape(),
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 12,
      gravity: 150 + Math.random() * 150,
      fadeRate: 1.0 + Math.random() * 0.5
    });
  }
}

export function spawnPurchaseParticles(
  particles: Particle[],
  x: number,
  y: number
): void {
  if (prefersReducedMotion()) return;
  if (particles.length >= MAX_PARTICLES) return;

  const count = Math.min(12, MAX_PARTICLES - particles.length);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 80;
    const life = 0.4 + Math.random() * 0.4;
    particles.push({
      id: nextParticleId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life,
      maxLife: life,
      size: 3 + Math.random() * 3,
      color: '#ffcc00',
      shape: 'star',
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 6,
      gravity: 100,
      fadeRate: 2.0
    });
  }
}

export function spawnPrestigeParticles(
  particles: Particle[],
  x: number,
  y: number
): void {
  if (prefersReducedMotion()) return;
  if (particles.length >= MAX_PARTICLES) return;

  const count = Math.min(30, MAX_PARTICLES - particles.length);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 100 + Math.random() * 150;
    const life = 1.0 + Math.random() * 0.8;
    particles.push({
      id: nextParticleId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 80,
      life,
      maxLife: life,
      size: 6 + Math.random() * 4,
      color: '#a855f7',
      shape: 'star',
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 10,
      gravity: 120,
      fadeRate: 0.8
    });
  }
}

export function updateParticles(particles: Particle[], dt: number): void {
  if (prefersReducedMotion()) {
    particles.length = 0;
    return;
  }
  dt = Math.min(dt, 0.1);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.rotation += p.rotationSpeed * dt;
    p.vx *= 0.99;
  }
}

function drawShape(ctx: CanvasRenderingContext2D, p: Particle): void {
  const alpha = Math.max(0, p.life / p.maxLife);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = p.color;
  ctx.strokeStyle = p.color;
  ctx.lineWidth = 2;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);

  const s = p.size;
  switch (p.shape) {
    case 'circle':
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'square':
      ctx.fillRect(-s, -s, s * 2, s * 2);
      break;
    case 'triangle':
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.866, s * 0.5);
      ctx.lineTo(-s * 0.866, s * 0.5);
      ctx.closePath();
      ctx.fill();
      break;
    case 'star':
      drawStar(ctx, 0, 0, 5, s, s * 0.4);
      break;
    case 'confetti':
      ctx.fillRect(-s * 0.5, -s * 0.5, s, s * 1.5);
      break;
  }
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
): void {
  let rot = -Math.PI / 2;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    const x = cx + Math.cos(rot) * outerRadius;
    const y = cy + Math.sin(rot) * outerRadius;
    ctx.lineTo(x, y);
    rot += step;
    const x2 = cx + Math.cos(rot) * innerRadius;
    const y2 = cy + Math.sin(rot) * innerRadius;
    ctx.lineTo(x2, y2);
    rot += step;
  }
  ctx.closePath();
  ctx.fill();
}

export function renderParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  if (prefersReducedMotion()) return;
  for (const p of particles) {
    drawShape(ctx, p);
  }
  ctx.globalAlpha = 1;
}

export function clearParticles(particles: Particle[]): void {
  particles.length = 0;
}
