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

let width = 0;
let height = 0;
let ripples: Ripple[] = [];
let audioCtx: AudioContext | null = null;

const playerState: PlayerState = loadPlayerState();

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

canvas.addEventListener('pointerdown', (e: PointerEvent) => {
  const clickPower = computeClickPower(playerState);
  playerState.shards += clickPower;
  playerState.totalShardsEarned += clickPower;
  if (playerState.shards > playerState.highScore) {
    playerState.highScore = playerState.shards;
  }
  savePlayerState(playerState);

  ripples.push({ x: e.clientX, y: e.clientY, radius: 12, alpha: 1 });
  playTone(320 + (playerState.totalShardsEarned % 8) * 55);
});

function render(): void {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) * 0.16;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#182447';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  for (let i = ripples.length - 1; i >= 0; i -= 1) {
    const rp = ripples[i];
    rp.radius += 4;
    rp.alpha -= 0.03;
    if (rp.alpha <= 0) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 189, 248, ${rp.alpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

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

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
