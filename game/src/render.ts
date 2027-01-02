import { RoundManager } from './round';
import { renderTarget } from './entities/target';
import { renderParticles, spawnPrankImpactParticles } from './particles';
import { getScreenShakeOffset } from './screenShake';
import { renderHUD } from './ui/hud';
import { renderDollhouse } from './dollhouseArt';
import { PlayerController } from './player';
import { spawnCurrencyNumber } from './ui/floatingNumbers';

export function renderRound(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  round: RoundManager,
  player?: PlayerController,
  prestigeLevel: number = 0
): void {
  const shake = getScreenShakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);

  renderDollhouse(ctx, width, height, {
    activeHidingSpot: player?.activeHidingSpotId || undefined
  });

  renderTarget(ctx, round.target, width, height);

  if (player) player.render(ctx, width, height);

  // Trigger impact particles and floating numbers if a trap was recently triggered
  if (round.lastTriggeredTrap) {
    spawnPrankImpactParticles(round.particles, round.target.x, round.target.y, 20, true);
    spawnCurrencyNumber(round.floatingTexts, round.target.x, round.target.y, 100);
    round.lastTriggeredTrap = null;
  }

  // Particles and Floating Numbers rendered above background/entities but below HUD
  renderParticles(ctx, round.particles);

  for (const ft of round.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.font = `bold ${ft.size}px sans-serif`;
    ctx.fillStyle = ft.color;
    ctx.textAlign = 'center';
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  renderHUD(ctx, width, round, prestigeLevel);
  ctx.restore();
}
