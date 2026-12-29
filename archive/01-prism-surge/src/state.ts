import { BalanceConfig, PlayerState, UpgradeConfig } from './types';
import balanceJson from './balance.json';

const STORAGE_KEY = 'prism_surge_save_v2';

export const balance: BalanceConfig = balanceJson as BalanceConfig;

export function createDefaultPlayerState(): PlayerState {
  return {
    shards: 0,
    totalShardsEarned: 0,
    upgrades: {},
    milestonesUnlocked: [],
    highScore: 0,
    runsPlayed: 0,
    prestigeCount: 0,
  };
}

export function loadPlayerState(): PlayerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultPlayerState();
    const parsed = JSON.parse(raw) as Partial<PlayerState>;
    return {
      shards: Number.isFinite(parsed.shards) ? Math.max(0, Math.floor(parsed.shards!)) : 0,
      totalShardsEarned: Number.isFinite(parsed.totalShardsEarned) ? Math.max(0, Math.floor(parsed.totalShardsEarned!)) : 0,
      upgrades: parsed.upgrades && typeof parsed.upgrades === 'object' ? parsed.upgrades : {},
      milestonesUnlocked: Array.isArray(parsed.milestonesUnlocked) ? parsed.milestonesUnlocked.filter((m): m is string => typeof m === 'string') : [],
      highScore: Number.isFinite(parsed.highScore) ? Math.max(0, Math.floor(parsed.highScore!)) : 0,
      runsPlayed: Number.isFinite(parsed.runsPlayed) ? Math.max(0, Math.floor(parsed.runsPlayed!)) : 0,
      prestigeCount: Number.isFinite(parsed.prestigeCount) ? Math.max(0, Math.floor(parsed.prestigeCount!)) : 0,
    };
  } catch (err) {
    console.warn('Failed to load save state from localStorage:', err);
    return createDefaultPlayerState();
  }
}

export function savePlayerState(state: PlayerState): void {
  try {
    state.shards = Number.isFinite(state.shards) ? Math.max(0, Math.floor(state.shards)) : 0;
    state.totalShardsEarned = Number.isFinite(state.totalShardsEarned) ? Math.max(0, Math.floor(state.totalShardsEarned)) : 0;
    state.highScore = Number.isFinite(state.highScore) ? Math.max(0, Math.floor(state.highScore)) : 0;
    state.runsPlayed = Number.isFinite(state.runsPlayed) ? Math.max(0, Math.floor(state.runsPlayed)) : 0;
    state.prestigeCount = Number.isFinite(state.prestigeCount) ? Math.max(0, Math.floor(state.prestigeCount)) : 0;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save state to localStorage:', err);
  }
}

export function getUpgradeConfig(id: string): UpgradeConfig | undefined {
  return balance.upgrades.find((u) => u.id === id);
}

export function getUpgradeLevel(state: PlayerState, id: string): number {
  const lvl = state.upgrades[id];
  return Number.isFinite(lvl) ? Math.max(0, Math.floor(lvl!)) : 0;
}

export function computeUpgradeCost(upgrade: UpgradeConfig, level: number): number {
  const safeLevel = Math.max(0, Math.floor(level));
  const cost = upgrade.baseCost * Math.pow(upgrade.costMultiplier, safeLevel);
  return Number.isFinite(cost) ? Math.max(1, Math.round(cost)) : upgrade.baseCost;
}

export function getUpgradeCostForState(state: PlayerState, id: string): number {
  const cfg = getUpgradeConfig(id);
  if (!cfg) return 0;
  const lvl = getUpgradeLevel(state, id);
  return computeUpgradeCost(cfg, lvl);
}

export function canBuyUpgrade(state: PlayerState, id: string): boolean {
  const cfg = getUpgradeConfig(id);
  if (!cfg) return false;
  const lvl = getUpgradeLevel(state, id);
  if (lvl >= cfg.maxLevel) return false;
  const cost = computeUpgradeCost(cfg, lvl);
  return state.shards >= cost;
}

export function buyUpgrade(state: PlayerState, id: string): boolean {
  const cfg = getUpgradeConfig(id);
  if (!cfg) return false;
  const lvl = getUpgradeLevel(state, id);
  if (lvl >= cfg.maxLevel) return false;
  const cost = computeUpgradeCost(cfg, lvl);
  if (state.shards < cost) return false;

  state.shards = Math.max(0, Math.floor(state.shards - cost));
  state.upgrades[id] = lvl + 1;
  savePlayerState(state);
  return true;
}

export function computeClickPower(state: PlayerState): number {
  const powerLvl = getUpgradeLevel(state, 'power');
  const fluxLvl = getUpgradeLevel(state, 'shard_flux');
  const powerCfg = getUpgradeConfig('power');
  const fluxCfg = getUpgradeConfig('shard_flux');

  let base = balance.baseReward + powerLvl * (powerCfg?.effectValue ?? 1);
  if (fluxLvl > 0 && fluxCfg) {
    const mult = 1 + fluxLvl * fluxCfg.effectValue;
    base *= mult;
  }
  const prestigeBonus = 1 + state.prestigeCount * 0.5;
  const computed = base * prestigeBonus;
  return Number.isFinite(computed) ? Math.max(1, Math.round(computed)) : 1;
}

export function computeSpawnRate(state: PlayerState): number {
  const densityLvl = getUpgradeLevel(state, 'density');
  const densityCfg = getUpgradeConfig('density');
  const rate = balance.baseSpawnRatePerSec + densityLvl * (densityCfg?.effectValue ?? 0.25);
  return Number.isFinite(rate) ? Math.max(0.1, Math.min(6, rate)) : 1;
}

export function computeRefractionRadius(state: PlayerState): number {
  const radiusLvl = getUpgradeLevel(state, 'radius');
  const radiusCfg = getUpgradeConfig('radius');
  const rad = 75 + radiusLvl * (radiusCfg?.effectValue ?? 12);
  return Number.isFinite(rad) ? Math.max(30, Math.min(300, rad)) : 75;
}

export function computeAutoPulseRate(state: PlayerState): number {
  const autoLvl = getUpgradeLevel(state, 'auto_emitter');
  const autoCfg = getUpgradeConfig('auto_emitter');
  const rate = autoLvl * (autoCfg?.effectValue ?? 1);
  return Number.isFinite(rate) ? Math.max(0, rate) : 0;
}

export function computeCritChance(state: PlayerState): number {
  const critLvl = getUpgradeLevel(state, 'crit_pulse');
  const critCfg = getUpgradeConfig('crit_pulse');
  const chance = critLvl * (critCfg?.effectValue ?? 0.08);
  return Number.isFinite(chance) ? Math.max(0, Math.min(1, chance)) : 0;
}

export function computeComboMultiplier(state: PlayerState, combo: number): number {
  const comboLvl = getUpgradeLevel(state, 'combo_mult');
  const comboCfg = getUpgradeConfig('combo_mult');
  const bonusPerCombo = 0.1 + comboLvl * (comboCfg?.effectValue ?? 0.2);
  const mult = 1 + Math.min(combo, 20) * bonusPerCombo;
  return Number.isFinite(mult) ? Math.max(1, mult) : 1;
}

export function checkMilestones(state: PlayerState): string[] {
  const newlyUnlocked: string[] = [];
  for (const m of balance.milestones) {
    if (!state.milestonesUnlocked.includes(m.id)) {
      if (state.totalShardsEarned >= m.targetValue) {
        state.milestonesUnlocked.push(m.id);
        newlyUnlocked.push(m.id);
      }
    }
  }
  if (newlyUnlocked.length > 0) {
    savePlayerState(state);
  }
  return newlyUnlocked;
}

export function prestigeReset(state: PlayerState): void {
  state.prestigeCount = Math.max(0, Math.floor(state.prestigeCount + 1));
  state.shards = 0;
  state.upgrades = {};
  savePlayerState(state);
}
