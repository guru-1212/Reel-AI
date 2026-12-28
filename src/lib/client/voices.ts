/** Voices: the app's own, Google's, the phone's, and recordings. Decoded sounds are kept for the preview. */
import { AUDIO_RATE, type Voices } from "@/lib/audio/mix";
import { readFile, writeFile } from "@/lib/local/opfs";
import { actedVoice, actingStyle, phoneFeeling, plainWords } from "@/lib/story/acting";
import { LOCALES, type Language, type Line, type Story, type VoiceKind } from "@/lib/story/types";
import { speakActed } from "./acted";
import { voiceBridge } from "./bridge";
import { speakOwn } from "./own-voices";
import { audioFolder } from "./projects";

const decoded = new Map<string, Promise<AudioBuffer | null>>();
export function decode(key: string): Promise<AudioBuffer | null> {
  let p = decoded.get(key);
  if (!p) {
    p = readFile(key)
      .then(async (f) => (f ? new OfflineAudioContext(1, 1, AUDIO_RATE).decodeAudioData(await f.arrayBuffer()) : null))
      .catch(() => null);
    decoded.set(key, p);
  }
  return p;
}
/** Every stored sound of a story, ready to mix. */
export async function storyVoices(s: Story): Promise<Voices> {
  const out: Voices = {};
  await Promise.all(s.scenes.flatMap((x) => x.lines).filter((l) => l.audio).map(async (l) => (out[l.id] = (await decode(l.audio!)) ?? undefined)));
  if (s.music.own) out.music = (await decode(s.music.own)) ?? undefined;
  return out;
}

export interface PhoneVoice {
  name: string;
  locale: string;
  quality: number;
}
export function phoneVoices(lang: Language): { ready: boolean; voices: PhoneVoice[] } {
  const b = voiceBridge();
  if (!b) return { ready: false, voices: [] };
  try {
    const r = JSON.parse(b.voices()) as { ready: boolean; voices: PhoneVoice[] };
    const code = LOCALES[lang].slice(0, 2);
    // Indian voices first, then the better ones.
    return { ready: r.ready, voices: r.voices.filter((v) => v.locale.slice(0, 2) === code).sort((x, y) => Number(y.locale === LOCALES[lang]) - Number(x.locale === LOCALES[lang]) || y.quality - x.quality) };
  } catch {
    return { ready: false, voices: [] };
  }
}

/** Speaks a line. Returns the stored file and its length. */
export async function speakLine(s: Story, line: Line, kind: VoiceKind, onWait?: (seconds: number) => void): Promise<{ key: string; seconds: number }> {
  const who = s.characters.find((c) => c.id === line.character) ?? null;
  const scene = s.scenes.find((x) => x.lines.some((l) => l.id === line.id))!;
  if (kind === "own") return store(s, line.id, await speakOwn(s, line), "wav");
  if (kind === "google") {
    const sound = await speakActed(line.text, actingStyle(s, scene, line), actedVoice(s, who), onWait);
    return store(s, line.id, sound, sound.type.includes("mp") ? "mp3" : "wav");
  }
  const voice = who?.voice ?? s.narrator, feel = phoneFeeling(s, scene, line);
  const b = voiceBridge();
  if (!b) throw new Error("Voices are made by the phone app. In a browser you can record your own.");
  const id = b.speak(JSON.stringify({ text: plainWords(line.text), voice: voice.name, locale: LOCALES[s.language], pitch: voice.pitch * feel.pitch, speed: voice.speed * feel.speed }));
  for (let i = 0; ; i++) {
    const st = b.status(id);
    if (st === "done") break;
    if (st.startsWith("error")) throw new Error(st.slice(6).trim() || "The phone's voice stopped");
    if (i > 600) throw new Error("The phone's voice took too long");
    await new Promise((r) => setTimeout(r, 60));
  }
  const raw = atob(b.take(id));
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return store(s, line.id, new Blob([bytes], { type: "audio/wav" }), "wav");
}

export async function store(s: Story, name: string, file: Blob, ext: string): Promise<{ key: string; seconds: number }> {
  const key = `${audioFolder(s.id)}/${name}-${Date.now().toString(36)}.${ext}`;
  await writeFile(key, file);
  const buf = await decode(key);
  if (!buf) throw new Error("This sound file can't be read. Try an MP3, M4A or WAV file.");
  return { key, seconds: buf.duration };
}

export interface Recording {
  stop(): Promise<Blob>;
  cancel(): void;
}
export async function record(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch(() => {
    throw new Error("The microphone isn't allowed. Allow it in the phone's settings for ReelStory AI.");
  });
  const rec = new MediaRecorder(stream);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const off = () => stream.getTracks().forEach((t) => t.stop());
  rec.start();
  return {
    stop: () =>
      new Promise((ok) => {
        rec.onstop = () => (off(), ok(new Blob(parts, { type: rec.mimeType })));
        rec.stop();
      }),
    cancel: () => {
      rec.onstop = off;
      rec.stop();
    },
  };
}
