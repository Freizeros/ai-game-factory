import { RoundManager } from '../round';
import { balance } from '../state';

export function renderHUD(ctx: CanvasRenderingContext2D, width: number, round: RoundManager, prestigeLevel: number): void {
  // Top safe area background bar (height 56px, clamp to width)
  ctx.fillStyle = 'rgba(26, 26, 46, 0.9)';
  ctx.fillRect(0, 0, width, 56);

  // 1. Currency (Top-Left)
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#ffcc00';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const coinStr = `💰 Rnd Ctr`;
  ctx.fillText(coinStr, 16, 28, 110);

  // Timer (Center-Left / distinct position to prevent overlapping rage meter on 390px mobile width)
  const mins = Math.floor(round.timeRemaining / 60);
  const secs = Math.floor(round.timeRemaining % 60);
  const timeStr = `⏱️ ${mins}:${secs < 10 ? '0' : ''}${secs}`;
  
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(timeStr, 95, 28, 80);

  // 2. Cartoon Rage Meter (Center-Top, clamped size for 390px safety)
  const barWidth = Math.min(width * 0.36, 170);
  const barHeight = 20;
  const barX = width / 2 - barWidth / 2 + 30;
  const barY = 18;

  ctx.fillStyle = '#162447';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 10);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e43f5a';
  ctx.stroke();

  const fillRatio = Math.min(1, round.target.rage / round.target.maxRage);
  const fillW = Math.max(0, (barWidth - 4) * fillRatio);
  if (fillW > 0) {
    const rageGrad = ctx.createLinearGradient(barX, barY, barX + barWidth, barY);
    rageGrad.addColorStop(0, '#ffcc00');
    rageGrad.addColorStop(1, '#e43f5a');
    ctx.fillStyle = rageGrad;
    ctx.beginPath();
    ctx.roundRect(barX + 2, barY + 2, fillW, barHeight - 4, 8);
    ctx.fill();
  }

  ctx.font = 'bold 11px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`RAGE: ${Math.round(round.target.rage)}%`, barX + barWidth / 2, barY + barHeight / 2, barWidth);

  // 3. Prestige Badge (Top-Right)
  if (prestigeLevel > 0) {
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#a855f7';
    ctx.textAlign = 'right';
    ctx.fillText(`🌟 P.${prestigeLevel}`, width - 16, 28, 70);
  } else {
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#68d391';
    ctx.textAlign = 'right';
    ctx.fillText(`${balance.currencyName}`, width - 16, 28, 80);
  }

  // Combo Badge if active
  if (round.comboCount > 1) {
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'center';
    ctx.fillText(`🔥 ${round.comboCount}x COMBO`, width / 2, 48, 140);
  }
}
