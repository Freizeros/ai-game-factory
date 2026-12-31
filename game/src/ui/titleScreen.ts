import { GameState } from '../types';
import { balance } from '../state';
import { renderButton, isPointInsideButton } from './components';
import { playSound } from '../audio';

export interface TitleScreenResult {
  action: 'start_round' | 'none';
}

export class TitleScreen {
  startBtn = { x: 0, y: 0, width: 240, height: 50 };

  constructor() {
    // Setup keyboard listener for Enter/Space accessibility
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        // Handled via external trigger or focus state
      }
    });
  }

  updateAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    tapped: boolean,
    tapX: number,
    tapY: number
  ): TitleScreenResult {
    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#162447');
    bgGrad.addColorStop(0.5, '#1f4068');
    bgGrad.addColorStop(1, '#1a1a2e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const maxPanelWidth = Math.min(width - 24, 380);
    const centerX = width / 2;

    // Title banner / Game Name
    ctx.font = 'bold 32px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KARMA WORLD', centerX, height * 0.22, maxPanelWidth);
    ctx.fillText('PRANKS', centerX, height * 0.22 + 40, maxPanelWidth);

    // Subtitle tagline
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#cbd5e0';
    ctx.fillText('Stress-free slapstick comedy & wholesome karma!', centerX, height * 0.32 + 10, maxPanelWidth);

    // Stats panel (Total Currency & Prestige Level)
    const statBoxY = height * 0.45;
    const statBoxH = 90;
    ctx.fillStyle = 'rgba(31, 64, 104, 0.85)';
    ctx.beginPath();
    ctx.roundRect(centerX - maxPanelWidth / 2, statBoxY, maxPanelWidth, statBoxH, 12);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffcc00';
    ctx.stroke();

    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(`💰 Total ${balance.currencyName}: ${state.currency}`, centerX, statBoxY + 30, maxPanelWidth - 20);

    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#a0aec0';
    ctx.fillText(`🌟 Prestige Level: ${state.prestigeLevel} (${state.stats.finalesTriggered} Finales Triggered)`, centerX, statBoxY + 60, maxPanelWidth - 20);

    // Start Round Button (≥48px touch target)
    const btnY = height * 0.72;
    this.startBtn.x = centerX;
    this.startBtn.y = btnY;
    renderButton(ctx, '▶️ START ROUND', this.startBtn.x, this.startBtn.y, this.startBtn.width, this.startBtn.height, true, false);

    // Keyboard focus outline / accessibility hint
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#718096';
    ctx.fillText('Press SPACE / ENTER or Tap to Play', centerX, btnY + 45, maxPanelWidth);

    if (tapped && isPointInsideButton(tapX, tapY, this.startBtn.x, this.startBtn.y, this.startBtn.width, this.startBtn.height)) {
      playSound('slide');
      return { action: 'start_round' };
    }

    return { action: 'none' };
  }
}
