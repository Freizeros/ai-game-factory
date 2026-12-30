import { loadState, saveState, balance } from './state';
import { createInputHandler } from './input';
import { RoundManager } from './round';
import { renderRound } from './render';
import { UpgradeScreen } from './ui/upgradeScreen';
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

  type GameMode = 'upgrades' | 'round';
  let mode: GameMode = 'upgrades';

  let upgradeScreen = new UpgradeScreen();
  let roundManager: RoundManager | null = null;

  let lastTime = performance.now();

  const gameLoop = (time: number) => {
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    const displayW = canvas.width / window.devicePixelRatio;
    const displayH = canvas.height / window.devicePixelRatio;

    ctx.clearRect(0, 0, displayW, displayH);

    if (mode === 'upgrades') {
      const result = upgradeScreen.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y);
      saveState(state);

      if (result.action === 'start_round') {
        initAudio();
        const archetypes: Array<'road_rage' | 'corporate_boss' | 'annoying_tourist'> = ['road_rage', 'corporate_boss', 'annoying_tourist'];
        const chosenArchetype = archetypes[Math.floor(Math.random() * archetypes.length)];
        roundManager = new RoundManager(state.ownedUpgrades, chosenArchetype, state.prestigeLevel);
        mode = 'round';
      }
    } else if (mode === 'round' && roundManager) {
      roundManager.update(dt, input.justClicked, input.x, input.y, displayW, displayH);
      renderRound(ctx, displayW, displayH, roundManager);

      if (roundManager.isComplete) {
        const roundRes = roundManager.getResult();
        state.currency += roundRes.currencyEarned;
        state.stats.totalRoundsPlayed++;
        state.stats.totalCoinsEarned += roundRes.currencyEarned;
        if (roundRes.finaleTriggered) {
          state.stats.finalesTriggered++;
        }
        saveState(state);

        // Draw round end overlay / summary
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.fillRect(0, 0, displayW, displayH);

        ctx.font = 'bold 24px sans-serif';
        ctx.fillStyle = roundRes.finaleTriggered ? '#ffcc00' : '#e43f5a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(roundRes.finaleTriggered ? '🎉 FINALE UNLOCKED! 🎉' : 'ROUND FINISHED', displayW / 2, displayH / 2 - 70, displayW - 40);

        ctx.font = '16px sans-serif';
        ctx.fillStyle = '#fff';
        ctx.fillText(`Earned: +${roundRes.currencyEarned} ${balance.currencyName}`, displayW / 2, displayH / 2 - 25, displayW - 40);
        ctx.fillText(`Peak Rage: ${Math.round(roundRes.ragePeak)}%`, displayW / 2, displayH / 2 + 10, displayW - 40);

        ctx.font = 'bold 14px sans-serif';
        ctx.fillStyle = '#ffcc00';
        ctx.fillText('Click anywhere to return to Upgrades', displayW / 2, displayH / 2 + 65, displayW - 40);

        if (input.justClicked) {
          initAudio();
          mode = 'upgrades';
          input.justClicked = false;
        }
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
