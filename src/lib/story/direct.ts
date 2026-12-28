/** The film director's part: lengths, camera shots nobody asked for, and how people look. Pure. */
import { plainWords } from "./acting";
import type { ActionKind, Body, Genre, Language, Look, Scene, Shot, ShotKind, MoveKind } from "./types";

/** How long a line takes to say, before its voice exists. */
export function speechSeconds(raw: string, lang: Language): number {
  const text = plainWords(raw);
  const letters = (text.match(/[\p{L}]/gu) ?? []).length;
  const pauses = (text.match(/[,;:.!?…।-]+/g) ?? []).length;
  return Math.max(0.8, Math.round((letters / (lang === "en" ? 13.5 : 10.5) + pauses * 0.18 + 0.25) * 100) / 100);
}

const LENGTH: Partial<Record<ActionKind, number>> = {
  walk: 3, run: 2.2, stop: 0.7, step_back: 2.2, turn: 0.9, look: 1.3, sit: 1.6, stand: 1.4, jump: 1.6, fall: 2.4, listen: 1.4, wave: 1.8, point: 1.5, hug: 2.6, handshake: 2.2,
  pickup: 1.4, open_door: 2.2, punch: 0.9, hit: 0.8, nod: 1.4, shake_head: 1.8, phone: 2.5, fold_arms: 2, dance: 4, talk: 2, idle: 1.4,
};
export function actionLength(kind: ActionKind, genre: Genre): number {
  const d = LENGTH[kind] ?? 1.5;
  return kind === "walk" && (genre === "horror" || genre === "emotional") ? d + 1 : d;
}

/** End of the last thing that happens, plus a breath. */
export function sceneLength(s: Scene, atLeast = 0): number {
  let end = Math.max(atLeast, 2);
  for (const l of s.lines) end = Math.max(end, l.t + l.dur + 0.4);
  for (const a of s.actors) for (const x of a.actions) end = Math.max(end, x.t + x.dur);
  for (const e of s.effects) end = Math.max(end, e.t + e.dur + 0.2);
  for (const x of s.sounds) end = Math.max(end, x.t + (x.sound === "final_hit" || x.sound === "suspense_sting" ? 2.2 : 0.8));
  if (s.title) end = Math.max(end, s.title.t + s.title.dur);
  return Math.round((end + 0.3) * 10) / 10;
}

/** Movements that only read when the whole person is seen. */
const BODY = new Set<ActionKind>(["dance", "fall", "jump", "punch"]);

/** Keep the start of the scene covered, and cut to whoever speaks when no camera was asked for. */
export function directScene(s: Scene, genre: Genre): void {
  const asked = s.shots.length > 0;
  const lead = s.actors.find((a) => !a.shadow)?.character;
  const shot = (t: number, kind: ShotKind, move: MoveKind, target?: string): Shot => ({ id: `${s.id}_s${s.shots.length}`, t: Math.round(t * 100) / 100, shot: kind, move, target });
  if (s.place === "news_studio") {
    if (!asked) s.shots = [shot(0, "medium", "push_in", lead)];
    return;
  }
  const calm: MoveKind = genre === "horror" || genre === "thriller" || genre === "action" ? "handheld" : "still";
  if (!asked) {
    const moving = s.actors.some((a) => a.actions.some((x) => (x.do === "walk" || x.do === "run") && x.t < 1));
    // Someone alone who backs away or is afraid: show the face.
    const alone = s.actors.length === 1 && s.actors[0];
    const scared = alone && (alone.actions.some((x) => ["step_back", "fall", "listen"].includes(x.do)) || alone.moods.some((x) => x.is !== "neutral" && x.t < 1.5));
    s.shots.push(scared ? shot(0, "medium", moving || alone.actions.some((x) => x.do === "step_back") ? "follow" : "push_in", lead) : shot(0, s.actors.length > 1 ? "wide" : moving ? "medium" : "wide", moving ? "follow" : "push_in", lead));
    let last = 0;
    // In a hug everyone is too close for a face: keep showing both.
    const hug = s.actors.some((a) => a.actions.some((x) => x.do === "hug"));
    for (const l of s.lines) {
      if (!l.character || l.t - last < 1.6 || hug) continue;
      s.shots.push(shot(Math.max(0, l.t - 0.15), s.actors.length > 1 && s.shots.length % 2 ? "over_shoulder" : "medium_close", calm, l.character));
      last = l.t;
    }
    // A dance or a fall needs the whole body in the picture; a laugh or tears need the face.
    const free = (t: number) => t > 0.8 && s.shots.every((x) => Math.abs(x.t - t) > 0.9);
    for (const a of s.actors) {
      if (a.shadow) continue;
      for (const x of a.actions) if (BODY.has(x.do) && x.t > 0.8) {
        s.shots = s.shots.filter((o) => o.t === 0 || Math.abs(o.t - x.t) > 0.9);
        s.shots.push(shot(x.t, "wide", "still", a.character));
        last = Math.max(last, x.t);
      }
    }
    if (!hug) for (const a of s.actors) for (const m of a.moods) if (!a.shadow && m.is !== "neutral" && free(m.t)) {
      s.shots.push(shot(m.t, "medium_close", calm, a.character));
      last = Math.max(last, m.t);
    }
    // Something to look at in a long narrated scene.
    const kinds: [ShotKind, MoveKind][] = [["medium_close", "push_in"], ["low", "orbit"], ["medium", "handheld"], ["close", "push_in"]];
    for (let t = last + 4.5, i = 0; !hug && t < s.duration - 2; t += 4.5, i++) s.shots.push(shot(t, kinds[i % kinds.length][0], kinds[i % kinds.length][1], lead));
  } else if (!s.shots.some((x) => x.t < 0.05)) {
    s.shots.push(shot(0, "medium", calm, lead));
  }
  s.shots.sort((a, b) => a.t - b.t);
}

export const MODELS: Record<Body, string[]> = {
  man: ["man_casual", "man_shirt", "man_sport", "man_suit"],
  woman: ["woman_casual", "woman_dress", "woman_sport", "woman_suit"],
  boy: ["boy"], girl: ["girl"], old_man: ["old_man"], old_woman: ["old_woman"],
};
/** The hairstyles inside each model file. */
export const HAIR: Record<string, string[]> = {
  man_casual: ["short02", "cortu_short_messy_hair", "short04"], man_shirt: ["short04", "short01"], man_suit: ["short04", "short02"], man_sport: ["short03", "short01"], old_man: ["short04", "short02"],
  boy: ["short02", "short04"], woman_casual: ["long01", "ponytail01", "bob01"], woman_dress: ["braid01", "long01"], woman_suit: ["bob02", "ponytail01"], woman_sport: ["ponytail01", "bob01"],
  old_woman: ["rehmanpolanski_hair_bun_brown", "bob01"], girl: ["ponytail01", "braid01"],
};
const TOPS = ["#3f6f8f", "#8a3b3b", "#4d6b45", "#c9a24b", "#6a4f86", "#d8d3c8"];

export function defaultLook(body: Body, index: number, genre: Genre): Look {
  const list = MODELS[body];
  const model = genre === "news" ? (body === "woman" ? "woman_suit" : body === "man" ? "man_suit" : list[0]) : list[index % Math.min(2, list.length)];
  return {
    model, hair: HAIR[model][0], skin: "#ffffff", hairColor: body.startsWith("old") ? "#b9b4ac" : "#1d1512", top: TOPS[index % TOPS.length], bottom: "#ffffff",
    height: 1, glasses: body.startsWith("old"),
  };
}
