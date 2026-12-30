import { balance } from './state';
import { TargetEntity, createTarget, updateTarget, hitTarget } from './entities/target';
import { PrankObject, spawnPrank, updatePranks, FloatingText, updateFloatingTexts } from './entities/prankster';
import { playSound } from './audio';
import { spawnPrankImpactParticles, spawnFinaleParticles, Particle, updateParticles, renderParticles } from './particles';
import { spawnDamageNumber, spawnCurrencyNumber, spawnRageNumber, spawnAutoPrankNumber, updateFloatingNumbers } from './ui/floatingNumbers';
import { triggerScreenShake, updateScreenShake } from './screenShake';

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
  
  // Upgrades stats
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

    // Prestige gives a permanent coin multiplier (+50% per prestige level)
    if (this.prestigeLevel > 0) {
      this.rewardMult += this.prestigeLevel * 0.5;
    }

    // Compute upgrades
    balance.upgrades.forEach(u => {
      const lvl = ownedUpgrades[u.id] || 0;
      if (lvl <= 0) return;
      switch (u.effectType) {
        case 'click_power':
          this.clickPower += u.effectValue * lvl;
          break;
        case 'spawn_rate':
          this.spawnRate += u.effectValue * lvl;
          break;
        case 'reward_mult':
          this.rewardMult += u.effectValue * lvl;
          break;
        case 'crit_chance':
          this.critChance += u.effectValue * lvl;
          break;
        case 'auto_pulse':
          this.autoPulse += u.effectValue * lvl;
          break;
        case 'round_time':
          this.roundDuration += u.effectValue * lvl;
          break;
        case 'radius_or_range':
          this.radiusRange += u.effectValue * lvl;
          break;
        case 'combo_mult':
          this.comboMult += u.effectValue * lvl;
          break;
      }
    });

    this.timeRemaining = this.roundDuration;
  }

  update(dt: number, tapped: boolean, tapX: number, tapY: number, canvasWidth: number, canvasHeight: number): void {
    if (this.isComplete) return;

    // Clamp dt
    dt = Math.min(dt, 0.1);
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    // Combo timer
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    updateTarget(this.target, dt);
    this.target.x = canvasWidth / 2;
    this.target.y = canvasHeight / 2 - 20;

    // Rage meter tick sound (every 10 rage points)
    if (this.target.rage >= this.lastRageForTick + 10) {
      this.lastRageForTick = Math.floor(this.target.rage / 10) * 10;
      playSound('rageTick');
    }

    // Handle manual tap / click
    if (tapped) {
      this.comboCount++;
      this.comboTimer = 2.5;
      const isCrit = Math.random() < this.critChance;
      const critMult = isCrit ? 3.0 : 1.0;
      const comboBonus = 1 + (this.comboCount * 0.1 * this.comboMult);
      const damage = Math.round(10 * this.clickPower * critMult * comboBonus);

      hitTarget(this.target, damage);
      this.ragePeak = Math.max(this.ragePeak, this.target.rage);

      const prankTypes: Array<'hammer' | 'confetti' | 'horn' | 'megaphone'> = ['hammer', 'confetti', 'horn', 'megaphone'];
      const chosenType = prankTypes[Math.floor(Math.random() * prankTypes.length)];

      this.pranks.push(spawnPrank(tapX, tapY, this.target.x, this.target.y, chosenType, damage, isCrit));
      
      // Particles on impact
      spawnPrankImpactParticles(this.particles, this.target.x, this.target.y - 20, isCrit ? 20 : 12, isCrit);
      
      // Floating numbers
      spawnDamageNumber(this.floatingTexts, this.target.x, this.target.y - 70, damage, isCrit);
      spawnRageNumber(this.floatingTexts, this.target.x, this.target.y - 40, damage);

      if (isCrit) {
        playSound('confetti');
      } else {
        playSound('tapPrank');
      }
    }

    // Auto-prankster spawns
    this.spawnTimer += dt;
    const spawnInterval = 1 / Math.max(0.2, this.spawnRate);
    if (this.spawnTimer >= spawnInterval) {
      this.spawnTimer = 0;
      const angle = Math.random() * Math.PI * 2;
      const spawnDist = 200 + Math.random() * 100;
      const startX = this.target.x + Math.cos(angle) * spawnDist;
      const startY = this.target.y + Math.sin(angle) * spawnDist;

      const isCrit = Math.random() < this.critChance;
      const critMult = isCrit ? 3.0 : 1.0;
      const damage = Math.round(8 * this.clickPower * critMult);

      this.pranks.push(spawnPrank(startX, startY, this.target.x, this.target.y, 'horn', damage, isCrit));
      hitTarget(this.target, damage);
      this.ragePeak = Math.max(this.ragePeak, this.target.rage);
      
      // Particles for auto prank
      spawnPrankImpactParticles(this.particles, this.target.x, this.target.y - 20, isCrit ? 15 : 8, isCrit);
      
      spawnAutoPrankNumber(this.floatingTexts, this.target.x, this.target.y - 30, damage);
      playSound('autoPrank');
    }

    // Auto pulse wave
    if (this.autoPulse > 0) {
      this.pulseTimer += dt;
      if (this.pulseTimer >= 3.0) {
        this.pulseTimer = 0;
        const pulseDamage = Math.round(this.autoPulse * 15);
        hitTarget(this.target, pulseDamage);
        this.ragePeak = Math.max(this.ragePeak, this.target.rage);
        spawnRageNumber(this.floatingTexts, this.target.x, this.target.y - 100, pulseDamage);
        spawnPrankImpactParticles(this.particles, this.target.x, this.target.y - 50, 25, true);
        playSound('slide');
      }
    }

    this.pranks = updatePranks(this.pranks, dt);
    updateFloatingTexts(this.floatingTexts, dt);
    updateFloatingNumbers(this.floatingTexts, dt);
    updateParticles(this.particles, dt);
    updateScreenShake(dt);

    // Check win condition (Rage 100%) or time out
    if (this.target.rage >= this.target.maxRage) {
      this.finaleTriggered = true;
      this.isComplete = true;
      // Finale effects
      spawnFinaleParticles(this.particles, this.target.x, this.target.y - 50, 70);
      triggerScreenShake(7, 0.12);
      playSound('finale');
    } else if (this.timeRemaining <= 0) {
      this.finaleTriggered = this.target.rage >= 80;
      this.isComplete = true;
      if (this.finaleTriggered) {
        spawnFinaleParticles(this.particles, this.target.x, this.target.y - 50, 50);
        triggerScreenShake(5, 0.1);
        playSound('finale');
      }
    }
  }

  getResult(): RoundResult {
    let currencyEarned = Math.round(this.earnedCoinsBase * this.rewardMult);
    if (this.finaleTriggered) {
      currencyEarned = Math.round(currencyEarned * 1.5);
    }
    return {
      currencyEarned,
      ragePeak: this.ragePeak,
      finaleTriggered: this.finaleTriggered,
      duration: this.roundDuration,
      timeElapsed: this.roundDuration - this.timeRemaining
    };
  }
}
