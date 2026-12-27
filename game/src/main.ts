// game/src/main.ts
import {
  loadPlayerState,
  savePlayerState,
  computeClickPower,
  computeSpawnRate,
  computeRefractionRadius,
  checkMilestones,
  balance,
} from './state';
import { GameMode, PlayerState } from './types';
import { drawUpgradeScreen, handleUItrasoundClick } from './ui';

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

interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface Crystal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

let width = 0;
let height = 0;
let ripples: Ripple[] = [];
let crystals: Crystal[] = [];
let audioCtx: AudioContext | null = null;

const playerState: PlayerState = loadPlayerState();
let gameMode: GameMode = 'playing';
let roundShardsEarned = 0;

// --- Audio helper -------------------------------------------------------
function playTone(freq: number): void {
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.4, audioCtx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.12);
}

function playPurchaseSound(): void {
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
  osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.2);
}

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
  const speed = 30 + Math.random() * 20;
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

  if (gameMode === 'round_summary') {
    handleUItrasoundClick(
      clientX,
      clientY,
      playerState,
      () => {
        playPurchaseSound();
      },
      () => {
        playTone(440);
        startNewRound();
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
  for (const c of chain) {
    const gain = clickPower;
    totalShardGain += gain;
    ripples.push({ x: c.x, y: c.y, radius: 12, alpha: 1 });
    const idx = crystals.indexOf(c);
    if (idx >= 0) crystals.splice(idx, 1);
  }
  playerState.shards += totalShardGain;
  playerState.totalShardsEarned += totalShardGain;
  roundShardsEarned += totalShardGain;
  if (playerState.shards > playerState.highScore) {
    playerState.highScore = playerState.shards;
  }
  checkMilestones(playerState);
  savePlayerState(playerState);

  ripples.push({ x: clientX, y: clientY, radius: 12, alpha: 1 });
  playTone(320 + (playerState.totalShardsEarned % 8) * 55);
});

// --- Main loop ---------------------------------------------------------
function render(): void {
  const now = performance.now();
  const elapsed = now - roundStart;

  if (gameMode === 'playing') {
    if (running && elapsed >= roundDurationMs) {
      running = false;
      crystals.forEach((c) => {
        c.radius *= 0.5;
      });
      // Transition to summary after short slow-mo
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

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.radius += 4;
      rp.alpha -= 0.03;
      if (rp.alpha <= 0) {
        ripples.splice(i, 1);
        continue;
      }
    }

    // --- Drawing Playing State --------------------------------------- 
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, width, height);

    for (const c of crystals) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0b1020';
      ctx.stroke();
    }

    for (const rp of ripples) {
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(56, 189, 248, ${rp.alpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const cx = width / 2;
    const cy = height / 2;
    const r = Math.min(width, height) * 0.16;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 ${Math.max(18, Math.floor(Math.min(width, height) * 0.045))}px system-ui, sans-serif`;
    ctx.fillText('PRISM SURGE', cx, cy - r - 48, width - 24);

    ctx.fillStyle = '#38bdf8';
    ctx.font = `700 ${Math.max(28, Math.floor(r * 0.55))}px system-ui, sans-serif`;
    ctx.fillText(`${playerState.shards} ${balance.currencyName}`, cx, cy, width - 24);

    const clickPow = computeClickPower(playerState);
    const spawnRate = computeSpawnRate(playerState);
    const radius = computeRefractionRadius(playerState);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillText(`Click Power: +${clickPow} | Spawn: ${spawnRate.toFixed(2)}/s | Radius: ${radius}`, cx, cy + r + 36, width - 24);

    if (running) {
      const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
      ctx.fillStyle = '#facc15';
      ctx.font = `600 ${Math.max(24, Math.floor(r * 0.4))}px system-ui, sans-serif`;
      ctx.fillText(`Round: ${remaining.toFixed(1)}s`, cx, cy + r + 80, width - 24);
    } else {
      ctx.fillStyle = '#f87171';
      ctx.font = `600 ${Math.max(24, Math.floor(r * 0.4))}px system-ui, sans-serif`;
      ctx.fillText('Round Over', cx, cy + r + 80, width - 24);
    }
  } else if (gameMode === 'round_summary') {
    drawUpgradeScreen(ctx, width, height, playerState, roundShardsEarned);
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
