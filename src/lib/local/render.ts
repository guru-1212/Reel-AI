/**
 * The MP4 export: every frame is drawn by the same stage as the preview, encoded with the phone's
 * H.264 encoder (WebCodecs) and let go; the sound is mixed, encoded to AAC, and both go into an MP4.
 */
import { AUDIO_RATE, loudness, mixStory, type Voices } from "@/lib/audio/mix";
import { Overlay } from "@/lib/engine/overlay";
import { Stage, type Quality } from "@/lib/engine/stage";
import { FORMATS, storyDuration, type Story } from "@/lib/story/types";
import { Mp4Writer } from "./mp4";
import { openWritable, readFile } from "./opfs";

export interface ExportOptions {
  /** Height of the short side: 1080 or 720. */
  size: 720 | 1080;
  fps: 24 | 30 | 60;
  quality: Quality;
}
export const DEFAULT_EXPORT: ExportOptions = { size: 1080, fps: 30, quality: "balanced" };

/** Where an export's time went, in seconds. */
export interface ExportTiming {
  total: number;
  prepare: number;
  draw: number;
  encode: number;
  audio: number;
  write: number;
  frames: number;
}
export interface ExportResult {
  file: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  size: number;
  timing: ExportTiming;
}
export type Progress = (part: number, message: string, secondsLeft: number | null) => void;

export class Cancelled extends Error {
  constructor() {
    super("Cancelled");
  }
}

/** First H.264 profile and level the device can encode at this size. */
export async function videoConfig(width: number, height: number, fps: number, bitrate: number): Promise<VideoEncoderConfig> {
  if (typeof VideoEncoder === "undefined") throw new Error("This phone can't make videos in the app yet. Update “Android System WebView” in the Play Store and try again.");
  for (const codec of ["avc1.640034", "avc1.4d0034", "avc1.42e034", "avc1.64002a", "avc1.640028", "avc1.4d0028", "avc1.42e028"])
    for (const hardwareAcceleration of ["prefer-hardware", "no-preference"] as const) {
      const cfg: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, hardwareAcceleration, avc: { format: "avc" }, latencyMode: "quality" };
      const r = await VideoEncoder.isConfigSupported(cfg).catch(() => null);
      if (r?.supported) return r.config ?? cfg;
    }
  throw new Error(`This phone can't encode video at ${width}×${height}. Choose 720p.`);
}

async function audioConfig(): Promise<{ cfg: AudioEncoderConfig; kind: "aac" | "opus" }> {
  if (typeof AudioEncoder === "undefined") throw new Error("This phone can't add sound to videos yet. Update “Android System WebView” in the Play Store and try again.");
  for (const [kind, codec, bitrate] of [["aac", "mp4a.40.2", 192_000], ["opus", "opus", 160_000]] as const) {
    const cfg: AudioEncoderConfig = { codec, sampleRate: AUDIO_RATE, numberOfChannels: 2, bitrate };
    if ((await AudioEncoder.isConfigSupported(cfg).catch(() => null))?.supported) return { cfg, kind };
  }
  throw new Error("This phone has no AAC or Opus encoder for the sound.");
}

export function loadFonts(): Promise<unknown> {
  return Promise.all(["800 48px Inter", "600 48px Inter", "48px Anton", '48px "Bebas Neue"'].map((f) => document.fonts.load(f).catch(() => undefined)));
}

export function exportSize(story: Story, size: number): [number, number] {
  const [w, h] = FORMATS[story.format];
  const k = size / 1080;
  return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2];
}

export async function exportStory(story: Story, voices: Voices, options: ExportOptions, key: string, progress: Progress, signal: AbortSignal): Promise<ExportResult> {
  const total = storyDuration(story);
  if (total < 0.3) throw new Error("The story has no scenes yet.");
  const [W, H] = exportSize(story, options.size);
  const { fps } = options;
  const frames = Math.round(total * fps);
  const started = performance.now();
  const since = (t: number) => (performance.now() - t) / 1000;
  const timing: ExportTiming = { total: 0, prepare: 0, draw: 0, encode: 0, audio: 0, write: 0, frames };
  const stop = () => {
    if (signal.aborted) throw new Cancelled();
  };

  progress(0, "Getting the characters and places ready", null);
  const bitrate = Math.round(12e6 * ((W * H) / (1080 * 1920)) * Math.sqrt(fps / 30));
  const [vcfg, acfg] = await Promise.all([videoConfig(W, H, fps, bitrate), audioConfig(), loadFonts()]);
  const gl = document.createElement("canvas");
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext("2d", { alpha: false })!;
  const overlay = new Overlay();
  const stage = new Stage(gl, options.quality);
  let lost = false;
  gl.addEventListener("webglcontextlost", () => (lost = true));
  const mux = new Mp4Writer();
  let failed: Error | null = null;
  let known = false;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      if (!known) {
        const d = meta?.decoderConfig?.description;
        if (!d) {
          failed = new Error("The video encoder gave no H.264 configuration");
          return;
        }
        mux.addVideo(W, H, fps, bytes(d));
        known = true;
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      mux.addVideoChunk(data, chunk.timestamp, chunk.duration ?? 1e6 / fps, chunk.type === "key");
    },
    error: (e) => (failed = e instanceof Error ? e : new Error(String(e))),
  });
  try {
    stage.resize(W, H);
    await stage.load(story, (d, n) => progress(0.05 * (d / n), "Getting the characters and places ready", null));
    stage.loudness = loudness(voices);
    stop();
    timing.prepare = since(started);
    enc.configure(vcfg);
    const t0 = performance.now();
    for (let n = 0; n < frames; n++) {
      stop();
      if (failed) throw failed;
      if (lost) throw new Error("The phone ran out of graphics memory. Close other apps, or export in 720p.");
      const tDraw = performance.now();
      const m = stage.draw(n / fps)!;
      x.drawImage(gl, 0, 0);
      overlay.draw(x, W, H, story, m);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(frame, { keyFrame: n % (fps * 2) === 0 });
      frame.close();
      timing.draw += since(tDraw);
      const tEnc = performance.now();
      while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 3));
      timing.encode += since(tEnc);
      if (n % 6 === 5 || n === frames - 1) {
        const f = (n + 1) / frames;
        progress(0.05 + f * 0.85, `Drawing picture ${n + 1} of ${frames}`, f > 0.04 ? (since(t0) / f) * (1 - f) + 4 : null);
        // Let the screen update and "Cancel" be pressed.
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    const tFlush = performance.now();
    await enc.flush();
    timing.encode += since(tFlush);
    if (failed) throw failed;
  } finally {
    if (enc.state !== "closed") enc.close();
    stage.dispose();
  }

  const tAudio = performance.now();
  progress(0.91, "Mixing voices, music and sounds", 4);
  const mix = await mixStory(story, voices);
  stop();
  progress(0.95, "Adding the sound", 2);
  await encodeAudio(mix, acfg.cfg, acfg.kind, mux);
  timing.audio = since(tAudio);

  const tWrite = performance.now();
  progress(0.97, "Writing the MP4", 1);
  const out = await openWritable(key);
  let size = 0;
  try {
    size = await mux.finish({ write: (d) => out.write(d as Uint8Array<ArrayBuffer>) });
    await out.close();
  } catch (e) {
    await out.abort().catch(() => undefined);
    throw (e as DOMException).name === "QuotaExceededError" ? new Error("The phone's storage is full. Free some space and export again.") : e;
  }
  const duration = await check(key, W, H, total, fps);
  timing.write = since(tWrite);
  timing.total = since(started);
  for (const k of Object.keys(timing) as (keyof ExportTiming)[]) timing[k] = Math.round(timing[k] * 10) / 10;
  progress(1, "Done", 0);
  return { file: key, width: W, height: H, fps, duration, size, timing };
}

/** Open the finished file like a player would: right size, right length. */
async function check(key: string, W: number, H: number, total: number, fps: number): Promise<number> {
  const file = await readFile(key);
  if (!file) throw new Error("The video file is missing after the export.");
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.preload = "metadata";
  v.muted = true;
  try {
    await new Promise<void>((ok, no) => {
      const timer = setTimeout(() => no(new Error("The finished video didn't open.")), 30_000);
      v.onloadedmetadata = () => (clearTimeout(timer), ok());
      v.onerror = () => (clearTimeout(timer), no(new Error("The finished video can't be played.")));
      v.src = url;
    });
    if (v.videoWidth !== W || v.videoHeight !== H) throw new Error(`The finished video has the wrong size: ${v.videoWidth}×${v.videoHeight}.`);
    if (Math.abs(v.duration - total) > Math.max(0.3, 3 / fps)) throw new Error(`The finished video has the wrong length: ${v.duration.toFixed(1)} s instead of ${total.toFixed(1)} s.`);
    return Math.round(v.duration * 100) / 100;
  } finally {
    v.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

async function encodeAudio(mix: AudioBuffer, cfg: AudioEncoderConfig, kind: "aac" | "opus", mux: Mp4Writer) {
  let failed: Error | null = null;
  let known = false;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      if (!known) {
        const d = meta?.decoderConfig?.description;
        mux.addAudio(kind, AUDIO_RATE, 2, d ? bytes(d) : null);
        known = true;
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      mux.addAudioChunk(data, chunk.duration ?? (1024 / AUDIO_RATE) * 1e6);
    },
    error: (e) => (failed = e instanceof Error ? e : new Error(String(e))),
  });
  enc.configure(cfg);
  const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L;
  const block = 4800;
  for (let i = 0; i < mix.length && !failed; i += block) {
    const n = Math.min(block, mix.length - i);
    const both = new Float32Array(n * 2);
    both.set(L.subarray(i, i + n), 0);
    both.set(R.subarray(i, i + n), n);
    const data = new AudioData({ format: "f32-planar", sampleRate: AUDIO_RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / AUDIO_RATE) * 1e6), data: both });
    enc.encode(data);
    data.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
  }
  if (!failed) await enc.flush();
  if (enc.state !== "closed") enc.close();
  if (failed) throw failed;
}

function bytes(d: AllowSharedBufferSource): Uint8Array {
  if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer);
  return new Uint8Array(d.slice(0) as ArrayBuffer);
}
