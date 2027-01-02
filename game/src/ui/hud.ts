import { RoundManager } from '../round';
import { setLure } from '../entities/target';

export function renderHUD(ctx: CanvasRenderingContext2D, width: number, height: number, round: RoundManager, prestigeLevel: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Karma: ${Math.floor(round.target.rage)}`, 20, 40);

  const btnW = 120;
  const btnH = 56;
  const btnX = width - btnW - 20;
  const btnY = 20;

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(btnX, btnY, btnW, btnH, 12);
  ctx.fill();
  
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Psst!', btnX + btnW / 2, btnY + btnH / 2 + 6);
}
