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

  // Safe top HUD banner (y <= 56)
  const isNarrow = width < 520;
  const topBarY = Math.min(42, height * 0.06);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Currency label top center
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 20 : 24}px system-ui, sans-serif`;
  ctx.fillText(`${playerState.shards} ${balance.currencyName}`, width / 2, topBarY, width - 24);

  // Timer label right below currency
  if (running) {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    ctx.fillStyle = '#facc15';
    ctx.font = `600 ${isNarrow ? 14 : 16}px system-ui, sans-serif`;
    ctx.fillText(`Round Timer: ${remaining.toFixed(1)}s`, width / 2, topBarY + 30, width - 24);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = `600 ${isNarrow ? 14 : 16}px system-ui, sans-serif`;
    ctx.fillText('Round Over (Shockwave)', width / 2, topBarY + 30, width - 24);
  }
}
