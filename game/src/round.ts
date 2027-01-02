import { balance } from './state';
import { TargetEntity, createTarget, updateTarget } from './entities/target';
import { Prankster, updatePrankster, FloatingText, updateFloatingTexts } from './entities/prankster';
import { playSound } from './audio';
import { spawnPrankImpactParticles, Particle, updateParticles } from './particles';
import { spawnCurrencyNumber } from './ui/floatingNumbers';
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
  prankster: Prankster;
  floatingTexts: FloatingText[] = [];
  particles: Particle[] = [];
  timeRemaining: number;
  roundDuration: number;
  isComplete: boolean = false;
  lastTriggeredTrap: ArmedTrap | null = null;
  comboCount: number = 0;
  
  constructor(ownedUpgrades: Record<string, number>, archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist' = 'road_rage', prestigeLevel: number = 0) {
    this.target = createTarget(archetype);
    this.prankster = { x: 80, y: 30, animationLock: 0 };
    this.roundDuration = balance.roundDurationSec;
    this.timeRemaining = this.roundDuration;
  }

  update(dt: number, tapped: boolean, tapX: number, tapY: number, canvasWidth: number, canvasHeight: number): void {
    if (this.isComplete) return;
    dt = Math.min(dt, 0.1);
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    updateTarget(this.target, dt, canvasWidth, canvasHeight);
    updatePrankster(this.prankster, dt);
    updateFloatingTexts(this.floatingTexts, dt);
    updateParticles(this.particles, dt);
    updateScreenShake(dt);
  }

  getResult(): RoundResult {
    return { currencyEarned: 0, ragePeak: 0, finaleTriggered: false, duration: 0, timeElapsed: 0 };
  }
}
