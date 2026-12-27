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
let clicks = 0;
const ripples: Ripple[] = [];
let audioCtx: AudioContext | null = null;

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
  clicks += 1;
  ripples.push({ x: e.clientX, y: e.clientY, radius: 12, alpha: 1 });
  playTone(320 + (clicks % 8) * 55);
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
  ctx.fillText('AI GAME FACTORY', cx, cy - r - 36);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${Math.max(24, Math.floor(r * 0.55))}px system-ui, sans-serif`;
  ctx.fillText(String(clicks), cx, cy);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillText('Tap / Click anywhere to test Canvas + Audio', cx, cy + r + 36);

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
