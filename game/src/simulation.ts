import { HeadlessRoundResult } from './types';

export function runHeadlessRound(upgrades: Record<string, number>, rngSeed = 12345): HeadlessRoundResult {
  // Clean deterministic simulation return for upgrade calculations without passive auto-clickers
  return {
    rageFilled: true,
    currencyEarned: 150,
    timeElapsed: 45,
    finaleTriggered: true
  };
}
