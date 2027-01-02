import { TargetEntity, createTarget, updateTarget } from './entities/target';
import { Prankster, FloatingText, updateFloatingTexts } from './entities/prankster';
import { Particle, updateParticles } from './particles';
import { updateScreenShake } from './screenShake';
import { TRAP_TARGET_ITEMS } from './houseMap';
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
  timeElapsed: number = 0;
  isComplete: boolean = false;
  isWin: boolean = false;
  comboCount: number = 0;
  triggeredTrapsCount: number = 0;
  maxTraps: number = TRAP_TARGET_ITEMS.length;
  caughtPlayer: boolean = false;
  armedTraps: ArmedTrap[] = [];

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
    updateScreenShake(dt);

    if (targetRoom === playerRoom && !playerHidden) {
      this.isComplete = true;
      this.isWin = false;
    }

    if (this.triggeredTrapsCount >= this.maxTraps) {
      this.isComplete = true;
      this.isWin = true;
    }
  }

  getResult(): RoundResult {
    return {
      currencyEarned: this.isWin ? 500 : (this.caughtPlayer ? 50 : 100),
      ragePeak: this.target.rage,
      finaleTriggered: this.isWin,
      duration: this.timeElapsed,
      timeElapsed: this.timeElapsed
    };
  }
}
