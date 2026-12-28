/** The whole soundtrack of a story in one go: voices, music lowered under them, effects and footsteps. */
import type { Loudness } from "@/lib/engine/stage";
import { storyDuration, type PlaceId, type Story } from "@/lib/story/types";
import { playMusic } from "./music";
import { playSound, playStep } from "./sounds";
import { reverb } from "./synth";

export const AUDIO_RATE = 48000;
/** Decoded voices by line id, and the user's own music as "music". */
export type Voices = Record<string, AudioBuffer | undefined>;

const SOFT = new Set<PlaceId>(["park", "forest", "village"]);
const STONE = new Set<PlaceId>(["street", "city", "kitchen", "hospital", "gym", "school"]);
const ECHO: Partial<Record<PlaceId, number>> = { dark_corridor: 0.16, haunted_house: 0.12, hospital: 0.08, gym: 0.1, school: 0.08, park: 0, street: 0.02, city: 0.02, village: 0, forest: 0.02 };

export async function mixStory(story: Story, voices: Voices): Promise<AudioBuffer> {
  const total = Math.max(0.1, storyDuration(story));
  const ctx = new OfflineAudioContext(2, Math.ceil(total * AUDIO_RATE), AUDIO_RATE);
  // Nothing may clip: a limiter over everything.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -5;
  limit.knee.value = 3;
  limit.ratio.value = 14;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  limit.connect(ctx.destination);
  const room = reverb(ctx, 1.5, 4200);
  room.connect(limit);

  const music = ctx.createGain();
  music.connect(limit);
  const loud = story.music.volume * 0.9;
  music.gain.setValueAtTime(loud, 0);

  let start = 0;
  const spoken: [number, number][] = [];
  story.scenes.forEach((s, i) => {
    for (const l of s.lines) {
      const at = start + l.t;
      const buf = voices[l.id];
      if (!buf || at >= total) continue;
      spoken.push([at, Math.min(total, at + buf.duration)]);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = story.voiceVolume * level(buf);
      src.connect(g).connect(limit);
      const e = ctx.createGain();
      e.gain.value = l.character ? (ECHO[s.place] ?? 0.05) : 0;
      g.connect(e).connect(room);
      src.start(at);
    }
    const fx = ctx.createGain();
    fx.gain.value = story.soundVolume;
    fx.connect(limit);
    s.sounds.forEach((c, k) => playSound(ctx, fx, room, c.sound, start + c.t, c.volume * 0.7, start + s.duration, story.seed + i * 31 + k));
    if (s.weather === "rain" && !s.sounds.some((c) => c.sound === "rain")) playSound(ctx, fx, room, "rain", start, 0.35, start + s.duration, story.seed + i);
    const ground = SOFT.has(s.place) ? "soft" : STONE.has(s.place) ? "stone" : "wood";
    for (const a of s.actors) {
      if (a.shadow) continue;
      for (const x of a.actions) {
        const every = x.do === "walk" ? 0.53 : x.do === "run" ? 0.31 : x.do === "step_back" ? 0.85 : 0;
        if (every) for (let t = x.t + 0.18, k = 0; t < Math.min(s.duration, x.t + x.dur - 0.1); t += every, k++) playStep(ctx, fx, room, start + t, ground, x.do === "run" ? 0.32 : 0.2, story.seed + k * 7 + i);
      }
    }
    start += s.duration;
  });

  // Lower the music while someone speaks; joined-up lines keep it low.
  spoken.sort((a, b) => a[0] - b[0]);
  const parts: [number, number][] = [];
  for (const p of spoken) {
    const last = parts[parts.length - 1];
    if (last && p[0] - last[1] < 0.9) last[1] = Math.max(last[1], p[1]);
    else parts.push([...p]);
  }
  for (const [a, b] of parts) {
    music.gain.setValueAtTime(loud, Math.max(0, a - 0.25));
    music.gain.linearRampToValueAtTime(loud * 0.32, a + 0.05);
    music.gain.setValueAtTime(loud * 0.32, b);
    music.gain.linearRampToValueAtTime(loud, b + 0.6);
  }
  const fade = ctx.createGain();
  fade.gain.setValueAtTime(1, Math.max(0, total - 1.2));
  fade.gain.linearRampToValueAtTime(0, total);
  fade.connect(music);
  const own = voices.music;
  if (story.music.own && own) {
    const src = ctx.createBufferSource();
    src.buffer = own;
    src.loop = own.duration < total;
    src.connect(fade);
    src.start(0);
  } else playMusic(ctx, fade, story.music.id, total, story.seed);
  return ctx.startRendering();
}

/** Phone voices and recordings come at very different levels: bring them to the same one. */
function level(b: AudioBuffer): number {
  const d = b.getChannelData(0);
  let sum = 0, n = 0, peak = 0;
  for (let i = 0; i < d.length; i += 8) {
    const v = Math.abs(d[i]);
    peak = Math.max(peak, v);
    if (v > 0.01) {
      sum += v * v;
      n++;
    }
  }
  const rms = n ? Math.sqrt(sum / n) : 0.1;
  return Math.min(5, 0.17 / Math.max(0.01, rms), 0.95 / Math.max(0.05, peak));
}

/** How open the mouth is for each line, 50 values a second. */
export function loudness(voices: Voices): Loudness {
  const out: Loudness = {};
  for (const id in voices) {
    const b = voices[id];
    if (!b || id === "music") continue;
    const d = b.getChannelData(0);
    const step = Math.floor(b.sampleRate / 50);
    const v = new Float32Array(Math.ceil(d.length / step));
    let top = 0.001;
    for (let i = 0; i < v.length; i++) {
      let s = 0, n = 0;
      for (let k = i * step; k < Math.min(d.length, (i + 1) * step); k += 4, n++) s += d[k] * d[k];
      v[i] = Math.sqrt(s / Math.max(1, n));
      top = Math.max(top, v[i]);
    }
    for (let i = 0; i < v.length; i++) v[i] = Math.min(1, (v[i] / top) * 1.5);
    out[id] = v;
  }
  return out;
}
