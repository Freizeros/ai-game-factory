import { RoundManager } from './round';
import { renderTarget } from './entities/target';
import { renderParticles } from './particles';
import { getScreenShakeOffset } from './screenShake';
import { renderHUD } from './ui/hud';
import { renderDollhouse } from './dollhouseArt';
import { PlayerController } from './player';
import { renderCharacter } from './characterArt';
import { renderArmedTrapGlow } from './traps';
import { TRAP_TARGET_ITEMS, HOUSE_ROOMS, getHouseRect } from './houseMap';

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
  if (player) renderCharacter(ctx, player as any, round.timeElapsed);

  const house = getHouseRect(width, height);
  for (const trap of round.armedTraps) {
    if (trap.armed) {
      const item = TRAP_TARGET_ITEMS.find(t => t.id === trap.targetItemId);
      const room = HOUSE_ROOMS.find(r => r.id === trap.roomId);
      if (item && room) {
        const r = room.rect(house);
        renderArmedTrapGlow(ctx, r.x + item.x + item.width/2, r.y + item.y + item.height/2, round.timeElapsed);
      }
    }
  }

  renderParticles(ctx, round.particles);
  renderHUD(ctx, width, height, round, prestigeLevel);
  ctx.restore();
}
