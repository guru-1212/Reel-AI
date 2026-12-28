/** Sound effects, made by code: no files, no licences. Each one starts at `t`. */
import { random } from "@/lib/engine/random";
import type { SoundId } from "@/lib/story/types";
import { bell, boom, filter, gain, hiss, hz, pad, piano, pluck, shape, strike, tone, type Ctx } from "./synth";

/** Seconds each sound lasts; the ones that go on (rain, wind) fill the time given. */
export const SOUND_LENGTH: Record<SoundId, number> = {
  door_creak: 2.4, door_close: 0.9, strange_noise: 1.8, suspense_sting: 2.8, final_hit: 3.6, whisper: 1.8, heartbeat: 3.4, thunder: 3.6, rain: 6, wind: 6, fire: 5, birds: 4, crowd: 5, traffic: 5,
  phone_ring: 2.6, knock: 1, glass: 1.2, thud: 0.6, punch: 0.35, news_intro: 3, bell: 3, magic: 2,
};
const ONGOING = new Set<SoundId>(["rain", "wind", "fire", "birds", "crowd", "traffic"]);

/** `room`: the echo to send some of the sound to. `until`: end of the scene, for sounds that go on. */
export function playSound(ctx: Ctx, out: AudioNode, room: AudioNode, id: SoundId, t: number, level: number, until: number, seed: number): void {
  const r = random(seed * 13 + id.charCodeAt(0) * 5 + id.length);
  const d = ONGOING.has(id) ? Math.max(1.5, until - t) : SOUND_LENGTH[id];
  const main = gain(ctx, out, level);
  main.connect(gain(ctx, room, ONGOING.has(id) ? 0.05 : 0.4));

  switch (id) {
    case "door_creak": {
      // A stick-slip squeak: a buzz whose pitch wanders, through a wooden box.
      const box = filter(ctx, main, "bandpass", 900, 1.4);
      const box2 = filter(ctx, main, "bandpass", 2300, 3);
      const env = ctx.createGain();
      env.connect(box);
      env.connect(box2);
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      env.gain.setValueAtTime(0, t);
      o.frequency.setValueAtTime(70, t);
      const n = 34;
      for (let i = 1; i <= n; i++) {
        const u = i / n, at = t + u * d;
        o.frequency.linearRampToValueAtTime(65 + 150 * Math.sin(u * 2.6) * (0.75 + r() * 0.5), at);
        env.gain.linearRampToValueAtTime(Math.sin(u * Math.PI) * (r() < 0.22 ? 0.05 : 0.3 + r() * 0.4), at);
      }
      o.connect(env);
      o.start(t);
      o.stop(t + d + 0.02);
      break;
    }
    case "door_close":
      boom(ctx, main, t, 0.9, 0.5);
      hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 700, 0.8), t, 0.16, 0.9, 0.001), t, 0.16);
      hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 2600, 3), t + 0.07, 0.05, 0.5, 0.001), t + 0.07, 0.05);
      break;
    case "strange_noise":
      for (let i = 0; i < 5; i++) {
        const at = t + i * 0.24 + r() * 0.12;
        hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 500 + r() * 1500, 7), at, 0.2, 1.4, 0.004), at, 0.2, r() * 3);
      }
      tone(ctx, shape(ctx, main, t + 0.3, 1.4, 0.18, 0.5, 0.5), "sawtooth", 58, t + 0.3, 1.4, 41);
      break;
    case "suspense_sting": {
      pad(ctx, main, [58, 59, 64, 65, 71], t, d, 0.42, 3200, 0.03);
      boom(ctx, main, t, 0.9, 1.8);
      const rise = filter(ctx, shape(ctx, main, t, 1.5, 0.12, 1.2, 0.2), "bandpass", 700, 2);
      rise.frequency.setValueAtTime(700, t);
      rise.frequency.exponentialRampToValueAtTime(5200, t + 1.5);
      hiss(ctx, rise, t, 1.5);
      break;
    }
    case "final_hit":
      boom(ctx, main, t, 1.1, 3.2);
      boom(ctx, main, t + 0.02, 0.5, 1.2);
      pad(ctx, main, [33, 34, 40, 45], t, d, 0.38, 700, 0.01);
      bell(ctx, main, 40, t, 0.16, 3.4);
      break;
    case "whisper":
      for (let i = 0; i < 6; i++) {
        const at = t + i * 0.27 + r() * 0.06;
        const f = filter(ctx, shape(ctx, main, at, 0.22, 0.5, 0.05, 0.12), "bandpass", 1400 + r() * 2600, 2.2);
        hiss(ctx, f, at, 0.22, r() * 3);
      }
      break;
    case "heartbeat":
      for (let at = 0; at < d - 0.3; at += 0.86) for (const [o, v] of [[0, 1], [0.24, 0.65]] as const) tone(ctx, strike(ctx, main, t + at + o, 0.2, v), "sine", 72, t + at + o, 0.2, 38);
      break;
    case "thunder": {
      hiss(ctx, strike(ctx, filter(ctx, main, "lowpass", 3500), t, 0.35, 0.8, 0.002), t, 0.35);
      const f = filter(ctx, main, "lowpass", 170, 0.8);
      const g = ctx.createGain();
      g.connect(f);
      g.gain.setValueAtTime(0, t);
      for (let i = 1; i <= 16; i++) g.gain.linearRampToValueAtTime((1 - i / 16) * (0.8 + r() * 2.4), t + (i / 16) * d);
      hiss(ctx, g, t, d, 1);
      break;
    }
    case "rain":
      hiss(ctx, filter(ctx, shape(ctx, main, t, d, 0.22, 0.5, 0.6), "highpass", 1100), t, d);
      hiss(ctx, filter(ctx, shape(ctx, main, t, d, 0.24, 0.5, 0.6), "bandpass", 480, 0.6), t, d, 2);
      for (let at = 0.2; at < d - 0.2; at += 0.05 + r() * 0.14) tone(ctx, strike(ctx, main, t + at, 0.035, 0.05 + r() * 0.05, 0.001), "sine", 1500 + r() * 2600, t + at, 0.035, 900);
      break;
    case "wind": {
      const f = filter(ctx, shape(ctx, main, t, d, 0.6, 0.9, 0.9), "bandpass", 420, 2.4);
      for (let at = 0; at < d; at += 1.1) f.frequency.linearRampToValueAtTime(260 + r() * 620, t + at + 1.1);
      hiss(ctx, f, t, d);
      break;
    }
    case "fire":
      hiss(ctx, filter(ctx, shape(ctx, main, t, d, 0.4, 0.5, 0.6), "lowpass", 420), t, d);
      for (let at = 0.1; at < d - 0.1; at += 0.03 + r() * 0.2) hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 1200 + r() * 3600, 3), t + at, 0.02 + r() * 0.03, 0.5 + r() * 0.9, 0.001), t + at, 0.05, r() * 3);
      break;
    case "birds":
      for (let at = 0.1; at < d - 0.4; at += 0.35 + r() * 0.9) {
        const f = 2300 + r() * 2300;
        for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) tone(ctx, strike(ctx, main, t + at + k * 0.1, 0.09, 0.1 + r() * 0.05, 0.012), "sine", f * (0.92 + r() * 0.2), t + at + k * 0.1, 0.09, f * (1.05 + r() * 0.3));
      }
      break;
    case "crowd":
      for (let k = 0; k < 7; k++) {
        const g = ctx.createGain();
        g.connect(filter(ctx, shape(ctx, main, t, d, 0.3, 0.6, 0.6), "bandpass", 260 + k * 190, 3));
        g.gain.setValueAtTime(0.2, t);
        for (let at = 0.12; at < d; at += 0.1 + r() * 0.16) g.gain.linearRampToValueAtTime(r() * r() * 1.6, t + at);
        hiss(ctx, g, t, d, k * 0.5);
      }
      break;
    case "traffic":
      hiss(ctx, filter(ctx, shape(ctx, main, t, d, 0.7, 0.6, 0.6), "lowpass", 210), t, d);
      for (let at = 0.4; at < d - 1; at += 1.8 + r() * 1.8) {
        const f = filter(ctx, shape(ctx, main, t + at, 1.7, 0.4, 0.8, 0.8), "bandpass", 750, 1);
        f.frequency.setValueAtTime(850, t + at);
        f.frequency.linearRampToValueAtTime(480, t + at + 1.7);
        hiss(ctx, f, t + at, 1.7, r() * 3);
      }
      break;
    case "phone_ring":
      for (const at of [0, 1.3]) for (let k = 0; k < 10; k++) tone(ctx, strike(ctx, main, t + at + k * 0.08, 0.075, 0.24, 0.004), "sine", k % 2 ? 1318 : 1568, t + at + k * 0.08, 0.075);
      break;
    case "knock":
      for (const at of [0, 0.23, 0.46]) {
        tone(ctx, strike(ctx, main, t + at, 0.11, 0.9, 0.001), "sine", 235, t + at, 0.11, 120);
        hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 950, 2), t + at, 0.05, 1, 0.001), t + at, 0.05);
      }
      break;
    case "glass":
      hiss(ctx, strike(ctx, filter(ctx, main, "highpass", 3800), t, 0.25, 0.7, 0.001), t, 0.25);
      for (let k = 0; k < 16; k++) bell(ctx, main, 92 + r() * 28, t + r() * r() * 0.6, 0.05 + r() * 0.05, 0.4 + r() * 0.4);
      break;
    case "thud":
      boom(ctx, main, t, 1, 0.45);
      break;
    case "punch":
      hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 1100, 0.7), t, 0.09, 1.3, 0.001), t, 0.09);
      tone(ctx, strike(ctx, main, t, 0.2, 1, 0.001), "sine", 160, t, 0.2, 48);
      break;
    case "news_intro": {
      const notes = [57, 64, 69, 72, 71, 76];
      notes.forEach((n, i) => {
        const at = t + [0, 0.2, 0.4, 0.6, 1, 1.2][i];
        pluck(ctx, main, n, at, 0.32, 0.6, "sawtooth");
        pad(ctx, main, [n, n + 12], at, i === 5 ? 1.7 : 0.3, 0.14, 2600, 0.02);
      });
      for (const at of [0, 0.4, 1, 1.2]) boom(ctx, main, t + at, 0.6, 0.7);
      break;
    }
    case "bell":
      bell(ctx, main, 74, t, 0.4, 3);
      break;
    case "magic":
      for (let k = 0; k < 14; k++) bell(ctx, main, 76 + [0, 2, 4, 7, 9][k % 5] + 12 * Math.floor(k / 5), t + k * 0.065, 0.1, 1.1);
      tone(ctx, shape(ctx, main, t, 1.6, 0.05, 0.6, 0.8), "sine", hz(76), t, 1.6, hz(88));
      piano(ctx, main, 88, t + 0.95, 0.1, 1);
      break;
  }
}

/** One footstep on wood, stone or grass. */
export function playStep(ctx: Ctx, out: AudioNode, room: AudioNode, t: number, ground: "wood" | "stone" | "soft", level: number, seed: number) {
  const r = random(seed);
  const main = gain(ctx, out, level * (0.8 + r() * 0.4));
  if (ground !== "soft") main.connect(gain(ctx, room, 0.35));
  if (ground === "soft") hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", 900 + r() * 500, 0.8), t, 0.11, 0.55, 0.02), t, 0.11, r() * 3);
  else {
    tone(ctx, strike(ctx, main, t, 0.09, ground === "wood" ? 0.9 : 0.45, 0.001), "sine", ground === "wood" ? 130 + r() * 30 : 190, t, 0.09, 70);
    hiss(ctx, strike(ctx, filter(ctx, main, "bandpass", ground === "wood" ? 700 + r() * 250 : 1700 + r() * 500, 1.2), t, 0.045, 0.6, 0.001), t, 0.045, r() * 3);
  }
}
