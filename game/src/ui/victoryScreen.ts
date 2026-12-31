import { GameState } from '../types';
import { balance } from '../state';
import { renderButton, isPointInsideButton } from './components';
import { playSound } from '../audio';

export interface VictoryScreenResult {
  action: 'next_round' | 'upgrade_screen' | 'prestige_dialog' | 'none';
}

export class VictoryScreen {
  nextRoundBtn = { x: 0, y: 0, width: Math.min(320, window.innerWidth - 48), height: 48 };
  upgradeBtn = { x: 0, y: 0, width: Math.min(320, window.innerWidth - 48), height: 48 };
  prestigeBtn = { x: 0, y: 0, width: Math.min(320, window.innerWidth - 48), height: 48 };
  animTimer = 0;

  updateAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    tapped: boolean,
    tapX: number,
    tapY: number,
    dt: number
  ): VictoryScreenResult {
    this.animTimer += dt;

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#162447');
    bgGrad.addColorStop(0.5, '#1f4068');
    bgGrad.addColorStop(1, '#1a1a2e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const maxPanelWidth = Math.min(width - 24, 420);
    const centerX = width / 2;

    // Animated finale replay visual elements (bouncing celebratory icons)
    const bounce = Math.sin(this.animTimer * 6) * 15;
    ctx.font = '48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎉', centerX - 80, height * 0.18 + bounce);
    ctx.fillText('🏆', centerX, height * 0.15 - bounce);
    ctx.fillText('✨', centerX + 80, height * 0.18 + bounce);

    // Victory Title Header
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.fillText('KARMA LEGEND!', centerX, height * 0.28, maxPanelWidth);

    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Ultimate Slapstick Finale Achieved!', centerX, height * 0.33, maxPanelWidth);

    // Summary panel
    const panelY = height * 0.38;
    const panelH = 120;
    ctx.fillStyle = 'rgba(31, 64, 104, 0.85)';
    ctx.beginPath();
    ctx.roundRect(centerX - maxPanelWidth / 2, panelY, maxPanelWidth, panelH, 12);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffcc00';
    ctx.stroke();

    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#68d391';
    ctx.textAlign = 'center';
    ctx.fillText(`💰 Total ${balance.currencyName}: ${state.currency}`, centerX, panelY + 35, maxPanelWidth - 30);

    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#cbd5e0';
    ctx.fillText(`Prestige Level: ${state.prestigeLevel} (Multiplier x${(1 + state.prestigeLevel * 0.5).toFixed(1)})`, centerX, panelY + 70, maxPanelWidth - 30);

    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#a0aec0';
    ctx.fillText(`Finales Triggered: ${state.stats.finalesTriggered}`, centerX, panelY + 95, maxPanelWidth - 30);

    // Action Buttons (≥48px touch targets, vertically stacked)
    const btnW = Math.min(width - 48, 280);
    const startBtnY = height * 0.64;

    this.nextRoundBtn.x = centerX;
    this.nextRoundBtn.y = startBtnY;
    this.nextRoundBtn.width = btnW;
    renderButton(ctx, '▶️ NEXT ROUND', this.nextRoundBtn.x, this.nextRoundBtn.y, this.nextRoundBtn.width, this.nextRoundBtn.height, true, false);

    this.upgradeBtn.x = centerX;
    this.upgradeBtn.y = startBtnY + 58;
    this.upgradeBtn.width = btnW;
    renderButton(ctx, '🛠️ UPGRADE SCREEN', this.upgradeBtn.x, this.upgradeBtn.y, this.upgradeBtn.width, this.upgradeBtn.height, true, false);

    this.prestigeBtn.x = centerX;
    this.prestigeBtn.y = startBtnY + 116;
    this.prestigeBtn.width = btnW;
    renderButton(ctx, '🌟 PRESTIGE RESET', this.prestigeBtn.x, this.prestigeBtn.y, this.prestigeBtn.width, this.prestigeBtn.height, true, false);

    if (tapped) {
      if (isPointInsideButton(tapX, tapY, this.nextRoundBtn.x, this.nextRoundBtn.y, this.nextRoundBtn.width, this.nextRoundBtn.height)) {
        playSound('slide');
        return { action: 'next_round' };
      }
      if (isPointInsideButton(tapX, tapY, this.upgradeBtn.x, this.upgradeBtn.y, this.upgradeBtn.width, this.upgradeBtn.height)) {
        playSound('purchase');
        return { action: 'upgrade_screen' };
      }
      if (isPointInsideButton(tapX, tapY, this.prestigeBtn.x, this.prestigeBtn.y, this.prestigeBtn.width, this.prestigeBtn.height)) {
        playSound('prestige');
        return { action: 'prestige_dialog' };
      }
    }

    return { action: 'none' };
  }
}
