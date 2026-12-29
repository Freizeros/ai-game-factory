export type UpgradeEffectType = 
  | 'click_power'
  | 'spawn_rate'
  | 'reward_mult'
  | 'crit_chance'
  | 'auto_pulse'
  | 'round_time'
  | 'radius_or_range'
  | 'combo_mult';

export interface UpgradeDefinition {
  id: string;
  name: string;
  description: string;
  baseCost: number;
  costMultiplier: number;
  maxLevel: number;
  effectType: UpgradeEffectType;
  effectValue: number;
}

export interface MilestoneDefinition {
  id: string;
  name: string;
  targetValue: number;
  rewardText: string;
}

export interface BalanceConfig {
  roundDurationSec: number;
  currencyName: string;
  baseReward: number;
  baseSpawnRatePerSec: number;
  targetWinCurrency: number;
  upgrades: UpgradeDefinition[];
  milestones: MilestoneDefinition[];
}

export interface GameStats {
  totalRoundsPlayed: number;
  totalPranksFired: number;
  totalCoinsEarned: number;
  finalesTriggered: number;
}

export interface GameState {
  currency: number;
  ownedUpgrades: Record<string, number>; // upgradeId -> level
  prestigeLevel: number;
  stats: GameStats;
}

export interface HeadlessRoundResult {
  rageFilled: boolean;
  currencyEarned: number;
  timeElapsed: number;
  finaleTriggered: boolean;
}
