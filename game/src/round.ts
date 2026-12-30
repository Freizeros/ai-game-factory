import { balance } from './state';
import { TargetEntity, createTarget, updateTarget, hitTarget } from './entities/target';
import { PrankObject, spawnPrank, updatePranks, FloatingText, spawnFloatingText, updateFloatingTexts } from './entities/prankster';
import { playSound } from './audio';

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
  timeRemaining: number;
  roundDuration: number;
  ragePeak: number = 0;
  finaleTriggered: boolean = false;
  isComplete: boolean = false;
  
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

  constructor(ownedUpgrades: Record<string, number>, archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist' = 'road_rage') {
    this.target = createTarget(archetype);
    this.roundDuration = balance.roundDurationSec;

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

    // Handle manual tap / click
    if (tapped) {
      const dx = tapX - this.target.x;
      const dy = tapY - this.target.y;
      const distSq = dx * dx + dy * dy;
      const hitRadius = (this.target.width / 2 + 40 + this.radiusRange);

      if (distSq <= hitRadius * hitRadius || true) { // Always allow tap anywhere to trigger prank toward target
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
        spawnFloatingText(this.floatingTexts, isCrit ? `CRIT! +${damage}` : `+${damage}`, this.target.x, this.target.y - 70, isCrit ? '#ff3366' : '#ffcc00', isCrit ? 22 : 18);

        if (isCrit) {
          playSound('confetti');
        } else {
          playSound('boing');
        }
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
      spawnFloatingText(this.floatingTexts, `Auto! +${damage}`, this.target.x + (Math.random() * 60 - 30), this.target.y - 40, '#33ccff', 16);
      playSound('honk');
    }

    // Auto pulse wave
    if (this.autoPulse > 0) {
      this.pulseTimer += dt;
      if (this.pulseTimer >= 3.0) {
        this.pulseTimer = 0;
        const pulseDamage = Math.round(this.autoPulse * 15);
        hitTarget(this.target, pulseDamage);
        this.ragePeak = Math.max(this.ragePeak, this.target.rage);
        spawnFloatingText(this.floatingTexts, `SIREN WAVE! +${pulseDamage}`, this.target.x, this.target.y - 100, '#ff9900', 20);
        playSound('slide');
      }
    }

    this.pranks = updatePranks(this.pranks, dt);
    updateFloatingTexts(this.floatingTexts, dt);

    // Check win condition (Rage 100%) or time out
    if (this.target.rage >= this.target.maxRage) {
      this.finaleTriggered = true;
      this.isComplete = true;
    } else if (this.timeRemaining <= 0) {
      this.finaleTriggered = this.target.rage >= 80; // generous completion if high rage
      this.isComplete = true;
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
