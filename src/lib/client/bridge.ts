/** What the Android app adds to the page (android/app/src/main/java/com/reelstory). Null in a normal browser. */
interface AppBridge {
  saveStart(name: string, mime: string): string;
  saveChunk(id: string, base64: string): void;
  saveFinish(id: string): string;
  saveAbort(id: string): void;
  saveError(): string;
  keepScreenOn(on: boolean): void;
}
interface VoiceBridge {
  /** JSON: { ready, voices: [{ name, locale, quality }] }: only voices that work without internet. */
  voices(): string;
  /** JSON { text, voice, locale, pitch, speed } → id */
  speak(json: string): string;
  /** "busy", "done" or "error: why" */
  status(id: string): string;
  /** The WAV file as base64; the app's copy is deleted. */
  take(id: string): string;
  openSettings(): void;
}
interface ShareBridge {
  start(name: string): string;
  chunk(id: string, base64: string): void;
  /** Hand the video to an app ("" shows Android's list). Returns "" or why it didn't work. */
  finish(id: string, app: string): string;
  /** JSON list of the packages asked for that are installed. */
  installed(packages: string): string;
}
const get = <T,>(name: string): T | null => (typeof window === "undefined" ? null : ((window as unknown as Record<string, T | undefined>)[name] ?? null));
export const appBridge = () => get<AppBridge>("ReelStoryAndroid");
export const voiceBridge = () => get<VoiceBridge>("ReelStoryVoice");
export const shareBridge = () => get<ShareBridge>("ReelStoryShare");

// Bigger pieces mean fewer trips to the app; each trip has a fixed cost.
const PIECE = 2 * 1024 * 1024;
function base64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
async function pieces(file: Blob, send: (b64: string) => void, onProgress?: (f: number) => void) {
  for (let o = 0; o < file.size; o += PIECE) {
    send(base64(new Uint8Array(await file.slice(o, o + PIECE).arrayBuffer())));
    onProgress?.(Math.min(1, (o + PIECE) / file.size));
  }
}

/** Saves a file to the phone (videos: the gallery), or downloads it in a browser. Returns where it went. */
export async function saveToDevice(file: Blob, name: string, mime: string, onProgress?: (f: number) => void): Promise<string> {
  const app = appBridge();
  if (!app) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "Download started";
  }
  const id = app.saveStart(name, mime);
  if (!id) throw new Error(app.saveError() || "The phone refused to save the file");
  try {
    await pieces(file, (b) => app.saveChunk(id, b), onProgress);
    const place = app.saveFinish(id);
    if (!place) throw new Error(app.saveError() || "The phone could not finish saving the file");
    return place;
  } catch (e) {
    app.saveAbort(id);
    throw app.saveError() ? new Error(app.saveError()) : e;
  }
}

/** Opens another app with the video ready to post. `app`: its package name, "" for Android's list. */
export async function shareVideo(file: Blob, name: string, app: string, onProgress?: (f: number) => void): Promise<void> {
  const share = shareBridge();
  if (!share) {
    const f = new File([file], name, { type: "video/mp4" });
    if (navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] });
    throw new Error("Sharing works in the phone app. Here, save the video and upload it yourself.");
  }
  const id = share.start(name);
  if (!id) throw new Error("The phone has no room to share the video.");
  await pieces(file, (b) => share.chunk(id, b), onProgress);
  const wrong = share.finish(id, app);
  if (wrong) throw new Error(wrong);
}
