/**
 * Body movements (public/models/moves, made by tools/animations.py) and how to put them on a
 * person. A movement is stored as how far each bone turned from the library skeleton's rest pose,
 * in world space, so one file fits every body. Everything is worked out from the time alone.
 */
import * as THREE from "three";

interface Clip {
  rest: string;
  at: number;
  frames: number;
  dur: number;
  loop: boolean;
}
interface Head {
  fps: number;
  bones: string[];
  rests: Record<string, { dirs: Record<string, number[]>; hip: number }>;
  clips: Record<string, Clip>;
}

export class Moves {
  constructor(
    readonly head: Head,
    private readonly data: Int16Array,
  ) {}

  static async load(base = "/models/moves"): Promise<Moves> {
    const [h, b] = await Promise.all([fetch(`${base}/moves.json`).then((r) => r.json()), fetch(`${base}/moves.bin`).then((r) => r.arrayBuffer())]);
    return new Moves(h as Head, new Int16Array(b));
  }

  has(name: string) {
    return name in this.head.clips;
  }
  length(name: string) {
    return this.head.clips[name]?.dur ?? 1;
  }

  /** Bone turns at `t` seconds: 4 numbers a bone into `out`, the hips' place into `hip`. */
  sample(name: string, t: number, out: Float32Array, hip: THREE.Vector3): Clip {
    const c = this.head.clips[name];
    const n = this.head.bones.length;
    const stride = 3 + n * 4;
    const time = c.loop ? ((t % c.dur) + c.dur) % c.dur : Math.min(c.dur, Math.max(0, t));
    const f = (time / c.dur) * (c.frames - 1);
    const i = Math.min(c.frames - 1, Math.floor(f));
    const k = Math.min(c.frames - 1, i + 1);
    const w = f - i;
    const a = c.at / 2 + i * stride, b = c.at / 2 + k * stride;
    const d = this.data;
    const get = (o: number) => (d[a + o] + (d[b + o] - d[a + o]) * w) / 32767;
    hip.set(get(0) * 2, get(1) * 2, get(2) * 2);
    for (let j = 0; j < n; j++) {
      const o = 3 + j * 4;
      const x = get(o), y = get(o + 1), z = get(o + 2), q = get(o + 3);
      const len = Math.hypot(x, y, z, q) || 1;
      out[j * 4] = x / len;
      out[j * 4 + 1] = y / len;
      out[j * 4 + 2] = z / len;
      out[j * 4 + 3] = q / len;
    }
    return c;
  }
}

export interface Layer {
  clip: string;
  /** Seconds into the movement. */
  t: number;
  /** 0–1; layers are mixed in order, each over the ones before. */
  weight: number;
  /** Only the arms, head and chest (someone who waves while walking). */
  upper?: boolean;
}

/** Extra turns on top of a movement, in degrees: where the head looks, a raised arm. */
export interface Extra {
  bone: string;
  /** World-space turn relative to the person: x pitch, y yaw, z roll. */
  x?: number;
  y?: number;
  z?: number;
  /** Aim the bone along this direction instead (person space; +z is forward). */
  aim?: [number, number, number];
  weight?: number;
}

/** How far (0–1) to bring someone from the library's stance to a natural one. */
export interface Calm {
  body: number;
  arms: number;
}
const ZERO = new THREE.Vector3();

const UPPER = /spine_0[23]|neck|head|clavicle|arm|hand|thumb|index|middle|ring|pinky/;
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

/** One person's skeleton, able to take any movement. */
export class Rig {
  private readonly bones: (THREE.Bone | null)[];
  private readonly rest: THREE.Quaternion[];
  /** Turn that brings this person's rest pose to the library's, per library. */
  private readonly match: Record<string, THREE.Quaternion[]> = {};
  private readonly order: number[];
  private readonly parentOf: number[];
  private readonly hipRest = new THREE.Vector3();
  private readonly hipHeight: number;
  private readonly hipParentInv = new THREE.Matrix4();
  private readonly rootTurn = new THREE.Quaternion();
  private readonly acc: Float32Array;
  private readonly tmp: Float32Array;
  private readonly world: THREE.Quaternion[];
  private readonly upper: boolean[];
  readonly names: string[];

  constructor(
    root: THREE.Object3D,
    private readonly moves: Moves,
  ) {
    root.updateMatrixWorld(true);
    const by = new Map<string, THREE.Bone>();
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) by.set(o.name.toLowerCase(), o as THREE.Bone);
    });
    this.names = moves.head.bones;
    this.bones = this.names.map((n) => by.get(n) ?? null);
    const inv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const origin = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const pos = new Map<string, THREE.Vector3>();
    this.rest = this.bones.map((b, i) => {
      if (!b) return new THREE.Quaternion();
      pos.set(this.names[i], b.getWorldPosition(new THREE.Vector3()).applyMatrix4(origin));
      return b.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
    });
    this.parentOf = this.bones.map((b) => {
      let p = b?.parent ?? null;
      while (p) {
        const i = this.bones.indexOf(p as THREE.Bone);
        if (i >= 0) return i;
        p = p.parent;
      }
      return -1;
    });
    const depth = (i: number): number => (this.parentOf[i] < 0 ? 0 : 1 + depth(this.parentOf[i]));
    this.order = this.bones.map((_, i) => i).filter((i) => this.bones[i]).sort((a, b) => depth(a) - depth(b));
    const child = (n: string) => CHILD(n);
    for (const lib in moves.head.rests) {
      const dirs = moves.head.rests[lib].dirs;
      this.match[lib] = this.names.map((n) => {
        const c = child(n), a = pos.get(n), b = c ? pos.get(c) : undefined;
        if (!a || !b || !dirs[n]) return new THREE.Quaternion();
        return new THREE.Quaternion().setFromUnitVectors(v1.subVectors(b, a).normalize(), v2.fromArray(dirs[n]).normalize());
      });
      // End bones follow the bone before them.
      this.names.forEach((n, i) => {
        if (!dirs[n]) {
          const p = this.parentOf[i];
          if (p >= 0) this.match[lib][i] = this.match[lib][p].clone();
        }
      });
      // Feet stand flat already; keep the person's own shoes on the floor.
      // Collarbones start at another place in the library's skeleton: matching them would twist the shoulders.
      for (const s of ["l", "r"]) for (const f of [`foot_${s}`, `ball_${s}`, `clavicle_${s}`]) this.match[lib][this.names.indexOf(f)] = new THREE.Quaternion();
    }
    const hip = this.bones[0]!;
    this.hipRest.copy(pos.get("pelvis")!);
    this.hipHeight = this.hipRest.y;
    this.hipParentInv.copy(hip.parent!.matrixWorld).invert().multiply(root.matrixWorld);
    this.rootTurn.copy(hip.parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv)).invert();
    this.acc = new Float32Array(this.names.length * 4);
    this.tmp = new Float32Array(this.names.length * 4);
    this.world = this.names.map(() => new THREE.Quaternion());
    this.upper = this.names.map((n) => UPPER.test(n));
  }

  /** Put the skeleton in the pose of these movements. `ground`: keep the hips over the root (walks are moved by the stage). */
  pose(layers: Layer[], extras: Extra[] = [], calm: Calm = { body: 0, arms: 0 }) {
    const hip = v1.set(0, 0, 0).clone();
    const h = new THREE.Vector3();
    let first = true;
    const n = this.names.length;
    const A = this.acc, T = this.tmp;
    for (const l of layers) {
      if (l.weight <= 0.001 && !first) continue;
      const c = this.moves.sample(l.clip, l.t, T, h);
      const m = this.match[c.rest];
      const w = first ? 1 : Math.min(1, l.weight);
      for (let i = 0; i < n; i++) {
        q1.fromArray(T, i * 4).multiply(m[i]).multiply(this.rest[i]);
        if (first) q1.toArray(A, i * 4);
        else if (!l.upper || this.upper[i]) q2.fromArray(A, i * 4).slerp(q1, w).toArray(A, i * 4);
      }
      if (first) hip.copy(h);
      else if (!l.upper) hip.lerp(h, w);
      first = false;
    }
    this.relax(calm, hip);
    for (const e of extras) {
      const i = this.names.indexOf(e.bone);
      if (i < 0) continue;
      q1.fromArray(A, i * 4);
      if (e.aim) {
        const c = this.names.indexOf(CHILD(e.bone) ?? "");
        if (c < 0) continue;
        // Where the bone points now, from its rest direction.
        const now = this.dir(i, c).applyQuaternion(q3.copy(q1).multiply(q2.copy(this.rest[i]).invert()));
        q2.setFromUnitVectors(now, v2.fromArray(e.aim).normalize());
        q3.identity().slerp(q2, e.weight ?? 1);
      } else {
        const k = (Math.PI / 180) * (e.weight ?? 1);
        q3.setFromEuler(new THREE.Euler((e.x ?? 0) * k, (e.y ?? 0) * k, (e.z ?? 0) * k, "YXZ"));
      }
      // The turn carries everything attached to the bone.
      for (let j = 0; j < n; j++) if (j === i || this.isUnder(j, i)) q1.fromArray(A, j * 4).premultiply(q3).toArray(A, j * 4);
    }
    for (const i of this.order) {
      const b = this.bones[i]!;
      const W = this.world[i].fromArray(A, i * 4);
      const p = this.parentOf[i];
      if (p >= 0 && b.parent === this.bones[p]) b.quaternion.copy(this.world[p]).invert().multiply(W);
      else b.quaternion.copy(this.rootTurn).multiply(W);
    }
    const bone = this.bones[0]!;
    bone.position.copy(this.hipRest).addScaledVector(hip, this.hipHeight).applyMatrix4(this.hipParentInv);
  }

  /** The library's people stand ready to fight. Bring the legs, back, arms and fingers to how people really stand. */
  private relax({ body, arms }: Calm, hip: THREE.Vector3) {
    const A = this.acc;
    if (body > 0.001) {
      hip.lerp(ZERO, body);
      this.names.forEach((n, i) => {
        const k = /^(pelvis|thigh|calf|foot|ball)/.test(n) ? 1 : /^(spine|clavicle)/.test(n) ? 0.75 : /^(neck|head)/.test(n) ? 0.5 : 0;
        if (k) q1.fromArray(A, i * 4).slerp(this.rest[i], k * body).toArray(A, i * 4);
      });
    }
    if (arms < 0.001) return;
    for (const s of ["l", "r"]) {
      const side = s === "l" ? 1 : -1;
      this.turnTowards(`upperarm_${s}`, v2.set(0.17 * side, -1, -0.03), arms * 0.85);
      this.turnTowards(`lowerarm_${s}`, v2.set(0.05 * side, -1, 0.2), arms * 0.85);
      const h = this.names.indexOf(`hand_${s}`);
      // Open fingers, as in the body's rest pose, carried by the hand.
      const carry = new THREE.Quaternion().fromArray(A, h * 4).multiply(q2.copy(this.rest[h]).invert());
      this.names.forEach((n, i) => {
        if (/^(thumb|index|middle|ring|pinky)/.test(n) && n.endsWith(`_${s}`)) q1.fromArray(A, i * 4).slerp(q3.copy(carry).multiply(this.rest[i]), arms * 0.7).toArray(A, i * 4);
      });
    }
  }

  private turnTowards(bone: string, to: THREE.Vector3, weight: number) {
    const A = this.acc;
    const i = this.names.indexOf(bone), c = this.names.indexOf(CHILD(bone) ?? "");
    if (i < 0 || c < 0) return;
    q1.fromArray(A, i * 4);
    const now = this.dir(i, c).applyQuaternion(q3.copy(q1).multiply(q2.copy(this.rest[i]).invert()));
    q2.setFromUnitVectors(now, to.normalize());
    q3.identity().slerp(q2, weight);
    for (let j = 0; j < this.names.length; j++) if (j === i || this.isUnder(j, i)) q1.fromArray(A, j * 4).premultiply(q3).toArray(A, j * 4);
  }

  private dirs = new Map<number, THREE.Vector3>();
  private dir(i: number, c: number): THREE.Vector3 {
    let d = this.dirs.get(i);
    if (!d) {
      // Bones point along their child's local offset.
      d = this.bones[c]!.position.clone().normalize().applyQuaternion(this.rest[i]);
      this.dirs.set(i, d);
    }
    return d.clone();
  }
  private isUnder(j: number, i: number): boolean {
    for (let p = this.parentOf[j]; p >= 0; p = this.parentOf[p]) if (p === i) return true;
    return false;
  }
}

function CHILD(n: string): string | null {
  const s = n.slice(-2);
  const map: Record<string, string> = { pelvis: "spine_01", spine_01: "spine_02", spine_02: "spine_03", spine_03: "neck_01", neck_01: "head" };
  if (map[n]) return map[n];
  if (s !== "_l" && s !== "_r") return null;
  const b = n.slice(0, -2);
  const side: Record<string, string> = { clavicle: "upperarm", upperarm: "lowerarm", lowerarm: "hand", hand: "middle_01", thigh: "calf", calf: "foot", foot: "ball" };
  if (side[b]) return side[b] + s;
  const f = /^(\w+)_0([12])$/.exec(b);
  return f ? `${f[1]}_0${+f[2] + 1}${s}` : null;
}
