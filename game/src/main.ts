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
import { renderDollhouse } from './dollhouseArt';
import { PlayerController } from './player';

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

  // Keyboard Accessibility (Enter/Space triggers current screen action)
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      initAudio();
      if (mode === 'title') {
        startNewRound();
      } else if (mode === 'upgrades') {
        startNewRound();
      } else if (mode === 'summary') {
        const targetCurrency = balance.targetWinCurrency * Math.max(1, state.prestigeLevel + 1);
        if (state.currency >= targetCurrency && !victoryTriggeredThisPrestige) {
          victoryTriggeredThisPrestige = true;
          mode = 'victory';
        } else {
          mode = 'upgrades';
        }
      } else if (mode === 'victory') {
        startNewRound();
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
        // Check if toggle stance button clicked (bottom bar)
        const btnX = displayW / 2 - 80;
        const btnY = displayH - 65;
        const btnW = 160;
        const btnH = 45;
        if (input.x >= btnX && input.x <= btnX + btnW && input.y >= btnY && input.y <= btnY + btnH) {
          playerController.toggleStance();
        } else {
          playerController.handleTap(input.x, input.y, displayW, displayH);
        }
      }

      playerController.update(dt);
      roundManager.update(dt, false, 0, 0, displayW, displayH);

      // Render 2.0 4-Room Dollhouse & Prankster
      renderDollhouse(ctx, displayW, displayH, {
        activeHidingSpot: playerController.activeHidingSpotId || undefined
      });
      playerController.render(ctx, displayW, displayH);
      renderRound(ctx, displayW, displayH, roundManager, state.prestigeLevel);

      // Render Stance Toggle & UI Controls on bottom
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      const tBtnX = displayW / 2 - 80;
      const tBtnY = displayH - 65;
      ctx.beginPath();
      ctx.roundRect(tBtnX, tBtnY, 160, 45, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(playerController.stance === 'run' ? '🏃 MODE: RUN (LOUD)' : '🤫 MODE: SNEAK (QUIET)', displayW / 2, tBtnY + 28);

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
