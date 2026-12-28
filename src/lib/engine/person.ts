/** A story character on the stage: the model file, their look, face and body. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import type { Look } from "@/lib/story/types";
import { Rig, type Moves } from "./moves";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map<string, Promise<THREE.Group>>();

/** A model file, loaded once and shared. */
export function loadModel(path: string): Promise<THREE.Group> {
  let p = files.get(path);
  if (!p) {
    p = loader.loadAsync(path).then((g) => g.scene);
    p.catch(() => files.delete(path));
    files.set(path, p);
  }
  return p;
}

export class Person {
  readonly root = new THREE.Group();
  readonly rig: Rig;
  readonly head: THREE.Object3D;
  /** Eye height in metres. */
  readonly eyes: number;
  private readonly faces: { infl: number[]; dict: Record<string, number> }[] = [];
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  private readonly shadowMat = new THREE.MeshBasicMaterial({ color: "#020203" });

  private constructor(model: THREE.Object3D, moves: Moves, look: Look) {
    this.root.add(model);
    const seen = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const fringes: THREE.SkinnedMesh[] = [];
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      const old = m.material as THREE.MeshStandardMaterial;
      let mat = seen.get(old);
      if (!mat) {
        mat = old.clone();
        seen.set(old, mat);
        this.mats.push(mat);
      }
      m.material = mat;
      m.userData.own = mat;
      const n = mat.name;
      const soft = /^(brows|lashes|beard|glasses)/.test(n);
      m.castShadow = !soft;
      m.receiveShadow = true;
      if (n.startsWith("hair:")) {
        m.visible = n === `hair:${look.hair}`;
        mat.color.set(look.hairColor);
        // Cut out, with soft edges from the picture's smoothing: hair sorts correctly and stays cheap.
        mat.transparent = false;
        mat.alphaTest = 0.6;
        mat.side = THREE.DoubleSide;
        if (m.visible) fringes.push(m);
      } else if (soft) {
        mat.transparent = true;
        mat.depthWrite = false;
        mat.side = THREE.DoubleSide;
        m.renderOrder = 2;
        if (n === "brows" || n === "beard") mat.color.set(look.hairColor).multiplyScalar(0.8);
        if (n === "beard") m.visible = false;
        if (n === "glasses") m.visible = look.glasses;
      } else if (n === "top") mat.color.set(look.top);
      else if (n === "bottom") mat.color.set(look.bottom);
      else if (n === "skin") mat.color.set(look.skin);
      if (m.morphTargetDictionary && m.morphTargetInfluences) this.faces.push({ infl: m.morphTargetInfluences, dict: m.morphTargetDictionary });
    });
    // A second, blended layer gives the hair soft ends around the solid part.
    for (const m of fringes) {
      const f = m.clone();
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.alphaTest = 0.02;
      mat.transparent = true;
      mat.depthWrite = false;
      f.material = mat;
      f.userData = { own: mat };
      f.castShadow = false;
      f.frustumCulled = false;
      f.renderOrder = 3;
      this.mats.push(mat);
      m.parent!.add(f);
    }
    this.rig = new Rig(model, moves);
    let head: THREE.Object3D = model;
    model.traverse((o) => {
      if (o.name.toLowerCase() === "head") head = o;
    });
    this.head = head;
    this.eyes = head.getWorldPosition(new THREE.Vector3()).y + 0.09;
    this.root.scale.setScalar(look.height);
  }

  static async load(look: Look, moves: Moves): Promise<Person> {
    const file = await loadModel(`/models/people/${look.model}.glb`);
    return new Person(cloneSkinned(file), moves, look);
  }

  /** Face shapes by name, 0–1; the ones not named go back to 0. */
  face(shapes: Record<string, number>) {
    for (const f of this.faces) for (const k in f.dict) f.infl[f.dict[k]] = Math.min(1, Math.max(0, shapes[k] ?? 0));
  }

  /** A dark figure: a shadow or a ghost. */
  asShadow(on: boolean) {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = on ? this.shadowMat : (m.userData.own as THREE.Material);
    });
  }

  dispose() {
    this.root.removeFromParent();
    this.mats.forEach((m) => m.dispose());
    this.shadowMat.dispose();
  }
}
