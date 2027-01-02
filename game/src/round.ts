import { balance } from './state';
import { TargetEntity, createTarget, updateTarget, hitTarget } from './entities/target';
import { PrankObject, spawnPrank, updatePranks, FloatingText, updateFloatingTexts } from './entities/prankster';
import { playSound } from './audio';
import { spawnPrankImpactParticles, spawnFinaleParticles, Particle, updateParticles } from './particles';
import { spawnDamageNumber, spawnRageNumber, spawnAutoPrankNumber } from './ui/floatingNumbers';
import { triggerScreenShake, updateScreenShake } from './screenShake';
import { ArmedTrap } from './traps';

export interface RoundResult {
  currencyEarned: number;
  ragePeak: number;
  finaleTriggered: boolean;
  duration: number;
  timeElapsed: number;
}

export class RoundManager {
  target: TargetEntity;
  pranks: PrankObject[] = [];
  floatingTexts: FloatingText[] = [];
  particles: Particle[] = [];
  timeRemaining: number;
  roundDuration: number;
  ragePeak: number = 0;
  finaleTriggered: boolean = false;
  isComplete: boolean = false;
  prestigeLevel: number = 0;
  lastTriggeredTrap: ArmedTrap | null = null;
  
  clickPower: number = 1;
  spawnRate: number = balance.baseSpawnRatePerSec;
  rewardMult: number = 1.0;
  critChance: number = 0.0;
  autoPulse: number = 0;
  radiusRange: number = 0;
  comboMult: number = 1.0;

  spawnTimer: number = 0;
  pulseTimer: number = 0;
  comboCount: number = 0;
  comboTimer: number = 0;
  earnedCoinsBase: number = balance.baseReward;
  lastRageForTick: number = 0;

  constructor(ownedUpgrades: Record<string, number>, archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist' = 'road_rage', prestigeLevel: number = 0) {
    this.target = createTarget(archetype);
    this.roundDuration = balance.roundDurationSec;
    this.prestigeLevel = prestigeLevel;
    this.timeRemaining = this.roundDuration;
  }

  update(dt: number, tapped: boolean, tapX: number, tapY: number, canvasWidth: number, canvasHeight: number): void {
    if (this.isComplete) return;
    dt = Math.min(dt, 0.1);
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    updateTarget(this.target, dt, canvasWidth, canvasHeight);
    this.pranks = updatePranks(this.pranks, dt);
    updateFloatingTexts(this.floatingTexts, dt);
    updateParticles(this.particles, dt);
    updateScreenShake(dt);
  }

  getResult(): RoundResult {
    return { currencyEarned: 0, ragePeak: 0, finaleTriggered: false, duration: 0, timeElapsed: 0 };
  }
}
