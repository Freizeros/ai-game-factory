// Web Audio API Procedural Sound FX
// Distinct sounds for: tap prank, auto-prank, rage meter tick, finale trigger, upgrade purchase, prestige

let audioCtx: AudioContext | null = null;
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function prefersReducedMotion(): boolean {
  return reducedMotionQuery.matches;
}

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainStart: number,
  gainEnd: number = 0,
  freqCurve: 'linear' | 'exponential' = 'exponential'
): void {
  try {
    if (prefersReducedMotion()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = type;
    if (freqCurve === 'exponential') {
      osc.frequency.exponentialRampToValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    } else {
      osc.frequency.linearRampToValueAtTime(freqStart, now);
      osc.frequency.linearRampToValueAtTime(freqEnd, now + duration);
    }
    gain.gain.setValueAtTime(gainStart, now);
    gain.gain.linearRampToValueAtTime(gainEnd, now + duration);
    osc.start(now);
    osc.stop(now + duration);
  } catch {
    // Audio context policy ignored or unsupported
  }
}

function playMultiTone(tones: Array<{
  type: OscillatorType;
  freqStart: number;
  freqEnd: number;
  duration: number;
  gainStart: number;
  delay: number;
  freqCurve?: 'linear' | 'exponential';
}>): void {
  try {
    if (prefersReducedMotion()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = t.type;
      const startTime = now + t.delay;
      if (t.freqCurve === 'linear') {
        osc.frequency.linearRampToValueAtTime(t.freqStart, startTime);
        osc.frequency.linearRampToValueAtTime(t.freqEnd, startTime + t.duration);
      } else {
        osc.frequency.exponentialRampToValueAtTime(t.freqStart, startTime);
        osc.frequency.exponentialRampToValueAtTime(t.freqEnd, startTime + t.duration);
      }
      gain.gain.setValueAtTime(t.gainStart, startTime);
      gain.gain.linearRampToValueAtTime(0, startTime + t.duration);
      osc.start(startTime);
      osc.stop(startTime + t.duration);
    }
  } catch {
    // Audio context policy ignored or unsupported
  }
}

export function playSound(
  type: 'boing' | 'honk' | 'slide' | 'confetti' | 'ping' | 'tapPrank' | 'autoPrank' | 'rageTick' | 'finale' | 'purchase' | 'prestige'
): void {
  switch (type) {
    case 'tapPrank':
      // Cartoon boing with slight pitch variation
      playTone('sine', 180 + Math.random() * 40, 500 + Math.random() * 100, 0.18, 0.25);
      break;
    case 'autoPrank':
      // Clown honk
      playTone('sawtooth', 130, 200, 0.15, 0.2);
      break;
    case 'rageTick':
      // Subtle ping for rage meter fill
      playTone('sine', 600, 900, 0.08, 0.1);
      break;
    case 'finale':
      // Celebratory multi-tone fanfare
      playMultiTone([
        { type: 'square', freqStart: 523, freqEnd: 659, duration: 0.15, gainStart: 0.18, delay: 0, freqCurve: 'exponential' }, // C5->E5
        { type: 'square', freqStart: 659, freqEnd: 784, duration: 0.15, gainStart: 0.18, delay: 0.08, freqCurve: 'exponential' }, // E5->G5
        { type: 'triangle', freqStart: 784, freqEnd: 1047, duration: 0.25, gainStart: 0.15, delay: 0.16, freqCurve: 'exponential' }, // G5->C6
        { type: 'sine', freqStart: 1047, freqEnd: 1319, duration: 0.3, gainStart: 0.12, delay: 0.24, freqCurve: 'exponential' }, // C6->E6
      ]);
      break;
    case 'purchase':
      // Satisfying cash register / ping
      playMultiTone([
        { type: 'sine', freqStart: 880, freqEnd: 1100, duration: 0.1, gainStart: 0.2, delay: 0 },
        { type: 'sine', freqStart: 1100, freqEnd: 1320, duration: 0.1, gainStart: 0.15, delay: 0.05 },
      ]);
      break;
    case 'prestige':
      // Magical ascending chime
      playMultiTone([
        { type: 'triangle', freqStart: 523, freqEnd: 659, duration: 0.2, gainStart: 0.18, delay: 0 },
        { type: 'triangle', freqStart: 659, freqEnd: 880, duration: 0.2, gainStart: 0.18, delay: 0.1 },
        { type: 'triangle', freqStart: 880, freqEnd: 1175, duration: 0.2, gainStart: 0.15, delay: 0.2 },
        { type: 'sine', freqStart: 1175, freqEnd: 1568, duration: 0.3, gainStart: 0.12, delay: 0.3 },
      ]);
      break;
    case 'boing':
      playTone('sine', 150, 450, 0.3, 0.3);
      break;
    case 'honk':
      playTone('sawtooth', 120, 180, 0.25, 0.25);
      break;
    case 'slide':
      playTone('triangle', 300, 800, 0.2, 0.2);
      break;
    case 'confetti':
      playTone('square', 500, 200, 0.15, 0.2);
      break;
    case 'ping':
      playTone('sine', 880, 1200, 0.1, 0.15);
      break;
  }
}

export function initAudioOnGesture(): void {
  getAudioContext();
}
