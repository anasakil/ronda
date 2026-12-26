/**
 * One small family of sounds: a soft tap of card on felt, and a warm wooden
 * chime for points. Everything is short, quiet and in the same key.
 */
let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let paper: AudioBuffer | null = null;
let enabled = true;
export const setSound = (on: boolean) => { enabled = on; };

/** Browsers only allow audio after a touch, and phones pause it after a call or a lock. */
export function unlockSound() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 5200, Q: 0.3 });
      const level = new GainNode(ctx, { gain: 0.8 });
      soft.connect(level).connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6 })).connect(ctx.destination);
      out = soft;
      paper = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.09), ctx.sampleRate);
      const data = paper.getChannelData(0);
      let low = 0;
      for (let i = 0; i < data.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; data[i] = low; }
    }
    if (ctx.state !== 'running') void ctx.resume();
  } catch { ctx = null; }
}
if (typeof addEventListener === 'function') addEventListener('pointerdown', unlockSound, { passive: true });

/** Volume shape: quick rise, natural fade, silent at the end so it never clicks. */
function shape(t: number, peak: number, length: number, rise = 0.003): GainNode {
  const g = new GainNode(ctx!, { gain: 0 });
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + rise);
  g.gain.exponentialRampToValueAtTime(0.0005, t + length);
  g.gain.linearRampToValueAtTime(0, t + length + 0.01);
  return g;
}

/** Card on felt. `weight` from 0 to 1. */
function tap(delay: number, weight: number) {
  const t = ctx!.currentTime + delay;
  const pitch = 1 + (Math.random() - 0.5) * 0.08;
  const src = new AudioBufferSourceNode(ctx!, { buffer: paper, playbackRate: pitch });
  src.connect(new BiquadFilterNode(ctx!, { type: 'bandpass', frequency: 1500 * pitch, Q: 0.7 })).connect(shape(t, 0.5 * weight, 0.055, 0.001)).connect(out!);
  src.start(t);
  const body = new OscillatorNode(ctx!, { type: 'sine', frequency: 170 });
  body.frequency.setValueAtTime(170 * pitch, t);
  body.frequency.exponentialRampToValueAtTime(85, t + 0.07);
  body.connect(shape(t, 0.34 * weight, 0.1, 0.002)).connect(out!);
  body.start(t); body.stop(t + 0.13);
}

/** A bottle cap put down on a wooden board: a dull knock and a very short ring. */
function metal(delay: number, weight: number) {
  tap(delay, 0.9 * weight);
  const t = ctx!.currentTime + delay, pitch = 1 + (Math.random() - 0.5) * 0.06;
  for (const [f, level] of [[2350, 0.045], [3620, 0.025]] as const) {
    const o = new OscillatorNode(ctx!, { type: 'sine', frequency: f * pitch });
    o.connect(shape(t, level * weight, 0.07, 0.001)).connect(out!);
    o.start(t); o.stop(t + 0.09);
  }
}

/** One wooden bar of a marimba. */
function bar(delay: number, freq: number, peak = 0.2) {
  const t = ctx!.currentTime + delay;
  for (const [ratio, level, length] of [[1, 1, 0.75], [3.93, 0.18, 0.12]] as const) {
    const o = new OscillatorNode(ctx!, { type: 'sine', frequency: freq * ratio });
    o.connect(shape(t, peak * level, length)).connect(out!);
    o.start(t); o.stop(t + length + 0.02);
  }
}

const [G4, C5, E5, G5, C6] = [392, 523.25, 659.25, 783.99, 1046.5];
export type Sound = 'cap' | 'clack' | 'card' | 'take' | 'deal' | 'call' | 'big' | 'win' | 'lose';
export function playSound(name: Sound, count = 1) {
  if (!enabled || !ctx || !out || ctx.state !== 'running') return;
  if (name === 'card') tap(0.21, 1); // when it lands, not when it leaves
  if (name === 'cap' || name === 'clack') metal(0, name === 'cap' ? 0.7 : 1);
  if (name === 'take') tap(0.05, 0.6);
  if (name === 'deal') for (let i = 0; i < count; i += 2) tap(0.1 + i * 0.075, 0.3);
  if (name === 'call') { bar(0, E5); bar(0.09, G5); }
  if (name === 'big') [C5, E5, G5].forEach((f, i) => bar(i * 0.09, f, 0.22));
  if (name === 'win') [C5, E5, G5, C6].forEach((f, i) => bar(i * 0.13, f, 0.22));
  if (name === 'lose') { bar(0, E5, 0.16); bar(0.2, G4, 0.16); }
}
