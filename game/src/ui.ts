// game/src/ui.ts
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
let titleButton: { x: number; y: number; w: number; h: number } | null = null;
let prestigeButton: { x: number; y: number; w: number; h: number } | null = null;

export function registerUpgradeButton(id: string, x: number, y: number, w: number, h: number): void {
  upgradeButtons.push({ id, x, y, w, h });
}

export function clearUIButtons(): void {
  upgradeButtons = [];
  nextRoundButton = null;
  titleButton = null;
  prestigeButton = null;
}

export function setNextRoundButton(x: number, y: number, w: number, h: number): void {
  nextRoundButton = { x, y, w, h };
}

export function setTitleButton(x: number, y: number, w: number, h: number): void {
  titleButton = { x, y, w, h };
}

export function setPrestigeButton(x: number, y: number, w: number, h: number): void {
  prestigeButton = { x, y, w, h };
}

export function handleUItrasoundClick(
  x: number,
  y: number,
  state: PlayerState,
  onBuy: () => void,
  onStartNextRound: () => void,
  onStartGame: () => void,
  onPrestige: () => void
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  if (titleButton && x >= titleButton.x && x <= titleButton.x + titleButton.w && y >= titleButton.y && y <= titleButton.y + titleButton.h) {
    onStartGame();
    return true;
  }

  if (prestigeButton && x >= prestigeButton.x && x <= prestigeButton.x + prestigeButton.w && y >= prestigeButton.y && y <= prestigeButton.y + prestigeButton.h) {
    onPrestige();
    return true;
  }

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

export function drawTitleScreen(ctx: CanvasRenderingContext2D, width: number, height: number, state: PlayerState): void {
  clearUIButtons();

  ctx.fillStyle = '#070a14';
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const isNarrow = width < 520;
  const maxPanelWidth = 440;
  const panelWidth = Math.max(100, Math.min(width - 24, maxPanelWidth));
  const panelX = (width - panelWidth) / 2;

  let currentY = isNarrow ? 60 : 80;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 32 : 42}px system-ui, sans-serif`;
  ctx.fillText('PRISM SURGE', cx, currentY, panelWidth);
  currentY += isNarrow ? 40 : 52;

  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 ${isNarrow ? 14 : 16}px system-ui, sans-serif`;
  ctx.fillText('Refract high-speed light beams & trigger cascade detonations', cx, currentY, panelWidth);
  currentY += isNarrow ? 50 : 70;

  // Stats Card
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(panelX, currentY, panelWidth, 110, 10);
  } else {
    ctx.rect(panelX, currentY, panelWidth, 110);
  }
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${isNarrow ? 15 : 16}px system-ui, sans-serif`;
  ctx.fillText('CAREER RECORD', cx, currentY + 16, panelWidth);

  ctx.fillStyle = '#facc15';
  ctx.font = `600 ${isNarrow ? 14 : 15}px system-ui, sans-serif`;
  ctx.fillText(`Best Shards: ${state.highScore.toLocaleString()}`, cx, currentY + 45, panelWidth);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 ${isNarrow ? 13 : 14}px system-ui, sans-serif`;
  ctx.fillText(`Runs Played: ${state.runsPlayed} | Prestige Level: ${state.prestigeCount}`, cx, currentY + 74, panelWidth);

  currentY += 140;

  // Start Button
  const btnW = panelWidth;
  const btnH = isNarrow ? 52 : 56;
  setTitleButton(panelX, currentY, btnW, btnH);

  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(panelX, currentY, btnW, btnH, 10);
  } else {
    ctx.rect(panelX, currentY, btnW, btnH);
  }
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${isNarrow ? 18 : 20}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText('START 40s ROUND', panelX + btnW / 2, currentY + btnH / 2, btnW);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}

export function drawUpgradeScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: PlayerState,
  roundShardsEarned: number
): void {
  clearUIButtons();

  ctx.fillStyle = '#070a14';
  ctx.fillRect(0, 0, width, height);

  const isNarrow = width < 520;
  const maxPanelWidth = 480;
  const panelWidth = Math.max(100, Math.min(width - 24, maxPanelWidth));
  const panelX = (width - panelWidth) / 2;

  let currentY = isNarrow ? 16 : 24;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${isNarrow ? 18 : 22}px system-ui, sans-serif`;
  ctx.fillText('ROUND PERFORMANCE SUMMARY', width / 2, currentY, panelWidth);
  currentY += isNarrow ? 26 : 32;

  ctx.fillStyle = '#facc15';
  ctx.font = `600 ${isNarrow ? 15 : 17}px system-ui, sans-serif`;
  ctx.fillText(`Harvested: +${roundShardsEarned.toLocaleString()} ${balance.currencyName}`, width / 2, currentY, panelWidth);
  currentY += 22;

  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 ${isNarrow ? 12 : 13}px system-ui, sans-serif`;
  ctx.fillText(`Total Shards: ${state.shards.toLocaleString()} | Runs: ${state.runsPlayed}`, width / 2, currentY, panelWidth);
  currentY += isNarrow ? 24 : 30;

  // Prestige Button Check if eligible
  const canPrestige = state.totalShardsEarned >= balance.targetWinCurrency;
  if (canPrestige) {
    const pW = panelWidth;
    const pH = isNarrow ? 36 : 40;
    setPrestigeButton(panelX, currentY, pW, pH);

    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(panelX, currentY, pW, pH, 6);
    } else {
      ctx.rect(panelX, currentY, pW, pH);
    }
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${isNarrow ? 13 : 14}px system-ui, sans-serif`;
    ctx.fillText('⭐ ASCEND (PRESTIGE RESTART)', panelX + pW / 2, currentY + pH / 2, pW);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    currentY += pH + 8;
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${isNarrow ? 13 : 14}px system-ui, sans-serif`;
  ctx.fillText('UPGRADE TREE', panelX, currentY, panelWidth);
  currentY += 20;

  const cardHeight = isNarrow ? 48 : 52;
  const cardSpacing = 5;

  for (const up of balance.upgrades) {
    const lvl = getUpgradeLevel(state, up.id);
    const cost = computeUpgradeCost(up, lvl);
    const maxed = lvl >= up.maxLevel;
    const affordable = state.shards >= cost && !maxed;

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

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 ${isNarrow ? 11 : 12}px system-ui, sans-serif`;
    ctx.fillText(`${up.name} (Lvl ${lvl}/${up.maxLevel})`, panelX + 10, currentY + 6, Math.max(50, panelWidth - 110));

    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 ${isNarrow ? 10 : 11}px system-ui, sans-serif`;
    ctx.fillText(up.description, panelX + 10, currentY + 24, Math.max(50, panelWidth - 110));

    const btnW = 80;
    const btnH = 30;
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
      ctx.font = `700 ${isNarrow ? 11 : 12}px system-ui, sans-serif`;
      ctx.fillText(cost.toLocaleString(), btnX + btnW / 2, btnY + btnH / 2, btnW);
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

  currentY += 4;
  const nrW = panelWidth;
  const nrH = isNarrow ? 40 : 44;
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
  ctx.font = `700 ${isNarrow ? 14 : 16}px system-ui, sans-serif`;
  ctx.fillText('START NEXT ROUND', panelX + nrW / 2, currentY + nrH / 2, nrW);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}
