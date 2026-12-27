import { PlayerState } from './types';
import { balance, buyUpgrade, canBuyUpgrade, computeUpgradeCost, getUpgradeLevel } from './state';

interface ButtonBounds {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

let upgradeButtons: ButtonBounds[] = [];
let nextRoundButton: { x: number; y: number; w: number; h: number } | null = null;

export function registerUpgradeButton(id: string, x: number, y: number, w: number, h: number): void {
  upgradeButtons.push({ id, x, y, w, h });
}

export function clearUpgradeButtons(): void {
  upgradeButtons = [];
  nextRoundButton = null;
}

export function setNextRoundButton(x: number, y: number, w: number, h: number): void {
  nextRoundButton = { x, y, w, h };
}

export function handleUItrasoundClick(x: number, y: number, state: PlayerState, onBuy: () => void, onStartNextRound: () => void): boolean {
  if (nextRoundButton && x >= nextRoundButton.x && x <= nextRoundButton.x + nextRoundButton.w && y >= nextRoundButton.y && y <= nextRoundButton.y + nextRoundButton.h) {
    onStartNextRound();
    return true;
  }

  for (const btn of upgradeButtons) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
      if (canBuyUpgrade(state, btn.id)) {
        buyUpgrade(state, btn.id);
        onBuy();
      }
      return true;
    }
  }

  return false;
}

export function drawUpgradeScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: PlayerState,
  roundShardsEarned: number
): void {
  clearUpgradeButtons();

  // Background
  ctx.fillStyle = '#070a14';
  ctx.fillRect(0, 0, width, height);

  const isNarrow = width < 520;
  const maxPanelWidth = 480;
  const panelWidth = Math.min(width - 24, maxPanelWidth);
  const panelX = (width - panelWidth) / 2;

  // Header / Summary
  let currentY = isNarrow ? 20 : 30;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 22 : 26}px system-ui, sans-serif`;
  ctx.fillText('PRISM SURGE - ROUND SUMMARY', width / 2, currentY, panelWidth);
  currentY += isNarrow ? 32 : 38;

  ctx.fillStyle = '#facc15';
  ctx.font = `600 ${isNarrow ? 18 : 20}px system-ui, sans-serif`;
  ctx.fillText(`Harvested: +${roundShardsEarned} ${balance.currencyName}`, width / 2, currentY, panelWidth);
  currentY += 26;

  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 ${isNarrow ? 13 : 14}px system-ui, sans-serif`;
  ctx.fillText(`Total Shards: ${state.shards} | Runs: ${state.runsPlayed}`, width / 2, currentY, panelWidth);
  currentY += isNarrow ? 32 : 40;

  // Upgrades List / Scrollable Area estimation
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${isNarrow ? 15 : 16}px system-ui, sans-serif`;
  ctx.fillText('UPGRADE TREE', panelX, currentY, panelWidth);
  currentY += 24;

  const cardHeight = isNarrow ? 56 : 60;
  const cardSpacing = 8;

  for (const up of balance.upgrades) {
    const lvl = getUpgradeLevel(state, up.id);
    const cost = computeUpgradeCost(up, lvl);
    const maxed = lvl >= up.maxLevel;
    const affordable = state.shards >= cost && !maxed;

    // Card background
    ctx.fillStyle = maxed ? '#1e293b' : affordable ? '#172554' : '#0f172a';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(panelX, currentY, panelWidth, cardHeight, 8);
    } else {
      ctx.rect(panelX, currentY, panelWidth, cardHeight);
    }
    ctx.fill();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = maxed ? '#334155' : affordable ? '#38bdf8' : '#1e293b';
    ctx.stroke();

    // Text inside card
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 ${isNarrow ? 13 : 14}px system-ui, sans-serif`;
    ctx.fillText(`${up.name} (Lvl ${lvl}/${up.maxLevel})`, panelX + 12, currentY + 10, panelWidth - 110);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 ${isNarrow ? 11 : 12}px system-ui, sans-serif`;
    ctx.fillText(up.description, panelX + 12, currentY + 30, panelWidth - 110);

    // Buy button or Maxed badge
    const btnW = 90;
    const btnH = 34;
    const btnX = panelX + panelWidth - btnW - 10;
    const btnY = currentY + (cardHeight - btnH) / 2;

    if (!maxed) {
      registerUpgradeButton(up.id, btnX, btnY, btnW, btnH);
      ctx.fillStyle = affordable ? '#38bdf8' : '#334155';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(btnX, btnY, btnW, btnH, 6);
      } else {
        ctx.rect(btnX, btnY, btnW, btnH);
      }
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = affordable ? '#070a14' : '#94a3b8';
      ctx.font = `700 ${isNarrow ? 12 : 13}px system-ui, sans-serif`;
      ctx.fillText(`${cost}`, btnX + btnW / 2, btnY + btnH / 2, btnW);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#34d399';
      ctx.font = `700 12px system-ui, sans-serif`;
      ctx.fillText('MAX', btnX + btnW / 2, btnY + btnH / 2, btnW);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
    }

    currentY += cardHeight + cardSpacing;
  }

  // Next Round Button at bottom
  currentY += 8;
  const nrW = panelWidth;
  const nrH = isNarrow ? 44 : 48;
  setNextRoundButton(panelX, currentY, nrW, nrH);

  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(panelX, currentY, nrW, nrH, 8);
  } else {
    ctx.rect(panelX, currentY, nrW, nrH);
  }
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${isNarrow ? 16 : 18}px system-ui, sans-serif`;
  ctx.fillText('START NEXT ROUND', panelX + nrW / 2, currentY + nrH / 2, nrW);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}
