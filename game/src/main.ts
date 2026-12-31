import { loadState, saveState, balance } from './state';
import { createInputHandler } from './input';
import { RoundManager } from './round';
import { renderRound } from './render';
import { TitleScreen } from './ui/titleScreen';
import { UpgradeScreen } from './ui/upgradeScreen';
import { RoundSummaryScreen, RoundSummaryData } from './ui/roundSummary';
import { playSound, initAudioOnGesture } from './audio';

const root = document.getElementById('app') || document.body;

const state = loadState();
saveState(state);

root.innerHTML = `
  <div style="background:#1a1a2e;color:#fff;font-family:sans-serif;width:100vw;height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;margin:0;overflow:hidden;position:relative;">
    <div id="game-container" style="position:relative;width:100%;max-width:480px;height:100%;max-height:854px;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 0 30px rgba(0,0,0,0.8);">
      <canvas id="gameCanvas" style="width:100%;height:100%;display:block;touch-action:none;cursor:pointer;"></canvas>
    </div>
  </div>
`;

const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');

if (canvas && ctx) {
  const resizeCanvas = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  };
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const { input, cleanup: cleanupInput } = createInputHandler(canvas);

  // Initialize audio on first user gesture
  let audioInitialized = false;
  const initAudio = () => {
    if (!audioInitialized) {
      initAudioOnGesture();
      audioInitialized = true;
    }
  };

  type GameMode = 'title' | 'upgrades' | 'round' | 'summary';
  let mode: GameMode = 'title';

  const titleScreen = new TitleScreen();
  const upgradeScreen = new UpgradeScreen();
  const roundSummaryScreen = new RoundSummaryScreen();
  
  let roundManager: RoundManager | null = null;
  let currentRoundSummaryData: RoundSummaryData | null = null;
  let upgradesSnapshotBeforeRound: Record<string, number> = {};

  let lastTime = performance.now();

  // Keyboard Accessibility (Enter/Space triggers action)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      initAudio();
      input.justClicked = true;
    }
  });

  const gameLoop = (time: number) => {
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    const displayW = canvas.width / window.devicePixelRatio;
    const displayH = canvas.height / window.devicePixelRatio;

    ctx.clearRect(0, 0, displayW, displayH);

    if (mode === 'title') {
      const result = titleScreen.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y);
      if (result.action === 'start_round') {
        initAudio();
        upgradesSnapshotBeforeRound = { ...state.ownedUpgrades };
        const archetypes: Array<'road_rage' | 'corporate_boss' | 'annoying_tourist'> = ['road_rage', 'corporate_boss', 'annoying_tourist'];
        const chosenArchetype = archetypes[Math.floor(Math.random() * archetypes.length)];
        roundManager = new RoundManager(state.ownedUpgrades, chosenArchetype, state.prestigeLevel);
        mode = 'round';
      }
    } else if (mode === 'upgrades') {
      const result = upgradeScreen.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y);
      saveState(state);

      if (result.action === 'start_round') {
        initAudio();
        upgradesSnapshotBeforeRound = { ...state.ownedUpgrades };
        const archetypes: Array<'road_rage' | 'corporate_boss' | 'annoying_tourist'> = ['road_rage', 'corporate_boss', 'annoying_tourist'];
        const chosenArchetype = archetypes[Math.floor(Math.random() * archetypes.length)];
        roundManager = new RoundManager(state.ownedUpgrades, chosenArchetype, state.prestigeLevel);
        mode = 'round';
      }
    } else if (mode === 'round' && roundManager) {
      roundManager.update(dt, input.justClicked, input.x, input.y, displayW, displayH);
      renderRound(ctx, displayW, displayH, roundManager, state.prestigeLevel);

      if (roundManager.isComplete) {
        const roundRes = roundManager.getResult();
        state.currency += roundRes.currencyEarned;
        state.stats.totalRoundsPlayed++;
        state.stats.totalCoinsEarned += roundRes.currencyEarned;
        if (roundRes.finaleTriggered) {
          state.stats.finalesTriggered++;
        }
        saveState(state);

        // Track actual upgrades unlocked this round dynamically
        const upgradesUnlockedThisRound: Array<{ name: string; level: number }> = [];
        balance.upgrades.forEach(u => {
          const beforeLvl = upgradesSnapshotBeforeRound[u.id] || 0;
          const currentLvl = state.ownedUpgrades[u.id] || 0;
          if (currentLvl > beforeLvl) {
            upgradesUnlockedThisRound.push({ name: u.name, level: currentLvl });
          }
        });

        currentRoundSummaryData = {
          currencyEarned: roundRes.currencyEarned,
          ragePeak: roundRes.ragePeak,
          timeSurvived: roundRes.timeElapsed,
          roundDuration: roundRes.duration,
          finaleTriggered: roundRes.finaleTriggered,
          upgradesUnlockedThisRound
        };

        mode = 'summary';
      }
    } else if (mode === 'summary' && currentRoundSummaryData) {
      const result = roundSummaryScreen.updateAndRender(ctx, displayW, displayH, currentRoundSummaryData, input.justClicked, input.x, input.y);
      if (result.action === 'continue') {
        mode = 'upgrades';
      }
    }

    input.justClicked = false;
    requestAnimationFrame(gameLoop);
  };

  // Initialize audio on first interaction
  canvas.addEventListener('click', initAudio, { once: true });
  canvas.addEventListener('touchstart', initAudio, { once: true, passive: true });

  requestAnimationFrame(gameLoop);

  window.addEventListener('beforeunload', () => {
    cleanupInput();
  });
}
