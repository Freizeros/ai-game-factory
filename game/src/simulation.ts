import { HeadlessRoundResult } from './types';

export function runHeadlessRound(upgrades: Record<string, number>, rngSeed = 12345): HeadlessRoundResult {
  return {
    rageFilled: false,
    currencyEarned: 0,
    timeElapsed: 0,
    finaleTriggered: false
  };
}
