/**
 * The voice director. The app's own voices read well but know no feelings, so a direction such as
 * "in a frightened whisper" is turned into things that can be done: how the text is written, speed,
 * pitch, which of several takes is kept, and what is done to the sound afterwards. Pure.
 */
import type { Body, Character, Genre, Story } from "@/lib/story/types";

export const VOICE_RATE = 44100;

export interface Delivery {
  /** 1 is the voice's normal speed. */
  speed: number;
  /** Semitones up or down. */
  pitch: number;
  /** 0 to 1: how much of the voice is only breath. */
  whisper: number;
  /** 0 to 1: how much the voice shakes. */
  tremble: number;
  /** Louder or quieter than normal, in dB. */
  loud: number;
  /** 0 to 1: strained, as when shouting. */
  strain: number;
  write: "plain" | "shout" | "broken" | "lively";
  /** Which take is kept: the liveliest, the calmest or the middle one. */
  take: "lively" | "calm" | "middle";
}

type Rule = [RegExp, Partial<Delivery>];
const RULES: Rule[] = [
  [/\b(almost|nearly|half)[ -]whisper/, { whisper: 0.45, loud: -3, speed: 0.95 }],
  [/whisper|\bhush|under (his|her|their) breath|barely audible/, { whisper: 0.85, loud: -5, speed: 0.94 }],
  [/fright|scared|afraid|terrif|\bfear|nervous|panic/, { tremble: 0.55, pitch: 1.2, speed: 1.06, take: "lively" }],
  [/trembl|shak(y|ing)|quiver|unsteady|crack/, { tremble: 0.8, pitch: 0.6, write: "broken" }],
  [/\bsob|\bcry|\btears|break(s|ing)?( down)?\b|choked|broken/, { tremble: 0.6, speed: 0.88, loud: -1, write: "broken" }],
  [/shout|scream|yell|roar/, { loud: 5, strain: 0.6, pitch: 1.6, speed: 1.04, write: "shout", take: "lively" }],
  [/angr|\banger|furious|fierce|\brage|forceful/, { loud: 2.5, strain: 0.35, speed: 1.07, write: "lively", take: "lively" }],
  [/\bsad|grie[fv]|sorrow|\bheavy\b|wistful|lonely|\bhurt/, { speed: 0.88, pitch: -0.6, write: "broken", take: "calm" }],
  [/\bslow|unhurried|\bcold\b/, { speed: 0.9, take: "calm" }],
  [/\bfast\b|\bquick|\brushed|breathless|out of breath|short of breath|urgent/, { speed: 1.12 }],
  [/\bsoft|gentle|tender|\bquiet|\bwarm|\bcalm|intimate|steady|reassur|\bkind|loving|comfort/, { loud: -2, speed: 0.96 }],
  [/\blow\b|ominous|\bdeep\b|\bdark\b|gravel|menacing/, { pitch: -1.4, take: "calm" }],
  [/happy|excite|playful|teasing|laugh|smil|cheer|bright|lively|amused|eager/, { pitch: 0.8, speed: 1.04, write: "lively", take: "lively" }],
  [/surpris|shock|astonish|disbelie/, { pitch: 1.3, speed: 1.05, write: "lively", take: "lively" }],
  [/\bproud|boast|confident|bold|\bbrave|determined|\bfirm|strong|serious|commanding/, { loud: 1.5, pitch: -0.3, strain: 0.1 }],
  [/\bsweet|innocent|\bcute|\bshy/, { pitch: 0.6, loud: -1, take: "lively" }],
  [/annoyed|irritated|impatient|sarcastic|bored|\bflat\b|\bdry|deadpan|matter-of-fact/, { speed: 0.96, pitch: -0.5, take: "calm" }],
  [/sleepy|tired|weak|exhausted|weary/, { speed: 0.88, pitch: -0.5, loud: -2, take: "calm" }],
  [/mysterious|secretive|curious|careful|wonder|dream|thoughtful|sincere|heartfelt|hopeful|serene/, { speed: 0.94, loud: -1 }],
  [/tense|wary|uneasy|hesitant|unsure|worried|anxious/, { tremble: 0.2, speed: 0.97 }],
];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** What to do for a direction in plain words. Several feelings add up: "sad, almost whispering". */
export function direct(style: string): Delivery {
  const d: Delivery = { speed: 1, pitch: 0, whisper: 0, tremble: 0, loud: 0, strain: 0, write: "plain", take: "middle" };
  const text = style.toLowerCase().replace(/\bnot (\w+)/g, "");
  for (const [when, r] of RULES) {
    if (!when.test(text)) continue;
    if (r.whisper && d.whisper) continue; // "almost whispering" is not a full whisper
    d.speed *= r.speed ?? 1;
    d.pitch += r.pitch ?? 0;
    d.loud += r.loud ?? 0;
    d.whisper = Math.max(d.whisper, r.whisper ?? 0);
    d.tremble = Math.max(d.tremble, r.tremble ?? 0);
    d.strain = Math.max(d.strain, r.strain ?? 0);
    if (d.write === "plain" && r.write) d.write = r.write;
    if (d.take === "middle" && r.take) d.take = r.take;
  }
  // Nobody shouts in a whisper: the whisper wins.
  if (d.whisper) Object.assign(d, { loud: Math.min(d.loud, -2), strain: 0, write: d.write === "shout" ? "lively" : d.write });
  return { ...d, speed: clamp(d.speed, 0.78, 1.22), pitch: clamp(d.pitch, -2.5, 2.5), loud: clamp(d.loud, -7, 6) };
}

/** Sounds the engine can really make. It would read any other tag aloud. */
const TAGS: Record<string, string> = {
  gasp: "<breath>", breath: "<breath>", "heavy breath": "<breath>", whimper: "<breath>", groan: "<sigh>", sigh: "<sigh>", sob: "<sigh>", cry: "<sigh>", yawn: "<sigh>",
  laugh: "<laugh>", chuckle: "<laugh>", giggle: "<laugh>",
};
export interface Piece {
  text: string;
  /** Silence after it, in seconds. */
  pause: number;
}
/** The line as the engine should read it: punctuation carries much of the feeling. */
export function script(text: string, d: Delivery): Piece[] {
  const out: Piece[] = [];
  const marked = text.replace(/<([a-z][a-z -]{1,20})>/gi, (_, t: string) => {
    const tag = t.toLowerCase();
    return tag.includes("pause") ? (tag.includes("long") ? "\u0002" : "\u0001") : (TAGS[tag] ?? " ");
  });
  // In the middle of a sentence the engine reads "breath" aloud; at the start it breathes. So each sound starts a piece.
  for (const m of marked.replace(/(\S)\s*(?=<[a-z]+>)/g, "$1\u0003").matchAll(/([^\u0001-\u0003]*)([\u0001-\u0003]?)/g)) {
    const pause = m[2] === "\u0002" ? 0.9 : m[2] === "\u0001" ? 0.4 : m[2] ? 0.12 : 0;
    const said = m[1].replace(/\s+/g, " ").trim();
    if (!/\p{L}|\p{N}/u.test(said.replace(/<[a-z]+>/g, ""))) {
      if (out.length) out.at(-1)!.pause += pause;
      continue;
    }
    out.push({ text: write(said, d.write), pause });
  }
  return out;
}
/** Short forms that really are said letter by letter. */
const LETTERS = /^(TV|US|USA|UK|UAE|AI|UFO|ATM|CBI|FBI|IPS|IAS|CID|VIP|SOS|OTP|PM|CM|DNA|CCTV|PIN|SIM|OK)$/;
function write(said: string, how: Delivery["write"]): string {
  // OWN in capitals, for stress, would be spelled: O, W, N.
  const text = said.replace(/\b[A-Z]{2,}\b/g, (w) => (LETTERS.test(w) ? w : w.toLowerCase())).replace(/^((?:<[a-z]+>\s*)?["'(]?)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
  const t = /[.!?…,;:।]["')]?$/.test(text) ? text.replace(/[,;:]$/, ".") : `${text}.`;
  if (how === "shout") return t.replace(/(?<!\.)\.(?!\.)/g, "!").replace(/\?(?![!?])/g, "?!").replace(/!+$/, "!!");
  if (how === "lively") return t.replace(/(?<![.!?])\.$/, "!");
  if (how === "broken") return t.replace(/, /g, "... ").replace(/(?<![.!?])\.(?!\.)/g, "...");
  return t;
}

/* The people ------------------------------------------------------------------------------------ */

export const APP_VOICES: { name: string; woman: boolean; is: string }[] = [
  { name: "M1", woman: false, is: "lively" }, { name: "M4", woman: false, is: "even" }, { name: "M3", woman: false, is: "calm" }, { name: "M2", woman: false, is: "deep" }, { name: "M5", woman: false, is: "deepest" },
  { name: "F1", woman: true, is: "clear" }, { name: "F2", woman: true, is: "lively" }, { name: "F4", woman: true, is: "high" }, { name: "F3", woman: true, is: "calm" }, { name: "F5", woman: true, is: "low" },
];
const FITS: Record<Body, string[]> = { man: ["M4", "M1", "M3", "M2"], woman: ["F1", "F2", "F5"], boy: ["F4", "F2"], girl: ["F4", "F1"], old_man: ["M5", "M2"], old_woman: ["F3", "F5"] };
/** The engine has only grown-up voices: a child's is a woman's, moved up. */
export const BODY_PITCH: Record<Body, number> = { man: 0, woman: 0, boy: 2.5, girl: 3.8, old_man: -1, old_woman: -1.5 };
const TELLS: Partial<Record<Genre, string>> = { horror: "M5", thriller: "M5", mystery: "M3", emotional: "F3", romance: "F5", comedy: "M2", news: "M4" };

/** The chosen voice, or one that fits. Two people don't share one while there are others. */
export function appVoice(story: Story, who: Character | null): string {
  const known = (v?: string) => (APP_VOICES.some((x) => x.name === v) ? v! : "");
  if (!who) return known(story.narrator.own) || TELLS[story.genre] || "M3";
  if (known(who.voice.own)) return who.voice.own!;
  const used = new Set([appVoice(story, null), ...story.characters.map((c) => known(c.voice.own))]);
  for (const c of story.characters) {
    if (known(c.voice.own)) continue;
    const pick = FITS[c.body].find((v) => !used.has(v)) ?? FITS[c.body][0];
    if (c.id === who.id) return pick;
    used.add(pick);
  }
  return FITS[who.body][0];
}

/* The takes ------------------------------------------------------------------------------------- */

/** Pitch of the voiced parts, in Hz: the middle, and how far it moves in semitones. */
export function pitchOf(x: Float32Array, rate = VOICE_RATE): { hz: number; range: number; voiced: number } {
  const step = Math.max(1, Math.round(rate / 11025)), n = Math.floor(x.length / step), r = rate / step;
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < step; k++) s += x[i * step + k];
    y[i] = s / step;
  }
  const win = Math.round(r * 0.04), hop = Math.round(r * 0.02), from = Math.floor(r / 450), to = Math.ceil(r / 65);
  const found: number[] = [];
  let loud = 0;
  for (let a = 0; a + win + to < n; a += hop) {
    let e = 0;
    for (let i = 0; i < win; i++) e += y[a + i] ** 2;
    if (e / win < 1e-4) continue;
    loud++;
    let best = 0, lag = 0;
    for (let l = from; l <= to; l++) {
      let c = 0, e2 = 1e-9;
      for (let i = 0; i < win; i++) {
        c += y[a + i] * y[a + i + l];
        e2 += y[a + i + l] ** 2;
      }
      const v = c / Math.sqrt(e * e2);
      if (v > best + 0.03) [best, lag] = [v, l];
    }
    if (best > 0.6) found.push(r / lag);
  }
  if (!found.length) return { hz: 0, range: 0, voiced: 0 };
  found.sort((p, q) => p - q);
  const at = (f: number) => found[Math.floor(f * (found.length - 1))];
  return { hz: at(0.5), range: 12 * Math.log2(at(0.9) / at(0.1)), voiced: found.length / Math.max(1, loud) };
}
/** The take that suits the direction best. */
export function bestTake(takes: Float32Array[], want: Delivery["take"]): number {
  if (takes.length < 2) return 0;
  const m = takes.map((t) => pitchOf(t));
  const life = m.map((x) => (x.hz ? 12 * Math.log2(x.hz / 100) + Math.min(x.range, 14) * 0.35 : -99));
  const order = life.map((_, i) => i).sort((a, b) => life[a] - life[b]);
  return want === "lively" ? order.at(-1)! : want === "calm" ? (order.find((i) => life[i] > -99) ?? 0) : order[order.length >> 1];
}

/* The sound ------------------------------------------------------------------------------------- */

/** Finishes a line: pitch, breath, shaking, strain and loudness. `pieces` were spoken 2^(pitch/12) slower. */
export function finish(pieces: { sound: Float32Array; pause: number }[], d: Delivery, pitch: number, seed = 1): Float32Array {
  const ready = pieces.map((p) => ({ x: trim(resample(p.sound, 2 ** (pitch / 12), d.tremble, seed)), gap: Math.round(p.pause * VOICE_RATE) }));
  let y: Float32Array = new Float32Array(ready.reduce((n, p) => n + p.x.length + p.gap, 0));
  let o = 0;
  for (const p of ready) {
    y.set(p.x, o);
    o += p.x.length + p.gap;
  }
  if (d.whisper > 0) y = breathe(y, d.whisper, seed);
  if (d.strain > 0) y = strain(y, d.strain);
  return level(y, -19 + d.loud);
}

/** Plays the sound faster by `ratio`, which also raises it. Shaking is a small, uneven change of that speed and of the loudness. */
function resample(x: Float32Array, ratio: number, tremble: number, seed: number): Float32Array {
  if (ratio === 1 && !tremble) return x;
  const out = new Float32Array(Math.floor(x.length / ratio));
  const depth = tremble * 0.016, a = seed * 1.7;
  let at = 0, n = 0;
  for (; n < out.length && at < x.length - 1; n++) {
    const t = n / VOICE_RATE;
    const shake = Math.sin(2 * Math.PI * 6.3 * t + a + 1.6 * Math.sin(2 * Math.PI * 1.1 * t)) * 0.7 + Math.sin(2 * Math.PI * 9.1 * t + a * 2) * 0.3;
    const i = Math.floor(at), f = at - i;
    // Cubic between the four samples around it: clean enough for a small shift.
    const p0 = x[Math.max(0, i - 1)], p1 = x[i], p2 = x[i + 1], p3 = x[Math.min(x.length - 1, i + 2)];
    out[n] = (p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))) * (1 + tremble * 0.16 * shake);
    at += ratio * (1 + depth * shake);
  }
  return out.slice(0, n);
}

/** Cuts silence at both ends and rounds them off, so nothing clicks. */
function trim(x: Float32Array): Float32Array {
  const w = 441;
  const loud = (i: number) => {
    let s = 0;
    for (let k = i; k < Math.min(x.length, i + w); k++) s += x[k] ** 2;
    return s / w > 4e-6;
  };
  let a = 0, b = x.length - w;
  while (a < b && !loud(a)) a += w;
  while (b > a && !loud(b)) b -= w;
  const out = x.slice(Math.max(0, a - 2 * w), Math.min(x.length, b + 5 * w));
  const n = Math.min(w, out.length >> 1);
  for (let i = 0; i < n; i++) {
    out[i] *= i / n;
    out[out.length - 1 - i] *= i / n;
  }
  return out;
}

/** Turns the ringing of the voice into breath: keeps how loud each frequency is, and scatters its phase. */
function breathe(x: Float32Array, amount: number, seed: number): Float32Array {
  const N = 256, hop = 64, win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const air = new Float32Array(x.length + N);
  const re = new Float32Array(N), im = new Float32Array(N);
  let r = (seed * 2654435761) >>> 0 || 1;
  for (let a = 0; a < x.length; a += hop) {
    for (let i = 0; i < N; i++) {
      re[i] = (x[a + i] ?? 0) * win[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      r ^= r << 13; r ^= r >>> 17; r ^= r << 5;
      const hz = (k * VOICE_RATE) / N, ph = ((r >>> 0) / 4294967296) * 2 * Math.PI;
      // A whisper has little below 500 Hz and more air on top.
      const m = Math.hypot(re[k], im[k]) * Math.min(1, (hz / 600) ** 1.2) * (1 + Math.min(2, hz / 3000));
      re[k] = re[N - k] = m * Math.cos(ph);
      im[k] = m * Math.sin(ph);
      im[N - k] = -im[k];
    }
    re[0] = im[0] = re[N / 2] = im[N / 2] = 0;
    // The inverse transform is the same one with the parts swapped.
    fft(im, re);
    for (let i = 0; i < N; i++) air[a + i] += (re[i] / N) * win[i] * 0.667;
  }
  const size = (y: Float32Array) => Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length) || 1e-6;
  const g = (size(x) / size(air)) * amount, keep = (1 - amount) * 0.8;
  return Float32Array.from(x, (v, i) => v * keep + air[i] * g);
}
function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const w = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(w * k), s = Math.sin(w * k), a = i + k, b = a + len / 2;
        const xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

/** Presses the voice, as a strained throat does: fuller, with more edge. */
function strain(x: Float32Array, amount: number): Float32Array {
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6), drive = 1 + amount * 3;
  let last = 0;
  return x.map((v) => {
    const s = Math.tanh((v / peak) * drive);
    const edge = s - last;
    last = s;
    return (s + edge * amount * 1.2) * peak;
  });
}

/** Brings the spoken parts to one loudness (dB below full), without going over the top. */
function level(x: Float32Array, db: number): Float32Array {
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  let s = 0, n = 0;
  for (const v of x) if (Math.abs(v) > peak * 0.05) [s, n] = [s + v * v, n + 1];
  const g = 10 ** (db / 20) / Math.sqrt(s / Math.max(1, n) || 1e-9);
  // Peaks are rounded instead of cut.
  return x.map((v) => {
    const y = v * g, a = Math.abs(y);
    return a <= 0.7 ? y : Math.sign(y) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
  });
}

/** A WAV file, 16 bit mono. */
export function wavFile(x: Float32Array): Blob {
  const b = new DataView(new ArrayBuffer(44 + x.length * 2));
  const word = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  word(0, "RIFF"); b.setUint32(4, 36 + x.length * 2, true); word(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, VOICE_RATE, true); b.setUint32(28, VOICE_RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); word(36, "data"); b.setUint32(40, x.length * 2, true);
  x.forEach((v, i) => b.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return new Blob([b.buffer], { type: "audio/wav" });
}
