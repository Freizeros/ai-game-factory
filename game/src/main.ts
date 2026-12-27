// game/src/main.ts
import {
  loadPlayerState,
  savePlayerState,
  computeClickPower,
  computeSpawnRate,
  computeRefractionRadius,
  computeAutoPulseRate,
  computeCritChance,
  getUpgradeLevel,
  getUpgradeCostForState,
  canBuyUpgrade,
  buyUpgrade,
  checkMilestones,
  balance
} from './state';
import { PlayerState, GameMode } from './types';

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
  color?: string;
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
let lastAutoPulse = performance.now();

// --- Audio helper -------------------------------------------------------
function playTone(freq: number, type: OscillatorType = 'triangle', duration = 0.12): void {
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
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.3, audioCtx.currentTime + duration * 0.7);
  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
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
  const speed = 25 + Math.random() * 25;
  const angle = Math.atan2(height / 2 - y, width / 2 - x);
  crystals.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, radius: r });
}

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

function executeLaserStrike(originX: number, originY: number, isAuto = false): void {
  const clickPower = computeClickPower(playerState);
  const radius = computeRefractionRadius(playerState);
  const critChance = computeCritChance(playerState);
  const chain: Crystal[] = [];
  let currentX = originX;
  let currentY = originY;

  while (true) {
    const target = findNearestCrystal(currentX, currentY, radius);
    if (!target) break;
    chain.push(target);
    currentX = target.x;
    currentY = target.y;
  }
  if (chain.length === 0) return;

  let totalShardGain = 0;
  const isCrit = Math.random() < critChance;
  const critMultiplier = isCrit ? 4 : 1;

  for (const c of chain) {
    let gain = clickPower * critMultiplier;
    totalShardGain += gain;
    ripples.push({
      x: c.x,
      y: c.y,
      radius: 14,
      alpha: 1,
      color: isCrit ? '#facc15' : '#38bdf8'
    });
    const idx = crystals.indexOf(c);
    if (idx >= 0) crystals.splice(idx, 1);
  }

  playerState.shards += totalShardGain;
  playerState.totalShardsEarned += totalShardGain;
  if (playerState.shards > playerState.highScore) {
    playerState.highScore = playerState.shards;
  }

  checkMilestones(playerState);
  savePlayerState(playerState);

  ripples.push({
    x: originX,
    y: originY,
    radius: 16,
    alpha: 1,
    color: isCrit ? '#facc15' : '#38bdf8'
  });

  if (!isAuto) {
    playTone(isCrit ? 640 : 320, isCrit ? 'square' : 'triangle', 0.1);
  }
}

// --- UI Layout helpers for shop & buttons ------------------------------
function getShopLayout() {
  const panelWidth = Math.min(320, width * 0.35);
  const x = width - panelWidth - 16;
  const y = 80;
  const h = Math.min(balance.upgrades.length * 54 + 50, height - 160);
  return { x, y, width: panelWidth, height: h };
}

function getRestartButtonRect() {
  return { x: width / 2 - 90, y: height - 70, w: 180, h: 44 };
}

// --- Pointer handling --------------------------------------------------
canvas.addEventListener('pointerdown', (e: PointerEvent) => {
  const clientX = e.clientX;
  const clientY = e.clientY;

  // Check restart button on round summary / game over
  if (gameMode === 'round_summary') {
    const btn = getRestartButtonRect();
    if (clientX >= btn.x && clientX <= btn.x + btn.w && clientY >= btn.y && clientY <= btn.y + btn.h) {
      playerState.runsPlayed += 1;
      playerState.shards = 0;
      roundStart = performance.now();
      crystals = [];
      ripples = [];
      gameMode = 'playing';
      savePlayerState(playerState);
      playTone(440, 'sine', 0.15);
      return;
    }
  }

  if (gameMode !== 'playing') return;

  // Check upgrade shop clicks
  const shop = getShopLayout();
  if (clientX >= shop.x && clientX <= shop.x + shop.width && clientY >= shop.y && clientY <= shop.y + shop.height) {
    const relativeY = clientY - (shop.y + 44);
    const itemHeight = 52;
    if (relativeY >= 0) {
      const index = Math.floor(relativeY / itemHeight);
      if (index >= 0 && index < balance.upgrades.length) {
        const upgrade = balance.upgrades[index];
        if (canBuyUpgrade(playerState, upgrade.id)) {
          buyUpgrade(playerState, upgrade.id);
          playTone(523.25, 'sine', 0.08);
        } else {
          playTone(200, 'sawtooth', 0.08);
        }
      }
    }
    return;
  }

  // Standard laser strike
  executeLaserStrike(clientX, clientY, false);
});

// --- Main loop ---------------------------------------------------------
function render(): void {
  const now = performance.now();
  const elapsed = now - roundStart;

  if (gameMode === 'playing' && elapsed >= roundDurationMs) {
    gameMode = 'round_summary';
    crystals.forEach((c) => {
      c.radius *= 0.5;
    });
  }

  // Crystal spawning
  if (gameMode === 'playing') {
    const spawnRate = computeSpawnRate(playerState);
    const interval = 1000 / spawnRate;
    while (now - lastSpawn >= interval) {
      spawnCrystal();
      lastSpawn += interval;
    }

    // Auto Emitters
    const autoRate = computeAutoPulseRate(playerState);
    if (autoRate > 0) {
      const autoInterval = 1000 / autoRate;
      if (now - lastAutoPulse >= autoInterval) {
        lastAutoPulse = now;
        if (crystals.length > 0) {
          const randomCrystal = crystals[Math.floor(Math.random() * crystals.length)];
          executeLaserStrike(randomCrystal.x, randomCrystal.y, true);
        }
      }
    }
  }

  // Update crystals
  for (const c of crystals) {
    c.x += c.vx;
    c.y += c.vy;
  }

  crystals = crystals.filter((c) => c.x > -c.radius && c.x < width + c.radius && c.y > -c.radius && c.y < height + c.radius);

  // Update ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.radius += 5;
    rp.alpha -= 0.04;
    if (rp.alpha <= 0) {
      ripples.splice(i, 1);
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
    ctx.strokeStyle = '#0284c7';
    ctx.stroke();
  }

  // Draw ripples
  for (const rp of ripples) {
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.strokeStyle = rp.color ? rp.color : `rgba(56, 189, 248, ${Math.max(0, rp.alpha).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // --- HUD / Header --------------------------------------------------
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('PRISM SURGE', 20, 20);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`Shards: ${playerState.shards} / Target: ${balance.targetWinCurrency}`, 20, 50);

  if (gameMode === 'playing') {
    const remaining = Math.max(0, roundDurationMs - elapsed) / 1000;
    ctx.fillStyle = '#facc15';
    ctx.fillText(`Time Left: ${remaining.toFixed(1)}s`, 20, 76);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.fillText('Round Finished!', 20, 76);
  }

  // --- Upgrade Shop Panel --------------------------------------------
  const shop = getShopLayout();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.fillRect(shop.x, shop.y, shop.width, shop.height);
  ctx.strokeRect(shop.x, shop.y, shop.width, shop.height);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('PRISM UPGRADES', shop.x + 12, shop.y + 12);

  balance.upgrades.forEach((u, i) => {
    const itemY = shop.y + 40 + i * 52;
    const lvl = getUpgradeLevel(playerState, u.id);
    const cost = getUpgradeCostForState(playerState, u.id);
    const affordable = playerState.shards >= cost && lvl < u.maxLevel;

    ctx.fillStyle = affordable ? 'rgba(30, 41, 59, 0.9)' : 'rgba(15, 23, 42, 0.6)';
    ctx.fillRect(shop.x + 8, itemY, shop.width - 16, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(`${u.name} (Lv.${lvl}/${u.maxLevel})`, shop.x + 16, itemY + 6);

    ctx.fillStyle = affordable ? '#38bdf8' : '#64748b';
    ctx.font = '500 12px system-ui, sans-serif';
    const costText = lvl >= u.maxLevel ? 'MAX' : `Cost: ${cost} Shards`;
    ctx.fillText(costText, shop.x + 16, itemY + 24);
  });

  // --- Instructions / Footer ----------------------------------------
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillText('Click anywhere to fire beam pulses & harvest target crystals!', width / 2, height - 16);

  // --- Round Summary / Game Over overlay -----------------------------
  if (gameMode === 'round_summary') {
    ctx.fillStyle = 'rgba(3, 7, 18, 0.8)';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText('ROUND OVER', width / 2, height / 2 - 70);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`Total Shards Earned This Run: ${playerState.shards}`, width / 2, height / 2 - 20);

    const btn = getRestartButtonRect();
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('PLAY AGAIN', btn.x + btn.w / 2, btn.y + btn.h / 2);
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
