// game/src/types.ts
export interface UpgradeConfig {
  id: string;
  name: string;
  description: string;
  baseCost: number;
  costMultiplier: number;
  maxLevel: number;
  effectType: string;
  effectValue: number;
}

export interface MilestoneConfig {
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
  upgrades: UpgradeConfig[];
  milestones: MilestoneConfig[];
}

export interface PlayerState {
  shards: number;
  totalShardsEarned: number;
  upgrades: Record<string, number>;
  milestonesUnlocked: string[];
  highScore: number;
  runsPlayed: number;
  prestigeCount: number;
}

export type GameMode = 'menu' | 'playing' | 'round_summary';

export interface Crystal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxHp: number;
  hp: number;
  sides: number;
  rotation: number;
  rotSpeed: number;
  flashTimer: number;
  color?: string;
}

export interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  color?: string;
}

export interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
}
