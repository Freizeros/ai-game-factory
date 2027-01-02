import { RoundManager } from '../round';
import { balance } from '../state';

export function renderHUD(ctx: CanvasRenderingContext2D, width: number, round: RoundManager, prestigeLevel: number): void {
  // Top safe area background bar (height 56px, clamp to width)
  ctx.fillStyle = 'rgba(26, 26, 46, 0.95)';
  ctx.fillRect(0, 0, width, 56);

  // Divider line under HUD bar
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(width, 56);
  ctx.stroke();

  // 1. Currency & Timer (Top-Left, carefully spaced to avoid overlap on 390px mobile)
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#ffcc00';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('💰 Ctr', 14, 20, 55);

  const mins = Math.floor(round.timeRemaining / 60);
  const secs = Math.floor(round.timeRemaining % 60);
  const timeStr = `⏱️ ${mins}:${secs < 10 ? '0' : ''}${secs}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(timeStr, 14, 38, 70);

  // 2. Cartoon Rage Meter (Center-Top, sized safely for 390px mobile width)
  const barWidth = Math.min(width * 0.32, 140);
  const barHeight = 18;
  const barX = width / 2 - barWidth / 2 + 15;
  const barY = 19;

  ctx.fillStyle = '#162447';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 9);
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
    ctx.roundRect(barX + 2, barY + 2, fillW, barHeight - 4, 7);
    ctx.fill();
  }

  ctx.font = 'bold 10px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`RAGE: ${Math.round(round.target.rage)}%`, barX + barWidth / 2, barY + barHeight / 2, barWidth);

  // 3. Prestige / Currency Badge (Top-Right, spaced securely)
  ctx.font = 'bold 11px sans-serif';
  if (prestigeLevel > 0) {
    ctx.fillStyle = '#a855f7';
    ctx.textAlign = 'right';
    ctx.fillText(`🌟 P.${prestigeLevel}`, width - 12, 28, 65);
  } else {
    ctx.fillStyle = '#68d391';
    ctx.textAlign = 'right';
    ctx.fillText(`${balance.currencyName}`, width - 12, 28, 75);
  }

  // Combo Badge if active (below top bar)
  if (round.comboCount > 1) {
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'center';
    ctx.fillText(`🔥 ${round.comboCount}x COMBO`, width / 2, 68, 130);
  }
}
