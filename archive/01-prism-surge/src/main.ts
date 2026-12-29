// game/src/main.ts
import {
  loadPlayerState,
  savePlayerState,
  computeClickPower,
  computeSpawnRate,
  computeRefractionRadius,
  computeComboMultiplier,
  checkMilestones,
  prestigeReset,
  balance,
} from './state';
import { GameMode, PlayerState, Crystal, Shard, Ripple } from './types';
import { drawUpgradeScreen, drawTitleScreen, handleUItrasoundClick } from './ui';
import { playLaserPulseSound, playDetonationSound, playShardCollectSound, playPurchaseSound, playRoundEndSound } from './audio';
import { spawnExplosion, spawnFloatingText, clearParticles } from './particles';
import { renderGameScene } from './renderer';

const rawCanvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!rawCanvas) {
  throw new Error('Canvas element #game not found');
}
const canvas: HTMLCanvasElement = rawCanvas;

const rawCtx = canvas.getContext('2d');
if (!rawCtx) {
  throw new Error('2D context not available');
}
const ctx: CanvasRenderingContext2D = rawCtx;

let width = 0;
let height = 0;
let ripples: Ripple[] = [];
let crystals: Crystal[] = [];
let shards: Shard[] = [];
let laserTrail: { x1: number; y1: number; x2: number; y2: number; alpha: number; color?: string }[] = [];

const playerState: PlayerState = loadPlayerState();
let gameMode: GameMode = 'menu';
let roundShardsEarned = 0;

let cursorX = 0;
let cursorY = 0;
let isMouseDown = false;
let combo = 0;
let comboTimer = 0;
let screenShakeTimer = 0;
let screenShakeMagnitude = 0;

// --- Canvas resize ------------------------------------------------------
function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(100, Math.floor(window.innerWidth));
  height = Math.max(100, Math.floor(window.innerHeight));
  canvas.width = Math.max(100, Math.floor(width * dpr));
  canvas.height = Math.max(100, Math.floor(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (cursorX === 0 && cursorY === 0) {
    cursorX = width / 2;
    cursorY = height / 2;
  }
}

window.addEventListener('resize', resize);
resize();

// --- Game state --------------------------------------------------------
const roundDurationMs = balance.roundDurationSec * 1000;
let roundStart = performance.now();
let lastSpawn = performance.now();
let lastFrameTime = performance.now();
let running = true;

function startNewRound(): void {
  playerState.runsPlayed = Math.max(0, Math.floor(playerState.runsPlayed + 1));
  savePlayerState(playerState);
  crystals = [];
  shards = [];
  ripples = [];
  laserTrail = [];
  clearParticles();
  roundShardsEarned = 0;
  combo = 0;
  comboTimer = 0;
  screenShakeTimer = 0;
  screenShakeMagnitude = 0;
  roundStart = performance.now();
  lastSpawn = performance.now();
  lastFrameTime = performance.now();
  running = true;
  gameMode = 'playing';
}

// Spawn a large geometric prism crystal
function spawnCrystal(): void {
  const r = Math.max(20, Math.min(36, 24 + Math.random() * 10));
  const side = Math.floor(Math.random() * 4);
  let x = 0, y = 0;
  const topMargin = 70;
  switch (side) {
    case 0:
      x = Math.random() * width;
      y = topMargin - r;
      break;
    case 1:
      x = width + r;
      y = topMargin + Math.random() * (height - topMargin - 50);
      break;
    case 2:
      x = Math.random() * width;
      y = height + r;
      break;
    case 3:
      x = -r;
      y = topMargin + Math.random() * (height - topMargin - 50);
      break;
  }
  const speed = 15 + Math.random() * 18;
  const targetX = Math.max(r, Math.min(width - r, width * (0.2 + Math.random() * 0.6)));
  const targetY = Math.max(topMargin + r, Math.min(height - r, height * (0.3 + Math.random() * 0.5)));
  const angle = Math.atan2(targetY - y, targetX - x);
  const vx = Number.isFinite(Math.cos(angle) * speed) ? Math.cos(angle) * speed : 5;
  const vy = Number.isFinite(Math.sin(angle) * speed) ? Math.sin(angle) * speed : 5;
  const hp = Math.floor(3 + Math.random() * 4);

  // Vivid refraction color spectrum for crystals
  const prismColors = ['#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#34d399', '#facc15'];
  const color = prismColors[Math.floor(Math.random() * prismColors.length)];

  crystals.push({
    x,
    y,
    vx,
    vy,
    radius: r,
    maxHp: hp,
    hp,
    sides: Math.floor(3 + Math.random() * 4),
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 1.5,
    flashTimer: 0,
    color,
  });
}

// Shatter crystal into glowing shards & vibrant impact particles
function shatterCrystal(c: Crystal): void {
  playDetonationSound();
  spawnExplosion(c.x, c.y, c.color || '#38bdf8', 20);
  ripples.push({ x: c.x, y: c.y, radius: 10, alpha: 1, color: c.color || '#38bdf8' });

  // Floating reward number upon prism shatter
  const shardVal = Math.max(1, Math.floor(computeClickPower(playerState)));
  spawnFloatingText(c.x, c.y - 10, `✨ SHATTER! +${shardVal * 2}`, '#34d399');

  const shardCount = Math.max(2, Math.floor(c.maxHp * 1.5));
  for (let i = 0; i < shardCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 5;
    shards.push({
      x: c.x,
      y: c.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      value: shardVal,
      life: 8.0,
      color: c.color || '#facc15',
    });
  }
}

// Check quick upgrades button click in HUD
function checkTopHudClick(clientX: number, clientY: number): boolean {
  const btnW = width < 520 ? 76 : 88;
  const btnH = 28;
  const btnX = width - btnW - 12;
  const btnY = 12;

  if (clientX >= btnX && clientX <= btnX + btnW && clientY >= btnY && clientY <= btnY + btnH) {
    if (gameMode === 'playing') {
      running = false;
      playRoundEndSound();
      gameMode = 'round_summary';
      savePlayerState(playerState);
      return true;
    }
  }
  return false;
}

// Pointer events handling
canvas.addEventListener('pointermove', (e: PointerEvent) => {
  const rect = canvas.getBoundingClientRect();
  cursorX = e.clientX - rect.left;
  cursorY = e.clientY - rect.top;
});

canvas.addEventListener('pointerdown', (e: PointerEvent) => {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.clientX - rect.left;
  const clientY = e.clientY - rect.top;
  cursorX = clientX;
  cursorY = clientY;
  isMouseDown = true;

  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

  if (gameMode === 'menu') {
    handleUItrasoundClick(
      clientX,
      clientY,
      playerState,
      () => {},
      () => {},
      () => {
        playPurchaseSound();
        startNewRound();
      },
      () => {}
    );
    return;
  }

  if (gameMode === 'round_summary') {
    handleUItrasoundClick(
      clientX,
      clientY,
      playerState,
      () => {
        playPurchaseSound();
      },
      () => {
        playPurchaseSound();
        startNewRound();
      },
      () => {},
      () => {
        playPurchaseSound();
        prestigeReset(playerState);
        gameMode = 'menu';
      }
    );
    return;
  }

  if (gameMode === 'playing') {
    if (checkTopHudClick(clientX, clientY)) return;
    if (!running) return;

    // Pulse Wave / Beam burst from cursor
    triggerPulseBurst(clientX, clientY);
  }
});

canvas.addEventListener('pointerup', () => {
  isMouseDown = false;
});

canvas.addEventListener('pointercancel', () => {
  isMouseDown = false;
});

function triggerPulseBurst(px: number, py: number): void {
  const auraRadius = computeRefractionRadius(playerState);
  const clickPower = Math.max(1, Math.floor(computeClickPower(playerState)));
  const comboMult = computeComboMultiplier(playerState, combo);

  ripples.push({ x: px, y: py, radius: 10, alpha: 1, color: '#facc15' });

  let hitCount = 0;
  for (let i = crystals.length - 1; i >= 0; i--) {
    const c = crystals[i];
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    const dist = Math.hypot(c.x - px, c.y - py);
    if (dist <= auraRadius + c.radius) {
      hitCount++;
      c.hp -= clickPower;
      c.flashTimer = 0.12;
      
      // Glowing refraction laser trail with vibrant prismatic color
      laserTrail.push({ x1: px, y1: py, x2: c.x, y2: c.y, alpha: 1, color: c.color || '#38bdf8' });
      playLaserPulseSound(hitCount);

      if (c.hp <= 0) {
        shatterCrystal(c);
        crystals.splice(i, 1);
      }
    }
  }

  if (hitCount > 0) {
    combo++;
    comboTimer = 2.5; // combo window

    // Trigger crisp screen shake on high combo hits (combo >= 3)
    if (combo >= 3) {
      screenShakeTimer = Math.min(0.35, 0.15 + combo * 0.03);
      screenShakeMagnitude = Math.min(12, 4 + combo * 1.2);
    }

    const totalGain = Math.max(1, Math.round(hitCount * clickPower * comboMult));
    playerState.shards = Math.max(0, Math.floor(playerState.shards + totalGain));
    playerState.totalShardsEarned = Math.max(0, Math.floor(playerState.totalShardsEarned + totalGain));
    roundShardsEarned = Math.max(0, Math.floor(roundShardsEarned + totalGain));
    if (playerState.shards > playerState.highScore) {
      playerState.highScore = playerState.shards;
    }
    checkMilestones(playerState);
    savePlayerState(playerState);

    spawnFloatingText(px, py - 20, `+${totalGain} (x${comboMult.toFixed(1)})`, '#facc15');
  }
}

// --- Main loop ---------------------------------------------------------
function render(currentTime: number): void {
  const rawDt = (currentTime - lastFrameTime) / 1000;
  lastFrameTime = currentTime;
  const dt = Math.max(0, Math.min(0.05, Number.isFinite(rawDt) ? rawDt : 0.016));

  const now = currentTime;
  const elapsed = Math.max(0, now - roundStart);

  // Update screen shake
  if (screenShakeTimer > 0) {
    screenShakeTimer -= dt;
    if (screenShakeTimer <= 0) {
      screenShakeMagnitude = 0;
    }
  }

  if (gameMode === 'menu') {
    drawTitleScreen(ctx, width, height, playerState);
  } else if (gameMode === 'playing') {
    if (running && elapsed >= roundDurationMs) {
      running = false;
      playRoundEndSound();
      // Slow-motion shockwave shattering remaining active crystals
      for (const c of crystals) {
        shatterCrystal(c);
      }
      crystals = [];
      setTimeout(() => {
        gameMode = 'round_summary';
        savePlayerState(playerState);
      }, 1500);
    }

    if (running) {
      // Combo decay
      if (combo > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          combo = 0;
        }
      }

      // Continuous aura passive damage on mouse/touch move
      const auraRadius = computeRefractionRadius(playerState);
      if (isMouseDown || cursorX > 0) {
        for (const c of crystals) {
          if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
          const dist = Math.hypot(c.x - cursorX, c.y - cursorY);
          if (dist <= auraRadius) {
            c.hp -= dt * 2.5; // continuous aura burn
            c.flashTimer = 0.05;
            if (c.hp <= 0) {
              shatterCrystal(c);
              const index = crystals.indexOf(c);
              if (index >= 0) crystals.splice(index, 1);
              const gain = Math.max(1, Math.floor(computeClickPower(playerState)));
              playerState.shards += gain;
              playerState.totalShardsEarned += gain;
              roundShardsEarned += gain;
              savePlayerState(playerState);
            }
          }
        }
      }

      // Spawn crystals
      const spawnRate = Math.max(0.1, Math.min(6, computeSpawnRate(playerState)));
      const interval = 1000 / spawnRate;
      let spawnSafety = 0;
      while (now - lastSpawn >= interval && spawnSafety < 10) {
        spawnCrystal();
        lastSpawn += interval;
        spawnSafety++;
      }
      if (now - lastSpawn > interval * 5) {
        lastSpawn = now;
      }
    }

    // Update crystals physics
    for (const c of crystals) {
      if (Number.isFinite(c.vx) && Number.isFinite(c.vy)) {
        c.x += c.vx * dt * 60;
        c.y += c.vy * dt * 60;
        c.rotation += c.rotSpeed * dt;

        // Gentle bounce inside bounds
        const margin = 40;
        if (c.x < margin || c.x > width - margin) c.vx *= -1;
        if (c.y < 80 || c.y > height - margin) c.vy *= -1;
      }
    }

    crystals = crystals.filter(
      (c) =>
        c &&
        Number.isFinite(c.x) &&
        Number.isFinite(c.y) &&
        c.x > -150 &&
        c.x < width + 150 &&
        c.y > -150 &&
        c.y < height + 150
    );

    // Update and magnet-fly shards to cursor/HUD counter
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) {
        shards.splice(i, 1);
        continue;
      }
      s.life -= dt;
      const dx = cursorX - s.x;
      const dy = cursorY - s.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 180) {
        // magnetic pull
        const pullSpeed = 12 + (180 - dist) * 0.1;
        s.vx = (dx / (dist || 1)) * pullSpeed;
        s.vy = (dy / (dist || 1)) * pullSpeed;
      }

      s.x += s.vx;
      s.y += s.vy;

      if (dist < 24 || s.life <= 0) {
        playerState.shards = Math.max(0, Math.floor(playerState.shards + s.value));
        playerState.totalShardsEarned = Math.max(0, Math.floor(playerState.totalShardsEarned + s.value));
        roundShardsEarned = Math.max(0, Math.floor(roundShardsEarned + s.value));
        playShardCollectSound();
        spawnFloatingText(s.x, s.y, `+${s.value}`, s.color || '#facc15');
        shards.splice(i, 1);
      }
    }
    if (shards.length > 60) {
      shards = shards.slice(shards.length - 60);
    }

    const comboMult = computeComboMultiplier(playerState, combo);

    // Apply screen shake transform offset
    ctx.save();
    if (screenShakeMagnitude > 0) {
      const shakeX = (Math.random() - 0.5) * screenShakeMagnitude;
      const shakeY = (Math.random() - 0.5) * screenShakeMagnitude;
      ctx.translate(shakeX, shakeY);
    }

    renderGameScene(
      ctx,
      width,
      height,
      crystals,
      shards,
      ripples,
      laserTrail,
      cursorX,
      cursorY,
      computeRefractionRadius(playerState),
      isMouseDown,
      combo,
      comboMult,
      playerState,
      roundDurationMs,
      elapsed,
      running
    );

    ctx.restore();
  } else if (gameMode === 'round_summary') {
    drawUpgradeScreen(ctx, width, height, playerState, roundShardsEarned);
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
