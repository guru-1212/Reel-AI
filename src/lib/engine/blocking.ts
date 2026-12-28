/**
 * Who stands where, doing what, at any moment of a scene. Worked out once per story from the
 * scene list, then asked for any time in any order: preview and export give the same picture.
 */
import type { Action, ActionKind, Actor, Expression, Scene, Story } from "@/lib/story/types";
import type { Calm, Extra, Layer } from "./moves";
import type { Mark, Place } from "./places";

export interface Spot {
  x: number;
  z: number;
  /** Degrees, 0 faces +z. */
  yaw: number;
}
interface Segment {
  t0: number;
  t1: number;
  from: Spot;
  to: Spot;
  kind: ActionKind;
  action: Action;
  speed: number;
}
export interface Track {
  actor: Actor;
  start: Spot;
  segs: Segment[];
  index: number;
  seated: number | null;
  seat: (Mark & { y: number }) | null;
}
/** The parts of a place that blocking needs. */
export type Floor = Pick<Place, "marks" | "path" | "seats">;

/** Metres a second at which each movement's feet don't slide, for a 1.75 m person. */
export const PACE: Partial<Record<ActionKind, number>> = { walk: 1.32, run: 3.1, step_back: 0.62 };
const deg = 180 / Math.PI;
export const heading = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z) * deg;
export const turnTo = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
export const ease = (x: number) => {
  const v = Math.min(1, Math.max(0, x));
  return v * v * (3 - 2 * v);
};
const lerp = (a: number, b: number, w: number) => a + (b - a) * w;

export interface Carry {
  place: string;
  spots: Map<string, Spot>;
  door: number;
  dark: boolean;
}
export interface Plan {
  tracks: Track[];
  /** How the scene starts, from the one before it in the same place. */
  door0: number;
  dark0: boolean;
}

/** Walk through the whole story once, so a scene starts where the one before it ended. */
export function planStory(story: Story, floors: Record<string, Floor>): Plan[] {
  let carry: Carry | null = null;
  return story.scenes.map((s) => {
    const f = floors[s.place];
    const here: Carry | null = carry?.place === s.place ? carry : null;
    const plan: Plan = { tracks: planScene(s, f, here), door0: here?.door ?? 0, dark0: here?.dark ?? false };
    const spots = new Map(here?.spots ?? []);
    for (const t of plan.tracks) if (!t.actor.shadow) spots.set(t.actor.character, spotAt(t, s.duration));
    let door = plan.door0;
    let dark = plan.dark0;
    for (const e of [...s.effects].sort((a, b) => a.t - b.t)) {
      if (e.fx === "door_open") door = 1;
      if (e.fx === "door_close") door = 0;
      if (e.fx === "lights_out") dark = true;
    }
    carry = { place: s.place, spots, door, dark };
    return plan;
  });
}

/** How near people stand to each other. */
const SPACE = 1;

function planScene(s: Scene, f: Floor, carry: Carry | null): Track[] {
  const starts = new Map<string, Spot>();
  const m = (k: string): Mark => f.marks[k] ?? f.marks.a;
  let free = 0;
  let seat = 0;
  const tracks = s.actors.map((actor, index): Track => {
    const acts = [...actor.actions].sort((a, b) => a.t - b.t);
    const first = acts[0];
    let start: Spot = { ...m(actor.shadow ? actor.mark : actor.mark in f.marks && actor.mark.length > 1 ? actor.mark : ["a", "b", "c"][free++ % 3]) };
    let seatAt: Track["seat"] = null;
    let seated: number | null = null;
    const sit = acts.find((a) => a.do === "sit");
    if (sit && f.seats.length) {
      seatAt = f.seats[seat++ % f.seats.length];
      seated = sit.t < 0.6 ? -1 : sit.t;
      if (seated < 0) start = { x: seatAt.x, z: seatAt.z, yaw: seatAt.yaw };
    }
    const kept = !actor.shadow ? carry?.spots.get(actor.character) : undefined;
    if (kept && seated !== -1) start = { ...kept };
    else if (seated !== -1 && first && (first.do === "walk" || first.do === "run") && first.t < 1 && !actor.shadow) {
      // Comes in along the place's path and arrives at the mark.
      const to = first.target && f.marks[first.target] ? f.marks[first.target] : index === 0 ? f.path.to : m(actor.mark);
      const from = f.path.from;
      const len = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      const go = Math.min(len, (PACE[first.do] ?? 1.3) * (first.speed ?? 1) * first.dur);
      const yaw = heading(from, to);
      start = { x: to.x - ((to.x - from.x) / len) * go, z: to.z - ((to.z - from.z) / len) * go, yaw };
    }
    starts.set(actor.shadow ? `${actor.character}*` : actor.character, start);
    return { actor, start, segs: [], index, seated, seat: seatAt };
  });

  // Two people who hugged in the scene before stand apart again, unless they hug here too.
  const close = s.actors.some((a) => a.actions.some((x) => x.do === "hug"));
  const standing = tracks.filter((t) => !t.actor.shadow && t.seated !== -1);
  if (!close)
    standing.forEach((a, i) => standing.slice(i + 1).forEach((b) => {
      const d = Math.hypot(b.start.x - a.start.x, b.start.z - a.start.z);
      if (d >= SPACE) return;
      const yaw = d > 0.05 ? heading(a.start, b.start) : 90;
      const half = (SPACE - d) / 2;
      a.start = { ...a.start, x: a.start.x - Math.sin(yaw / deg) * half, z: a.start.z - Math.cos(yaw / deg) * half };
      b.start = { ...b.start, x: b.start.x + Math.sin(yaw / deg) * half, z: b.start.z + Math.cos(yaw / deg) * half };
    }));

  for (const tr of tracks) {
    let cur = tr.start;
    for (const a of [...tr.actor.actions].sort((x, y) => x.t - y.t)) {
      const speed = a.speed ?? 1;
      const other = a.target ? tracks.find((o) => o !== tr && o.actor.character === a.target) : undefined;
      const aim: Spot | null = other ? (other.segs.length ? spotAt(other, a.t) : other.start) : a.target && f.marks[a.target] ? f.marks[a.target] : null;
      let to: Spot = cur;
      if (a.do === "walk" || a.do === "run") {
        const reach = (PACE[a.do] ?? 1.3) * speed * a.dur;
        let goal: { x: number; z: number } | null = aim;
        if (!goal) {
          const p = f.path;
          const d = Math.hypot(p.to.x - cur.x, p.to.z - cur.z);
          // Already there: keep going the way the path goes, a little.
          goal = d > 0.6 ? p.to : { x: cur.x + Math.sin(cur.yaw / deg) * Math.min(reach, 1.6), z: cur.z + Math.cos(cur.yaw / deg) * Math.min(reach, 1.6) };
        }
        const d = Math.hypot(goal.x - cur.x, goal.z - cur.z);
        const go = Math.max(0, Math.min(reach, d - (other ? 1 : 0)));
        const yaw = d > 0.05 ? heading(cur, goal) : cur.yaw;
        to = { x: cur.x + Math.sin(yaw / deg) * go, z: cur.z + Math.cos(yaw / deg) * go, yaw };
        // Nobody walks into someone who is standing there: stop an arm's length before them.
        for (const o of tracks) {
          if (o === tr || o.actor.shadow || tr.actor.shadow) continue;
          const at = o.segs.length ? spotAt(o, a.t + a.dur) : o.start;
          for (let k = 0; k < 40 && go > 0 && Math.hypot(to.x - at.x, to.z - at.z) < SPACE; k++) to = { x: to.x - Math.sin(yaw / deg) * 0.05, z: to.z - Math.cos(yaw / deg) * 0.05, yaw };
        }
      } else if (a.do === "step_back") {
        const go = (PACE.step_back ?? 0.6) * speed * a.dur * 0.85;
        to = { ...cur, x: cur.x - Math.sin(cur.yaw / deg) * go, z: cur.z - Math.cos(cur.yaw / deg) * go };
      } else if (aim && ["look", "turn", "point", "talk", "wave", "hug", "handshake", "punch", "hit", "open_door"].includes(a.do)) {
        const yaw = heading(cur, a.target === "door" ? { x: aim.x, z: aim.z - 1 } : aim);
        to = { ...cur, yaw };
        if (other && (a.do === "hug" || a.do === "handshake" || a.do === "punch")) {
          // Meet in the middle.
          const gap = a.do === "hug" ? 0.36 : a.do === "handshake" ? 0.86 : 0.8;
          const d = Math.hypot(aim.x - cur.x, aim.z - cur.z);
          const go = Math.max(0, a.do === "punch" ? d - gap : (d - gap) / 2);
          to = { x: cur.x + Math.sin(yaw / deg) * go, z: cur.z + Math.cos(yaw / deg) * go, yaw };
        }
      } else if (a.do === "turn") to = { ...cur, yaw: cur.yaw + 150 };
      else if (a.do === "sit" && tr.seat) to = { x: tr.seat.x, z: tr.seat.z, yaw: tr.seat.yaw };
      tr.segs.push({ t0: a.t, t1: a.t + a.dur, from: cur, to, kind: a.do, action: a, speed });
      cur = to;
    }
  }
  // Whoever has just walked in turns to the other person, so nobody talks with their back to them.
  for (const tr of tracks) {
    const end = tr.segs.at(-1);
    if (!end || tr.actor.shadow || (end.kind !== "walk" && end.kind !== "run") || end.t1 > s.duration - 0.6) continue;
    const o = tracks.find((x) => x !== tr && !x.actor.shadow);
    if (!o) continue;
    const yaw = heading(end.to, spotAt(o, s.duration));
    if (Math.abs(turnTo(end.to.yaw, yaw)) < 12) continue;
    const action = { ...end.action, id: `${end.action.id}_t`, do: "turn" as const, t: end.t1, dur: 0.6 };
    tr.segs.push({ t0: end.t1, t1: end.t1 + 0.6, from: end.to, to: { ...end.to, yaw: end.to.yaw + turnTo(end.to.yaw, yaw) }, kind: "turn", action, speed: 1 });
  }
  // People who only stand there face whoever is with them.
  const real = tracks.filter((t) => !t.actor.shadow);
  if (real.length > 1)
    for (const t of real)
      if (!t.segs.length && t.seated === null && !carry?.spots.has(t.actor.character)) {
        const o = real.find((x) => x !== t)!;
        t.start = { ...t.start, yaw: t.start.yaw + turnTo(t.start.yaw, heading(t.start, spotAt(o, s.duration * 0.6))) * 0.7 };
      }
  return tracks;
}

/** Movements of the arms and head only: the legs just stand. */
const STANDING = new Set(["talk", "nod", "shake_head", "phone", "fold_arms"]);
const MOVING = new Set<ActionKind>(["walk", "run", "step_back"]);

export function spotAt(tr: Track, t: number): Spot {
  let at = tr.start;
  for (const s of tr.segs) {
    if (t < s.t0) break;
    const moving = MOVING.has(s.kind);
    const w = moving ? (t - s.t0) / Math.max(0.01, s.t1 - s.t0) : ease((t - s.t0) / Math.min(0.7, Math.max(0.3, s.t1 - s.t0)));
    const p = Math.min(1, Math.max(0, w));
    const turn = moving ? ease((t - s.t0) / 0.45) : p;
    at = { x: lerp(s.from.x, s.to.x, p), z: lerp(s.from.z, s.to.z, p), yaw: s.from.yaw + turnTo(s.from.yaw, s.to.yaw) * turn };
  }
  return at;
}

export interface Pose {
  spot: Spot;
  layers: Layer[];
  extras: Extra[];
  calm: Calm;
  visible: boolean;
}

/** Which movement plays for an action, and how. */
const CLIP: Partial<Record<ActionKind, string>> = {
  walk: "walk", run: "run", step_back: "walk", sit: "sit", stand: "stand_up", fall: "fall", talk: "talk", pickup: "pickup", open_door: "open_door", punch: "punch", hit: "hit_head",
  nod: "nod", shake_head: "shake_head", phone: "phone", fold_arms: "fold_arms", dance: "dance",
};

export interface Speaking {
  /** The character talking now, and how far the head should turn to the other person. */
  talking: boolean;
  /** 0–1 at the start and end of the line. */
  weight: number;
}

export function poseAt(tr: Track, t: number, tracks: Track[], speaking: Speaking, clipLength: (n: string) => number): Pose {
  const { actor, index } = tr;
  const spot = spotAt(tr, t);
  const idle = t * (0.94 + index * 0.05) + index * 1.13;
  const seated = tr.seated !== null && t >= tr.seated;
  const layers: Layer[] = [];
  const extras: Extra[] = [];
  const stood = tr.segs.find((s) => s.kind === "stand" && t >= s.t0);
  const down = tr.segs.find((s) => s.kind === "fall" && t >= s.t0 + 0.3);
  if (seated && !stood) {
    if (tr.seated! < 0) layers.push({ clip: "sit", t: idle, weight: 1 });
    else {
      const d = clipLength("sit_down");
      layers.push({ clip: "idle", t: idle, weight: 1 }, { clip: "sit_down", t: t - tr.seated!, weight: ease((t - tr.seated!) / 0.25) }, { clip: "sit", t: idle, weight: ease((t - tr.seated! - d + 0.3) / 0.3) });
    }
  } else layers.push({ clip: "idle", t: idle, weight: 1 });

  for (const s of tr.segs) {
    if (t < s.t0 || s.kind === "sit") continue;
    const u = t - s.t0;
    const left = s.t1 - t;
    const stays = s.kind === "fall";
    if (left < -0.35 && !stays) continue;
    const w = ease(u / 0.28) * (stays ? 1 : ease((left + 0.35) / 0.35));
    const k = s.kind;
    const clip = CLIP[k];
    if (k === "walk" || k === "run") {
      const far = Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z);
      const pace = far / Math.max(0.1, s.t1 - s.t0) / (PACE[k] ?? 1.3);
      if (far > 0.1) layers.push({ clip: clip!, t: u * pace, weight: Math.min(w, ease((left + 0.12) / 0.3)) });
    } else if (k === "step_back") layers.push({ clip: "walk", t: 20 - u * 0.55 * s.speed, weight: Math.min(w, ease((left + 0.12) / 0.3)) });
    else if (k === "jump") {
      const a = clipLength("jump_start") * 0.55;
      layers.push({ clip: "jump_start", t: u + 0.25, weight: w * (u < a ? 1 : 0) }, { clip: "jump_land", t: u - a, weight: w * (u >= a ? 1 : 0) });
    } else if (k === "wave") {
      const sway = Math.sin(u * 9) * 0.32;
      extras.push({ bone: "upperarm_r", aim: [-0.75, 0.45, 0.35], weight: w }, { bone: "lowerarm_r", aim: [-0.25 + sway, 1, 0.12], weight: w }, { bone: "hand_r", aim: [-0.1 + sway * 1.3, 1, 0.1], weight: w });
    } else if (k === "point") extras.push({ bone: "upperarm_r", aim: [-0.12, -0.02, 1], weight: w }, { bone: "lowerarm_r", aim: [-0.02, 0.02, 1], weight: w }, { bone: "hand_r", aim: [0, 0, 1], weight: w });
    else if (k === "hug") {
      extras.push(
        { bone: "upperarm_r", aim: [-0.42, -0.12, 0.9], weight: w }, { bone: "lowerarm_r", aim: [0.75, 0.1, 0.65], weight: w }, { bone: "hand_r", aim: [1, 0, 0.1], weight: w },
        { bone: "upperarm_l", aim: [0.42, -0.35, 0.85], weight: w }, { bone: "lowerarm_l", aim: [-0.75, -0.05, 0.65], weight: w }, { bone: "hand_l", aim: [-1, 0, 0.1], weight: w }, { bone: "spine_02", x: 7, weight: w }, { bone: "neck_01", y: index % 2 ? 24 : -24, x: 8, weight: w },
      );
    } else if (k === "handshake") {
      const pump = Math.sin(Math.max(0, u - 0.6) * 10) * 0.07 * ease((left + 0.1) / 0.5);
      extras.push({ bone: "upperarm_r", aim: [-0.12, -0.75 + pump, 0.65], weight: w }, { bone: "lowerarm_r", aim: [0.22, 0.12 + pump * 2, 1], weight: w }, { bone: "hand_r", aim: [0.05, 0.05, 1], weight: w });
    } else if (k === "listen") extras.push({ bone: "head", z: 9, y: 14, x: -3, weight: w });
    else if (k === "stop") extras.push({ bone: "spine_02", x: -3, weight: w });
    else if (clip) {
      const d = clipLength(clip);
      // One-time movements are stretched to the length of the action.
      const loop = ["talk", "phone", "fold_arms", "dance", "shake_head"].includes(k);
      const whole = k === "fall" || k === "punch" || k === "hit" ? 1 : d / Math.max(0.4, s.t1 - s.t0);
      layers.push({ clip, t: loop ? u : u * whole, weight: w, upper: ["nod", "shake_head", "phone", "fold_arms", "talk", "hit"].includes(k) && seated });
    }
  }
  if (speaking.talking && !down) layers.push({ clip: seated && !stood ? "sit_talk" : "talk", t: t * 1.02 + index, weight: 0.72 * speaking.weight, upper: true });

  // The head follows the person they're with, or what they look at.
  if (!down && !actor.shadow) {
    const cur = [...tr.segs].reverse().find((s) => t >= s.t0 && t < s.t1 + 1.6 && s.action.target);
    const targetId = cur?.action.target;
    const o = tracks.find((x) => x !== tr && !x.actor.shadow && (targetId ? x.actor.character === targetId : true));
    if (o && !tr.segs.some((s) => t >= s.t0 && t < s.t1 && (s.kind === "hug" || s.kind === "dance"))) {
      const y = turnTo(spot.yaw, heading(spot, spotAt(o, t)));
      if (Math.abs(y) < 100) extras.push({ bone: "neck_01", y: Math.max(-38, Math.min(38, y)) * 0.4 }, { bone: "head", y: Math.max(-38, Math.min(38, y)) * 0.6 });
    }
  }
  if (actor.shadow) extras.push({ bone: "neck_01", x: 12 });
  const calm = { body: 1, arms: 1 };
  for (const l of layers) {
    if (l.clip === "idle") continue;
    const w = Math.min(1, l.weight);
    if (!l.upper && !STANDING.has(l.clip)) calm.body *= 1 - w;
    calm.arms *= 1 - w * (l.clip === "walk" || l.clip === "talk" ? 0.72 : l.clip === "nod" || l.clip === "shake_head" ? 0 : 1);
  }
  return { spot, layers, extras, calm: actor.shadow ? { body: calm.body * 0.6, arms: 0 } : calm, visible: t >= (actor.from ?? 0) };
}

/** The feeling on someone's face: which one, how strong, and the one before it fading away. */
export function moodAt(actor: Actor, t: number): Partial<Record<Expression, number>> {
  const out: Partial<Record<Expression, number>> = {};
  const list = [...actor.moods].sort((a, b) => a.t - b.t);
  let now: Expression = "neutral";
  let since = -10;
  let before: Expression = "neutral";
  for (const m of list)
    if (m.t <= t) {
      before = now;
      now = m.is;
      since = m.t;
    }
  const w = since <= 0.01 ? 1 : ease((t - since) / 0.45);
  if (before !== "neutral") out[before] = 1 - w;
  if (now !== "neutral") out[now] = Math.max(out[now] ?? 0, w);
  return out;
}
