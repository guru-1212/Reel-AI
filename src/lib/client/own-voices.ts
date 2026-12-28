/** The app's own voices: packed into the app, spoken on this phone, nothing to set up and no internet. */
import { appVoice, bestTake, BODY_PITCH, direct, finish, script, wavFile } from "@/lib/audio/perform";
import { actingStyle } from "@/lib/story/acting";
import { VOICE_PITCH } from "@/lib/story/reader";
import type { Language, Line, Story } from "@/lib/story/types";

/** The languages the engine speaks. */
const SPEAKS: Partial<Record<Language, string>> = { en: "en", hi: "hi" };
let broken = false;
export const hasOwnVoices = (lang: Language) => !!SPEAKS[lang] && !broken && typeof Worker !== "undefined";

let worker: Worker | null = null, idle: ReturnType<typeof setTimeout> | undefined, count = 0;
const waiting = new Map<number, { ok: (x: Float32Array) => void; no: (e: Error) => void }>();

/** Gives the engine's memory back (about 400 MB). It loads again by itself. */
export function restVoices() {
  clearTimeout(idle);
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) w.no(new Error("The voices were stopped."));
  waiting.clear();
}
function ask(job: { text: string; lang: string; voice: string; speed: number; seed: number } | { warm: true }): Promise<Float32Array> {
  if (!worker) {
    worker = new Worker("/voice/worker.js", { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ id: number; sound?: Float32Array; error?: string }>) => {
      const w = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.sound) w?.ok(data.sound);
      else w?.no(new Error(data.error));
    };
    worker.onerror = (e) => {
      const all = [...waiting.values()];
      waiting.clear();
      restVoices();
      all.forEach((w) => w.no(new Error(e.message || "The voice engine stopped.")));
    };
  }
  clearTimeout(idle);
  const id = ++count;
  return new Promise<Float32Array>((ok, no) => {
    waiting.set(id, { ok, no });
    worker!.postMessage({ id, ...job });
  }).finally(() => {
    clearTimeout(idle);
    if (!waiting.size) idle = setTimeout(restVoices, 45_000);
  });
}

/** The slider starts at the body's usual pitch, a little higher for each next person: only what the user changed counts. */
export const movedPitch = (now: number, usual: number) => ([0, 0.04, 0.08].some((x) => Math.abs(now - usual - x) < 0.005) ? 0 : 12 * Math.log2(now / usual));

/** Time for one line, in ms: a fast phone gets more takes to choose from. */
const PATIENCE = 14_000, TAKES = 3;
/** A little slower than the engine's own speed: stories need air. */
const CALM = 0.97;

export async function speakOwn(s: Story, line: Line): Promise<Blob> {
  const who = s.characters.find((c) => c.id === line.character) ?? null;
  const scene = s.scenes.find((x) => x.lines.some((l) => l.id === line.id))!;
  const d = direct(actingStyle(s, scene, line)), voice = who?.voice ?? s.narrator;
  const pitch = d.pitch + (who ? BODY_PITCH[who.body] + movedPitch(voice.pitch, VOICE_PITCH[who.body]) : 0);
  const job = { lang: SPEAKS[s.language]!, voice: appVoice(s, who), speed: (CALM * d.speed * voice.speed) / 2 ** (pitch / 12) };
  const pieces: { sound: Float32Array; pause: number }[] = [];
  const parts = script(line.text, d);
  if (!parts.length) throw new Error("This line has no words to say.");
  const seed = 1 + Math.floor(Math.random() * 1e6);
  try {
    // Load first, so that loading doesn't count as a slow phone.
    await ask({ warm: true });
    const start = performance.now();
    let first = 0;
    for (const p of parts) {
      const takes: Float32Array[] = [];
      while (takes.length < TAKES) {
        const t = performance.now();
        takes.push(await ask({ ...job, text: p.text, seed: seed + takes.length * 7919 }));
        first = performance.now() - t;
        if (performance.now() - start + first * (parts.length - pieces.length) > PATIENCE) break;
      }
      pieces.push({ sound: takes[bestTake(takes, d.take)], pause: p.pause });
    }
  } catch (e) {
    if (!/were stopped/.test(String(e))) broken = true;
    throw e;
  }
  return wavFile(finish(pieces, d, pitch, seed));
}
