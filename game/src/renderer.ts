// game/src/renderer.ts
import { Crystal, Ripple } from './types';
import { drawParticles, updateParticles } from './particles';
import { balance } from './state';
import { PlayerState } from './types';

// Ambient dust particles for playing field background
interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

let dustParticles: DustParticle[] = [];

function initDust(width: number, height: number): void {
  if (dustParticles.length === 0) {
    for (let i = 0; i < 40; i++) {
      dustParticles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        radius: 1 + Math.random() * 2,
        alpha: 0.15 + Math.random() * 0.35,
      });
    }
  }
}

export function renderGameScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  crystals: Crystal[],
  ripples: Ripple[],
  laserTrail: { x1: number; y1: number; x2: number; y2: number; alpha: number }[],
  playerState: PlayerState,
  roundDurationMs: number,
  elapsed: number,
  running: boolean
): void {
  // Update and draw particles
  updateParticles();
  initDust(width, height);

  // Background deep space fill
  ctx.fillStyle = '#070a14';
  ctx.fillRect(0, 0, width, height);

  // Draw ambient background grid & nebula vectors
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)';
  ctx.lineWidth = 1;
  const gridSize = Math.max(40, Math.floor(Math.min(width, height) / 10));
  for (let x = 0; x < width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Draw glowing ambient dust particles
  for (const dp of dustParticles) {
    dp.x += dp.vx;
    dp.y += dp.vy;
    if (dp.x < 0) dp.x = width;
    if (dp.x > width) dp.x = 0;
    if (dp.y < 0) dp.y = height;
    if (dp.y > height) dp.y = 0;

    ctx.fillStyle = `rgba(56, 189, 248, ${dp.alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(dp.x, dp.y, dp.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Draw laser trails with sanitization
  for (let i = laserTrail.length - 1; i >= 0; i--) {
    const t = laserTrail[i];
    if (!t) {
      laserTrail.splice(i, 1);
      continue;
    }
    t.alpha -= 0.05;
    if (t.alpha <= 0 || !Number.isFinite(t.alpha)) {
      laserTrail.splice(i, 1);
      continue;
    }
    ctx.save();
    const safeAlpha = Math.max(0, Math.min(1, t.alpha));
    ctx.strokeStyle = `rgba(56, 189, 248, ${safeAlpha.toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    ctx.restore();
  }
  if (laserTrail.length > 50) {
    laserTrail = laserTrail.slice(laserTrail.length - 50);
  }

  // Draw crystals (clamped strictly within playable area bounds)
  for (const c of crystals) {
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2, c.radius), 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();
    ctx.restore();
  }

  // Draw ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    if (!rp || !Number.isFinite(rp.x) || !Number.isFinite(rp.y)) {
      ripples.splice(i, 1);
      continue;
    }
    rp.radius += 5;
    rp.alpha -= 0.04;
    if (rp.alpha <= 0 || !Number.isFinite(rp.alpha)) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, Math.max(1, rp.radius), 0, Math.PI * 2);
    const safeAlpha = Math.max
(0, Math.min(1, rp.alpha));
    ctx.strokeStyle = `rgba(56, 189, 248, ${safeAlpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  if (ripples.length > 50) {
    ripples = ripples.slice(ripples.length - 50);
  }

  // Draw particle bursts & floating texts
  drawParticles(ctx);

  // Safe top HUD banner (strictly constrained to y <= 56, never overlapping central game objects)
  const isNarrow = width < 520;
  const topBarY = Math.min(36, height * 0.05);
  const maxWidth = Math.max(80, width - 24);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const safeShards = Number.isFinite(playerState.shards) ? Math.max(0, Math.floor(playerState.shards)) : 0;

  // Currency label top center
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 18 : 22}px system-ui, sans-serif`;
  ctx.fillText(`${safeShards} ${balance.currencyName}`, width / 2, topBarY, maxWidth);

  // Timer label right below currency inside safe top margin
  if (running) {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    ctx.fillStyle = '#facc15';
    ctx.font = `600 ${isNarrow ? 13 : 15}px system-ui, sans-serif`;
    ctx.fillText(`Round Timer: ${remaining.toFixed(1)}s`, width / 2, topBarY + 26, maxWidth);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = `600 ${isNarrow ? 13 : 15}px system-ui, sans-serif`;
    ctx.fillText('Round Over (Shockwave)', width / 2, topBarY + 26, maxWidth);
  }
}
