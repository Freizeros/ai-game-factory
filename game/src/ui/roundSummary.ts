import { balance } from '../state';
import { renderButton, isPointInsideButton } from './components';
import { playSound } from '../audio';

export interface RoundSummaryData {
  currencyEarned: number;
  ragePeak: number;
  timeSurvived: number;
  roundDuration: number;
  finaleTriggered: boolean;
  upgradesUnlockedThisRound: Array<{ name: string; level: number }>;
}

export interface RoundSummaryResult {
  action: 'continue' | 'none';
}

export class RoundSummaryScreen {
  continueBtn = { x: 0, y: 0, width: 220, height: 48 };

  updateAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    data: RoundSummaryData,
    tapped: boolean,
    tapX: number,
    tapY: number
  ): RoundSummaryResult {
    // Dim overlay background
    ctx.fillStyle = 'rgba(10, 15, 30, 0.9)';
    ctx.fillRect(0, 0, width, height);

    const maxPanelWidth = Math.min(width - 24, 380);
    const panelH = Math.min(height - 60, 520);
    const panelX = width / 2 - maxPanelWidth / 2;
    const panelY = height / 2 - panelH / 2;

    // Summary Card Panel
    ctx.fillStyle = '#1f4068';
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, maxPanelWidth, panelH, 16);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = data.finaleTriggered ? '#ffcc00' : '#e43f5a';
    ctx.stroke();

    const centerX = width / 2;
    let currentY = panelY + 35;

    // Title Header
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = data.finaleTriggered ? '#ffcc00' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.finaleTriggered ? '🎉 FINALE SLAPSTICK! 🎉' : 'ROUND SUMMARY', centerX, currentY, maxPanelWidth - 30);

    currentY += 45;

    // Currency Earned
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#68d391';
    ctx.fillText(`+${data.currencyEarned} ${balance.currencyName}`, centerX, currentY, maxPanelWidth - 30);

    currentY += 35;

    // Stats divider line
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panelX + 20, currentY);
    ctx.lineTo(panelX + maxPanelWidth - 20, currentY);
    ctx.stroke();

    currentY += 25;

    // Rage Peak %
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#cbd5e0';
    ctx.textAlign = 'left';
    ctx.fillText('Rage Peak Reached:', panelX + 24, currentY, maxPanelWidth - 120);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ff9900';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(data.ragePeak)}%`, panelX + maxPanelWidth - 24, currentY, 80);

    currentY += 32;

    // Time Survived
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#cbd5e0';
    ctx.textAlign = 'left';
    ctx.fillText('Time Survived:', panelX + 24, currentY, maxPanelWidth - 120);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.floor(data.timeSurvived)}s / ${Math.floor(data.roundDuration)}s`, panelX + maxPanelWidth - 24, currentY, 100);

    currentY += 40;

    // Upgrades Unlocked This Round (Tracked dynamically)
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'center';
    ctx.fillText('UPGRADES UNLOCKED THIS ROUND:', centerX, currentY, maxPanelWidth - 30);

    currentY += 25;
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#e2e8f0';

    if (data.upgradesUnlockedThisRound.length === 0) {
      ctx.fillStyle = '#a0aec0';
      ctx.fillText('(None purchased this round)', centerX, currentY, maxPanelWidth - 40);
      currentY += 25;
    } else {
      for (const up of data.upgradesUnlockedThisRound.slice(0, 3)) {
        ctx.fillText(`✨ ${up.name} (Lv. ${up.level})`, centerX, currentY, maxPanelWidth - 40);
        currentY += 22;
      }
    }

    // Continue Button (≥48px touch target)
    const btnY = panelY + panelH - 45;
    this.continueBtn.x = centerX;
    this.continueBtn.y = btnY;
    renderButton(ctx, 'CONTINUE TO UPGRADES', this.continueBtn.x, this.continueBtn.y, this.continueBtn.width, this.continueBtn.height, true, false);

    if (tapped && isPointInsideButton(tapX, tapY, this.continueBtn.x, this.continueBtn.y, this.continueBtn.width, this.continueBtn.height)) {
      playSound('purchase');
      return { action: 'continue' };
    }

    return { action: 'none' };
  }
}
