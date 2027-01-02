import { balance } from './state';
import { TargetEntity, createTarget, updateTarget } from './entities/target';
import { Prankster, FloatingText, updateFloatingTexts } from './entities/prankster';
import { spawnPrankImpactParticles, Particle, updateParticles } from './particles';
import { triggerScreenShake, updateScreenShake } from './screenShake';
import { TRAP_TARGET_ITEMS } from './houseMap';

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
  timeElapsed: number = 0;
  isComplete: boolean = false;
  lastTriggeredTrap: any | null = null;
  comboCount: number = 0;
  triggeredTrapsCount: number = 0;
  maxTraps: number = TRAP_TARGET_ITEMS.length;
  caughtPlayer: boolean = false;

  constructor(ownedUpgrades: Record<string, number>, archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist' = 'road_rage', prestigeLevel: number = 0) {
    this.target = createTarget(archetype);
    this.prankster = { x: 80, y: 30, animationLock: 0 };
  }

  update(dt: number, tapped: boolean, tapX: number, tapY: number, canvasWidth: number, canvasHeight: number, playerHidden: boolean, playerRoom: string, targetRoom: string): void {
    if (this.isComplete) return;
    dt = Math.min(dt, 0.1);
    this.timeElapsed += dt;

    updateTarget(this.target, dt, canvasWidth, canvasHeight);
    updateFloatingTexts(this.floatingTexts, dt);
    updateParticles(this.particles, dt);
    updateScreenShake(dt);

    if (targetRoom === playerRoom && !playerHidden) {
      this.caughtPlayer = true;
      this.isComplete = true;
    }

    if (this.triggeredTrapsCount >= this.maxTraps) {
      this.isComplete = true;
    }
  }

  getResult(): RoundResult {
    const currencyEarned = this.caughtPlayer ? 50 : 250 + this.triggeredTrapsCount * 100;
    const ragePeak = this.caughtPlayer ? 1000 : (this.triggeredTrapsCount / this.maxTraps) * 1000;
    return {
      currencyEarned,
      ragePeak,
      finaleTriggered: this.triggeredTrapsCount >= this.maxTraps,
      duration: this.timeElapsed,
      timeElapsed: this.timeElapsed
    };
  }
}
