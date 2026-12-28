/** Changes to a story, used by every screen. Each function edits the story it is given (an immer draft in the app). */
import { sceneLength, speechSeconds } from "./direct";
import type { Line, Scene, Story } from "./types";

export const round = (n: number) => Math.round(n * 100) / 100;

const findScene = (s: Story, id: string) => s.scenes.find((x) => x.id === id);

/** Scenes set to "auto" are as long as what happens in them. */
export function refit(scene: Scene): void {
  if (scene.auto) scene.duration = sceneLength(scene);
}

/**
 * A line got longer or shorter by `delta` seconds; before the change it ended at `oldEnd`.
 * Move what comes later in the scene, so it still happens at the right moment.
 */
export function shiftAfter(scene: Scene, line: Line, oldEnd: number, delta: number): void {
  // Things may overlap the end of the line a little (a quick answer); a gesture in the middle of it stays.
  const newEnd = oldEnd + delta;
  const move = (x: { t: number }) => {
    if (x.t >= oldEnd - 0.15) x.t = round(Math.max(0, newEnd - 0.15, x.t + delta));
  };
  scene.lines.forEach((l) => l.id !== line.id && move(l));
  [scene.shots, scene.effects, scene.sounds].forEach((list) => list.forEach(move));
  scene.actors.forEach((a) => [...a.actions, ...a.moods].forEach(move));
  if (scene.title) move(scene.title);
}

/** The real length of a line's voice is known. */
export function setLineLength(scene: Scene, lineId: string, seconds: number): void {
  const line = scene.lines.find((l) => l.id === lineId);
  if (!line) return;
  const oldEnd = line.t + line.dur;
  const delta = round(seconds - line.dur);
  line.dur = round(seconds);
  if (delta) shiftAfter(scene, line, oldEnd, delta);
  refit(scene);
}

/** New words: the old voice no longer fits, and the length is a guess again. */
export function setLineText(story: Story, sceneId: string, lineId: string, text: string): void {
  const scene = findScene(story, sceneId);
  const line = scene?.lines.find((l) => l.id === lineId);
  if (!scene || !line || line.text === text) return;
  line.text = text;
  delete line.audio;
  delete line.own;
  setLineLength(scene, lineId, speechSeconds(text, story.language));
}

export function removeLine(scene: Scene, lineId: string): void {
  scene.lines = scene.lines.filter((l) => l.id !== lineId);
  refit(scene);
}

export function moveScene(story: Story, from: number, to: number): void {
  if (from === to || !story.scenes[from] || to < 0 || to >= story.scenes.length) return;
  story.scenes.splice(to, 0, ...story.scenes.splice(from, 1));
}

/** A copy right after the original, with its own ids. Recorded voices are shared by both. */
export function copyScene(story: Story, sceneId: string, newId: (prefix: string) => string): string | null {
  const i = story.scenes.findIndex((s) => s.id === sceneId);
  if (i < 0) return null;
  const c = JSON.parse(JSON.stringify(story.scenes[i])) as Scene;
  c.id = newId("scn");
  for (const a of c.actors) for (const x of a.actions) x.id = newId("act");
  for (const x of c.shots) x.id = newId("sht");
  for (const x of c.lines) x.id = newId("lin");
  for (const x of c.sounds) x.id = newId("snd");
  for (const x of c.effects) x.id = newId("fx");
  story.scenes.splice(i + 1, 0, c);
  return c.id;
}

/** A story keeps at least one scene. */
export function removeScene(story: Story, sceneId: string): boolean {
  if (story.scenes.length < 2) return false;
  story.scenes = story.scenes.filter((s) => s.id !== sceneId);
  return true;
}

/** Stored sounds no line uses any more. */
export function unusedAudio(story: Story, stored: string[]): string[] {
  const used = new Set(story.scenes.flatMap((s) => s.lines.map((l) => l.audio)).filter(Boolean));
  if (story.music.own) used.add(story.music.own);
  return stored.filter((k) => !used.has(k));
}
