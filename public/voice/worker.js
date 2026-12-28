/**
 * The app's own voices: Supertonic 3 on this phone, away from the screen's thread.
 * In: { id, text, lang, voice, speed, seed }, or { id, warm: true } to load only. Out: { id, sound } (mono, 44.1 kHz) or { id, error }.
 * The files next to this one are made by tools/voices/pack.py and scripts/build-mobile.mjs.
 */
import * as ort from "./ort.js";

const RATE = 44100, FRAME = 3072, DEPTH = 144, STEPS = 8;
const VOICES = ["M1", "M2", "M3", "M4", "M5", "F1", "F2", "F3", "F4", "F5"];
const SOUND = 50 * 256, TIMING = 8 * 16;

const file = async (name) => {
  const r = await fetch(new URL(name, import.meta.url));
  if (!r.ok) throw new Error(`${name} is missing in the app`);
  return r;
};
const bytes = async (name) => new Uint8Array(await (await file(name)).arrayBuffer());
const floats = (data, dims) => new ort.Tensor("float32", data, dims);
const ones = (n) => floats(new Float32Array(n).fill(1), [1, 1, n]);

let engine = null;
function load() {
  engine ??= (async () => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = await bytes("ort.wasm");
    const open = async (name) => ort.InferenceSession.create(await bytes(`${name}.onnx`), { executionProviders: ["wasm"] });
    // One after the other: less memory is needed at the same time.
    const timing = await open("duration_predictor"), text = await open("text_encoder"), shape = await open("vector_estimator"), sound = await open("vocoder");
    return { timing, text, shape, sound, letters: await (await file("letters.json")).json(), voices: new Float32Array((await bytes("voices.bin")).buffer) };
  })();
  engine.catch(() => (engine = null));
  return engine;
}

/** The same seed gives the same take. */
function noise(seed, n) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Float32Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()));
}

async function speak({ text, lang, voice, speed, seed }) {
  const e = await load();
  const at = Math.max(0, VOICES.indexOf(voice)) * (SOUND + TIMING);
  const style_ttl = floats(e.voices.slice(at, at + SOUND), [1, 50, 256]), style_dp = floats(e.voices.slice(at + SOUND, at + SOUND + TIMING), [1, 8, 16]);
  const chars = Array.from(`<${lang}>${text.normalize("NFKD")}</${lang}>`, (c) => BigInt(e.letters[c.codePointAt(0)] ?? -1));
  const text_ids = new ort.Tensor("int64", BigInt64Array.from(chars), [1, chars.length]), text_mask = ones(chars.length);
  const seconds = (await e.timing.run({ text_ids, style_dp, text_mask })).duration.data[0] / speed;
  const { text_emb } = await e.text.run({ text_ids, style_ttl, text_mask });
  const n = Math.max(1, Math.ceil((seconds * RATE) / FRAME)), latent_mask = ones(n);
  let x = noise(seed, DEPTH * n);
  for (let i = 0; i < STEPS; i++) {
    const r = await e.shape.run({ noisy_latent: floats(x, [1, DEPTH, n]), text_emb, style_ttl, latent_mask, text_mask, current_step: floats(Float32Array.of(i), [1]), total_step: floats(Float32Array.of(STEPS), [1]) });
    x = r.denoised_latent.data;
  }
  return new Float32Array((await e.sound.run({ latent: floats(x, [1, DEPTH, n]) })).wav_tts.data);
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const sound = data.warm ? (await load(), new Float32Array(0)) : await speak(data);
      self.postMessage({ id: data.id, sound }, [sound.buffer]);
    } catch (e) {
      self.postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) });
    }
  });
};
