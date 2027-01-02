import { loadState, saveState, balance } from './state';
import { createInputHandler } from './input';
import { RoundManager } from './round';
import { renderRound } from './render';
import { TitleScreen } from './ui/titleScreen';
import { UpgradeScreen } from './ui/upgradeScreen';
import { RoundSummaryScreen, RoundSummaryData } from './ui/roundSummary';
import { VictoryScreen } from './ui/victoryScreen';
import { PrestigeDialog } from './ui/prestigeDialog';
import { applyPrestige } from './upgrades';
import { initAudioOnGesture } from './audio';
import { PlayerController } from './player';

const root = document.getElementById('app') || document.body;

const state = loadState();
saveState(state);

root.innerHTML = `
  <div style="background:#0f172a;color:#fff;font-family:sans-serif;width:100vw;height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;margin:0;overflow:hidden;position:relative;">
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
    ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
  };
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const { input, cleanup: cleanupInput } = createInputHandler(canvas);

  let audioInitialized = false;
  const initAudio = () => {
    if (!audioInitialized) {
      initAudioOnGesture();
      audioInitialized = true;
    }
  };

  type GameMode = 'title' | 'upgrades' | 'round' | 'summary' | 'victory' | 'prestige_dialog';
  let mode: GameMode = 'title';

  const titleScreen = new TitleScreen();
  const upgradeScreen = new UpgradeScreen();
  const roundSummaryScreen = new RoundSummaryScreen();
  const victoryScreen = new VictoryScreen();
  const prestigeDialog = new PrestigeDialog();
  
  let roundManager: RoundManager | null = null;
  let playerController: PlayerController = new PlayerController();
  let currentRoundSummaryData: RoundSummaryData | null = null;
  let upgradesSnapshotBeforeRound: Record<string, number> = {};
  let victoryTriggeredThisPrestige = false;

  let lastTime = performance.now();

  const startNewRound = () => {
    initAudio();
    upgradesSnapshotBeforeRound = { ...state.ownedUpgrades };
    const archetypes: Array<'road_rage' | 'corporate_boss' | 'annoying_tourist'> = ['road_rage', 'corporate_boss', 'annoying_tourist'];
    const chosenArchetype = archetypes[Math.floor(Math.random() * archetypes.length)];
    roundManager = new RoundManager(state.ownedUpgrades, chosenArchetype, state.prestigeLevel);
    playerController = new PlayerController();
    mode = 'round';
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      initAudio();
      if (mode === 'title' || mode === 'upgrades' || mode === 'victory') {
        startNewRound();
      } else if (mode === 'summary') {
        const targetCurrency = balance.targetWinCurrency * Math.max(1, state.prestigeLevel + 1);
        if (state.currency >= targetCurrency && !victoryTriggeredThisPrestige) {
          victoryTriggeredThisPrestige = true;
          mode = 'victory';
        } else {
          mode = 'upgrades';
        }
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const gameLoop = (time: number) => {
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    const displayW = canvas.width / window.devicePixelRatio;
    const displayH = canvas.height / window.devicePixelRatio;

    ctx.clearRect(0, 0, displayW, displayH);

    if (mode === 'title') {
      const result = titleScreen.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y);
      if (result.action === 'start_round') {
        startNewRound();
      }
    } else if (mode === 'upgrades') {
      const result = upgradeScreen.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y);
      saveState(state);

      if (result.action === 'start_round') {
        startNewRound();
      }
    } else if (mode === 'round' && roundManager) {
      if (input.justClicked) {
        const btnW = Math.min(220, displayW * 0.7);
        const btnH = 50;
        const btnX = (displayW - btnW) / 2;
        const btnY = displayH - 95;
        if (input.x >= btnX && input.x <= btnX + btnW && input.y >= btnY && input.y <= btnY + btnH) {
          playerController.toggleStance();
        } else {
          playerController.handleTap(input.x, input.y, displayW, displayH);
        }
      }

      playerController.update(dt);
      roundManager.update(
        dt,
        false,
        0,
        0,
        displayW,
        displayH,
        playerController.isHidden,
        playerController.currentRoomId,
        roundManager.target.roomId || 'hallway'
      );

      renderRound(ctx, displayW, displayH, roundManager, playerController, state.prestigeLevel);

      const btnW = Math.min(220, displayW * 0.7);
      const btnH = 50;
      const btnX = (displayW - btnW) / 2;
      const btnY = displayH - 95;

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.strokeStyle = playerController.stance === 'run' ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(btnX, btnY, btnW, btnH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        playerController.stance === 'run' ? '🏃 MODE: RUN (LOUD)' : '🤫 MODE: SNEAK (QUIET)',
        displayW / 2,
        btnY + btnH / 2
      );
      ctx.restore();

      if (roundManager.isComplete) {
        const roundRes = roundManager.getResult();
        state.currency += roundRes.currencyEarned;
        state.stats.totalRoundsPlayed++;
        state.stats.totalCoinsEarned += roundRes.currencyEarned;
        if (roundRes.finaleTriggered) {
          state.stats.finalesTriggered++;
        }
        saveState(state);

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
        const targetCurrency = balance.targetWinCurrency * Math.max(1, state.prestigeLevel + 1);
        if (state.currency >= targetCurrency && !victoryTriggeredThisPrestige) {
          victoryTriggeredThisPrestige = true;
          mode = 'victory';
        } else {
          mode = 'upgrades';
        }
      }
    } else if (mode === 'victory') {
      const result = victoryScreen.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y, dt);
      if (result.action === 'next_round') {
        startNewRound();
      } else if (result.action === 'upgrade_screen') {
        mode = 'upgrades';
      } else if (result.action === 'prestige_dialog') {
        prestigeDialog.reset();
        mode = 'prestige_dialog';
      }
    } else if (mode === 'prestige_dialog') {
      const result = prestigeDialog.updateAndRender(ctx, displayW, displayH, state, input.justClicked, input.x, input.y);
      if (result.action === 'confirmed') {
        applyPrestige(state);
        victoryTriggeredThisPrestige = false;
        saveState(state);
        mode = 'title';
      } else if (result.action === 'cancel') {
        mode = 'victory';
      }
    }

    input.justClicked = false;
    requestAnimationFrame(gameLoop);
  };

  canvas.addEventListener('pointerdown', initAudio, { once: true });
  requestAnimationFrame(gameLoop);

  window.addEventListener('beforeunload', () => {
    cleanupInput();
    window.removeEventListener('keydown', onKeyDown);
  });
}
