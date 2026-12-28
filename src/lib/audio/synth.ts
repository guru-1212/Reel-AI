/** Small instruments made from oscillators and noise. Everything is scheduled on an (offline) audio context. */
import { random } from "@/lib/engine/random";

export type Ctx = BaseAudioContext;

const noises = new WeakMap<Ctx, AudioBuffer>();
/** Four seconds of white noise, the same every time. */
export function noise(ctx: Ctx): AudioBuffer {
  let b = noises.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = b.getChannelData(0);
    const r = random(99);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    noises.set(ctx, b);
  }
  return b;
}

/** An echoing room, `len` seconds long. */
export function reverb(ctx: Ctx, len: number, dark = 3000): ConvolverNode {
  const b = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const k = Math.exp((-2 * Math.PI * dark) / ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    const r = random(31 + c);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      low = (r() * 2 - 1) * (1 - k) + low * k;
      d[i] = low * (1 - i / d.length) ** 3.2;
    }
  }
  const n = ctx.createConvolver();
  n.buffer = b;
  return n;
}

export function gain(ctx: Ctx, out: AudioNode, v = 1): GainNode {
  const g = ctx.createGain();
  g.gain.value = v;
  g.connect(out);
  return g;
}
export function filter(ctx: Ctx, out: AudioNode, type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
  const n = ctx.createBiquadFilter();
  n.type = type;
  n.frequency.value = f;
  n.Q.value = q;
  n.connect(out);
  return n;
}
/** Level that rises in `a`, holds, and dies away in `r` seconds. */
export function shape(ctx: Ctx, out: AudioNode, t: number, dur: number, peak: number, a = 0.01, r = 0.1): GainNode {
  const g = ctx.createGain();
  const at = Math.max(0, t);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + a);
  g.gain.setValueAtTime(peak, Math.max(at + a, at + dur - r));
  g.gain.linearRampToValueAtTime(0, Math.max(at + a + 0.005, at + dur));
  g.connect(out);
  return g;
}
/** Level that jumps up and rings out. */
export function strike(ctx: Ctx, out: AudioNode, t: number, dur: number, peak: number, a = 0.004): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-5, peak * 0.0012), t + dur);
  g.connect(out);
  return g;
}
export function tone(ctx: Ctx, out: AudioNode, type: OscillatorType, f: number, t: number, dur: number, to?: number, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.detune.value = detune;
  o.connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
  return o;
}
export function hiss(ctx: Ctx, out: AudioNode, t: number, dur: number, offset = 0, rate = 1): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  s.loop = true;
  s.playbackRate.value = rate;
  s.connect(out);
  s.start(t, offset % 3.9);
  s.stop(t + dur + 0.02);
  return s;
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Soft held chord. `bright` is the filter in Hz. */
export function pad(ctx: Ctx, out: AudioNode, notes: number[], t: number, dur: number, level: number, bright = 900, attack = 0.9, type: OscillatorType = "sawtooth") {
  const f = filter(ctx, shape(ctx, out, t, dur, level / Math.sqrt(notes.length), attack, Math.min(1.4, dur * 0.4)), "lowpass", bright, 0.4);
  for (const n of notes) for (const d of [-7, 6]) tone(ctx, f, type, hz(n), t, dur, undefined, d);
}
export function piano(ctx: Ctx, out: AudioNode, n: number, t: number, level: number, dur = 2.6) {
  const f = hz(n);
  for (const [k, a, d] of [[1, 1, 1], [2.001, 0.42, 0.7], [3.003, 0.2, 0.5], [4.01, 0.1, 0.32], [5.02, 0.05, 0.22]] as const) if (f * k < 12000) tone(ctx, strike(ctx, out, t, dur * d, level * a, 0.003), "sine", f * k, t, dur * d);
  hiss(ctx, strike(ctx, filter(ctx, out, "bandpass", Math.min(6000, f * 6), 1), t, 0.03, level * 0.2, 0.001), t, 0.03, n);
}
export function pluck(ctx: Ctx, out: AudioNode, n: number, t: number, level: number, dur = 0.5, type: OscillatorType = "triangle") {
  const lp = filter(ctx, strike(ctx, out, t, dur, level), "lowpass", 4000, 1);
  lp.frequency.setValueAtTime(5200, t);
  lp.frequency.exponentialRampToValueAtTime(500, t + dur);
  tone(ctx, lp, type, hz(n), t, dur);
  tone(ctx, lp, "sine", hz(n), t, dur);
}
export function bell(ctx: Ctx, out: AudioNode, n: number, t: number, level: number, dur = 3) {
  const f = hz(n);
  for (const [k, a, d] of [[1, 1, 1], [2.76, 0.5, 0.6], [5.4, 0.25, 0.35], [8.93, 0.1, 0.2]] as const) if (f * k < 15000) tone(ctx, strike(ctx, out, t, dur * d, level * a), "sine", f * k, t, dur * d);
}
export function bass(ctx: Ctx, out: AudioNode, n: number, t: number, dur: number, level: number) {
  const lp = filter(ctx, shape(ctx, out, t, dur, level, 0.01, 0.06), "lowpass", 420, 1.2);
  tone(ctx, lp, "sawtooth", hz(n), t, dur);
  tone(ctx, lp, "sine", hz(n), t, dur);
}
export function kick(ctx: Ctx, out: AudioNode, t: number, level: number) {
  tone(ctx, strike(ctx, out, t, 0.34, level, 0.002), "sine", 130, t, 0.34, 42);
  hiss(ctx, strike(ctx, filter(ctx, out, "lowpass", 2500), t, 0.02, level * 0.4, 0.001), t, 0.02);
}
export function snare(ctx: Ctx, out: AudioNode, t: number, level: number) {
  hiss(ctx, strike(ctx, filter(ctx, out, "highpass", 1400), t, 0.18, level * 0.8, 0.001), t, 0.18, t);
  tone(ctx, strike(ctx, out, t, 0.12, level * 0.5, 0.001), "triangle", 210, t, 0.12, 150);
}
export function hat(ctx: Ctx, out: AudioNode, t: number, level: number, dur = 0.05) {
  hiss(ctx, strike(ctx, filter(ctx, out, "highpass", 7500), t, dur, level, 0.001), t, dur, t * 1.7);
}
/** Big drum of film music. */
export function boom(ctx: Ctx, out: AudioNode, t: number, level: number, dur = 1.4) {
  tone(ctx, strike(ctx, out, t, dur, level, 0.004), "sine", 88, t, dur, 34);
  hiss(ctx, strike(ctx, filter(ctx, out, "lowpass", 380), t, dur * 0.5, level * 0.9, 0.003), t, dur * 0.5, t);
}
