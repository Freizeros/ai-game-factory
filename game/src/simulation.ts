import { HeadlessRoundResult } from './types';
import { balance } from './state';

export function runHeadlessRound(upgrades: Record<string, number>, rngSeed = 12345): HeadlessRoundResult {
  // Pseudo-random number generator for deterministic simulation
  let seed = rngSeed;
  const random = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  // Compute stats from upgrades
  let clickPower = 1;
  let spawnRate = balance.baseSpawnRatePerSec;
  let rewardMult = 1.0;
  let critChance = 0.0;
  let autoPulse = 0;
  let roundDuration = balance.roundDurationSec;

  balance.upgrades.forEach(u => {
    const lvl = upgrades[u.id] || 0;
    if (lvl <= 0) return;
    switch (u.effectType) {
      case 'click_power':
        clickPower += u.effectValue * lvl;
        break;
      case 'spawn_rate':
        spawnRate += u.effectValue * lvl;
        break;
      case 'reward_mult':
        rewardMult += u.effectValue * lvl;
        break;
      case 'crit_chance':
        critChance += u.effectValue * lvl;
        break;
      case 'auto_pulse':
        autoPulse += u.effectValue * lvl;
        break;
      case 'round_time':
        roundDuration += u.effectValue * lvl;
        break;
      case 'radius_or_range':
        // increases splash / coverage
        break;
      case 'combo_mult':
        rewardMult += u.effectValue * lvl * 0.5;
        break;
    }
  });

  const maxRage = 1000;
  let currentRage = 0;
  let timeElapsed = 0;
  const timeStep = 0.5; // simulation tick in seconds

  let pranksFired = 0;

  while (timeElapsed < roundDuration && currentRage < maxRage) {
    timeElapsed += timeStep;

    // Automatic pranks & pulses
    const autoPranks = spawnRate * timeStep;
    pranksFired += autoPranks;

    const ragePerPrank = 10 * clickPower;
    const isCrit = random() < critChance;
    const critMultiplier = isCrit ? 3.0 : 1.0;

    currentRage += autoPranks * ragePerPrank * critMultiplier;

    if (autoPulse > 0 && timeElapsed % 3 < timeStep) {
      currentRage += autoPulse * 25;
    }
  }

  const rageFilled = currentRage >= maxRage;
  const finaleTriggered = rageFilled;

  // Calculate currency earned
  let currencyEarned = balance.baseReward * rewardMult;
  if (rageFilled) {
    currencyEarned *= 1.5;
  }
  currencyEarned = Math.round(currencyEarned);

  return {
    rageFilled,
    currencyEarned,
    timeElapsed: Math.min(roundDuration, timeElapsed),
    finaleTriggered
  };
}
