import { GameState } from '../types';
import { balance } from '../state';
import { renderButton, isPointInsideButton } from './components';
import { playSound } from '../audio';

export interface PrestigeDialogResult {
  action: 'confirmed' | 'cancel' | 'none';
}

export class PrestigeDialog {
  confirmBtn = { x: 0, y: 0, width: 240, height: 48 };
  cancelBtn = { x: 0, y: 0, width: 240, height: 48 };
  confirmArmed = false;

  reset(): void {
    this.confirmArmed = false;
  }

  updateAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    tapped: boolean,
    tapX: number,
    tapY: number
  ): PrestigeDialogResult {
    // Dim backdrop
    ctx.fillStyle = 'rgba(10, 15, 30, 0.92)';
    ctx.fillRect(0, 0, width, height);

    const maxPanelWidth = Math.min(width - 24, 380);
    const panelH = 340;
    const panelX = width / 2 - maxPanelWidth / 2;
    const panelY = height / 2 - panelH / 2;

    // Dialog Panel Box
    ctx.fillStyle = '#1f4068';
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, maxPanelWidth, panelH, 16);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#a855f7';
    ctx.stroke();

    const centerX = width / 2;
    let currentY = panelY + 32;

    // Header Title
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#a855f7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🌟 PRESTIGE TOUR 🌟', centerX, currentY, maxPanelWidth - 30);

    currentY += 40;

    // Multiplier Info
    const nextPrestige = state.prestigeLevel + 1;
    const newMultiplier = 1 + nextPrestige * 0.5;

    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Reset upgrades & currency for a', centerX, currentY, maxPanelWidth - 30);
    currentY += 24;

    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.fillText(`PERMANENT COIN MULTIPLIER: x${newMultiplier.toFixed(1)}`, centerX, currentY, maxPanelWidth - 30);

    currentY += 36;

    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#cbd5e0';
    ctx.fillText('Requires double-tap to confirm prestige reset.', centerX, currentY, maxPanelWidth - 30);

    // Buttons (≥48px touch targets)
    const btnY1 = panelY + panelH - 105;
    const btnY2 = panelY + panelH - 50;

    this.confirmBtn.x = centerX;
    this.confirmBtn.y = btnY1;
    this.confirmBtn.width = Math.min(maxPanelWidth - 40, 260);

    this.cancelBtn.x = centerX;
    this.cancelBtn.y = btnY2;
    this.cancelBtn.width = Math.min(maxPanelWidth - 40, 260);

    const confirmLabel = this.confirmArmed ? '⚠️ TAP AGAIN TO CONFIRM' : 'CONFIRM PRESTIGE';
    renderButton(ctx, confirmLabel, this.confirmBtn.x, this.confirmBtn.y, this.confirmBtn.width, this.confirmBtn.height, true, this.confirmArmed);
    renderButton(ctx, 'CANCEL', this.cancelBtn.x, this.cancelBtn.y, this.cancelBtn.width, this.cancelBtn.height, true, false);

    if (tapped) {
      if (isPointInsideButton(tapX, tapY, this.confirmBtn.x, this.confirmBtn.y, this.confirmBtn.width, this.confirmBtn.height)) {
        if (!this.confirmArmed) {
          this.confirmArmed = true;
          playSound('honk');
        } else {
          playSound('prestige');
          this.confirmArmed = false;
          return { action: 'confirmed' };
        }
      } else if (isPointInsideButton(tapX, tapY, this.cancelBtn.x, this.cancelBtn.y, this.cancelBtn.width, this.cancelBtn.height)) {
        playSound('slide');
        this.confirmArmed = false;
        return { action: 'cancel' };
      }
    }

    return { action: 'none' };
  }
}
