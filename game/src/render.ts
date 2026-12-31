import { RoundManager } from './round';
import { FloatingText } from './entities/prankster';
import { renderParticles } from './particles';
import { getScreenShakeOffset } from './screenShake';
import { renderHUD } from './ui/hud';
import { renderSceneArt } from './sceneArt';
import { renderCharacter } from './characterArt';

export function renderRound(ctx: CanvasRenderingContext2D, width: number, height: number, round: RoundManager, prestigeLevel: number = 0): void {
  // Screen shake offset
  const shake = getScreenShakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);

  // 1. Cartoon Neighborhood Background & Stage Art
  renderSceneArt(ctx, width, height, performance.now() * 0.001);

  const target = round.target;

  // 2. Expressive Cartoon Target Character with Rage Art & Animations
  renderCharacter(ctx, target, performance.now() * 0.001);

  // 3. Speech Bubble / Joke Quote (Clamped width)
  const bubbleMaxWidth = Math.min(width - 40, 320);
  ctx.font = 'bold 14px sans-serif';
  const textMetrics = ctx.measureText(target.speechBubble);
  const bubbleW = Math.min(bubbleMaxWidth, textMetrics.width + 30);
  const bubbleH = 36;
  const bubbleX = target.x - bubbleW / 2;
  const bubbleY = target.y - target.height / 2 - 75;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.roundRect(bubbleX, bubbleY, bubbleW, bubbleH, 10);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1a1a2e';
  ctx.stroke();

  // Speech bubble pointer triangle
  ctx.beginPath();
  ctx.moveTo(target.x - 8, bubbleY + bubbleH);
  ctx.lineTo(target.x + 8, bubbleY + bubbleH);
  ctx.lineTo(target.x, bubbleY + bubbleH + 10);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1a1a2e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(target.speechBubble, target.x, bubbleY + bubbleH / 2, bubbleW - 16);

  // 4. Flying Prank Props along Arcs with Comic Icons (Airhorn, Pie, Banana Peel, Rubber Chicken, Whoopee Cushion)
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

  // 5. Particles (render before floating texts for layering)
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
