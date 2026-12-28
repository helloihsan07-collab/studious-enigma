import * as THREE from "three";
import { Motes, crescentMoon, lightShaft } from "../jar/sets";
import { Actor, type Pose } from "../oath/actor";
import { M, V, coin, ell, hash, lamp, mesh } from "../oath/props";
import { rug } from "../oath/sets";
import { Stage, clamp01, lerp } from "../oath/stage";
import { LanternString, TreasureJar, breadBasket, coinHeap, deed, goldMat, oliveTree, spade } from "./props";
import { Cutaway, Grove } from "./sets";

/** The cast, props and places of "Hidden Gold", on top of everything the first film can stage. */
export class GoldStage extends Stage {
  readonly grove = new Grove();
  readonly cut = new Cutaway();
  readonly jar = new TreasureJar();
  readonly tool = spade();
  readonly deed = deed();
  readonly basket = breadBasket();
  readonly heap = coinHeap(0.85, 0.5, 520);
  readonly sapling = oliveTree(6, { leaves: 520, roots: false, gold: true });
  readonly moon = crescentMoon(1.9);
  readonly mat = rug("red", 2.3, 1.5);
  readonly lamp = lamp();
  readonly bench = new THREE.Group();
  readonly shafts = new THREE.Group();
  readonly courtLights: LanternString[] = [];
  readonly gateLights: LanternString[] = [];
  readonly alms = coin(0.07);
  readonly seller = new Actor({ kind: "man", skin: 0xa9683f, hair: 0x8f877b, vest: 0x2f63a8, skirt: 0xece0c6, sash: 0x2f7d5a, turban: 0xe2b45a, cap: 0x2f7d5a, scale: 1.02 });
  readonly elder = new Actor({ kind: "man", skin: 0xb98258, hair: 0xefeae0, vest: 0x2f6a58, shirt: 0xf8f2e4, skirt: 0xd9ceb6, sash: 0xb98a3a, turban: 0xeee5d2, cap: 0x2f6a58, robe: true, longBeard: true });
  readonly groom = new Actor({ kind: "man", skin: 0xb5754a, vest: 0xf4e6c4, shirt: 0xffffff, skirt: 0xe8c670, sash: 0xb4472c, turban: 0xffffff, cap: 0xd9a93f, scale: 0.97 });
  readonly bride = new Actor({ kind: "woman", skin: 0xc98f64, cloth: 0xc4283c, dress: 0xe9b84a, scale: 0.93 });
  readonly rich = new Actor({ kind: "man", vest: 0x6d2a8c, shirt: 0xffe9a8, skirt: 0xe0a92e, sash: 0xc4283c, turban: 0xfff2c4, cap: 0x6d2a8c });
  readonly girls = [new Actor({ kind: "woman", skin: 0xc98f64, cloth: 0xd9772e, dress: 0x2f6fa8, scale: 0.62 }), new Actor({ kind: "woman", skin: 0xa9683f, cloth: 0x7a4aa0, dress: 0x2f7d5a, scale: 0.55 })];
  private clods: THREE.InstancedMesh;
  private sparks: THREE.InstancedMesh;
  private dustMotes = new Motes(150, V(0, 1.9, -0.6), V(6, 3.6, 7), 0xffe2a8, 0.03, 2.2);
  private fireflies = new Motes(60, V(-2, 1.2, -0.5), V(9, 2.4, 7), 0xd8ff7a, 0.02, 4.5);
  private goldMotes = new Motes(70, V(0, 1, 0), V(1.3, 1.6, 1.3), 0xffc04a, 0.22, 3.4);
  private mine: THREE.Object3D[];
  private cast: Actor[];

  constructor() {
    super();
    const w = M(0x8a5a34, 0.85);
    this.bench.add(mesh(new THREE.BoxGeometry(1.5, 0.07, 0.62), w, 0, 0.42, 0));
    for (const x of [-0.62, 0.62]) for (const z of [-0.22, 0.22]) this.bench.add(mesh(new THREE.BoxGeometry(0.08, 0.4, 0.08), w, x, 0.2, z));
    this.bench.traverse((o) => (o.castShadow = o.receiveShadow = true));
    for (const [x, r, k] of [[-0.7, 0.42, 0.11], [0.55, 0.55, 0.13], [1.7, 0.4, 0.09]] as const) {
      const s = lightShaft(7.5, r, 0xffd79a, k);
      s.position.set(x - 1.6, 4.2, -4.6);
      s.rotation.set(-0.95, 0, 0.3);
      this.shafts.add(s);
    }
    // What he might have worn
    const gold = goldMat();
    this.rich.head.add(ell(0.05, 0.065, 0.03, M(0xd01f3c, 0.15, { emissive: 0x50040c }), 0, 0.27, 0.235, 16));
    const ring = mesh(new THREE.TorusGeometry(0.06, 0.014, 10, 24), gold, 0, 0.27, 0.23);
    ring.scale.y = 1.25;
    this.rich.head.add(ring);
    const plume = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.32, 0.22), V(0.02, 0.5, 0.2), V(0.1, 0.62, 0.12), V(0.2, 0.6, 0.06)]), 20, 0.026, 8), M(0x1d8f93, 0.7));
    this.rich.head.add(plume, ell(0.05, 0.07, 0.02, M(0x2fb3a8, 0.6), 0.2, 0.59, 0.06, 14));
    for (let i = 0; i < 3; i++) {
      const n = mesh(new THREE.TorusGeometry(0.1 + i * 0.022, 0.012, 8, 30), gold, 0, 0.2 - i * 0.035, 0.115 + i * 0.01);
      n.rotation.x = 1.15;
      this.rich.torso.add(n);
    }
    const T = V(0, 3.0, -3.7);
    const at = [V(-5.3, 2.75, -2.5), V(5.3, 2.75, -2.3), V(-5.3, 2.75, 1.6), V(5.3, 2.75, 1.8), V(-3.2, 3.0, 5.6), V(3.2, 3.0, 5.6)];
    at.forEach((p, i) => this.courtLights.push(new LanternString(T, p, 0.45, i < 2 ? 7 : 10, i)));
    this.courtLights.push(new LanternString(V(-5.3, 3.5, 3.6), V(5.3, 3.5, 3.6), 0.5, 12, 3, 0.13), new LanternString(V(-5.3, 3.3, -0.4), V(5.3, 3.3, -0.4), 0.42, 12, 1, 0.13));
    this.gateLights.push(new LanternString(V(-5.4, 3.3, 7.3), V(2.8, 3.3, 7.3), 0.42, 11, 2, 0.12), new LanternString(V(-5.6, 3.5, 8.8), V(2.6, 3.4, 8.8), 0.5, 10, 4, 0.12));

    this.clods = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M(0x7a4e2c, 1), 90);
    this.clods.castShadow = true;
    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 0.7) }), 70);
    this.clods.frustumCulled = this.sparks.frustumCulled = false;
    this.cast = [this.seller, this.elder, this.groom, this.bride, this.rich, ...this.girls];
    const lights = [...this.courtLights, ...this.gateLights].map((l) => l.group);
    this.mine = [
      this.grove.group, this.cut.group, this.jar.group, this.tool, this.deed, this.basket, this.heap, this.sapling, this.moon, this.mat, this.lamp, this.bench, this.shafts, this.alms, this.clods, this.sparks,
      this.dustMotes.points, this.fireflies.points, this.goldMotes.points, ...lights, ...this.cast.map((a) => a.root),
    ];
    this.scene.add(...this.mine);
  }

  override begin(t: number): void {
    super.begin(t);
    this.mine.forEach((o) => (o.visible = false));
    this.grove.near.visible = false;
    [this.jar.group, this.tool, this.deed, this.basket, this.sapling, this.alms, this.heap].forEach((o) => o.scale.setScalar(1));
    // An unused jar must not light the scene
    this.jar.set({ open: 0, glow: 0 });
  }

  /** Poses a figure so its hands meet points in the world. */
  grab(a: Actor, p: Pose, L: THREE.Vector3 | null, R: THREE.Vector3 | null, phase = 0): void {
    this.act(a, p, phase);
    a.root.updateMatrixWorld(true);
    const local = (v: THREE.Vector3) => a.torso.worldToLocal(v.clone()).toArray() as [number, number, number];
    this.act(a, { ...p, ...(L ? { L: local(L) } : {}), ...(R ? { R: local(R) } : {}) }, phase);
  }

  /** Someone hugging the jar in front of them. */
  carry(a: Actor, p: Pose, phase = 0, out = 0, k = 0.85): void {
    this.act(a, { L: [0.25, 0.0, 0.33 + out], R: [-0.25, 0.0, 0.33 + out], curl: 0.5, ...p }, phase);
    a.root.updateMatrixWorld(true);
    this.put(this.jar.group, a.torso.localToWorld(V(0, -0.27, 0.42 + out)), 0, a.root.rotation.y, 0, k);
  }

  /** Lays the spade along a line; returns the two places to hold it. */
  hold(grip: THREE.Vector3, tip: THREE.Vector3, roll = 0): [THREE.Vector3, THREE.Vector3] {
    const d = tip.clone().sub(grip).normalize();
    this.tool.visible = true;
    this.tool.position.copy(grip);
    this.tool.quaternion.setFromUnitVectors(V(0, 1, 0), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), roll));
    return [grip.clone(), grip.clone().addScaledVector(d, 0.4)];
  }

  /** Lumps of soil tossed at the given moments. */
  toss(throws: number[], from: THREE.Vector3, to: THREE.Vector3): void {
    this.clods.visible = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const n = Math.floor(90 / Math.max(1, throws.length));
    for (let i = 0; i < 90; i++) {
      const T = throws[Math.floor(i / n)];
      const age = T === undefined ? -1 : this.t - T - hash(i, 5) * 0.08;
      const life = 0.5 + hash(i, 6) * 0.2;
      const u = age / life;
      const s = u < 0 ? 0 : (0.01 + hash(i, 7) ** 2 * 0.026) * (u > 1 ? 0.9 : 1);
      const k = clamp01(u);
      const p = V(lerp(from.x + (hash(i, 8) - 0.5) * 0.2, to.x + (hash(i, 1) - 0.5) * 0.8, k), lerp(from.y, 0.02, k) + 4 * (0.28 + hash(i, 2) * 0.4) * k * (1 - k), lerp(from.z + (hash(i, 9) - 0.5) * 0.2, to.z + (hash(i, 3) - 0.5) * 0.7, k));
      q.setFromEuler(new THREE.Euler(k * 7 + i, k * 5, i));
      this.clods.setMatrixAt(i, m.compose(p, q, V(s * 1.3, s, s)));
    }
    this.clods.instanceMatrix.needsUpdate = true;
  }

  /** A burst of golden glints that started `age` seconds ago. */
  burst(c: THREE.Vector3, age: number, reach = 1, size = 1): void {
    if (age < 0 || age > 1.1) return;
    this.sparks.visible = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 70; i++) {
      const a = i * 2.4;
      const y = hash(i, 14) * 1.6 - 0.5;
      const r = reach * (0.35 + hash(i, 15) * 0.65) * (1 - (1 - age / 1.1) ** 3);
      const s = 0.015 * size * (1 - age / 1.1) * (0.5 + hash(i, 16));
      q.setFromEuler(new THREE.Euler(age * 6 + i, i, age * 5));
      this.sparks.setMatrixAt(i, m.compose(V(c.x + Math.cos(a) * r, c.y + y * r * 0.8 - age * age * 0.35, c.z + Math.sin(a) * r), q, V(s, s * 1.8, s)));
    }
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  motes(kind: "dust" | "fireflies" | "gold", amount: number, at?: THREE.Vector3, size = 1): void {
    const o = kind === "dust" ? this.dustMotes : kind === "fireflies" ? this.fireflies : this.goldMotes;
    o.points.visible = amount > 0.01;
    o.update(this.t, amount);
    if (at) o.points.position.copy(at);
    o.points.scale.setScalar(size);
  }

  /** Crescent in the sky, facing the lens. Call after shoot(). */
  crescent(x: number, y: number, z: number, size: number): void {
    this.moon.visible = true;
    this.moon.position.set(x, y, z);
    this.moon.scale.setScalar(size);
    this.moon.lookAt(this.cam.position);
  }

  strings(which: LanternString[], lit: (u: number) => number): void {
    which.forEach((s) => {
      s.group.visible = true;
      s.update(this.t, lit);
    });
  }
}
