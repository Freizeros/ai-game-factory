// game/src/renderer.ts
import { Crystal, Ripple } from './types';
import { drawParticles, updateParticles } from './particles';
import { balance } from './state';
import { PlayerState } from './types';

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

  // Background
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, width, height);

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

  // Draw crystals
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
    const safeAlpha = Math.max(0, Math.min(1, rp.alpha));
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

  // Safe top HUD banner (y <= 56)
  const isNarrow = width < 520;
  const topBarY = Math.min(42, height * 0.06);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const safeShards = Number.isFinite(playerState.shards) ? Math.max(0, Math.floor(playerState.shards)) : 0;

  // Currency label top center
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 20 : 24}px system-ui, sans-serif`;
  ctx.fillText(`${safeShards} ${balance.currencyName}`, width / 2, topBarY, Math.max(50, width - 24));

  // Timer label right below currency
  if (running) {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    ctx.fillStyle = '#facc15';
    ctx.font = `600 ${isNarrow ? 14 : 16}px system-ui, sans-serif`;
    ctx.fillText(`Round Timer: ${remaining.toFixed(1)}s`, width / 2, topBarY + 30, Math.max(50, width - 24));
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = `600 ${isNarrow ? 14 : 16}px system-ui, sans-serif`;
    ctx.fillText('Round Over (Shockwave)', width / 2, topBarY + 30, Math.max(50, width - 24));
  }
}
