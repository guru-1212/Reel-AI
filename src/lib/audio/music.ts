/** Background music, played by the app itself: free to publish, any length, a new piece for every seed. */
import { random } from "@/lib/engine/random";
import type { MusicId } from "@/lib/story/types";
import { bass, bell, boom, filter, gain, hat, hiss, kick, pad, piano, pluck, reverb, shape, snare, tone, hz, type Ctx } from "./synth";

/** Chords as notes above the key. */
const min = (r: number) => [r, r + 3, r + 7], maj = (r: number) => [r, r + 4, r + 7];

export function playMusic(ctx: Ctx, out: AudioNode, id: MusicId, total: number, seed: number): void {
  if (id === "none" || total <= 0) return;
  const r = random(seed * 17 + id.length * 7 + id.charCodeAt(0));
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const main = gain(ctx, out, 1);
  const room = reverb(ctx, id === "horror" || id === "suspense" || id === "mystery" ? 3.4 : 2.2, id === "horror" ? 1800 : 3600);
  room.connect(gain(ctx, main, 0.55));
  const wet = gain(ctx, room, 1);
  wet.connect(main);
  const key = 45 + Math.floor(r() * 5);
  /** Each chord for `len` seconds until the end. */
  const chords = (list: number[][], len: number, f: (c: number[], t: number, i: number) => void) => {
    for (let t = 0, i = 0; t < total - 0.05; t += len, i++) f(list[i % list.length].map((n) => n + key), t, i);
  };

  switch (id) {
    case "horror": {
      const f = filter(ctx, shape(ctx, wet, 0, total + 0.5, 0.075, 2, 1.5), "lowpass", 260, 1);
      for (const [n, d] of [[key - 12, 0], [key - 12, 9], [key - 5.9, 0], [key + 1, -8]] as const) tone(ctx, f, "sawtooth", hz(n), 0, total + 0.5, undefined, d);
      const wind = filter(ctx, shape(ctx, wet, 0, total + 0.5, 0.035, 3, 1.5), "bandpass", 420, 5);
      for (let t = 0; t < total; t += 4) wind.frequency.linearRampToValueAtTime(300 + r() * 520, t + 4);
      hiss(ctx, wind, 0, total + 0.5);
      for (let t = 2 + r() * 1.5; t < total - 1; t += 3.4 + r() * 3) {
        if (r() < 0.55) bell(ctx, wet, key + 24 + pick([0, 1, 6, 8]), t, 0.05, 3.5);
        else pad(ctx, wet, [key + 24 + pick([1, 6]), key + 25 + pick([1, 6])], t, 3, 0.035, 2400, 1.6);
      }
      for (let t = 1; t < total - 0.5; t += 2.4) boom(ctx, wet, t, 0.16, 1.1);
      break;
    }
    case "suspense": {
      const step = 0.25;
      const line = [0, 0, 3, 0, 1, 0, 3, 6];
      for (let i = 0; i * step < total; i++) pluck(ctx, wet, key + line[i % 8] + (i % 32 >= 24 ? 2 : 0), i * step, i % 4 === 0 ? 0.15 : 0.085, 0.24, "sawtooth");
      chords([min(12), min(12), maj(8), maj(13)], 4, (c, t) => pad(ctx, wet, c, t, 4.4, 0.055, 800, 1.5));
      for (let t = 0; t < total - 0.3; t += 2) boom(ctx, wet, t, 0.24, 0.9);
      break;
    }
    case "happy":
      chords([maj(12), maj(17), maj(19), maj(17)], 2, (c, t, i) => {
        for (let b = 0; b < 4; b++) {
          const q = t + b * 0.5;
          if (b % 2 === 0) bass(ctx, main, c[0] - 12, q, 0.3, 0.17);
          else for (const n of c) pluck(ctx, wet, n + 12, q, 0.07, 0.22);
          hat(ctx, main, q + 0.25, 0.035);
          if (b % 2) snare(ctx, main, q, 0.045);
        }
        const tune = [[0, 4, 7, 12], [12, 9, 7, 4], [7, 9, 12, 14], [12, 7, 4, 2]][(i + Math.floor(r() * 2)) % 4];
        tune.forEach((n, k) => r() < 0.85 && pluck(ctx, wet, c[0] + 12 + (n % 12), t + k * 0.5 + (r() < 0.3 ? 0.25 : 0), 0.13, 0.42));
      });
      break;
    case "emotional":
    case "romance":
    case "drama": {
      const beat = id === "drama" ? 0.72 : 0.62;
      const list = id === "romance" ? [maj(12), min(9), maj(17), maj(19)] : [min(9), maj(5), maj(12), maj(7)];
      chords(list, beat * 4, (c, t, i) => {
        pad(ctx, wet, c, t, beat * 4.6, i < 2 ? 0.03 : 0.075, 1300, 1.2);
        const arp = [c[0], c[1], c[2], c[1] + 12, c[2], c[1], c[0] + 12, c[2]];
        arp.forEach((n, k) => piano(ctx, wet, n + (id === "romance" ? 12 : 0), t + (k * beat) / 2, k === 0 ? 0.13 : 0.075, 2.4));
        if (i % 2 === 1 || i > 3) piano(ctx, wet, c[pick([1, 2])] + 24, t + beat * pick([0, 1, 2]), 0.1, 3);
        piano(ctx, wet, c[0] - 12, t, 0.13, 3.5);
      });
      break;
    }
    case "action": {
      const b = 60 / 132;
      chords([min(12), min(12), maj(8), maj(10)], b * 4, (c, t, i) => {
        for (let k = 0; k < 16; k++) {
          const q = t + (k * b) / 4;
          if (k % 4 === 0) kick(ctx, main, q, 0.34);
          if (k % 8 === 4) snare(ctx, main, q, 0.18);
          hat(ctx, main, q, k % 2 ? 0.018 : 0.035);
          pluck(ctx, wet, c[0] - 12 + [0, 0, 12, 0, 0, 7, 0, 10, 0, 0, 12, 0, 7, 0, 10, 0][k], q, 0.13, 0.16, "sawtooth");
        }
        pad(ctx, wet, c, t, b * 4.1, 0.08, 2200, 0.05);
        if (i % 4 === 0) boom(ctx, wet, t, 0.36);
      });
      break;
    }
    case "mystery":
      chords([min(12), maj(11), min(9), maj(8)], 4, (c, t) => {
        pad(ctx, wet, c, t, 4.6, 0.05, 700, 1.6);
        for (let k = 0; k < 6; k++) if (r() < 0.7) bell(ctx, wet, c[Math.floor(r() * 3)] + 24, t + k * 0.66, 0.045, 2);
        bass(ctx, main, c[0] - 12, t, 1.6, 0.1);
      });
      break;
    case "fantasy":
      chords([maj(12), maj(14), min(16), maj(17)], 3.2, (c, t) => {
        pad(ctx, wet, c, t, 3.8, 0.075, 1700, 1.1);
        [0, 1, 2, 3, 4, 5, 4, 3].forEach((n, k) => bell(ctx, wet, c[n % 3] + 12 + 12 * Math.floor(n / 3), t + k * 0.4, 0.05, 1.8));
        tone(ctx, shape(ctx, wet, t, 3.2, 0.035, 0.5, 0.8), "sine", hz(c[pick([1, 2])] + 12), t, 3.2);
      });
      break;
    case "adventure": {
      const b = 60 / 112;
      chords([maj(12), maj(19), min(21), maj(17)], b * 4, (c, t, i) => {
        for (let k = 0; k < 8; k++) pluck(ctx, wet, c[k % 3], t + (k * b) / 2, k % 4 === 0 ? 0.13 : 0.075, 0.24, "sawtooth");
        for (const k of [0, 1.5, 2, 3]) boom(ctx, wet, t + k * b, k ? 0.14 : 0.28, 0.6);
        if (i >= 1) pad(ctx, wet, c.map((n) => n + 12), t, b * 4.1, 0.075, 2000, 0.12);
        [c[2], c[0] + 12, c[1] + 12].forEach((n, k) => i % 2 && tone(ctx, shape(ctx, filter(ctx, wet, "lowpass", 1500), t + k * b, b * 1.1, 0.07, 0.05, 0.15), "sawtooth", hz(n), t + k * b, b * 1.1));
      });
      break;
    }
    case "news": {
      const b = 60 / 120;
      chords([min(12), min(12), maj(8), maj(10)], b * 4, (c, t) => {
        for (let k = 0; k < 16; k++) if ([0, 3, 6, 8, 11, 14].includes(k)) pluck(ctx, wet, c[k % 3], t + (k * b) / 4, 0.07, 0.18);
        for (let k = 0; k < 4; k++) kick(ctx, main, t + k * b, 0.09);
        pad(ctx, wet, c, t, b * 4.3, 0.03, 900, 0.3);
      });
      break;
    }
  }
}
