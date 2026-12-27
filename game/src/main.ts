// game/src/main.ts
import { loadPlayerState, savePlayerState, computeClickPower, computeSpawnRate, computeRefractionRadius, balance } from './state';
import { PlayerState } from './types';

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

// Handle pointer down: create laser pulse chain
canvas.addEventListener('pointerdown', (e: PointerEvent) => {
  if (!running) return;
  const clickPower = computeClickPower(playerState);
  const radius = computeRefractionRadius(playerState);
  const chain: Crystal[] = [];
  let currentX = e.clientX;
  let currentY = e.clientY;
  while (true) {
    const target = findNearestCrystal(currentX, currentY, radius);
    if (!target) break;
    chain.push(target);
    // Move to the crystal's position for next search
    currentX = target.x;
    currentY = target.y;
  }
  if (chain.length === 0) return;

  // Award shards for each hit
  let totalShardGain = 0;
  for (const c of chain) {
    const gain = clickPower;
    totalShardGain += gain;
    // Ripple at crystal
    ripples.push({ x: c.x, y: c.y, radius: 12, alpha: 1 });
    // Remove crystal
    const idx = crystals.indexOf(c);
    if (idx >= 0) crystals.splice(idx, 1);
  }
  playerState.shards += totalShardGain;
  playerState.totalShardsEarned += totalShardGain;
  if (playerState.shards > playerState.highScore) {
    playerState.highScore = playerState.shards;
  }
  savePlayerState(playerState);

  // Ripple at click origin
  ripples.push({ x: e.clientX, y: e.clientY, radius: 12, alpha: 1 });
  playTone(320 + (playerState.totalShardsEarned % 8) * 55);
});

// --- Main loop ---------------------------------------------------------
function render(): void {
  const now = performance.now();
  const elapsed = now - roundStart;
  if (running && elapsed >= roundDurationMs) {
    running = false;
    // Final slow‑motion wave: shrink all crystals
    crystals.forEach((c) => {
      c.radius *= 0.5;
    });
  }

  // Spawn crystals based on spawn rate
  if (running) {
    const spawnRate = computeSpawnRate(playerState); // per second
    const interval = 1000 / spawnRate;
    while (now - lastSpawn >= interval) {
      spawnCrystal();
      lastSpawn += interval;
    }
  }

  // Update crystals
  for (const c of crystals) {
    c.x += c.vx;
    c.y += c.vy;
  }

  // Remove off‑screen crystals
  crystals = crystals.filter((c) => c.x > -c.radius && c.x < width + c.radius && c.y > -c.radius && c.y < height + c.radius);

  // Update ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.radius += 4;
    rp.alpha -= 0.03;
    if (rp.alpha <= 0) {
      ripples.splice(i, 1);
      continue;
    }
  }

  // --- Drawing -------------------------------------------------------
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, width, height);

  // Draw crystals
  for (const c of crystals) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0b1020';
    ctx.stroke();
  }

  // Draw ripples
  for (const rp of ripples) {
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 189, 248, ${rp.alpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // UI text
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) * 0.16;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${Math.max(18, Math.floor(Math.min(width, height) * 0.045))}px system-ui, sans-serif`;
  ctx.fillText('PRISM SURGE', cx, cy - r - 48);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${Math.max(28, Math.floor(r * 0.55))}px system-ui, sans-serif`;
  ctx.fillText(`${playerState.shards} ${balance.currencyName}`, cx, cy);

  const clickPow = computeClickPower(playerState);
  const spawnRate = computeSpawnRate(playerState);
  const radius = computeRefractionRadius(playerState);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillText(`Click Power: +${clickPow} | Spawn: ${spawnRate.toFixed(2)}/s | Radius: ${radius}`, cx, cy + r + 36);
  ctx.fillText('Tap / Click to refract beams & harvest Shards!', cx, cy + r + 62);

  // Round timer display
  if (running) {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    ctx.fillStyle = '#facc15';
    ctx.font = `600 ${Math.max(24, Math.floor(r * 0.4))}px system-ui, sans-serif`;
    ctx.fillText(`Round: ${remaining.toFixed(1)}s`, cx, cy + r + 100);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = `600 ${Math.max(24, Math.floor(r * 0.4))}px system-ui, sans-serif`;
    ctx.fillText('Round Over', cx, cy + r + 100);
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
