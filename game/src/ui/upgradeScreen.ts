import { balance } from '../state';
import { GameState } from '../types';
import { calculateUpgradeCost, buyUpgrade, canPrestige, applyPrestige } from '../upgrades';
import { renderButton, isPointInsideButton } from './components';
import { playSound } from '../audio';

export interface UpgradeScreenResult {
  action: 'start_round' | 'none';
}

export class UpgradeScreen {
  selectedUpgradeId: string | null = null;
  startBtn = { x: 0, y: 0, width: 220, height: 44 };
  prestigeBtn = { x: 0, y: 0, width: 220, height: 40 };
  cardBounds: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];

  updateAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    tapped: boolean,
    tapX: number,
    tapY: number
  ): UpgradeScreenResult {
    this.cardBounds = [];

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#162447');
    bgGrad.addColorStop(0.5, '#1f4068');
    bgGrad.addColorStop(1, '#1a1a2e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Top Header: Currency & Title
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KARMA PRANK UPGRADES', width / 2, 35, width - 30);

    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`💰 ${state.currency} ${balance.currencyName} ${state.prestigeLevel > 0 ? `(Prestige Lvl ${state.prestigeLevel})` : ''}`, width / 2, 65, width - 30);

    // Milestones Banner / Status
    const currentMilestone = balance.milestones.find(m => state.currency < m.targetValue) || balance.milestones[balance.milestones.length - 1];
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#a0aec0';
    ctx.fillText(`Next Milestone: ${currentMilestone.name} (${currentMilestone.targetValue} ${balance.currencyName})`, width / 2, 92, width - 30);

    // 8 Upgrades Grid / List layout (2 columns)
    const startY = 115;
    const availableHeight = height - 210;
    const cardH = Math.floor(availableHeight / 4) - 8;
    const cardW = Math.min(width * 0.44, 210);
    const colWidth = width / 2;

    balance.upgrades.forEach((u, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const cx = col === 0 ? colWidth - cardW / 2 - 8 : colWidth + cardW / 2 + 8;
      const cy = startY + row * (cardH + 8) + cardH / 2;

      const currentLvl = state.ownedUpgrades[u.id] || 0;
      const cost = calculateUpgradeCost(u.id, currentLvl);
      const isMax = currentLvl >= u.maxLevel;
      const canAfford = !isMax && state.currency >= cost;

      this.cardBounds.push({ id: u.id, x: cx, y: cy, width: cardW, height: cardH });

      // Card Background
      ctx.fillStyle = canAfford ? 'rgba(31, 64, 104, 0.9)' : 'rgba(26, 26, 46, 0.85)';
      ctx.beginPath();
      ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 8);
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = canAfford ? '#ffcc00' : '#444455';
      ctx.stroke();

      // Upgrade Name & Level
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${u.name}`, cx - cardW / 2 + 10, cy - cardH / 2 + 8, cardW - 20);

      ctx.font = '11px sans-serif';
      ctx.fillStyle = '#ffcc00';
      ctx.textAlign = 'right';
      ctx.fillText(`Lv.${currentLvl}/${u.maxLevel}`, cx + cardW / 2 - 10, cy - cardH / 2 + 8, 70);

      // Description
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#cbd5e0';
      ctx.textAlign = 'left';
      ctx.fillText(u.description, cx - cardW / 2 + 10, cy - cardH / 2 + 28, cardW - 20);

      // Cost / Buy prompt
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = isMax ? '#48bb78' : canAfford ? '#68d391' : '#e53e3e';
      ctx.textAlign = 'center';
      const costText = isMax ? 'MAX LEVEL' : `Cost: ${cost} 💰`;
      ctx.fillText(costText, cx, cy + cardH / 2 - 20, cardW - 20);

      // Handle tap on upgrade card
      if (tapped && isPointInsideButton(tapX, tapY, cx, cy, cardW, cardH)) {
        if (!isMax && canAfford) {
          const success = buyUpgrade(state, u.id);
          if (success) {
            playSound('ping');
          }
        } else {
          playSound('honk');
        }
      }
    });

    // Bottom Action Area: Start Round & Prestige Button
    const bottomY = height - 75;
    this.startBtn.x = width / 2;
    this.startBtn.y = bottomY;
    renderButton(ctx, '▶️ START NEXT ROUND', this.startBtn.x, this.startBtn.y, this.startBtn.width, this.startBtn.height, true, false);

    if (canPrestige(state)) {
      this.prestigeBtn.x = width / 2;
      this.prestigeBtn.y = bottomY + 50;
      renderButton(ctx, '🌟 PRESTIGE (NEW TOUR)', this.prestigeBtn.x, this.prestigeBtn.y, this.prestigeBtn.width, this.prestigeBtn.height, true, false);
    }

    if (tapped) {
      if (isPointInsideButton(tapX, tapY, this.startBtn.x, this.startBtn.y, this.startBtn.width, this.startBtn.height)) {
        playSound('slide');
        return { action: 'start_round' };
      }

      if (canPrestige(state) && isPointInsideButton(tapX, tapY, this.prestigeBtn.x, this.prestigeBtn.y, this.prestigeBtn.width, this.prestigeBtn.height)) {
        applyPrestige(state);
        playSound('confetti');
      }
    }

    return { action: 'none' };
  }
}
