let ctx: AudioContext | null = null;
let enabled = true;
export const setSound = (on: boolean) => { enabled = on; };

/** Browsers only allow audio after a click: call this from the first one. */
export function unlockSound() {
  try { ctx ??= new AudioContext(); void ctx.resume(); } catch { ctx = null; }
}

function noise(at: number, length: number, freq: number, gain: number) {
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const src = new AudioBufferSourceNode(ctx, { buffer });
  const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: freq, Q: 0.8 });
  src.connect(filter).connect(new GainNode(ctx, { gain })).connect(ctx.destination);
  src.start(ctx.currentTime + at);
}
function pluck(at: number, freq: number, gain = 0.16) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const osc = new OscillatorNode(ctx, { type: 'triangle', frequency: freq });
  const amp = new GainNode(ctx, { gain: 0 });
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t); osc.stop(t + 0.5);
}

export type Sound = 'card' | 'take' | 'deal' | 'call' | 'big' | 'win' | 'lose';
export function playSound(name: Sound, count = 1) {
  if (!enabled || !ctx) return;
  if (name === 'card') noise(0, 0.09, 1500, 0.55);
  if (name === 'take') { noise(0, 0.14, 900, 0.5); noise(0.07, 0.12, 1300, 0.35); }
  if (name === 'deal') for (let i = 0; i < count; i++) noise(i * 0.08, 0.05, 2400, 0.25);
  if (name === 'call') [440, 587].forEach((f, i) => pluck(i * 0.09, f));
  if (name === 'big') [440, 554, 659, 880].forEach((f, i) => pluck(i * 0.09, f, 0.2));
  if (name === 'win') [392, 494, 587, 784, 988].forEach((f, i) => pluck(i * 0.12, f, 0.2));
  if (name === 'lose') [440, 415, 349].forEach((f, i) => pluck(i * 0.18, f));
}
