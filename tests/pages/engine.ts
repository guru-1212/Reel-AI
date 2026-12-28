/** Test page: the 3D engine without the app around it. */
import { Overlay } from "@/lib/engine/overlay";
import { Stage } from "@/lib/engine/stage";
import { readStory } from "@/lib/story/reader";
import { FORMATS, storyDuration, type Story } from "@/lib/story/types";
import { exportStory, type ExportOptions } from "@/lib/local/render";
import { readFile } from "@/lib/local/opfs";
import { mixStory } from "@/lib/audio/mix";
import { MUSIC, SOUNDS } from "@/lib/story/types";
import { LAST_DOOR } from "@/lib/story/samples";

const w = window as unknown as Record<string, unknown>;
w.LAST_DOOR = LAST_DOOR;
w.readStory = readStory;
/** Draws a story at some times and returns the pictures as JPEG data URLs. */
w.shots = async (story: Story, times: number[], scale = 0.33) => {
  await Promise.all([document.fonts.load("800 40px Inter"), document.fonts.load("40px Anton")]);
  const [W, H] = FORMATS[story.format].map((n) => Math.round(n * scale));
  const gl = document.createElement("canvas");
  const stage = new Stage(gl, "balanced");
  stage.resize(W, H);
  await stage.load(story);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const over = new Overlay();
  const out: string[] = [];
  const total = storyDuration(story);
  for (const t of times) {
    const m = stage.draw(t < 0 ? total + t : t)!;
    x.drawImage(gl, 0, 0);
    over.draw(x, W, H, story, m);
    out.push(c.toDataURL("image/jpeg", 0.9));
  }
  const stats = stage.stats;
  stage.dispose();
  return { out, stats };
};
const b64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
/** Exports a story; the file comes back in pieces through `piece`. */
w.makeVideo = async (story: Story, options: ExportOptions) => {
  const r = await exportStory(story, {}, options, "test/video.mp4", (p, m) => ((w.progress as unknown) = `${Math.round(p * 100)}% ${m}`), new AbortController().signal);
  w.file = new Uint8Array(await (await readFile("test/video.mp4"))!.arrayBuffer());
  return r;
};
w.piece = (at: number, n: number) => b64((w.file as Uint8Array).subarray(at, at + n));
/** Loudness of every music and sound: silent, clipped or fine. */
w.soundCheck = async () => {
  const out: Record<string, { peak: number; rms: number; bad: number }> = {};
  const base = (w.readStory as typeof readStory)("SCENE 1: A quiet room.", { now: 1 });
  const measure = async (name: string, s: Story) => {
    const b = await mixStory(s, {});
    const d = b.getChannelData(0);
    let peak = 0, sum = 0, bad = 0;
    for (const v of d) {
      if (!Number.isFinite(v)) bad++;
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
    }
    out[name] = { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), bad };
  };
  for (const id of MUSIC) await measure(`music ${id}`, { ...base, music: { id, volume: 0.6 }, scenes: [{ ...base.scenes[0], duration: 12, sounds: [], actors: [] }] });
  for (const id of SOUNDS) await measure(`sound ${id}`, { ...base, music: { id: "none", volume: 0 }, scenes: [{ ...base.scenes[0], duration: 5, actors: [], sounds: [{ id: "x", t: 0.2, sound: id, volume: 1 }] }] });
  return out;
};
w.ready = true;
