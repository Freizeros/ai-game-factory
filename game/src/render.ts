import { RoundManager } from './round';
import { renderTarget } from './entities/target';
import { renderParticles } from './particles';
import { getScreenShakeOffset } from './screenShake';
import { renderHUD } from './ui/hud';
import { renderDollhouse } from './dollhouseArt';
import { PlayerController } from './player';

export function renderRound(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  round: RoundManager,
  player?: PlayerController,
  prestigeLevel: number = 0
): void {
  // Screen shake offset
  const shake = getScreenShakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);

  // 1. Render 2.0 4-Room Dollhouse Arena (Karen's House)
  renderDollhouse(ctx, width, height, {
    activeHidingSpot: player?.activeHidingSpotId || undefined
  });

  // 2. Render Karen Target AI with Vision Cone
  renderTarget(ctx, round.target, width, height);

  // 3. Render Prankster Sprite cleanly on top of rooms
  if (player) {
    player.render(ctx, width, height);
  }

  // 4. Flying Prank Props along Arcs with Comic Icons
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

  // 5. Particles
  renderParticles(ctx, round.particles);

  // 6. Spiky Comic-Book Starburst Pop-ups & Floating Text Numbers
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

  // 7. Top Safe Margin HUD
  renderHUD(ctx, width, round, prestigeLevel);

  ctx.restore(); // restore screen shake
}
