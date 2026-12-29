import { GameState, BalanceConfig } from './types';
import rawBalance from './balance.json';

export const balance: BalanceConfig = rawBalance as BalanceConfig;

const STORAGE_KEY = 'karma_world_pranks_save_v1';

export function createInitialState(): GameState {
  const initialUpgrades: Record<string, number> = {};
  balance.upgrades.forEach(u => {
    initialUpgrades[u.id] = 0;
  });

  return {
    currency: 0,
    ownedUpgrades: initialUpgrades,
    prestigeLevel: 0,
    stats: {
      totalRoundsPlayed: 0,
      totalPranksFired: 0,
      totalCoinsEarned: 0,
      finalesTriggered: 0
    }
  };
}

export function loadState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const state = createInitialState();
    if (typeof parsed.currency === 'number') state.currency = parsed.currency;
    if (typeof parsed.prestigeLevel === 'number') state.prestigeLevel = parsed.prestigeLevel;
    if (parsed.ownedUpgrades && typeof parsed.ownedUpgrades === 'object') {
      for (const k of Object.keys(state.ownedUpgrades)) {
        if (typeof parsed.ownedUpgrades[k] === 'number') {
          state.ownedUpgrades[k] = Math.max(0, Math.floor(parsed.ownedUpgrades[k]));
        }
      }
    }
    if (parsed.stats && typeof parsed.stats === 'object') {
      if (typeof parsed.stats.totalRoundsPlayed === 'number') state.stats.totalRoundsPlayed = parsed.stats.totalRoundsPlayed;
      if (typeof parsed.stats.totalPranksFired === 'number') state.stats.totalPranksFired = parsed.stats.totalPranksFired;
      if (typeof parsed.stats.totalCoinsEarned === 'number') state.stats.totalCoinsEarned = parsed.stats.totalCoinsEarned;
      if (typeof parsed.stats.finalesTriggered === 'number') state.stats.finalesTriggered = parsed.stats.finalesTriggered;
    }
    return state;
  } catch (e) {
    console.warn('Failed to load save state, resetting:', e);
    return createInitialState();
  }
}

export function saveState(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Failed to save state:', e);
  }
}

export function getUpgradeCost(upgradeId: string, level: number): number {
  const def = balance.upgrades.find(u => u.id === upgradeId);
  if (!def) return 999999;
  return Math.round(def.baseCost * Math.pow(def.costMultiplier, level));
}
