import { RoundManager } from '../round';

export function renderHUD(ctx: CanvasRenderingContext2D, width: number, height: number, round: RoundManager, prestigeLevel: number): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Karma: ${Math.floor(round.target.rage)}`, 20, 40);
  ctx.textAlign = 'right';
  ctx.fillText(`Rage: ${Math.floor(round.target.rage)}`, width - 20, 40);
  ctx.restore();
}
