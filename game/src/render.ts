import { RoundManager } from './round';
import { FloatingText } from './entities/prankster';
import { renderParticles } from './particles';
import { getScreenShakeOffset } from './screenShake';

export function renderRound(ctx: CanvasRenderingContext2D, width: number, height: number, round: RoundManager): void {
  // Screen shake offset
  const shake = getScreenShakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);

  // 1. Background (retro pastel stage gradient)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#162447');
  bgGrad.addColorStop(0.5, '#1f4068');
  bgGrad.addColorStop(1, '#1a1a2e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Stage floor / backdrop accents
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.fillRect(0, height * 0.65, width, height * 0.35);

  const target = round.target;

  // 2. Target Character (Cartoon squash & stretch)
  ctx.save();
  ctx.translate(target.x, target.y);
  ctx.scale(target.squashX, target.squashY);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, target.height / 2 + 10, target.width * 0.4, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body suit / torso
  ctx.fillStyle = target.archetype === 'corporate_boss' ? '#e43f5a' : target.archetype === 'annoying_tourist' ? '#e8a87c' : '#e28743';
  ctx.beginPath();
  ctx.roundRect(-target.width / 2, -target.height / 2 + 30, target.width, target.height - 40, 20);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#fff';
  ctx.stroke();

  // Head
  ctx.fillStyle = '#ffdbac';
  ctx.beginPath();
  ctx.arc(0, -target.height / 2 + 25, 45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Angry Eyes & Eyebrows
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(-15, -target.height / 2 + 20, 6, 0, Math.PI * 2);
  ctx.arc(15, -target.height / 2 + 20, 6, 0, Math.PI * 2);
  ctx.fill();

  // Angry angled eyebrows
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-28, -target.height / 2 + 8);
  ctx.lineTo(-5, -target.height / 2 + 22);
  ctx.moveTo(28, -target.height / 2 + 8);
  ctx.lineTo(5, -target.height / 2 + 22);
  ctx.stroke();

  // Frustrated Mouth
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -target.height / 2 + 45, 14, Math.PI, 0, false);
  ctx.stroke();

  ctx.restore();

  // 3. Speech Bubble / Joke Quote (Clamped width)
  const bubbleMaxWidth = Math.min(width - 40, 320);
  ctx.font = 'bold 14px sans-serif';
  const textMetrics = ctx.measureText(target.speechBubble);
  const bubbleW = Math.min(bubbleMaxWidth, textMetrics.width + 30);
  const bubbleH = 36;
  const bubbleX = target.x - bubbleW / 2;
  const bubbleY = target.y - target.height / 2 - 65;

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

  // 4. Pranks Flying / Animating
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

  // 6. Floating Comic Texts / Numbers
  for (const ft of round.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.font = `bold ${ft.size}px sans-serif`;
    ctx.fillStyle = ft.color;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.strokeText(ft.text, ft.x, ft.y, 250);
    ctx.fillText(ft.text, ft.x, ft.y, 250);
    ctx.restore();
  }

  // 7. Top Safe Margin HUD (y <= 56)
  renderHUD(ctx, width, round);

  ctx.restore(); // restore screen shake
}

function renderHUD(ctx: CanvasRenderingContext2D, width: number, round: RoundManager): void {
  // Top safe area background bar
  ctx.fillStyle = 'rgba(26, 26, 46, 0.85)';
  ctx.fillRect(0, 0, width, 56);

  // Timer
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const mins = Math.floor(round.timeRemaining / 60);
  const secs = Math.floor(round.timeRemaining % 60);
  const timeStr = `⏱️ ${mins}:${secs < 10 ? '0' : ''}${secs}`;
  ctx.fillText(timeStr, 20, 28, 120);

  // Cartoon Rage Meter (Center-Top)
  const barWidth = Math.min(width * 0.45, 260);
  const barHeight = 22;
  const barX = width / 2 - barWidth / 2;
  const barY = 17;

  ctx.fillStyle = '#162447';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 11);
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
    ctx.roundRect(barX + 2, barY + 2, fillW, barHeight - 4, 9);
    ctx.fill();
  }

  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`RAGE: ${Math.round(round.target.rage)}%`, width / 2, barY + barHeight / 2, barWidth);

  // Combo Badge (Right)
  if (round.comboCount > 1) {
    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'right';
    ctx.fillText(`🔥 ${round.comboCount}x COMBO`, width - 20, 28, 120);
  }
}
