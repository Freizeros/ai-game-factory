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

  // Draw laser trails
  for (const t of laserTrail) {
    t.alpha -= 0.05;
    if (t.alpha > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${t.alpha.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw crystals
  for (const c of crystals) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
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
    rp.radius += 5;
    rp.alpha -= 0.04;
    if (rp.alpha <= 0) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 189, 248, ${rp.alpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Draw particle bursts & floating texts
  drawParticles(ctx);

  // HUD
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) * 0.16;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${Math.max(18, Math.floor(Math.min(width, height) * 0.045))}px system-ui, sans-serif`;
  ctx.fillText('PRISM SURGE', cx, cy - r - 48, width - 24);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${Math.max(28, Math.floor(r * 0.55))}px system-ui, sans-serif`;
  ctx.fillText(`${playerState.shards} ${balance.currencyName}`, cx, cy, width - 24);

  if (running) {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    ctx.fillStyle = '#facc15';
    ctx.font = `600 ${Math.max(20, Math.floor(r * 0.35))}px system-ui, sans-serif`;
    ctx.fillText(`Round: ${remaining.toFixed(1)}s`, cx, cy + r + 50, width - 24);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = `600 ${Math.max(20, Math.floor(r * 0.35))}px system-ui, sans-serif`;
    ctx.fillText('Round Over', cx, cy + r + 50, width - 24);
  }
}
