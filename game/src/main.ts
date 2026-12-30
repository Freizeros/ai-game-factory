import { loadState, saveState, balance } from './state';
import { createInputHandler } from './input';
import { RoundManager } from './round';
import { renderRound } from './render';

const root = document.getElementById('app') || document.body;

const state = loadState();
saveState(state);

// Setup responsive Canvas UI layout for Active Round Gameplay Loop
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
  // Resize canvas resolution to match CSS display size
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
  let roundManager = new RoundManager(state.ownedUpgrades, 'road_rage');

  let lastTime = performance.now();

  const gameLoop = (time: number) => {
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    const displayW = canvas.width / window.devicePixelRatio;
    const displayH = canvas.height / window.devicePixelRatio;

    // Update round
    roundManager.update(dt, input.justClicked, input.x, input.y, displayW, displayH);
    input.justClicked = false; // consume click

    // Render round
    ctx.clearRect(0, 0, displayW, displayH);
    renderRound(ctx, displayW, displayH, roundManager);

    if (roundManager.isComplete) {
      const result = roundManager.getResult();
      state.currency += result.currencyEarned;
      state.stats.totalRoundsPlayed++;
      state.stats.totalCoinsEarned += result.currencyEarned;
      if (result.finaleTriggered) {
        state.stats.finalesTriggered++;
      }
      saveState(state);

      // Draw completion overlay
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(0, 0, displayW, displayH);

      ctx.font = 'bold 26px sans-serif';
      ctx.fillStyle = result.finaleTriggered ? '#ffcc00' : '#e43f5a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(result.finaleTriggered ? '🎉 FINALE UNLOCKED! 🎉' : 'ROUND FINISHED', displayW / 2, displayH / 2 - 60, displayW - 40);

      ctx.font = '18px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(`Earned: +${result.currencyEarned} ${balance.currencyName}`, displayW / 2, displayH / 2 - 15, displayW - 40);
      ctx.fillText(`Peak Rage: ${Math.round(result.ragePeak)}%`, displayW / 2, displayH / 2 + 20, displayW - 40);

      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#aaa';
      ctx.fillText('Click anywhere to restart round', displayW / 2, displayH / 2 + 70, displayW - 40);

      if (input.justClicked) {
        roundManager = new RoundManager(state.ownedUpgrades, Math.random() > 0.5 ? 'corporate_boss' : 'road_rage');
        input.justClicked = false;
      }
    }

    requestAnimationFrame(gameLoop);
  };

  requestAnimationFrame(gameLoop);

  window.addEventListener('beforeunload', () => {
    cleanupInput();
  });
}
