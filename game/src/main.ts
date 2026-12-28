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
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resize);
resize();

// --- Game state --------------------------------------------------------
const roundDurationMs = balance.roundDurationSec * 1000;
let roundStart = performance.now();
let lastSpawn = performance.now();
let running = true;

function startNewRound(): void {
  playerState.runsPlayed += 1;
  savePlayerState(playerState);
  crystals = [];
  ripples = [];
  laserTrail = [];
  clearParticles();
  roundShardsEarned = 0;
  roundStart = performance.now();
  lastSpawn = performance.now();
  running = true;
  gameMode = 'playing';
}

// Spawn a crystal at a random edge with random velocity
function spawnCrystal(): void {
  const r = 12 + Math.random() * 8;
  const side = Math.floor(Math.random() * 4);
  let x = 0,
    y = 0;
  switch (side) {
    case 0: // top
      x = Math.random() * width;
      y = -r;
      break;
    case 1: // right
      x = width + r;
      y = Math.random() * height;
      break;
    case 2: // bottom
      x = Math.random() * width;
      y = height + r;
      break;
    case 3: // left
      x = -r;
      y = Math.random() * height;
      break;
  }
  const speed = 25 + Math.random() * 20;
  const angle = Math.atan2(height / 2 - y, width / 2 - x);
  crystals.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, radius: r });
}

// Find nearest crystal within radius
function findNearestCrystal(px: number, py: number, maxDist: number): Crystal | null {
  let nearest: Crystal | null = null;
  let bestDist = Infinity;
  for (const c of crystals) {
    const dx = c.x - px;
    const dy = c.y - py;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist && dist <= maxDist) {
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
  const clickPower = computeClickPower(playerState);
  const radius = computeRefractionRadius(playerState);
  const chain: Crystal[] = [];
  let currentX = clientX;
  let currentY = clientY;
  while (true) {
    const target = findNearestCrystal(currentX, currentY, radius);
    if (!target) break;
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

  playerState.shards += totalShardGain;
  playerState.totalShardsEarned += totalShardGain;
  roundShardsEarned += totalShardGain;
  if (playerState.shards > playerState.highScore) {
    playerState.highScore = playerState.shards;
  }
  checkMilestones(playerState);
  savePlayerState(playerState);
});

// --- Main loop ---------------------------------------------------------
function render(): void {
  const now = performance.now();
  const elapsed = now - roundStart;

  if (gameMode === 'menu') {
    drawTitleScreen(ctx, width, height, playerState);
  } else if (gameMode === 'playing') {
    if (running && elapsed >= roundDurationMs) {
      running = false;
      playRoundEndSound();
      crystals.forEach((c) => {
        c.radius *= 0.5;
      });
      setTimeout(() => {
        gameMode = 'round_summary';
        savePlayerState(playerState);
      }, 1500);
    }

    if (running) {
      const spawnRate = computeSpawnRate(playerState);
      const interval = 1000 / spawnRate;
      while (now - lastSpawn >= interval) {
        spawnCrystal();
        lastSpawn += interval;
      }
    }

    for (const c of crystals) {
      c.x += c.vx;
      c.y += c.vy;
    }

    crystals = crystals.filter(
      (c) => c.x > -c.radius && c.x < width + c.radius && c.y > -c.radius && c.y < height + c.radius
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
