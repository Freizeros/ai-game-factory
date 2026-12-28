// game/src/main.ts
import {
  loadPlayerState,
  savePlayerState,
  computeClickPower,
  computeSpawnRate,
  computeRefractionRadius,
  checkMilestones,
  prestigeReset,
  balance,
} from './state';
import { GameMode, PlayerState, Crystal, Ripple } from './types';
import { drawUpgradeScreen, drawTitleScreen, handleUItrasoundClick } from './ui';
import { playLaserPulseSound, playDetonationSound, playPurchaseSound, playRoundEndSound } from './audio';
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
let laserTrail: { x1: number; y1: number; x2: number; y2: number; alpha: number }[] = [];

const playerState: PlayerState = loadPlayerState();
let gameMode: GameMode = 'menu';
let roundShardsEarned = 0;

// --- Canvas resize ------------------------------------------------------
function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(100, Math.floor(window.innerWidth));
  height = Math.max(100, Math.floor(window.innerHeight));
  canvas.width = Math.max(100, Math.floor(width * dpr));
  canvas.height = Math.max(100, Math.floor(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  ripples = [];
  laserTrail = [];
  clearParticles();
  roundShardsEarned = 0;
  roundStart = performance.now();
  lastSpawn = performance.now();
  lastFrameTime = performance.now();
  running = true;
  gameMode = 'playing';
}

// Spawn a crystal at a random edge with clamped bounds and safe margins
function spawnCrystal(): void {
  const r = Math.max(10, Math.min(35, 12 + Math.random() * 8));
  const side = Math.floor(Math.random() * 4);
  let x = 0,
    y = 0;
  const topMargin = 60; // Keep away from top HUD banner
  switch (side) {
    case 0: // top
      x = Math.random() * width;
      y = topMargin - r;
      break;
    case 1: // right
      x = width + r;
      y = topMargin + Math.random() * (height - topMargin);
      break;
    case 2: // bottom
      x = Math.random() * width;
      y = height + r;
      break;
    case 3: // left
      x = -r;
      y = topMargin + Math.random() * (height - topMargin);
      break;
  }
  const speed = 25 + Math.random() * 20;
  const targetX = Math.max(r, Math.min(width - r, width * (0.2 + Math.random() * 0.6)));
  const targetY = Math.max(topMargin + r, Math.min(height - r, height * (0.3 + Math.random() * 0.5)));
  const angle = Math.atan2(targetY - y, targetX - x);
  const vx = Number.isFinite(Math.cos(angle) * speed) ? Math.cos(angle) * speed : 10;
  const vy = Number.isFinite(Math.sin(angle) * speed) ? Math.sin(angle) * speed : 10;
  crystals.push({ x, y, vx, vy, radius: r });
}

// Find nearest crystal within radius with validation
function findNearestCrystal(px: number, py: number, maxDist: number): Crystal | null {
  let nearest: Crystal | null = null;
  let bestDist = Infinity;
  for (const c of crystals) {
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    const dx = c.x - px;
    const dy = c.y - py;
    const dist = Math.hypot(dx, dy);
    if (Number.isFinite(dist) && dist < bestDist && dist <= maxDist) {
      bestDist = dist;
      nearest = c;
    }
  }
  return nearest;
}

// Handle pointer down: create laser pulse chain or UI interaction
canvas.addEventListener('pointerdown', (e: PointerEvent) => {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.clientX - rect.left;
  const clientY = e.clientY - rect.top;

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

  if (!running || gameMode !== 'playing') return;
  const clickPower = Math.max(1, Math.floor(computeClickPower(playerState)));
  const radius = Math.max(10, Math.min(1000, computeRefractionRadius(playerState)));
  const chain: Crystal[] = [];
  let currentX = clientX;
  let currentY = clientY;
  
  let safetyLoop = 0;
  while (safetyLoop < 50) {
    safetyLoop++;
    const target = findNearestCrystal(currentX, currentY, radius);
    if (!target) break;
    if (chain.includes(target)) break;
    chain.push(target);
    currentX = target.x;
    currentY = target.y;
  }
  if (chain.length === 0) return;

  let totalShardGain = 0;
  let prevX = clientX;
  let prevY = clientY;

  chain.forEach((c, idx) => {
    const gain = clickPower;
    totalShardGain += gain;
    ripples.push({ x: c.x, y: c.y, radius: 10, alpha: 1 });
    spawnExplosion(c.x, c.y, '#38bdf8', 10);
    spawnFloatingText(c.x, c.y - 16, `+${gain}`, '#facc15');
    laserTrail.push({ x1: prevX, y1: prevY, x2: c.x, y2: c.y, alpha: 1 });

    playLaserPulseSound(idx);

    const index = crystals.indexOf(c);
    if (index >= 0) crystals.splice(index, 1);
    prevX = c.x;
    prevY = c.y;
  });

  playDetonationSound();

  playerState.shards = Math.max(0, Math.floor(playerState.shards + totalShardGain));
  playerState.totalShardsEarned = Math.max(0, Math.floor(playerState.totalShardsEarned + totalShardGain));
  roundShardsEarned = Math.max(0, Math.floor(roundShardsEarned + totalShardGain));
  if (playerState.shards > playerState.highScore) {
    playerState.highScore = playerState.shards;
  }
  checkMilestones(playerState);
  savePlayerState(playerState);
});

// --- Main loop ---------------------------------------------------------
function render(currentTime: number): void {
  const rawDt = (currentTime - lastFrameTime) / 1000;
  lastFrameTime = currentTime;
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(rawDt) ? rawDt : 0.016));
  void dt;

  const now = currentTime;
  const elapsed = Math.max(0, now - roundStart);

  if (gameMode === 'menu') {
    drawTitleScreen(ctx, width, height, playerState);
  } else if (gameMode === 'playing') {
    if (running && elapsed >= roundDurationMs) {
      running = false;
      playRoundEndSound();
      for (const c of crystals) {
        c.radius = Math.max(2, c.radius * 0.5);
      }
      setTimeout(() => {
        gameMode = 'round_summary';
        savePlayerState(playerState);
      }, 1500);
    }

    if (running) {
      const spawnRate = Math.max(0.1, computeSpawnRate(playerState));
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

    for (const c of crystals) {
      if (Number.isFinite(c.vx) && Number.isFinite(c.vy)) {
        c.x += c.vx;
        c.y += c.vy;
      }
    }

    crystals = crystals.filter(
      (c) =>
        c &&
        Number.isFinite(c.x) &&
        Number.isFinite(c.y) &&
        c.x > -120 &&
        c.x < width + 120 &&
        c.y > -120 &&
        c.y < height + 120
    );

    renderGameScene(
      ctx,
      width,
      height,
      crystals,
      ripples,
      laserTrail,
      playerState,
      roundDurationMs,
      elapsed,
      running
    );
  } else if (gameMode === 'round_summary') {
    drawUpgradeScreen(ctx, width, height, playerState, roundShardsEarned);
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
