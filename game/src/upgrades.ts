import { balance, getUpgradeCost } from './state';
import { GameState } from './types';

export function calculateUpgradeCost(upgradeId: string, currentLevel: number): number {
  return getUpgradeCost(upgradeId, currentLevel);
}

export function canBuyUpgrade(state: GameState, upgradeId: string): boolean {
  const def = balance.upgrades.find(u => u.id === upgradeId);
  if (!def) return false;
  const currentLvl = state.ownedUpgrades[upgradeId] || 0;
  if (currentLvl >= def.maxLevel) return false;
  const cost = calculateUpgradeCost(upgradeId, currentLvl);
  return state.currency >= cost;
}

export function buyUpgrade(state: GameState, upgradeId: string): boolean {
  if (!canBuyUpgrade(state, upgradeId)) return false;
  const def = balance.upgrades.find(u => u.id === upgradeId);
  if (!def) return false;
  const currentLvl = state.ownedUpgrades[upgradeId] || 0;
  const cost = calculateUpgradeCost(upgradeId, currentLvl);

  state.currency -= cost;
  state.ownedUpgrades[upgradeId] = currentLvl + 1;
  return true;
}

export function canPrestige(state: GameState): boolean {
  return state.currency >= balance.targetWinCurrency;
}

export function applyPrestige(state: GameState): boolean {
  if (!canPrestige(state)) return false;
  state.prestigeLevel += 1;
  state.currency = 0;
  balance.upgrades.forEach(u => {
    state.ownedUpgrades[u.id] = 0;
  });
  return true;
}
