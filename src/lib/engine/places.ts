/**
 * The places a scene can happen in. Rooms and streets are built from simple shapes with scanned
 * surfaces and furniture (Poly Haven, CC0); metres, y up, the camera's side is +z.
 */
import * as THREE from "three";
import type { LightId, PlaceId } from "@/lib/story/types";
import { loadModel } from "./person";
import { random } from "./random";

export interface Mark {
  x: number;
  z: number;
  /** Degrees; 0 faces the camera side (+z), 180 faces away. */
  yaw: number;
}
export interface Lamp {
  light: THREE.PointLight | THREE.SpotLight;
  /** Brightness with the lamp on. */
  power: number;
  glow?: THREE.MeshStandardMaterial;
  glowPower: number;
}
export interface Place {
  id: PlaceId;
  group: THREE.Group;
  indoor: boolean;
  marks: Record<string, Mark>;
  /** Where someone walks when the story doesn't say where to. */
  path: { from: Mark; to: Mark };
  seats: (Mark & { y: number })[];
  /** Turns the door: 0 shut, 1 open. */
  door: ((open: number) => void) | null;
  doorAt: THREE.Vector3 | null;
  lamps: Lamp[];
  /** The camera stays inside this box. */
  room: THREE.Box3;
  /** Which way the camera looks from by default, degrees around the person. */
  side: number;
  /** Picture behind the news desk. */
  screen?: THREE.MeshBasicMaterial;
}

const textures = new Map<string, Promise<THREE.Texture>>();
const texLoader = new THREE.TextureLoader();
function surface(file: string, color: boolean): Promise<THREE.Texture> {
  let p = textures.get(file);
  if (!p) {
    p = texLoader.loadAsync(`/surfaces/${file}.jpg`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    p.catch(() => textures.delete(file));
    textures.set(file, p);
  }
  return p;
}

/** A scanned surface, repeated every `size` metres (see `metres` on geometry). */
async function mat(name: string, size: number, opts: { color?: string; rough?: number; bump?: number } = {}): Promise<THREE.MeshStandardMaterial> {
  const [map, normalMap] = await Promise.all([surface(name, true), surface(`${name}_n`, false)]);
  const m = new THREE.MeshStandardMaterial({ map: map.clone(), normalMap: normalMap.clone(), roughness: opts.rough ?? 0.85, color: opts.color ?? "#ffffff" });
  m.map!.repeat.set(1 / size, 1 / size);
  m.normalMap!.repeat.set(1 / size, 1 / size);
  m.normalScale.setScalar(opts.bump ?? 1);
  return m;
}
/** Painted wall: clean colour with a little texture in the light. */
async function painted(color: string): Promise<THREE.MeshStandardMaterial> {
  const n = (await surface("white_plaster_02_n", false)).clone();
  n.repeat.set(1 / 3, 1 / 3);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, normalMap: n });
  m.normalScale.setScalar(0.35);
  return m;
}
/** A street lamp on a pole, 4.2 m tall, its arm along +z. */
function lampPost(x: number, z: number, lit: boolean): THREE.Group {
  const g = new THREE.Group();
  const iron = flat("#22272b", 0.5, 0.5);
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.075, 4.2, 12), iron, 0, 2.1, 0), mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.35, 12), iron, 0, 0.18, 0), mesh(box(0.05, 0.05, 0.8), iron, 0, 4.18, 0.36));
  g.add(mesh(box(0.2, 0.09, 0.42), iron, 0, 4.17, 0.7), mesh(box(0.15, 0.02, 0.34), lit ? glowing("#ffd9a0", 3) : flat("#d9d4c6", 0.4), 0, 4.12, 0.7, false));
  g.position.set(x, 0, z);
  return g;
}
const flat = (color: string, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const glowing = (color: string, power = 1) => new THREE.MeshStandardMaterial({ color: "#111", emissive: color, emissiveIntensity: power });

/** Flat rectangle with its picture measured in metres. */
function plane(w: number, h: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  return g;
}
function box(w: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    uv.setXY(i, nx > 0.5 ? p.getZ(i) : p.getX(i), ny > 0.5 ? p.getZ(i) : p.getY(i));
  }
  return g;
}
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}
async function prop(name: string, x: number, z: number, yaw = 0, scale = 1, y = 0): Promise<THREE.Object3D> {
  const o = (await loadModel(`/models/props/${name}.glb`)).clone();
  o.position.set(x, y, z);
  o.rotation.y = (yaw * Math.PI) / 180;
  o.scale.setScalar(scale);
  o.traverse((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });
  return o;
}

function lamp(color: string, power: number, x: number, y: number, z: number, reach = 9, glow?: THREE.MeshStandardMaterial): Lamp {
  const light = new THREE.PointLight(color, power, reach, 1.8);
  light.position.set(x, y, z);
  return { light, power, glow, glowPower: glow?.emissiveIntensity ?? 0 };
}

/** A door in its frame, facing +z, standing at the origin. `set(1)` swings it open, away from the camera. */
async function makeDoor(color = "#6b4a30", w = 0.95, h = 2.1): Promise<{ group: THREE.Group; set: (open: number) => void }> {
  const g = new THREE.Group();
  const wood = await mat("dark_wooden_planks", 1.6, { color, rough: 0.6, bump: 0.5 });
  const frame = flat("#2c2018", 0.7);
  for (const s of [-1, 1]) g.add(mesh(box(0.1, h + 0.1, 0.2), frame, s * (w / 2 + 0.05), (h + 0.1) / 2, 0));
  g.add(mesh(box(w + 0.3, 0.12, 0.2), frame, 0, h + 0.1, 0));
  const hinge = new THREE.Group();
  hinge.position.set(-w / 2, 0, 0);
  hinge.add(mesh(box(w, h, 0.05), wood, w / 2, h / 2, 0));
  for (const [y, hh] of [[0.55, 0.7], [1.5, 0.85]]) hinge.add(mesh(box(w * 0.66, hh, 0.07), wood, w / 2, y, 0));
  const knob = mesh(new THREE.SphereGeometry(0.035, 16, 12), flat("#b08d4a", 0.3, 0.9), w - 0.09, 1.02, 0.07);
  hinge.add(knob);
  g.add(hinge);
  return { group: g, set: (o) => (hinge.rotation.y = o * 1.75) };
}

interface RoomOptions {
  w: number;
  d: number;
  h: number;
  floor: THREE.Material;
  wall: THREE.Material;
  ceiling?: string;
  /** Door in the back wall, at this x. */
  door?: number;
  doorColor?: string;
  skirting?: string;
  window?: { x: number; w: number; h: number; y: number; wall?: "back" | "left" | "right" };
}

/** Four walls seen from inside only: the camera can look through the ones in front of it. */
async function room(o: RoomOptions, light: LightId) {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const f = mesh(plane(w, d), o.floor, 0, 0, 0, false);
  f.rotation.x = -Math.PI / 2;
  const c = mesh(plane(w, d), flat(o.ceiling ?? "#d9d6cf", 0.95), 0, h, 0, false);
  c.rotation.x = Math.PI / 2;
  g.add(f, c);
  let set: ((o: number) => void) | null = null;
  const dw = 1.15, dh = 2.2;
  if (o.door !== undefined) {
    const left = o.door - dw / 2 + w / 2, right = w - left - dw;
    if (left > 0.01) g.add(mesh(plane(left, h), o.wall, -w / 2 + left / 2, h / 2, -d / 2, false));
    if (right > 0.01) g.add(mesh(plane(right, h), o.wall, w / 2 - right / 2, h / 2, -d / 2, false));
    g.add(mesh(plane(dw, h - dh), o.wall, o.door, dh + (h - dh) / 2, -d / 2, false));
    const door = await makeDoor(o.doorColor);
    door.group.position.set(o.door, 0, -d / 2);
    g.add(door.group);
    set = door.set;
    // The dark room behind the door.
    const dark = new THREE.MeshBasicMaterial({ color: "#020204", side: THREE.BackSide });
    const beyond = new THREE.Mesh(new THREE.BoxGeometry(3, 2.8, 3), dark);
    beyond.position.set(o.door, 1.4, -d / 2 - 1.52);
    g.add(beyond);
  } else g.add(mesh(plane(w, h), o.wall, 0, h / 2, -d / 2, false));
  const wall = (x: number, z: number, len: number, turn: number) => {
    const m = mesh(plane(len, h), o.wall, x, h / 2, z, false);
    m.rotation.y = turn;
    g.add(m);
  };
  wall(-w / 2, 0, d, Math.PI / 2);
  wall(w / 2, 0, d, -Math.PI / 2);
  wall(0, d / 2, w, Math.PI);
  const sk = flat(o.skirting ?? "#e8e4da", 0.7);
  for (const s of [-1, 1]) g.add(mesh(box(0.03, 0.12, d), sk, s * (w / 2 - 0.015), 0.06, 0, false));
  if (o.window) {
    const { x, w: ww, h: wh, y } = o.window;
    const night = light !== "day" && light !== "indoor" && light !== "sunset";
    const glass = glowing(night ? "#22314f" : light === "sunset" ? "#ffb070" : "#dcebff", night ? 0.7 : 1.6);
    const win = new THREE.Group();
    win.add(mesh(new THREE.PlaneGeometry(ww, wh), glass, 0, 0, 0, false));
    const fr = flat("#f0ede6", 0.6);
    for (const s of [-1, 0, 1]) win.add(mesh(box(0.06, wh + 0.06, 0.06), fr, (s * ww) / 2, 0, 0.02));
    for (const s of [-1, 1]) win.add(mesh(box(ww + 0.12, 0.06, 0.08), fr, 0, (s * wh) / 2, 0.02));
    const side = o.window.wall ?? "back";
    if (side === "back") win.position.set(x, y, -d / 2 + 0.02);
    else {
      win.position.set(side === "left" ? -w / 2 + 0.02 : w / 2 - 0.02, y, x);
      win.rotation.y = side === "left" ? Math.PI / 2 : -Math.PI / 2;
    }
    g.add(win);
  }
  return { group: g, door: set, doorAt: o.door !== undefined ? new THREE.Vector3(o.door, 1.1, -d / 2) : null, box: new THREE.Box3(new THREE.Vector3(-w / 2 + 0.25, 0.2, -d / 2 + 0.35), new THREE.Vector3(w / 2 - 0.25, h - 0.2, d / 2 - 0.25 + (d > 12 ? 0 : 2.6))) };
}

const M = (x: number, z: number, yaw = 0): Mark => ({ x, z, yaw });
const doorMarks = (x: number, z: number) => ({ door: M(x, z + 1.05, 180), door_behind: M(x, z - 0.75, 0) });

/** Lit windows and floors for buildings. */
function facade(seed: number, night: boolean): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const r = random(seed);
  const cols = 6, rows = 10, s = 80;
  const make = () => {
    const c = document.createElement("canvas");
    c.width = cols * s;
    c.height = rows * s;
    return c;
  };
  const a = make(), b = make();
  const x = a.getContext("2d")!, y = b.getContext("2d")!;
  const tone = ["#8d8578", "#9a8f86", "#7c8288", "#a39a88", "#86796d"][Math.floor(r() * 5)];
  x.fillStyle = tone;
  x.fillRect(0, 0, a.width, a.height);
  y.fillStyle = "#000";
  y.fillRect(0, 0, b.width, b.height);
  for (let j = 0; j < rows; j++) {
    x.fillStyle = "#00000022";
    x.fillRect(0, j * s, a.width, 5);
    for (let i = 0; i < cols; i++) {
      const lit = night && r() < 0.32;
      const X = i * s + 20, Y = j * s + 16, w = 40, h = 48;
      x.fillStyle = "#00000030";
      x.fillRect(X - 5, Y - 5, w + 12, h + 13);
      x.fillStyle = "#5e5a53";
      x.fillRect(X - 3, Y - 3, w + 6, h + 6);
      const pane = x.createLinearGradient(X, Y, X + w * 0.6, Y + h);
      const tint = Math.floor(r() * 3);
      pane.addColorStop(0, lit ? "#ffe3a8" : night ? "#1b2333" : ["#8ea6b8", "#7e96a8", "#a2b6c4"][tint]);
      pane.addColorStop(1, lit ? "#e9b566" : night ? "#0d121c" : ["#3d4c59", "#465866", "#384650"][tint]);
      x.fillStyle = pane;
      x.fillRect(X, Y, w, h);
      x.fillStyle = "#5e5a53";
      x.fillRect(X + w / 2 - 1.5, Y, 3, h);
      x.fillRect(X, Y + h * 0.36, w, 2.5);
      x.fillStyle = "#b9b1a3";
      x.fillRect(X - 6, Y + h + 3, w + 12, 5);
      if (lit) {
        y.fillStyle = r() < 0.8 ? "#ffcf80" : "#bcd6ff";
        y.globalAlpha = 0.55 + r() * 0.45;
        y.fillRect(X, Y, w, h);
        y.globalAlpha = 1;
        y.fillStyle = "#000";
        y.fillRect(X + w / 2 - 1.5, Y, 3, h);
        y.fillRect(X, Y + h * 0.36, w, 2.5);
      }
    }
  }
  const t = (c: HTMLCanvasElement) => {
    const q = new THREE.CanvasTexture(c);
    q.colorSpace = THREE.SRGBColorSpace;
    q.wrapS = q.wrapT = THREE.RepeatWrapping;
    q.anisotropy = 4;
    return q;
  };
  return { map: t(a), glow: t(b) };
}

function building(w: number, h: number, d: number, seed: number, night: boolean): THREE.Mesh {
  const f = facade(seed, night);
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const wide = Math.abs(n.getX(i)) > 0.5 ? d : w;
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.01);
    else uv.setXY(i, (uv.getX(i) * wide) / 14, (uv.getY(i) * h) / 26);
  }
  return mesh(g, new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.glow, emissive: "#ffffff", emissiveIntensity: night ? 1.1 : 0, roughness: 0.9 }), 0, h / 2, 0);
}

let leafPicture: THREE.CanvasTexture | null = null;
function leaves(): THREE.CanvasTexture {
  if (leafPicture) return leafPicture;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d")!;
  x.scale(2, 2);
  const r = random(5);
  for (let i = 0; i < 1100; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 104;
    const l = 16 + (i / 1100) * 16 + r() * 12;
    x.save();
    x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
    x.rotate(r() * Math.PI * 2);
    x.fillStyle = `hsl(${82 + r() * 34} ${34 + r() * 18}% ${l}%)`;
    x.beginPath();
    x.ellipse(0, 0, 1.8 + r() * 1.6, 4 + r() * 4, 0, 0, Math.PI * 2);
    x.fill();
    x.restore();
  }
  leafPicture = new THREE.CanvasTexture(c);
  leafPicture.colorSpace = THREE.SRGBColorSpace;
  return leafPicture;
}

/** Trees as a few drawings of the whole wood: trunks, and leaf cards around each crown. */
async function trees(at: { x: number; z: number; s: number }[], seed = 3, kind: "round" | "tall" = "round"): Promise<THREE.Group> {
  const g = new THREE.Group();
  const r = random(seed);
  const bark = await mat("bark_brown_02", 1, { color: "#9c8c7c" });
  const hgt = kind === "tall" ? 7.5 : 3.2;
  const trunk = new THREE.CylinderGeometry(0.1, 0.2, hgt, 9);
  trunk.translate(0, hgt / 2, 0);
  const trunks = new THREE.InstancedMesh(trunk, bark, at.length);
  const per = 34;
  const leafMat = new THREE.MeshStandardMaterial({ map: leaves(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, color: "#ffffff" });
  const crown = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), leafMat, at.length * per);
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  at.forEach((t, i) => {
    o.position.set(t.x, 0, t.z);
    o.rotation.set((r() - 0.5) * 0.08, r() * 6, (r() - 0.5) * 0.08);
    o.scale.setScalar(t.s);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    for (let k = 0; k < per; k++) {
      const a = r() * Math.PI * 2, u = r() * 2 - 1, rad = Math.cbrt(r()) * (kind === "tall" ? 1.5 : 1.7);
      const f = Math.sqrt(1 - u * u);
      o.position.set(t.x + Math.cos(a) * f * rad * t.s, (hgt + (kind === "tall" ? 0.4 : 0.9) + u * rad * (kind === "tall" ? 1.6 : 0.85)) * t.s, t.z + Math.sin(a) * f * rad * t.s);
      o.rotation.set((r() - 0.5) * 1.6, r() * Math.PI * 2, (r() - 0.5) * 1.2);
      o.scale.setScalar(t.s * (0.75 + r() * 0.5));
      o.updateMatrix();
      crown.setMatrixAt(i * per + k, o.matrix);
      // Darker inside and below, as if the crown shaded itself.
      crown.setColorAt(i * per + k, color.setScalar(0.5 + 0.35 * (u * 0.5 + 0.5) + 0.25 * (rad / 1.7)));
    }
  });
  for (const m of [trunks, crown]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    g.add(m);
  }
  return g;
}

function tufts(n: number, area: number, clear: (x: number, z: number) => boolean, seed = 9): THREE.InstancedMesh {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const x = c.getContext("2d")!;
  x.scale(2, 2);
  const r = random(seed);
  for (let i = 0; i < 70; i++) {
    const k = (r() + r() + r()) / 3, a = 44 + k * 40, b = a + (k - 0.5) * 120 + (r() - 0.5) * 18;
    x.strokeStyle = `hsl(${80 + r() * 30} ${30 + r() * 20}% ${13 + r() * 19}%)`;
    x.lineWidth = 0.7 + r() * 1.1;
    x.beginPath();
    x.moveTo(a, 64);
    x.quadraticCurveTo(a, 34, b, 4 + r() * 26);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(0.42, 0.21);
  geo.translate(0, 0.09, 0);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 }), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    let px = 0, pz = 0;
    for (let k = 0; k < 8; k++) {
      px = (r() - 0.5) * area;
      pz = (r() - 0.5) * area;
      if (!clear(px, pz)) break;
    }
    o.position.set(px, clear(px, pz) ? -1 : 0, pz);
    o.rotation.y = r() * Math.PI;
    o.scale.setScalar(0.7 + r() * 0.9);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

const SKY: Record<LightId, [string, string]> = {
  day: ["#3f7fc4", "#cfe3f1"], sunset: ["#3c4a7c", "#ff9d5c"], night: ["#05070f", "#141c30"], moonlight: ["#070c1a", "#24365a"],
  indoor: ["#3f7fc4", "#cfe3f1"], horror: ["#040508", "#11161c"], studio: ["#05070f", "#141c30"],
};
export const skyColor = (l: LightId) => SKY[l][1];

function sky(light: LightId): THREE.Group {
  const g = new THREE.Group();
  const [top, low] = SKY[light];
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) }, cc: { value: new THREE.Color(light === "sunset" ? "#ffc9a0" : light === "day" || light === "indoor" ? "#ffffff" : "#2b3a58") }, cc_amount: { value: light === "horror" ? 0.3 : dark(light) ? 0.5 : 0.85 } },
    vertexShader: "varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 v; uniform vec3 a,b,cc; uniform float cc_amount; float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); } void main(){ float h=pow(clamp(v.y,0.,1.),.45); vec3 c=mix(b,a,h); if(v.y>0.02){ vec2 p=v.xz/(v.y+.12)*1.1; float n=0.; float k=.5; for(int i=0;i<5;i++){ n+=k*noise(p); p=p*2.03+7.1; k*=.5; } c=mix(c,cc,smoothstep(.5,.78,n)*smoothstep(.02,.22,v.y)*cc_amount); } gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}",
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), m);
  s.renderOrder = -10;
  g.add(s);
  if (light === "moonlight" || light === "night" || light === "horror") {
    const moon = new THREE.Mesh(new THREE.CircleGeometry(4.5, 32), new THREE.MeshBasicMaterial({ color: light === "moonlight" ? "#eef2ff" : "#aeb8cc", fog: false }));
    moon.position.set(-38, 62, -130);
    moon.lookAt(0, 1.6, 0);
    const r = random(11);
    const p = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const a = r() * Math.PI * 2, h = 0.08 + r() * 0.9;
      p.set([Math.cos(a) * 170 * Math.sqrt(1 - h * h), h * 170, Math.sin(a) * 170 * Math.sqrt(1 - h * h)], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.add(moon, new THREE.Points(geo, new THREE.PointsMaterial({ color: "#dfe7ff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false })));
  }
  return g;
}

function ground(m: THREE.Material, size = 120, y = 0): THREE.Mesh {
  const f = mesh(plane(size, size), m, 0, y, 0, false);
  f.rotation.x = -Math.PI / 2;
  return f;
}
const OPEN = new THREE.Box3(new THREE.Vector3(-14, 0.25, -14), new THREE.Vector3(14, 7, 14));

type Builder = (light: LightId) => Promise<Omit<Place, "id" | "group"> & { parts: THREE.Object3D[] }>;
const dark = (l: LightId) => l === "night" || l === "moonlight" || l === "horror";

const BUILD: Record<PlaceId, Builder> = {
  dark_corridor: async (light) => {
    const w = 2.5, d = 17, h = 2.9;
    const r = await room({ w, d, h, floor: await mat("old_wood_floor", 1.8, { rough: 0.55, color: "#b5a593" }), wall: await mat("decrepit_wallpaper", 2.6, { color: "#b9b09a" }), ceiling: "#3b3833", door: 0, doorColor: "#7a5236", skirting: "#2c2018" }, light);
    const parts: THREE.Object3D[] = [r.group];
    const lamps: Lamp[] = [];
    const wood = flat("#3a291d", 0.7);
    for (const [i, z] of [5.2, 0.4, -4.6].entries()) {
      const glow = glowing("#ffce8a", 2.4);
      parts.push(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6), flat("#111"), 0, h - 0.2, z), mesh(new THREE.ConeGeometry(0.2, 0.16, 20, 1, true), Object.assign(flat("#26302b", 0.5, 0.4), { side: THREE.DoubleSide }), 0, h - 0.42, z), mesh(new THREE.SphereGeometry(0.055, 14, 10), glow, 0, h - 0.5, z, false));
      lamps.push(lamp("#ffb870", i === 2 ? 5 : 6.5, 0, h - 0.62, z, 8.5, glow));
    }
    for (const s of [-1, 1]) parts.push(mesh(box(0.04, 0.09, d), wood, s * (w / 2 - 0.02), 1, 0, false));
    // Side doors that stay shut.
    for (const [s, z] of [[-1, 3], [1, -0.8], [-1, -3.6]]) {
      const door = await makeDoor("#5a3d2a");
      door.group.position.set(s * (w / 2 - 0.02), 0, z);
      door.group.rotation.y = (-s * Math.PI) / 2;
      parts.push(door.group);
    }
    parts.push(await prop("fancy_picture_frame_01", -1.19, 0.2, 90, 0.8, 1.35), await prop("cardboard_box_01", 0.9, 4.4, 24, 0.9));
    lamps[2].light.castShadow = false;
    return {
      parts, indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, lamps, side: 0, seats: [],
      marks: { a: M(0, -3.2, 180), b: M(0.55, -4.4, 0), c: M(-0.6, -1.8, 180), ...doorMarks(0, -d / 2) }, path: { from: M(0, 5.6, 180), to: M(0, -3.2, 180) },
    };
  },
  haunted_house: async (light) => {
    const w = 8, d = 8, h = 3.6;
    const r = await room({ w, d, h, floor: await mat("old_wood_floor", 2, { color: "#8d8073", rough: 0.7 }), wall: await mat("decrepit_wallpaper", 3, { color: "#8f8a7c" }), ceiling: "#2c2a28", door: 2, skirting: "#241a13", window: { x: -1.6, w: 1.4, h: 1.9, y: 1.9 } }, light);
    const glow = glowing("#ffb35c", 2);
    return {
      parts: [r.group, await prop("GothicCabinet_01", -3.2, -2.9, 90), await prop("ArmChair_01", -1.6, -2.4, 25), await prop("fancy_picture_frame_01", 0.3, -3.97, 0, 1.2, 1.7), await prop("side_table_01", -0.4, -3.2, 0), await prop("wooden_lantern_01", -0.4, -3.2, 0, 1, 0.62), await prop("cardboard_box_01", 3.2, -1.2, 30), mesh(new THREE.SphereGeometry(0.04, 10, 8), glow, -0.4, 0.8, -3.2, false)],
      indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: 20, lamps: [lamp("#ffa04d", 6, -0.4, 1.1, -3, 7, glow), lamp("#5d7fb5", 4, -1.6, 2.2, -2.6, 8)], seats: [{ ...M(-1.6, -2.25, 25), y: 0.42 }],
      marks: { a: M(0.4, -0.6, 10), b: M(1.7, -0.9, -40), c: M(-1.2, 0.2, 40), ...doorMarks(2, -d / 2) }, path: { from: M(2.6, 2.6, 200), to: M(0.4, -0.6, 200) },
    };
  },
  bedroom: async (light) => {
    const r = await room({ w: 5.4, d: 5, h: 2.8, floor: await mat("laminate_floor_02", 2, { rough: 0.5 }), wall: await painted("#a9bdc6"), door: 1.9, doorColor: "#e6ddd0", window: { x: 0, w: 1.5, h: 1.3, y: 1.6, wall: "left" } }, light);
    const glow = glowing("#ffd9a0", 1.6);
    return {
      parts: [r.group, await prop("vintage_day_bed", -1.2, -1.75, 0, 1), await prop("side_table_01", 0.35, -2.1), await prop("modern_wooden_cabinet", 2.3, 0.3, -90, 0.9), await prop("fancy_picture_frame_01", -1.2, -2.47, 0, 0.9, 1.45), mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.2, 20, 1, true), Object.assign(glow, { side: THREE.DoubleSide }), 0.35, 0.86, -2.1, false), mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.22, 10), flat("#8a6b45"), 0.35, 0.68, -2.1)],
      indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: -12, lamps: [lamp("#ffc98a", 5, 0.35, 1.05, -1.9, 6, glow), lamp("#fff1dc", 9, 0, 2.5, 0.4, 8)], seats: [{ ...M(-1.0, -1.35, 0), y: 0.45 }],
      marks: { a: M(0.3, -0.5, 0), b: M(1.3, -0.4, -50), c: M(-0.9, 0.2, 40), ...doorMarks(1.9, -2.5) }, path: { from: M(1.9, -1.2, 0), to: M(0.2, 0, 0) },
    };
  },
  living_room: async (light) => {
    const r = await room({ w: 6.4, d: 5.6, h: 2.8, floor: await mat("laminate_floor_02", 2, { rough: 0.45 }), wall: await mat("beige_wall_001", 3, { color: "#efe6d6", bump: 0.4 }), door: 2.4, doorColor: "#d9c6ab", window: { x: -0.2, w: 1.8, h: 1.4, y: 1.6, wall: "left" } }, light);
    const glow = glowing("#ffe6c0", 1.5);
    const rug = mesh(plane(3, 2), flat("#7d3f38", 1), -0.6, 0.012, -0.7, false);
    rug.rotation.x = -Math.PI / 2;
    return {
      parts: [r.group, rug, await prop("Sofa_01", -0.8, -2.2, 0, 1.15), await prop("ArmChair_01", 1.15, -1.75, -30), await prop("modern_coffee_table_01", -0.8, -0.9, 0, 0.9), await prop("potted_plant_04", -2.7, -2.3, 0, 1.6), await prop("fancy_picture_frame_01", -0.8, -2.77, 0, 1.2, 1.4), await prop("wall_clock", 0.8, -2.77, 0, 1, 1.75), await prop("wooden_bookshelf_worn", 2.95, 0.4, -90), await prop("modern_ceiling_lamp_01", 0, 0, 0, 0.9, 1.95), mesh(new THREE.SphereGeometry(0.07, 14, 10), glow, 0, 2.08, 0, false)],
      indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: 8, lamps: [lamp("#ffe2b8", 14, 0, 1.95, 0.1, 9, glow)], seats: [{ ...M(-1.1, -1.95, 5), y: 0.4 }, { ...M(-0.4, -1.95, -5), y: 0.4 }, { ...M(1.1, -1.65, -30), y: 0.42 }],
      marks: { a: M(-0.3, 0.1, 15), b: M(0.8, 0, -45), c: M(1.7, -0.9, -40), ...doorMarks(2.4, -2.8) }, path: { from: M(2.4, -1.4, 0), to: M(0.2, 0.2, -20) },
    };
  },
  kitchen: async (light) => {
    const r = await room({ w: 5, d: 4.6, h: 2.8, floor: await mat("floor_tiles_06", 1.8, { rough: 0.35 }), wall: await mat("long_white_tiles", 1.6, { rough: 0.3, bump: 0.6 }), door: 1.9, doorColor: "#e6ddd0", window: { x: -0.6, w: 1.4, h: 1, y: 1.75 } }, light);
    const wood = await mat("dark_wooden_planks", 1.4, { color: "#c9a57c", rough: 0.5, bump: 0.3 }), stone = flat("#2f3134", 0.25);
    const parts: THREE.Object3D[] = [r.group, mesh(box(3.4, 0.86, 0.6), wood, -0.75, 0.43, -1.98), mesh(box(3.5, 0.05, 0.66), stone, -0.75, 0.885, -1.96), mesh(box(0.72, 1.85, 0.68), flat("#d5d8da", 0.3, 0.5), -2.1, 0.92, -0.9)];
    for (let i = 0; i < 5; i++) parts.push(mesh(box(0.012, 0.74, 0.01), flat("#241a12"), -2.1 + i * 0.68, 0.44, -1.675, false), mesh(box(0.14, 0.02, 0.03), flat("#c8c8c8", 0.3, 0.8), -1.75 + i * 0.68, 0.74, -1.66, false));
    parts.push(mesh(box(0.6, 0.02, 0.5), flat("#0c0c0d", 0.15), 0.3, 0.915, -1.95, false), await prop("WoodenTable_01", 0.9, 0.2, 90, 0.75, 0), await prop("painted_wooden_chair_02", 1.75, 0.35, -90, 0.85));
    const glow = glowing("#fff1d8", 1.5);
    parts.push(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), glow, 0, 2.77, 0, false));
    return {
      parts, indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: -10, lamps: [lamp("#fff0d8", 15, 0, 2.45, 0.1, 8, glow)], seats: [{ ...M(1.6, 0.35, -90), y: 0.45 }],
      marks: { a: M(-0.6, -0.9, 20), b: M(0.3, -0.8, -40), c: M(-1.3, 0.2, 60), ...doorMarks(1.9, -2.3) }, path: { from: M(1.7, -1, 0), to: M(-0.4, -0.8, 0) },
    };
  },
  office: async (light) => {
    const r = await room({ w: 7, d: 6, h: 2.9, floor: await mat("laminate_floor_02", 2, { color: "#b9b4ae", rough: 0.5 }), wall: await painted("#c9d2d8"), door: 2.7, doorColor: "#a98a68", window: { x: -1.2, w: 2.8, h: 1.5, y: 1.65 } }, light);
    const glow = glowing("#f4f8ff", 1.8);
    const parts: THREE.Object3D[] = [r.group, await prop("metal_office_desk", -0.9, -1.5, 0), await prop("SchoolChair_01", -0.9, -2.15, 0), await prop("desk_lamp_arm_01", -1.6, -1.55, 40, 1, 0.79), await prop("wooden_bookshelf_worn", 3.25, -0.6, -90), await prop("potted_plant_04", -3, -2.4, 0, 1.7), await prop("wall_clock", 1.3, -2.97, 0, 1, 1.9)];
    parts.push(mesh(box(0.56, 0.34, 0.03), flat("#111", 0.3), -0.75, 1.05, -1.55), mesh(box(0.06, 0.12, 0.05), flat("#222"), -0.75, 0.84, -1.55));
    for (const x of [-1.6, 1.6]) parts.push(mesh(box(1.2, 0.04, 0.3), glow, x, 2.88, 0, false));
    return {
      parts, indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: 0, lamps: [lamp("#eef4ff", 13, -1.6, 2.6, 0.2, 9, glow), lamp("#eef4ff", 11, 1.6, 2.6, 0.2, 9)], seats: [{ ...M(-0.9, -2.05, 0), y: 0.46 }],
      marks: { a: M(0.3, -0.3, 10), b: M(1.4, -0.5, -45), c: M(-1.4, -0.2, 40), ...doorMarks(2.7, -3) }, path: { from: M(2.7, -1.6, 0), to: M(0.4, -0.2, 0) },
    };
  },
  school: async (light) => {
    const r = await room({ w: 8, d: 7.4, h: 3.1, floor: await mat("concrete_tiles_02", 2.4, { color: "#d8cfbf", bump: 0.4 }), wall: await painted("#e3d9bd"), door: 3.2, doorColor: "#7fa0a8", window: { x: 0, w: 3, h: 1.4, y: 1.8, wall: "left" } }, light);
    const glow = glowing("#f6f8ff", 1.6);
    const parts: THREE.Object3D[] = [r.group, mesh(box(3.6, 1.35, 0.05), flat("#1f4034", 0.8), -0.5, 1.75, -3.66), mesh(box(3.75, 0.06, 0.09), flat("#8a6440"), -0.5, 1.04, -3.63), mesh(box(3.75, 0.06, 0.09), flat("#8a6440"), -0.5, 2.46, -3.63), await prop("wall_clock", 2, -3.67, 0, 1, 2.2), await prop("WoodenTable_01", -2.4, -2.5, 20, 0.8)];
    for (const x of [-2.2, -0.4, 1.4]) for (const z of [1, 2.5]) parts.push(await prop("SchoolDesk_01", x, z, 180), await prop("SchoolChair_01", x, z + 0.6, 180, 0.9));
    parts.push(mesh(box(1.4, 0.04, 0.2), glow, 0, 3.07, 0, false));
    return {
      parts, indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: 12, lamps: [lamp("#f4f6ff", 17, 0, 2.8, 0, 11, glow), lamp("#fff6e6", 8, 0, 2.6, -2.4, 7)], seats: [{ ...M(-0.4, 1.55, 180), y: 0.45 }, { ...M(1.4, 1.55, 180), y: 0.45 }],
      marks: { a: M(-0.3, -2, 5), b: M(1, -1.8, -40), c: M(-1.5, -1.4, 40), ...doorMarks(3.2, -3.7) }, path: { from: M(3, -2.4, -60), to: M(-0.2, -2, 0) },
    };
  },
  hospital: async (light) => {
    const r = await room({ w: 5.6, d: 5.4, h: 2.9, floor: await mat("floor_tiles_06", 1.8, { color: "#dfe8e6", rough: 0.25 }), wall: await painted("#c4dcd9"), door: 2, doorColor: "#cfe0dd", window: { x: -1.4, w: 1.5, h: 1.2, y: 1.7 } }, light);
    const glow = glowing("#f2fbff", 2);
    const white = flat("#f4f6f7", 0.9), steel = flat("#c9ced2", 0.3, 0.7), blue = flat("#9cc3d3", 0.95);
    const parts: THREE.Object3D[] = [r.group, mesh(box(0.92, 0.18, 2), white, -1.2, 0.62, -1.6), mesh(box(0.96, 0.08, 1.35), blue, -1.2, 0.74, -1.25), mesh(box(0.6, 0.12, 0.36), white, -1.2, 0.78, -2.3), mesh(box(0.94, 0.75, 0.05), steel, -1.2, 0.72, -2.62), mesh(box(0.94, 0.06, 1.98), steel, -1.2, 0.48, -1.6)];
    for (const x of [-1.6, -0.8]) for (const z of [-2.5, -0.7]) parts.push(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 8), steel, x, 0.24, z));
    parts.push(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.9, 8), steel, -0.4, 0.95, -2.3), mesh(box(0.13, 0.22, 0.05), flat("#dbeef5", 0.2), -0.4, 1.75, -2.24), mesh(box(0.42, 0.3, 0.1), flat("#20262b", 0.4), -2, 1.45, -2.6), mesh(box(0.36, 0.24, 0.01), glowing("#39d98a", 0.5), -2, 1.45, -2.54, false), await prop("wheelchair_01", 2.1, -0.7, -60), mesh(box(1.2, 0.04, 0.3), glow, 0, 2.87, 0, false));
    return {
      parts, indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: 8, lamps: [lamp("#eefaff", 16, 0, 2.6, 0, 9, glow)], seats: [{ ...M(-0.95, -1, 60), y: 0.66 }],
      marks: { a: M(0.1, -1, -50), b: M(0.8, -0.4, -60), c: M(1.4, -1.2, -40), ...doorMarks(2, -2.7) }, path: { from: M(2, -1.3, 0), to: M(0.2, -0.9, -40) },
    };
  },
  gym: async (light) => {
    const r = await room({ w: 9, d: 7.5, h: 3.6, floor: await mat("rubber_tiles", 2, { color: "#8a8d92", bump: 0.6 }), wall: await mat("red_brick_03", 2.4, { color: "#c4b8b0" }), ceiling: "#2a2c30", door: 3.6, doorColor: "#33383d", skirting: "#22262a" }, light);
    const iron = flat("#1b1d20", 0.45, 0.6), chrome = flat("#c8ccd0", 0.2, 0.9), red = flat("#b3262b", 0.6);
    const glow = glowing("#fff6e8", 2);
    const parts: THREE.Object3D[] = [r.group];
    const mirror = mesh(box(4.4, 1.9, 0.03), flat("#9fb0ba", 0.08, 0.9), -1.2, 1.35, -3.72);
    parts.push(mirror);
    const bell = (x: number, y: number, z: number, len: number, plate: number, turn = 0) => {
      const g = new THREE.Group();
      const bar = mesh(new THREE.CylinderGeometry(0.014, 0.014, len, 10), chrome);
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
      for (const s of [-1, 1]) for (const [k, m] of [[0, iron], [0.05, red]] as const) {
        const p = mesh(new THREE.CylinderGeometry(plate - k, plate - k, 0.045, 28), m, s * (len / 2 - 0.12 + k), 0, 0);
        p.rotation.z = Math.PI / 2;
        g.add(p);
      }
      g.position.set(x, y, z);
      g.rotation.y = turn;
      return g;
    };
    // Rack with a bar, a bench, and a shelf of dumbbells.
    for (const x of [-3.55, -2.45]) parts.push(mesh(box(0.07, 2.2, 0.07), iron, x, 1.1, -2.4), mesh(box(0.07, 0.07, 1), iron, x, 0.04, -2.2));
    parts.push(bell(-3, 1.45, -2.33, 1.9, 0.22), mesh(box(0.32, 0.1, 1.2), flat("#23262a", 0.7), 2.4, 0.46, -2, true), mesh(box(0.08, 0.42, 1), iron, 2.4, 0.21, -2));
    for (const y of [0.42, 0.85]) {
      parts.push(mesh(box(2.2, 0.05, 0.4), iron, 0.6, y, -3.4));
      for (let i = 0; i < 6; i++) parts.push(bell(-0.25 + i * 0.34, y + 0.1, -3.4, 0.26, 0.075, Math.PI / 2));
    }
    for (const x of [-2.4, 0.6, 3]) parts.push(mesh(box(0.12, 0.05, 2.6), glow, x, 3.55, -0.6, false));
    return {
      parts, indoor: true, door: r.door, doorAt: r.doorAt, room: r.box, side: -8, lamps: [lamp("#fff3e2", 20, -2.2, 3.2, -0.2, 11, glow), lamp("#e8f0ff", 18, 2.6, 3.2, -0.4, 11)], seats: [{ ...M(2.4, -1.6, 0), y: 0.52 }],
      marks: { a: M(-0.4, -1, 5), b: M(1, -1, -35), c: M(-1.7, -0.4, 40), ...doorMarks(3.6, -3.75) }, path: { from: M(3.4, -2, -40), to: M(-0.2, -0.9, 0) },
    };
  },
  street: async (light) => {
    const n = dark(light);
    const parts: THREE.Object3D[] = [sky(light), ground(await mat("asphalt_02", 4, { color: "#a4a6a8" }), 120, -0.13)];
    const paving = await mat("concrete_tiles_02", 2, { color: "#c5c1ba" });
    for (const s of [-1, 1]) parts.push(mesh(box(90, 0.16, 3.6), paving, 0, -0.08, s === -1 ? -3.4 : 8.6));
    for (let i = -9; i < 10; i++) parts.push(mesh(box(1.6, 0.012, 0.14), flat("#d9d6cc", 0.9), i * 4, -0.126, 2.6, false));
    const r = random(21);
    for (let i = -4; i < 5; i++) {
      const b = building(8.4, 9 + r() * 14, 8, 40 + i, n);
      b.position.set(i * 9 + r(), b.position.y, -10 - r());
      parts.push(b);
      const c = building(8.4, 9 + r() * 12, 8, 80 + i, n);
      c.position.set(i * 9 + r(), c.position.y, 15.4 + r());
      parts.push(c);
    }
    const lamps: Lamp[] = [];
    for (const x of [-7.5, 2.5, 12]) {
      parts.push(lampPost(x, -4.6, n || light === "sunset"));
      if (n || light === "sunset") lamps.push(lamp("#ffbd73", n ? 26 : 8, x, 4, -3.8, 15));
    }
    parts.push(await prop("covered_car", 8.5, -0.4, 90, 1, -0.13), await prop("painted_wooden_bench", -3.4, -4.4, 0, 1, 0));
    return {
      parts, indoor: false, door: null, doorAt: null, room: OPEN.clone(), side: 14, lamps, seats: [{ ...M(-3.4, -4.2, 0), y: 0.5 }],
      marks: { a: M(0, -2.9, 0), b: M(1.1, -2.8, -50), c: M(-1.2, -2.5, 40) }, path: { from: M(-4.5, -2.9, 90), to: M(0, -2.9, 90) },
    };
  },
  city: async (light) => {
    const n = dark(light);
    const parts: THREE.Object3D[] = [sky(light), ground(await mat("concrete_tiles_02", 2.4, { color: "#b9b7b2" }))];
    const r = random(33);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, d = 24 + r() * 16;
      const b = building(9 + r() * 5, 18 + r() * 38, 9 + r() * 4, 120 + i, n);
      b.position.set(Math.cos(a) * d, b.position.y, Math.sin(a) * d);
      b.rotation.y = -a + Math.PI / 2;
      parts.push(b);
    }
    const lamps: Lamp[] = [];
    for (const [x, z] of [[-5, -4], [5, -4], [-6, 6], [6, 6]]) {
      parts.push(lampPost(x, z, n));
      if (n && z < 0) lamps.push(lamp("#ffd09a", 26, x, 4, z + 0.8, 16));
    }
    parts.push(await prop("painted_wooden_bench", -2.6, -3.4), await prop("planter_box_01", 2.8, -3.6), await prop("planter_box_01", -5.6, -1.4, 90));
    parts.push(await trees([{ x: -8, z: -8, s: 1 }, { x: 8.5, z: -7.5, s: 1.1 }, { x: 10, z: 3, s: 0.9 }, { x: -10, z: 2, s: 1 }], 4));
    return {
      parts, indoor: false, door: null, doorAt: null, room: OPEN.clone(), side: -14, lamps, seats: [{ ...M(-2.6, -3.2, 0), y: 0.45 }],
      marks: { a: M(0, -1, 0), b: M(1.1, -0.9, -50), c: M(-1.2, -0.6, 40) }, path: { from: M(-4.5, -1.6, 80), to: M(0, -1, 80) },
    };
  },
  village: async (light) => {
    const n = dark(light);
    const parts: THREE.Object3D[] = [sky(light), ground(await mat("mud_forest", 4, { color: "#cbb294" }))];
    const clay = await mat("clay_plaster", 3, { color: "#e2c9a4" }), roof = await mat("clay_roof_tiles_02", 2.2, { color: "#c98e6b" }), wood = flat("#4a3423", 0.9);
    const lamps: Lamp[] = [];
    for (const [i, [x, z, turn]] of ([[-6.5, -8, 0.25], [1.5, -10, 0], [9, -8, -0.3], [-13, -3, 1.1], [14, -2, -1.2]] as const).entries()) {
      const hut = new THREE.Group();
      hut.add(mesh(box(4.8, 2.5, 4), clay, 0, 1.25, 0), mesh(box(0.95, 1.95, 0.06), wood, 0.6, 0.98, 2.01), mesh(box(0.8, 0.7, 0.05), n ? glowing("#ffb45a", 1.4) : flat("#2a2420"), -1.2, 1.45, 2.01));
      const slope = 2.85, tilt = 0.6;
      for (const s of [-1, 1]) {
        const p = mesh(box(5.8, 0.1, slope), roof, 0, 3.05, s * 1.15);
        p.rotation.x = s * tilt;
        hut.add(p);
      }
      const gable = new THREE.BufferGeometry().setFromPoints([-1, 1].flatMap((s) => [new THREE.Vector3(s * 2.4, 2.5, 2), new THREE.Vector3(s * 2.4, 2.5, -2), new THREE.Vector3(s * 2.4, 3.75, 0)]));
      gable.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1], 2));
      gable.computeVertexNormals();
      const gm = clay.clone();
      gm.side = THREE.DoubleSide;
      hut.add(mesh(gable, gm));
      hut.position.set(x, 0, z);
      hut.rotation.y = turn;
      parts.push(hut);
      if (n && i < 3) lamps.push(lamp("#ff9d4a", 12, x + 0.8, 1.8, z + 3, 9));
    }
    const at = [[-10, -13], [-3, -15], [6, -15], [12, -12], [-16, -9], [17, -8], [-15, 4], [15, 5], [-9, 12], [9, 13]].map(([x, z], i) => ({ x, z, s: 1.1 + (i % 3) * 0.25 }));
    parts.push(await trees(at, 8), tufts(1500, 40, (x, z) => Math.abs(x) < 3 && z > -6 && z < 6), await prop("wooden_picnic_table", -3.4, -3.6, 30, 0.9));
    return {
      parts, indoor: false, door: null, doorAt: null, room: OPEN.clone(), side: 10, lamps, seats: [{ ...M(-3, -2.8, 30), y: 0.45 }],
      marks: { a: M(0, -1.5, 0), b: M(1.1, -1.4, -50), c: M(-1.2, -1, 40) }, path: { from: M(-4.5, -2, 85), to: M(0, -1.5, 85) },
    };
  },
  forest: async (light) => {
    const r = random(17);
    const at: { x: number; z: number; s: number }[] = [];
    while (at.length < 62) {
      const x = (r() - 0.5) * 46, z = (r() - 0.5) * 46;
      if (Math.abs(x + Math.sin(z * 0.3) * 0.8) < 2.2 || (Math.abs(x) < 4.2 && z > -4 && z < 9) || at.some((t) => Math.hypot(t.x - x, t.z - z) < 2.1)) continue;
      at.push({ x, z, s: 0.9 + r() * 0.6 });
    }
    const near = tufts(1800, 34, (x) => Math.abs(x) < 1.1, 4);
    return {
      parts: [sky(light), ground(await mat("forest_leaves_02", 3)), await trees(at, 12, "tall"), near, await prop("rock_moss_set_01", -3.4, -3.8, 20, 1.2), await prop("rock_moss_set_01", 4.4, -5.5, 140, 1.5)],
      indoor: false, door: null, doorAt: null, room: OPEN.clone(), side: 6, lamps: [], seats: [{ ...M(-2.6, -3, 30), y: 0.4 }],
      marks: { a: M(0, -1.2, 0), b: M(1.1, -1.1, -50), c: M(-1.2, -0.8, 40) }, path: { from: M(0.2, 5, 180), to: M(0, -1.2, 180) },
    };
  },
  park: async (light) => {
    const path = await mat("concrete_tiles_02", 1.8, { color: "#d8cfbf" });
    const walk = mesh(box(60, 0.03, 2.4), path, 0, 0.0, -1.2, false);
    const n = dark(light);
    const r = random(29);
    const at = Array.from({ length: 22 }, (_, i) => ({ x: (i % 11) * 4.4 - 22 + r() * 2, z: i < 11 ? -8 - r() * 9 : 7 + r() * 10, s: 1.1 + r() * 0.6 }));
    const parts: THREE.Object3D[] = [sky(light), ground(await mat("leafy_grass", 3, { color: "#d3e0b8" })), walk, await trees(at, 6), tufts(2200, 36, (_, z) => z > -2.7 && z < 0.4, 7), await prop("painted_wooden_bench", -1.6, -3.1), lampPost(2.6, -3.4, dark(light)), await prop("planter_box_01", -4.2, -3.3)];
    return {
      parts, indoor: false, door: null, doorAt: null, room: OPEN.clone(), side: 12, lamps: n || light === "sunset" ? [lamp("#ffcf94", n ? 26 : 8, 2.6, 4.1, -2.6, 15)] : [], seats: [{ ...M(-1.9, -2.9, 5), y: 0.45 }, { ...M(-1.2, -2.9, -5), y: 0.45 }],
      marks: { a: M(0, -1.3, 0), b: M(1.1, -1.2, -50), c: M(-1.2, -0.9, 40) }, path: { from: M(-4.8, -1.3, 90), to: M(0, -1.3, 90) },
    };
  },
  news_studio: async () => {
    const parts: THREE.Object3D[] = [];
    const floor = ground(flat("#10141d", 0.18, 0.4), 16);
    const screen = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    screen.map = worldPicture();
    const back = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), screen);
    back.position.set(0, 1.95, -2.9);
    const frame = glowing("#2f7bff", 1.6), red = glowing("#e5243b", 1.5), body = flat("#1b2436", 0.35, 0.3);
    parts.push(floor, back, mesh(box(6.6, 0.05, 0.05), frame, 0, 0.13, -2.86, false), mesh(box(6.6, 0.05, 0.05), frame, 0, 3.78, -2.86, false));
    for (const s of [-1, 1]) {
      const wing = mesh(box(3.2, 3.9, 0.1), flat("#18213a", 0.5), s * 4.7, 1.95, -2.1, false);
      wing.rotation.y = -s * 0.55;
      parts.push(wing);
      for (let i = 0; i < 3; i++) {
        const bar = mesh(box(0.05, 3.7, 0.05), i === 1 ? red : frame, s * (3.75 + i * 0.75), 1.95, -2.66 + i * 0.46, false);
        parts.push(bar);
      }
    }
    // A curved desk in front of the presenter.
    const desk = mesh(new THREE.CylinderGeometry(1.35, 1.25, 0.74, 48, 1, false, -0.95, 1.9), body, 0, 0.37, -1.25);
    const top = mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.045, 48, 1, false, -1, 2), flat("#dfe5ee", 0.12, 0.2), 0, 0.76, -1.25);
    const strip = mesh(new THREE.CylinderGeometry(1.36, 1.35, 0.05, 48, 1, true, -0.95, 1.9), frame, 0, 0.6, -1.25, false);
    parts.push(desk, top, strip, await prop("SchoolChair_01", 0, -1.35, 0, 1));
    return {
      parts, indoor: true, door: null, doorAt: null, room: new THREE.Box3(new THREE.Vector3(-4, 0.5, -2.4), new THREE.Vector3(4, 3.4, 7)), side: 0, screen, seats: [{ ...M(0, -1.22, 0), y: 0.46 }, { ...M(0.85, -1.3, -12), y: 0.46 }],
      lamps: [lamp("#fff4e6", 13, -1.6, 2.7, 1.4, 8), lamp("#dfe9ff", 8, 1.9, 2.5, 1.2, 8)], marks: { a: M(0, -1.22, 0), b: M(0.85, -1.3, -12), c: M(-0.85, -1.3, 12) }, path: { from: M(-1.5, -1.3, 60), to: M(0, -1.22, 0) },
    };
  },
};

/** A map of glowing dots for the news wall. */
function worldPicture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 576;
  const x = c.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, 1024, 576);
  g.addColorStop(0, "#071a3d");
  g.addColorStop(0.55, "#0e3b86");
  g.addColorStop(1, "#061431");
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 576);
  // Rough continents as ovals; dots only inside them.
  const land = [[210, 180, 110, 75], [300, 370, 60, 110], [520, 170, 70, 50], [545, 320, 75, 105], [700, 180, 170, 85], [735, 265, 45, 55], [850, 400, 65, 42], [350, 90, 55, 30]];
  for (let j = 0; j < 576; j += 11)
    for (let i = 0; i < 1024; i += 11) {
      const on = land.some(([a, b, p, q]) => ((i - a) / p) ** 2 + ((j - b) / q) ** 2 < 1);
      x.fillStyle = on ? "#7db4ff" : "#ffffff0d";
      x.beginPath();
      x.arc(i, j, on ? 3.2 : 1.6, 0, 7);
      x.fill();
    }
  x.strokeStyle = "#5fa0ff33";
  for (let k = 0; k < 7; k++) {
    x.beginPath();
    x.ellipse(512, 288, 90 + k * 75, 270, 0, 0, 7);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function buildPlace(id: PlaceId, light: LightId): Promise<Place> {
  const { parts, ...rest } = await BUILD[id](light);
  const group = new THREE.Group();
  group.name = id;
  group.add(...parts);
  for (const l of rest.lamps) group.add(l.light);
  rest.door?.(0);
  return { id, group, ...rest };
}

/** Free a place's own shapes and materials; shared surfaces and furniture files stay loaded. */
export function disposePlace(p: Place) {
  p.group.removeFromParent();
  const shared = new Set<THREE.BufferGeometry>();
  p.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry || shared.has(m.geometry)) return;
    if (m.geometry.type === "BufferGeometry") return; // furniture
    m.geometry.dispose();
    const many = m as unknown as THREE.InstancedMesh;
    if (many.isInstancedMesh) many.dispose();
  });
}
