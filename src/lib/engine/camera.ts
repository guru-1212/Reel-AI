/** Where the camera is at any moment: shot sizes, angles and movements. */
import * as THREE from "three";
import type { Format, Scene, Shot } from "@/lib/story/types";
import { ease, heading, spotAt, turnTo, type Track } from "./blocking";
import { wobble } from "./random";
import type { Place } from "./places";

export interface View {
  position: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  roll: number;
}
export interface Subject {
  track: Track;
  eyes: number;
  seated: number;
}

/** Metres of picture height at the person, and how far below the eyes the middle is. */
const SIZE: Record<Shot["shot"], [number, number]> = {
  wide: [2.75, 0.72], medium: [1.35, 0.27], medium_close: [0.86, 0.13], close: [0.52, 0.03], over_shoulder: [1.0, 0.12], behind: [1.95, 0.42], low: [1.5, 0.3], high: [1.9, 0.5],
};
const rad = Math.PI / 180;

export function shotAt(s: Scene, t: number): { shot: Shot; start: number; end: number; index: number } {
  const list = [...s.shots].sort((a, b) => a.t - b.t);
  let i = 0;
  while (i + 1 < list.length && list[i + 1].t <= t + 1e-6) i++;
  const shot = list[i] ?? { id: "x", t: 0, shot: "wide", move: "still" };
  return { shot, start: shot.t, end: list[i + 1]?.t ?? s.duration, index: i };
}

export function viewAt(s: Scene, t: number, place: Place, people: Subject[], format: Format, sceneSeed: number): View {
  const { shot, start, end, index } = shotAt(s, t);
  const len = Math.max(0.5, end - start);
  const u = Math.min(1, Math.max(0, (t - start) / len));
  const fov = format === "9:16" ? 44 : format === "1:1" ? 36 : 30;
  const moving = shot.move;
  const seen = people.filter((p) => !p.track.actor.shadow);
  const lead = seen.find((p) => p.track.actor.character === shot.target) ?? seen[0];
  const other = seen.find((p) => p !== lead);
  const jig = moving === "handheld" ? 1 : moving === "shake" ? 5 : moving === "follow" ? 0.7 : 0.18;
  const half = Math.tan((fov / 2) * rad);
  // Wider than tall pictures can sit closer and still show the room.
  const wide = format === "16:9" ? 0.86 : 1;

  const look = new THREE.Vector3();
  const position = new THREE.Vector3();
  const [size, low] = SIZE[shot.shot];
  let below = low;
  let h = size * wide;
  if (moving === "push_in") h *= 1.18 - 0.42 * ease(u);
  if (moving === "pull_out") h *= 0.82 + 0.5 * ease(u);

  if (!lead || (shot.target === "door" && place.doorAt)) {
    // A thing or an empty place.
    if (place.doorAt) {
      look.copy(place.doorAt).add(new THREE.Vector3(0, 0.1, 0));
      const dist = ((shot.shot === "wide" ? 3 : 2.5) * (moving === "push_in" ? 1.35 - 0.6 * ease(u) : 1.1)) / (2 * half);
      position.set(place.doorAt.x + 0.25, 1.5, place.doorAt.z + dist);
    } else {
      const m = place.marks.a;
      look.set(m.x, 1.3, m.z - 1);
      position.set(m.x + Math.sin(place.side * rad) * 5, 1.7, m.z + 5.5 - ease(u) * 0.8);
    }
  } else {
    const follow = moving === "follow" || shot.shot === "behind";
    const now = spotAt(lead.track, t);
    const travel = Math.hypot(now.x - spotAt(lead.track, start).x, now.z - spotAt(lead.track, start).z);
    // A still camera is placed for where the person will be, and turns to keep them in the picture.
    const base = follow ? spotAt(lead.track, Math.max(0, t - 0.12)) : spotAt(lead.track, start + len * 0.6);
    const eyes = lead.eyes - lead.seated * 0.42;
    const facing = follow || shot.shot === "over_shoulder" ? base.yaw : spotAt(lead.track, Math.min(s.duration, start + Math.min(1, len * 0.5))).yaw;
    const flip = index % 2 ? -1 : 1;
    let az: number;
    let up = 0;
    if (shot.shot === "behind") az = facing + 180 - 7;
    else if (shot.shot === "over_shoulder" && other) {
      // From behind the other person's shoulder.
      const o = spotAt(other.track, start + len * 0.5);
      az = heading(base, o) + 27 * flip;
    } else if (shot.shot === "wide") az = place.indoor ? place.side + facing * 0.12 : facing * 0.35 + place.side;
    else az = facing + (shot.shot === "close" ? 14 : 24) * flip;
    if (shot.shot === "wide" && other) {
      // Two people are filmed from the side, so neither hides the other.
      const line = heading(base, spotAt(other.track, start + len * 0.6));
      const side = [line + 90, line - 90].map((a) => turnTo(place.side, a)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      az = place.side + side * 0.85;
    }
    if (shot.shot === "low") up = -0.85;
    if (shot.shot === "high") up = 1.35;
    if (moving === "orbit") az += -22 + 44 * u;
    const mid = shot.shot === "wide" && other ? spotAt(other.track, start + len * 0.6) : null;
    if (mid) h = Math.max(h, (Math.hypot(mid.x - base.x, mid.z - base.z) + 1.5) / (format === "9:16" ? 0.56 : format === "1:1" ? 1 : 1.7));
    const cx = mid ? (base.x + mid.x) / 2 : base.x, cz = mid ? (base.z + mid.z) / 2 : base.z;
    let dist = h / (2 * half);
    if (shot.shot === "over_shoulder" && other) {
      const o = spotAt(other.track, start + len * 0.5);
      dist = Math.max(dist, Math.hypot(o.x - base.x, o.z - base.z) + 0.95);
      // No room behind the other person's shoulder: film the speaker's face from in front of them.
      const fits = [0, 0.3, -0.3].some((turn) => inside(place, new THREE.Vector3(cx + Math.sin(az * rad + turn) * dist, eyes - below * 0.4, cz + Math.cos(az * rad + turn) * dist)));
      if (!fits) {
        below = SIZE.medium_close[1];
        dist = (SIZE.medium_close[0] * wide) / (2 * half);
        az = base.yaw + 24 * flip;
      }
    }
    look.set(cx, eyes - below, cz);
    const aim = az * rad;
    // Stay inside the place: turn towards the open side until the camera fits.
    for (let k = 0; k < 9; k++) {
      const a = aim + (k ? Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 0.3 : 0);
      position.set(cx + Math.sin(a) * dist, Math.max(0.3, eyes - below * 0.4 + up), cz + Math.cos(a) * dist);
      if (inside(place, position)) break;
    }
    place.room.clampPoint(position, position);
    if (shot.shot === "low") position.y = Math.max(0.35, eyes - 1.15);
    if (!follow && travel > 0.4 && moving !== "pan") look.set(now.x, look.y, now.z);
    if (moving === "pan") {
      const a = Math.atan2(look.x - position.x, look.z - position.z) + (0.16 - 0.32 * ease(u)) * flip;
      const d = Math.hypot(look.x - position.x, look.z - position.z);
      look.set(position.x + Math.sin(a) * d, look.y, position.z + Math.cos(a) * d);
    }
    if (moving === "tilt") look.y += -0.55 + 0.65 * ease(u);
  }
  const seed = sceneSeed * 3.1 + index;
  position.x += wobble(t * 0.9, seed) * 0.012 * jig;
  position.y += wobble(t * 1.1, seed + 5) * 0.012 * jig;
  look.x += wobble(t * 0.8, seed + 9) * 0.014 * jig;
  look.y += wobble(t, seed + 14) * 0.012 * jig;
  return { position, look, fov, roll: wobble(t * 0.7, seed + 20) * 0.0035 * jig };
}

const inside = (p: Place, v: THREE.Vector3) => p.room.containsPoint(v);
