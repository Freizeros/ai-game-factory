import { RoundManager } from './round';
import { renderParticles } from './particles';
import { getScreenShakeOffset } from './screenShake';
import { renderHUD } from './ui/hud';
import { renderDollhouse } from './dollhouseArt';

export function renderRound(ctx: CanvasRenderingContext2D, width: number, height: number, round: RoundManager, prestigeLevel: number = 0): void {
  // Screen shake offset
  const shake = getScreenShakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);

  // 1. Render 2.0 4-Room Dollhouse Arena (Karen's House)
  renderDollhouse(ctx, width, height, {
    activeHidingSpot: undefined
  });

  // 2. Flying Prank Props along Arcs with Comic Icons (Airhorn, Pie, Banana Peel, Rubber Chicken, Whoopee Cushion)
  for (const p of round.pranks) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.scale, p.scale);
    ctx.font = '28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let icon = '🔨';
    if (p.type === 'confetti') icon = '🎉';
    if (p.type === 'horn') icon = '📯';
    if (p.type === 'megaphone') icon = '📢';
    ctx.fillText(icon, 0, 0);
    ctx.restore();
  }

  // 3. Particles (render before floating texts for layering)
  renderParticles(ctx, round.particles);

  // 4. Spiky Comic-Book Starburst Pop-ups & Floating Text Numbers
  for (const ft of round.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.font = `bold ${ft.size}px sans-serif`;
    ctx.fillStyle = ft.color;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(ft.text, ft.x, ft.y, 250);
    ctx.fillText(ft.text, ft.x, ft.y, 250);
    ctx.restore();
  }

  // 5. Top Safe Margin HUD
  renderHUD(ctx, width, round, prestigeLevel);

  ctx.restore(); // restore screen shake
}
