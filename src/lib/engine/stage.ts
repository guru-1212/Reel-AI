/**
 * The film set. `Stage.draw(time)` draws any moment of a story, the same way every time: nothing
 * depends on the frame before it. The preview and the MP4 export both use it.
 */
import { plainWords } from "@/lib/story/acting";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { sceneAt, type LightId, type Scene, type Story } from "@/lib/story/types";
import { ease, moodAt, planStory, poseAt, spotAt, type Plan } from "./blocking";
import { viewAt, type Subject } from "./camera";
import { mouthAt, mouthShapes, type Sound } from "./mouth";
import { Moves } from "./moves";
import { Person } from "./person";
import { buildPlace, disposePlace, skyColor, type Place } from "./places";
import { random, wobble } from "./random";

export type Quality = "low" | "balanced" | "high";

/** How loud each line's voice is, 50 times a second (0–1). */
export type Loudness = Record<string, Float32Array | undefined>;

interface LightSetup {
  sky: string;
  floor: string;
  ambient: number;
  sun: string;
  sunPower: number;
  sunFrom: [number, number, number];
  key: string;
  keyPower: number;
  rim: string;
  rimPower: number;
  exposure: number;
  env: number;
  fog: number;
}
const LIGHT: Record<LightId, LightSetup> = {
  day: { sky: "#cfe4ff", floor: "#a89a80", ambient: 1.35, sun: "#fff1da", sunPower: 3.4, sunFrom: [6, 11, 7], key: "#fff4e6", keyPower: 7, rim: "#ffffff", rimPower: 0.5, exposure: 0.92, env: 0.45, fog: 0.006 },
  sunset: { sky: "#8f8fc4", floor: "#7a5a48", ambient: 0.8, sun: "#ff9a55", sunPower: 3.6, sunFrom: [-9, 3.6, -4], key: "#ffb98a", keyPower: 9, rim: "#ff8a4a", rimPower: 1.6, exposure: 1, env: 0.32, fog: 0.012 },
  night: { sky: "#3b4a6b", floor: "#1a1a22", ambient: 0.5, sun: "#8fa8d8", sunPower: 0.5, sunFrom: [-6, 9, -5], key: "#c4d4ff", keyPower: 11, rim: "#6f93e0", rimPower: 1.3, exposure: 1.05, env: 0.14, fog: 0.02 },
  moonlight: { sky: "#5871a8", floor: "#1b2233", ambient: 0.75, sun: "#a9c3ff", sunPower: 1.6, sunFrom: [-6, 10, -7], key: "#bcd0ff", keyPower: 9, rim: "#9fbcff", rimPower: 1.6, exposure: 1.1, env: 0.18, fog: 0.018 },
  indoor: { sky: "#fff3e2", floor: "#8a7664", ambient: 1.25, sun: "#fff2dd", sunPower: 0, sunFrom: [3, 6, 5], key: "#fff0de", keyPower: 11, rim: "#dfe9ff", rimPower: 0.55, exposure: 0.95, env: 0.38, fog: 0 },
  horror: { sky: "#33435a", floor: "#17120f", ambient: 0.34, sun: "#7f95c0", sunPower: 0, sunFrom: [-4, 8, -5], key: "#a9bfe6", keyPower: 5.5, rim: "#5f86c9", rimPower: 1.1, exposure: 1.08, env: 0.07, fog: 0.055 },
  studio: { sky: "#dce7ff", floor: "#2a3040", ambient: 0.75, sun: "#ffffff", sunPower: 0, sunFrom: [0, 6, 6], key: "#fff3e6", keyPower: 15, rim: "#8fb4ff", rimPower: 1.3, exposure: 0.95, env: 0.4, fog: 0 },
};

const LAMPS = 3;

/** What the overlay needs to know about a moment. */
export interface Moment {
  scene: Scene;
  index: number;
  t: number;
  /** 0 clear … 1 black. */
  black: number;
  /** 0 … 1 white flash. */
  flash: number;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  private readonly world = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.08, 400);
  private readonly hemi = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  private readonly key = new THREE.SpotLight("#fff", 0, 14, 0.5, 0.75, 1.4);
  private readonly rim = new THREE.DirectionalLight();
  private readonly pool = Array.from({ length: LAMPS }, () => new THREE.PointLight("#fff", 0, 9, 1.8));
  private readonly weather = new Weather();
  private readonly shade = blob();
  private readonly shades: THREE.Mesh[] = [];
  /** Pale mist behind the figure in a doorway: without it a dark figure can't be seen in the dark. */
  private readonly haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffPicture(), color: "#5f86c4", transparent: true, depthWrite: false, fog: false }));
  private readonly people = new Map<string, Person>();
  private readonly ghosts = new Map<string, Person>();
  private readonly looks = new Map<string, string>();
  private readonly places = new Map<string, Place>();
  private moves: Moves | null = null;
  private story: Story | null = null;
  private plans: Plan[] = [];
  private readonly mouths = new Map<string, Sound[]>();
  loudness: Loudness = {};
  private shown: Place | null = null;

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, private quality: Quality = "balanced") {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.world.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    const size = quality === "high" ? 2048 : quality === "low" ? 512 : 1024;
    for (const l of [this.sun, this.key]) {
      l.castShadow = true;
      l.shadow.mapSize.set(size, size);
      l.shadow.bias = -0.0006;
      l.shadow.normalBias = 0.025;
      l.shadow.radius = 4;
    }
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -7;
    c.right = c.top = 7;
    c.near = 0.5;
    c.far = 40;
    this.key.shadow.camera.near = 0.4;
    this.key.shadow.camera.far = 14;
    this.world.add(this.hemi, this.sun, this.sun.target, this.key, this.key.target, this.rim, this.rim.target, ...this.pool, this.weather.group, this.haze);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Load what a story needs. Call again after an edit: only what changed is loaded.
   * On a phone, places are kept to the few used last.
   */
  async load(story: Story, onStep?: (done: number, of: number) => void): Promise<void> {
    this.moves ??= await Moves.load();
    const keys = [...new Set(story.scenes.map((s) => `${s.place}/${s.light}`))];
    const wanted = story.characters.filter((c) => story.scenes.some((s) => s.actors.some((a) => a.character === c.id && !a.shadow)));
    const ghosts = story.characters.filter((c) => story.scenes.some((s) => s.actors.some((a) => a.character === c.id && a.shadow)));
    const total = keys.length + wanted.length + ghosts.length;
    let done = 0;
    const step = () => onStep?.(++done, total);
    for (const [k, p] of this.places)
      if (!keys.includes(k)) {
        disposePlace(p);
        this.places.delete(k);
        if (this.shown === p) this.shown = null;
      }
    for (const c of [...wanted.map((x) => ["p", x] as const), ...ghosts.map((x) => ["g", x] as const)]) {
      const [kind, ch] = c;
      const map = kind === "p" ? this.people : this.ghosts;
      const look = JSON.stringify(ch.look);
      const id = `${kind}${ch.id}`;
      if (!map.has(ch.id) || this.looks.get(id) !== look) {
        const p = await Person.load(ch.look, this.moves);
        map.get(ch.id)?.dispose();
        map.set(ch.id, p);
        this.looks.set(id, look);
        if (kind === "g") p.asShadow(true);
        this.world.add(p.root);
      }
      step();
    }
    for (const map of [this.people, this.ghosts])
      for (const [id, p] of map)
        if (!story.characters.some((c) => c.id === id)) {
          p.dispose();
          map.delete(id);
        }
    for (const k of keys) {
      if (!this.places.has(k)) {
        const [place, light] = k.split("/") as [Scene["place"], LightId];
        const p = await buildPlace(place, light);
        p.group.visible = false;
        this.world.add(p.group);
        // The lamps of a place shine through the shared pool, so cutting between places stays smooth.
        for (const l of p.lamps) l.light.removeFromParent();
        this.places.set(k, p);
      }
      step();
    }
    this.use(story);
  }

  /** Take over changes that need no new files (text, times, camera). Returns false when `load` is needed. */
  use(story: Story): boolean {
    const ok =
      story.scenes.every((s) => this.places.has(`${s.place}/${s.light}`)) &&
      story.scenes.every((s) => s.actors.every((a) => (a.shadow ? this.ghosts : this.people).has(a.character))) &&
      story.characters.every((c) => !this.people.has(c.id) || this.looks.get(`p${c.id}`) === JSON.stringify(c.look));
    if (!ok) return false;
    this.story = story;
    const floors: Record<string, Place> = {};
    for (const s of story.scenes) floors[s.place] = this.places.get(`${s.place}/${s.light}`)!;
    this.plans = planStory(story, floors);
    this.mouths.clear();
    for (const s of story.scenes) for (const l of s.lines) if (l.character) this.mouths.set(l.id, mouthShapes(plainWords(l.text)));
    return true;
  }

  /** Draw the story at `time` seconds. */
  draw(time: number): Moment | null {
    const story = this.story;
    const at = story && sceneAt(story, time);
    if (!story || !at) return null;
    const { scene, index, t } = at;
    const plan = this.plans[index];
    const place = this.places.get(`${scene.place}/${scene.light}`)!;
    if (this.shown !== place) {
      if (this.shown) this.shown.group.visible = false;
      place.group.visible = true;
      this.shown = place;
    }

    // Effects that change the set.
    let door = plan.door0;
    let lights = plan.dark0 ? 0 : 1;
    let black = 0;
    let flash = 0;
    let fire = 0;
    for (const e of [...scene.effects].sort((a, b) => a.t - b.t)) {
      if (t < e.t) continue;
      const u = (t - e.t) / Math.max(0.05, e.dur);
      if (e.fx === "door_open") door = Math.max(door, ease(u) * (0.85 + 0.15 * ease(u)));
      if (e.fx === "door_close") door *= 1 - ease(u * u);
      if (e.fx === "flicker" && u < 1) lights *= flicker(t, story.seed + index);
      if (e.fx === "lights_out") lights *= 1 - ease(u * 2);
      if (e.fx === "fade_out") black = Math.max(black, ease(u));
      if (e.fx === "fade_in") black = Math.max(black, 1 - ease(u));
      if (e.fx === "flash" && u < 1) flash = Math.max(flash, (1 - u) ** 2);
      if (e.fx === "lightning" && u < 1) flash = Math.max(flash, 0.55 * Math.max(0, Math.sin(u * 14)) * (1 - u));
      if (e.fx === "fire") fire = Math.max(fire, Math.min(1, u * 4) * (u < 1 ? 1 : Math.max(0, 2 - u)));
    }
    place.door?.(door);
    // A short dip to black when the place changes.
    const prev = story.scenes[index - 1], next = story.scenes[index + 1];
    if (prev && prev.place !== scene.place) black = Math.max(black, 1 - ease(t / 0.28));
    if (next && next.place !== scene.place) black = Math.max(black, 1 - ease((scene.duration - t) / 0.28));
    if (index === 0) black = Math.max(black, 1 - ease(t / 0.5));
    if (index === story.scenes.length - 1) black = Math.max(black, 1 - ease((scene.duration - t) / 0.45));

    // People.
    for (const p of this.people.values()) p.root.visible = false;
    for (const p of this.ghosts.values()) p.root.visible = false;
    const subjects: Subject[] = [];
    let n = 0;
    for (const tr of plan.tracks) {
      const p = (tr.actor.shadow ? this.ghosts : this.people).get(tr.actor.character);
      if (!p) continue;
      const line = tr.actor.shadow ? undefined : scene.lines.find((l) => l.character === tr.actor.character && t >= l.t - 0.15 && t <= l.t + l.dur + 0.25);
      const w = line ? Math.min(ease((t - line.t + 0.15) / 0.3), ease((line.t + line.dur + 0.25 - t) / 0.35)) : 0;
      const pose = poseAt(tr, t, plan.tracks, { talking: !!line, weight: w }, (c) => this.moves!.length(c));
      p.root.visible = pose.visible;
      p.root.position.set(pose.spot.x, 0, pose.spot.z);
      p.root.rotation.y = (pose.spot.yaw * Math.PI) / 180;
      p.rig.pose(pose.layers, pose.extras, pose.calm);
      if (!tr.actor.shadow) {
        const faces: Record<string, number> = {};
        const mood = moodAt(tr.actor, t);
        const quiet = 1 - 0.5 * w;
        for (const k in mood) faces[k] = mood[k as keyof typeof mood]! * 0.92 * (["laughing", "surprised", "scared", "crying"].includes(k) ? quiet : 1);
        if (line) {
          const u = (t - line.t) / line.dur;
          const env = this.loudness[line.id];
          const loud = env ? env[Math.max(0, Math.min(env.length - 1, Math.floor((t - line.t) * 50)))] : 0.55 + 0.35 * Math.abs(Math.sin(t * 11 + tr.index));
          const m = mouthAt(this.mouths.get(line.id) ?? [], u, line.dur, loud);
          for (const k in m) faces[k] = Math.max(faces[k] ?? 0, m[k as keyof typeof m]! * 0.95);
        }
        faces.blink = Math.max(faces.blink ?? 0, blink(time, story.seed * 7 + tr.index));
        p.face(faces);
        subjects.push({ track: tr, eyes: p.eyes * p.root.scale.y, seated: tr.seated !== null && !tr.segs.some((s) => s.kind === "stand" && t > s.t0) ? ease((t - Math.max(0, tr.seated) + (tr.seated < 0 ? 9 : 0)) / 1.2) : 0 });
        const sh = (this.shades[n] ??= this.newShade());
        sh.visible = pose.visible;
        sh.position.set(pose.spot.x, 0.018 + n * 0.001, pose.spot.z);
        n++;
      }
    }
    for (let i = n; i < this.shades.length; i++) this.shades[i].visible = false;

    // Camera.
    const v = viewAt(scene, t, place, subjects, story.format, story.seed + index);
    this.camera.position.copy(v.position);
    this.camera.fov = v.fov;
    this.camera.up.set(Math.sin(v.roll), Math.cos(v.roll), 0);
    this.camera.lookAt(v.look);
    this.camera.updateProjectionMatrix();

    this.lightUp(scene, place, plan, subjects, t, lights, flash, fire);
    this.weather.show(scene, time, this.camera, fire, place.marks.a, v.look);
    this.renderer.render(this.world, this.camera);
    return { scene, index, t, black, flash };
  }

  private lightUp(scene: Scene, place: Place, plan: Plan, subjects: Subject[], t: number, lights: number, flash: number, fire: number) {
    const L = LIGHT[scene.light];
    // With the lamps out, a little cold light keeps shapes readable.
    const amb = place.indoor ? 0.42 + 0.58 * lights : 1;
    this.hemi.color.set(L.sky);
    this.hemi.groundColor.set(L.floor);
    this.hemi.intensity = L.ambient * amb + flash * 2.5;
    this.world.environmentIntensity = L.env * amb;
    this.renderer.toneMappingExposure = L.exposure;
    const c = subjects[0] ? spotAt(subjects[0].track, t) : { ...place.marks.a };
    const wet = scene.weather === "rain" ? 0.55 : 1;
    this.sun.color.set(L.sun);
    this.sun.intensity = place.indoor ? 0 : L.sunPower * wet;
    this.sun.position.set(c.x + L.sunFrom[0], L.sunFrom[1], c.z + L.sunFrom[2]);
    this.sun.target.position.set(c.x, 0.6, c.z);
    // The key light stands beside the camera and follows the main person.
    const dx = this.camera.position.x - c.x, dz = this.camera.position.z - c.z;
    const a = Math.atan2(dx, dz) + 0.75;
    const top = place.indoor ? Math.min(2.6, place.room.max.y) : 3.6;
    const reach = place.id === "dark_corridor" ? 1 : place.indoor ? 2.3 : 3.6;
    this.key.color.set(L.key);
    this.key.intensity = L.keyPower * (place.indoor ? 0.12 + 0.88 * lights : 1);
    this.key.position.set(c.x + Math.sin(a) * reach, top, c.z + Math.cos(a) * reach * (place.id === "dark_corridor" ? 2.4 : 1));
    this.key.target.position.set(c.x, 1.15, c.z);
    this.key.angle = place.indoor ? 0.72 : 0.6;
    this.rim.color.set(L.rim);
    this.rim.intensity = L.rimPower * (place.indoor ? 0.35 + 0.65 * lights : 1);
    this.rim.position.set(c.x - Math.sin(a - 0.4) * 4, 3.4, c.z - Math.cos(a - 0.4) * 4);
    this.rim.target.position.set(c.x, 1.2, c.z);
    const ghost = plan.tracks.find((x) => x.actor.shadow && t >= (x.actor.from ?? 0));
    this.pool.forEach((p, i) => {
      const l = place.lamps[i];
      if (l) {
        p.color.copy(l.light.color);
        p.position.copy(l.light.position);
        p.distance = l.light.distance;
        p.intensity = l.power * lights * (scene.light === "horror" || !place.indoor ? 1 : scene.light === "day" ? 0.25 : 0.38) * (scene.light === "horror" ? 0.94 + 0.06 * wobble(t * 3, i) : 1);
        if (l.glow) l.glow.emissiveIntensity = l.glowPower * lights;
      } else p.intensity = 0;
    });
    // A cold light behind the figure in the doorway, so its outline shows.
    this.haze.visible = !!ghost;
    if (ghost) {
      const g = spotAt(ghost, t);
      const u = ease((t - (ghost.actor.from ?? 0)) / 1.2);
      this.haze.position.set(g.x + (g.x - this.camera.position.x) * 0.12, 1.25, g.z + (g.z - this.camera.position.z) * 0.12);
      this.haze.scale.set(2.3, 3.4, 1);
      this.haze.material.opacity = 0.62 * u * (0.9 + 0.1 * wobble(t * 1.5, 4));
    }
    if (ghost && place.doorAt) {
      const p = this.pool[LAMPS - 1];
      p.color.set("#6f9ae8");
      p.position.set(place.doorAt.x + 0.3, 1.7, place.doorAt.z - 2.2);
      p.distance = 7;
      p.intensity = 9 * ease((t - (ghost.actor.from ?? 0)) / 1.2);
    }
    if (fire > 0) {
      const p = this.pool[LAMPS - 1];
      p.color.set("#ff7a2a");
      p.position.set(place.marks.a.x - 1.6, 0.8, place.marks.a.z - 1.2);
      p.distance = 10;
      p.intensity = fire * (16 + 6 * wobble(t * 6, 3));
    }
    const fogColor = place.indoor ? new THREE.Color(scene.light === "horror" ? "#07090d" : "#cfcac0") : new THREE.Color(skyColor(scene.light));
    const extra = scene.weather === "fog" ? (place.indoor ? 0.09 : 0.075) : scene.weather === "smoke" ? 0.06 : scene.weather === "dust" ? 0.035 : scene.weather === "rain" ? 0.018 : 0;
    if (scene.weather === "fog" && !place.indoor) fogColor.lerp(new THREE.Color(scene.light === "day" ? "#cdd5da" : "#2b3648"), 0.6);
    if (scene.weather === "dust") fogColor.lerp(new THREE.Color("#b08a5a"), 0.6);
    const f = this.world.fog as THREE.FogExp2 | null;
    if (f) {
      f.color.copy(fogColor);
      f.density = L.fog + extra;
    } else this.world.fog = new THREE.FogExp2(fogColor, L.fog + extra);
    this.world.background = fogColor;
  }

  /** Soft dark patch under someone's feet: keeps them on the ground in any light. */
  private newShade() {
    const m = new THREE.Mesh(this.shade.geo, this.shade.mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    this.world.add(m);
    return m;
  }

  get stats() {
    return { triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, textures: this.renderer.info.memory.textures };
  }

  dispose() {
    for (const p of [...this.people.values(), ...this.ghosts.values()]) p.dispose();
    for (const p of this.places.values()) disposePlace(p);
    this.renderer.dispose();
  }
}

/** A faulty lamp: mostly on, dropping out in bursts. */
function flicker(t: number, seed: number): number {
  const k = Math.floor(t * 17);
  const r = random(seed * 131 + k)();
  return r < 0.38 ? 0.06 : r < 0.55 ? 0.5 : 1;
}

/** 0 open … 1 shut; every 2 to 6 seconds. */
function blink(t: number, seed: number): number {
  const slot = Math.floor(t / 3.6);
  const at = slot * 3.6 + 0.4 + random(seed * 53 + slot)() * 2.7;
  const d = Math.abs(t - at);
  return d < 0.085 ? 1 - ease(d / 0.085) * 0.9 : 0;
}

function blob() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.62)");
  g.addColorStop(0.5, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return { geo: new THREE.PlaneGeometry(1.05, 1.05), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }) };
}

/** Rain, drifting mist, smoke, dust in the light, and fire. Positions come from the time alone. */
class Weather {
  readonly group = new THREE.Group();
  private readonly rain: THREE.LineSegments;
  private readonly dust: THREE.Points;
  private readonly puffs: THREE.Sprite[] = [];
  private readonly flames: THREE.Sprite[] = [];
  private readonly u = { time: { value: 0 }, center: { value: new THREE.Vector3() } };
  private readonly r: number[];

  constructor() {
    const rnd = random(77);
    this.r = Array.from({ length: 400 }, () => rnd());
    const N = 1500;
    const pos = new Float32Array(N * 6), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = (rnd() - 0.5) * 16, y = rnd() * 9, z = (rnd() - 0.5) * 16;
      pos.set([x, y, z, x, y, z], i * 6);
      end.set([0, 1], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("end", new THREE.BufferAttribute(end, 1));
    this.rain = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: this.u,
        vertexShader: "attribute float end; uniform float time; uniform vec3 center; varying float a; void main(){ vec3 p=position; p.y=mod(p.y-time*11.,9.); p.x+=p.y*.05; p+=vec3(center.x,0.,center.z); p.y+=end*.34; p.x+=end*.017; a=.34*(1.-end*.8); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }",
        fragmentShader: "varying float a; void main(){ gl_FragColor=vec4(.78,.85,.95,a); }",
      }),
    );
    const M = 260;
    const dp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) dp.set([(rnd() - 0.5) * 7, rnd() * 3, (rnd() - 0.5) * 7], i * 3);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(
      dg,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
        vertexShader: "uniform float time; uniform vec3 center; varying float a; void main(){ vec3 p=position; p.x+=sin(time*.23+position.z*3.)*.35; p.y=mod(p.y+time*.035+sin(time*.3+position.x*4.)*.06,3.); p.z+=cos(time*.19+position.x*3.)*.35; p+=vec3(center.x,0.,center.z); vec4 m=viewMatrix*vec4(p,1.); float d=-m.z; a=smoothstep(.4,1.2,d)*smoothstep(6.,2.5,d)*.35; gl_PointSize=clamp(7./d,1.,5.); gl_Position=projectionMatrix*m; }",
        fragmentShader: "varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.93,.8,a*smoothstep(.5,.1,r)); }",
      }),
    );
    for (const o of [this.rain, this.dust]) {
      o.frustumCulled = false;
      o.renderOrder = 5;
      this.group.add(o);
    }
    const soft = puffPicture();
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      s.renderOrder = 4;
      this.puffs.push(s);
      this.group.add(s);
    }
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.renderOrder = 4;
      this.flames.push(s);
      this.group.add(s);
    }
  }

  show(scene: Scene, time: number, cam: THREE.Camera, fire: number, mark: { x: number; z: number }, look: THREE.Vector3) {
    this.u.time.value = time;
    this.u.center.value.copy(look);
    this.rain.visible = scene.weather === "rain" && !["dark_corridor", "haunted_house", "bedroom", "living_room", "kitchen", "office", "school", "hospital", "gym", "news_studio"].includes(scene.place);
    this.dust.visible = scene.weather === "dust" || scene.light === "horror";
    const misty = scene.weather === "fog" || scene.weather === "smoke";
    const color = scene.weather === "smoke" ? "#3a3a3c" : scene.light === "day" ? "#e6ebee" : "#7f93ad";
    this.puffs.forEach((s, i) => {
      s.visible = misty;
      if (!misty) return;
      const [a, b, c] = [this.r[i * 3], this.r[i * 3 + 1], this.r[i * 3 + 2]];
      const x = ((a * 12 + time * (0.12 + b * 0.12)) % 12) - 6;
      s.position.set(look.x + x, 0.25 + b * (scene.weather === "smoke" ? 2 : 0.7), look.z - 3.5 + c * 5);
      s.scale.set(4 + c * 3, 1.6 + a * 1.2, 1);
      s.material.color.set(color);
      s.material.opacity = 0.16 * Math.min(1, (6 - Math.abs(x)) / 1.5) * Math.min(1, s.position.distanceTo(cam.position) / 2);
    });
    this.flames.forEach((s, i) => {
      s.visible = fire > 0.01;
      if (!s.visible) return;
      const life = 0.75 + this.r[i] * 0.5;
      const u = (time / life + this.r[i + 50]) % 1;
      s.position.set(mark.x - 1.6 + (this.r[i + 100] - 0.5) * 0.7 * (1 - u * 0.6) + Math.sin(time * 5 + i) * 0.04, 0.1 + u * 1.25, mark.z - 1.2 + (this.r[i + 150] - 0.5) * 0.4);
      s.scale.setScalar((0.55 - 0.4 * u) * (0.6 + 0.4 * fire));
      s.material.color.setHSL(0.09 - 0.07 * u, 1, 0.5 - 0.2 * u);
      s.material.opacity = fire * 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.08));
    });
  }
}

function puffPicture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
