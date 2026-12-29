// game/src/renderer.ts
import { Crystal, Shard, Ripple } from './types';
import { drawParticles, updateParticles } from './particles';
import { PlayerState } from './types';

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
    for (let i = 0; i < 35; i++) {
      dustParticles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.2,
        vy: (Math.random() - 0.5) * 0.2,
        radius: 1 + Math.random() * 2,
        alpha: 0.15 + Math.random() * 0.3,
      });
    }
  }
}

export function renderGameScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  crystals: Crystal[],
  shards: Shard[],
  ripples: Ripple[],
  laserTrail: { x1: number; y1: number; x2: number; y2: number; alpha: number; color?: string }[],
  cursorX: number,
  cursorY: number,
  auraRadius: number,
  isMouseDown: boolean,
  combo: number,
  comboMult: number,
  playerState: PlayerState,
  roundDurationMs: number,
  elapsed: number,
  running: boolean
): void {
  updateParticles();
  initDust(width, height);

  // Background fill
  ctx.fillStyle = '#070a14';
  ctx.fillRect(0, 0, width, height);

  // Ambient grid
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)';
  ctx.lineWidth = 1;
  const gridSize = Math.max(50, Math.floor(Math.min(width, height) / 10));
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

  // Ambient dust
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

  // Draw Cursor Harvester Aura
  if (Number.isFinite(cursorX) && Number.isFinite(cursorY)) {
    ctx.save();
    const auraGradient = ctx.createRadialGradient(cursorX, cursorY, auraRadius * 0.2, cursorX, cursorY, auraRadius);
    auraGradient.addColorStop(0, 'rgba(56, 189, 248, 0.15)');
    auraGradient.addColorStop(0.7, 'rgba(56, 189, 248, 0.05)');
    auraGradient.addColorStop(1, 'rgba(56, 189, 248, 0)');

    ctx.fillStyle = auraGradient;
    ctx.beginPath();
    ctx.arc(cursorX, cursorY, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isMouseDown ? 'rgba(56, 189, 248, 0.9)' : 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = isMouseDown ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(cursorX, cursorY, auraRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Small glowing crosshair center
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cursorX - 6, cursorY);
    ctx.lineTo(cursorX + 6, cursorY);
    ctx.moveTo(cursorX, cursorY - 6);
    ctx.lineTo(cursorX, cursorY + 6);
    ctx.stroke();
    ctx.restore();
  }

  // Draw glowing refraction laser trails (tactile momentum juice)
  for (let i = laserTrail.length - 1; i >= 0; i--) {
    const t = laserTrail[i];
    if (!t) {
      laserTrail.splice(i, 1);
      continue;
    }
    t.alpha -= 0.06;
    if (t.alpha <= 0 || !Number.isFinite(t.alpha)) {
      laserTrail.splice(i, 1);
      continue;
    }
    ctx.save();
    const safeAlpha = Math.max(0, Math.min(1, t.alpha));
    const trailColor = t.color || '#38bdf8';

    // Outer glow pass
    ctx.strokeStyle = trailColor;
    ctx.shadowColor = trailColor;
    ctx.shadowBlur = 12;
    ctx.globalAlpha = safeAlpha * 0.6;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();

    // Inner bright core pass
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = 4;
    ctx.globalAlpha = safeAlpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();

    ctx.restore();
  }
  if (laserTrail.length > 50) {
    laserTrail = laserTrail.slice(laserTrail.length - 50);
  }

  // Draw Crystals (Large geometric polygons with HP bars)
  for (const c of crystals) {
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rotation);

    ctx.beginPath();
    const sides = Math.max(3, Math.min(8, Math.floor(c.sides)));
    for (let s = 0; s < sides; s++) {
      const angle = (s / sides) * Math.PI * 2;
      const px = Math.cos(angle) * c.radius;
      const py = Math.sin(angle) * c.radius;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    if (c.flashTimer > 0) {
      ctx.fillStyle = '#ffffff';
      c.flashTimer -= 0.016;
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    }
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = c.flashTimer > 0 ? '#ffffff' : (c.color || '#38bdf8');
    ctx.shadowColor = c.color || '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();

    // HP Ring / Bar above crystal
    if (c.hp < c.maxHp) {
      ctx.save();
      const barW = c.radius * 1.6;
      const barH = 4;
      const barX = c.x - barW / 2;
      const barY = c.y - c.radius - 10;
      const hpPct = Math.max(0, Math.min(1, c.hp / c.maxHp));

      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = c.color || '#38bdf8';
      ctx.fillRect(barX, barY, barW * hpPct, barH);
      ctx.restore();
    }
  }

  // Draw Shards (Magnetic loot)
  for (const s of shards) {
    if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
    ctx.save();
    ctx.fillStyle = s.color || '#facc15';
    ctx.shadowColor = s.color || '#facc15';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // Draw ripples (Shockwave rings)
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    if (!rp || !Number.isFinite(rp.x) || !Number.isFinite(rp.y)) {
      ripples.splice(i, 1);
      continue;
    }
    rp.radius += 6;
    rp.alpha -= 0.045;
    if (rp.alpha <= 0 || !Number.isFinite(rp.alpha)) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, Math.max(1, rp.radius), 0, Math.PI * 2);
    const safeAlpha = Math.max(0, Math.min(1, rp.alpha));
    ctx.strokeStyle = rp.color || `rgba(56, 189, 248, ${safeAlpha.toFixed(2)})`;
    ctx.shadowColor = rp.color || '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
  if (ripples.length > 40) {
    ripples = ripples.slice(ripples.length - 40);
  }

  // Draw particle bursts & floating texts
  drawParticles(ctx);

  // --- Safe Top HUD Layout & Round Timer Progress Bar (Mobile Overlap Fix) ---
  const isNarrow = width < 520;
  const topBarY = Math.min(28, height * 0.035);

  // Compute safe available center width between left margin (12px) and Upgrades button on right
  const btnW = isNarrow ? 92 : 100;
  const rightButtonRightEdge = width - 12;
  const rightButtonLeftEdge = rightButtonRightEdge - btnW;
  const leftMargin = 12;
  const availableHudWidth = Math.max(120, rightButtonLeftEdge - leftMargin - 16);
  const hudCenterX = leftMargin + availableHudWidth / 2;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const safeShards = Number.isFinite(playerState.shards) ? Math.max(0, Math.floor(playerState.shards)) : 0;

  // Crisp Shards Counter (Strictly constrained within availableHudWidth to prevent mobile overlap)
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 16 : 22}px system-ui, sans-serif`;
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 8;
  ctx.fillText(`${safeShards} Shards`, hudCenterX, topBarY, availableHudWidth);
  ctx.shadowBlur = 0;

  // Integrated Visual Progress Bar & Timer below currency
  if (running) {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    const progress = Math.max(0, Math.min(1, elapsed / roundDurationMs));

    const barW = Math.min(availableHudWidth, 200);
    const barH = 6;
    const barX = hudCenterX - barW / 2;
    const barY = topBarY + 22;

    // Track background
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(barX, barY, barW, barH, 3);
    } else {
      ctx.rect(barX, barY, barW, barH);
    }
    ctx.fill();

    // Progress fill
    const fillRatio = Math.max(0, Math.min(1, 1 - progress));
    ctx.fillStyle = fillRatio > 0.25 ? '#34d399' : '#f87171';
    ctx.shadowColor = fillRatio > 0.25 ? '#34d399' : '#f87171';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(barX, barY, barW * fillRatio, barH, 3);
    } else {
      ctx.rect(barX, barY, barW * fillRatio, barH);
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    // Timer & Combo text below progress bar with scaling combo indicator juice
    ctx.fillStyle = '#facc15';
    const comboScaleBonus = combo > 1 ? Math.min(4, combo * 0.5) : 0;
    ctx.font = `700 ${Math.round((isNarrow ? 10 : 12) + comboScaleBonus)}px system-ui, sans-serif`;
    let subText = `TIME: ${remaining.toFixed(1)}s`;
    if (combo > 1) {
      subText += ` | COMBO x${comboMult.toFixed(1)}`;
    }
    ctx.fillText(subText, hudCenterX, barY + 10, availableHudWidth);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = `600 ${isNarrow ? 10 : 12}px system-ui, sans-serif`;
    ctx.fillText('ROUND COMPLETE - HARVESTING SHOCKWAVE', hudCenterX, topBarY + 26, availableHudWidth);
  }

  // --- High-Contrast Neon UPGRADES Button (Desktop & Mobile Touch Optimized) ---
  const btnH = 36;
  const btnX = rightButtonLeftEdge;
  const btnY = 14;

  ctx.save();
  // Vibrant glowing neon background fill
  const btnGradient = ctx.createLinearGradient(btnX, btnY, btnX, btnY + btnH);
  btnGradient.addColorStop(0, '#1e293b');
  btnGradient.addColorStop(1, '#0f172a');
  ctx.fillStyle = btnGradient;

  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(btnX, btnY, btnW, btnH, 8);
  } else {
    ctx.rect(btnX, btnY, btnW, btnH);
  }
  ctx.fill();

  // High contrast glowing neon border
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#38bdf8';
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 12;
  ctx.stroke();

  // Button text
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 6;
  ctx.font = `700 ${isNarrow ? 12 : 13}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚡ UPGRADES', btnX + btnW / 2, btnY + btnH / 2, btnW);
  ctx.restore();
}
