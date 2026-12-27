import type { MoveRating } from '../types/evaluator';

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playWoodClick(): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(190, now);
  osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.075);
}

export function playRatingTone(rating: MoveRating): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const patterns: Record<MoveRating, number[]> = {
    brilliant: [523.25, 659.25, 783.99, 1046.5],
    great: [523.25, 659.25, 783.99],
    best: [440, 554.37],
    inaccuracy: [349.23, 311.13],
    mistake: [277.18, 233.08],
    blunder: [220, 174.61, 146.83],
  };

  const freqs = patterns[rating];
  const isPositive = rating === 'brilliant' || rating === 'great' || rating === 'best';

  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.068;
    const duration = isPositive ? 0.24 : 0.2;

    osc.type = isPositive ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(isPositive ? 0.09 : 0.08, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  });
}
