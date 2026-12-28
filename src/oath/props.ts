import * as THREE from "three";
import { clamp01, lerp, mulberry32, shadowed, smooth } from "../jar/util";
import { cushionTexture, featherTexture, impTexture, leafSpray, palmFrond, puppetFace, stripes, timber } from "./textures";

const M = (color: number, rough = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
};
const ell = (rx: number, ry: number, rz: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 24) => {
  const o = mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), m, x, y, z);
  o.scale.set(rx, ry, rz);
  return o;
};
const between = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, m: THREE.Material) => {
  const o = mesh(new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 12), m);
  o.position.copy(a).lerp(b, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return o;
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- cushions

export function cushionGeo(w = 0.62, h = 0.17, d = 0.42): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 28, 16);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = Math.max(Math.abs(x), Math.abs(z), 1e-4) / Math.max(1e-4, Math.hypot(x, z));
    const q = Math.pow(Math.hypot(x, z), 0.75) / Math.max(1e-4, Math.hypot(x, z));
    const corner = 1 / lerp(1, n, 0.82);
    const X = x * q * corner;
    const Z = z * q * corner;
    p.setXYZ(i, (X * w) / 2, (y * h) / 2, (Z * d) / 2);
    uv.setXY(i, X * 0.5 + 0.5, Z * 0.5 + 0.5);
  }
  g.computeVertexNormals();
  return g;
}

const cushionMats: Record<string, THREE.MeshStandardMaterial> = {};
export const cushionMat = (kind: "orange" | "teal", v: number) => (cushionMats[kind + v] ??= new THREE.MeshStandardMaterial({ map: cushionTexture(kind, v), roughness: 0.85 }));
export const cushion = (kind: "orange" | "teal", v = 0, w = 0.62, h = 0.17, d = 0.42) => shadowed(new THREE.Mesh(cushionGeo(w, h, d), cushionMat(kind, v)));

export interface Xf {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s?: number;
}

/** Many cushions, drawn as six instanced batches; each is placed by a function of its index. */
export class CushionField {
  readonly group = new THREE.Group();
  /** Cushions closer than this to `eye` are dropped so none can block the lens. */
  eye: THREE.Vector3 | null = null;
  clear = 1.7;
  /** When set, cushions crossing the line from the lens to this point shrink out of the way. */
  subject: THREE.Vector3 | null = null;
  private batches: { mesh: THREE.InstancedMesh; ids: number[] }[] = [];
  constructor(readonly count: number, kindOf: (i: number) => "orange" | "teal", w = 0.62, h = 0.17, d = 0.42) {
    const geo = cushionGeo(w, h, d);
    for (const kind of ["orange", "teal"] as const)
      for (let v = 0; v < 3; v++) {
        const ids: number[] = [];
        for (let i = 0; i < count; i++) if (kindOf(i) === kind && (i * 7 + Math.floor(i / 5)) % 3 === v) ids.push(i);
        if (!ids.length) continue;
        const m = new THREE.InstancedMesh(geo, cushionMat(kind, v), ids.length);
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        this.group.add(m);
        this.batches.push({ mesh: m, ids });
      }
  }
  set(f: (i: number) => Xf | null) {
    const mt = new THREE.Matrix4();
    const one = new THREE.Vector3();
    for (const b of this.batches) {
      b.ids.forEach((id, k) => {
        const x = f(id);
        let fade = 1;
        if (x && this.eye) {
          const d = x.p.distanceTo(this.eye);
          fade = smooth(this.clear - 0.2, this.clear + 0.1, d);
          if (this.subject) {
            const L = this.subject.clone().sub(this.eye);
            const u = clamp01(x.p.clone().sub(this.eye).dot(L) / L.lengthSq());
            if (u < 0.93) fade *= smooth(0.42, 0.62, x.p.distanceTo(L.multiplyScalar(u).add(this.eye)));
          }
        }
        if (x && fade > 0.01) mt.compose(x.p, x.q, one.setScalar((x.s ?? 1) * fade));
        else mt.makeScale(0, 0, 0);
        b.mesh.setMatrixAt(k, mt);
      });
      b.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

const hash = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const WALL = { cols: 14, rows: 9, z0: -3.1, dz: 0.61, dy: 0.142 };
const WALL_N = WALL.cols * WALL.rows * 2;

/** The cushion wall: orange on his side (x < 0), teal on hers. */
export class CushionWall {
  readonly field = new CushionField(WALL_N, (i) => (i < WALL_N / 2 ? "orange" : "teal"), 0.44, 0.17, 0.64);
  readonly group = this.field.group;
  /**
   * built: how much of each side is stacked. falls: seconds since the burst (or < 0), per side if given a pair.
   * origins: where the burst starts. only: restrict to one side.
   */
  update(built: [number, number], falls: number | [number, number] = -1, origins: THREE.Vector3 | [THREE.Vector3, THREE.Vector3] = new THREE.Vector3(-1, 0.6, 0), only?: 0 | 1, power = 1) {
    const half = WALL_N / 2;
    this.field.set((i) => {
      const side = i < half ? 0 : 1;
      if (only !== undefined && only !== side) return null;
      const fall = Array.isArray(falls) ? falls[side] : falls;
      const origin = Array.isArray(origins) ? origins[side] : origins;
      const n = i % half;
      const row = Math.floor(n / WALL.cols);
      const col = n % WALL.cols;
      const order = (row * WALL.cols + (row % 2 ? WALL.cols - 1 - col : col)) / half;
      const age = (built[side] - order) * 14;
      if (age <= 0) return null;
      const x = side ? 0.225 : -0.225;
      const base = new THREE.Vector3(x + (hash(i, 1) - 0.5) * 0.05, 0.09 + row * WALL.dy, WALL.z0 + (col + (row % 2) * 0.35) * WALL.dz);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(i, 2) - 0.5) * 0.06, (hash(i, 3) - 0.5) * 0.12, (hash(i, 4) - 0.5) * 0.1));
      base.y += Math.max(0, 1 - age) ** 2 * 0.8;
      if (fall >= 0) {
        const d = base.distanceTo(origin);
        const tt = Math.max(0, fall - d * 0.07) * 1.05;
        if (tt > 0) {
          const v = base.clone().sub(origin).setY(0).normalize().multiplyScalar((1.2 + hash(i, 5) * 2.2) * power);
          v.x += (hash(i, 6) - 0.5) * 2.4;
          v.z += (hash(i, 7) - 0.5) * 1.6;
          const vy = (1.0 + hash(i, 8) * 2.4) * power;
          const floor = 0.09 + hash(i, 9) * 0.22 * (row / WALL.rows);
          const land = (vy + Math.sqrt(vy * vy + 2 * 6.5 * Math.max(0.01, base.y - floor))) / 6.5;
          const ta = Math.min(tt, land);
          base.addScaledVector(v, ta + (tt > land ? 0.12 * (1 - Math.exp(-(tt - land) * 5)) : 0));
          base.y = Math.max(floor, base.y + vy * ta - 3.25 * ta * ta);
          const spin = ta / land;
          const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(i, 10) - 0.5) * 0.5, hash(i, 11) * 6, (hash(i, 12) - 0.5) * 0.5));
          const tumble = new THREE.Quaternion().setFromEuler(new THREE.Euler(spin * 6 * (hash(i, 13) - 0.5) * 2, 0, spin * 5 * (hash(i, 14) - 0.5) * 2));
          q.slerp(flat, smooth(0, 1, spin));
          if (spin < 1) q.multiply(tumble.slerp(new THREE.Quaternion(), smooth(0.6, 1, spin)));
        }
      }
      return { p: base, q };
    });
  }
}

/** Drifting feathers from the pillow fight. */
export class Feathers {
  eye: THREE.Vector3 | null = null;
  readonly mesh: THREE.InstancedMesh;
  constructor(readonly count: number, readonly size = new THREE.Vector3(9, 4.5, 9)) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: featherTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x554f44 }), count);
    this.mesh.frustumCulled = false;
  }
  update(t: number, amount: number, center = new THREE.Vector3(0, 0, 0), settle = 0) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    this.mesh.visible = amount > 0;
    for (let i = 0; i < this.count; i++) {
      const on = hash(i, 21) < amount;
      const fallen = hash(i, 22) < settle;
      const sp = 0.35 + hash(i, 23) * 0.4;
      const y = fallen ? 0.02 : (((hash(i, 24) * this.size.y - t * sp) % this.size.y) + this.size.y) % this.size.y;
      p.set((hash(i, 25) - 0.5) * this.size.x + (fallen ? 0 : Math.sin(t * 1.3 + i) * 0.35), y, (hash(i, 26) - 0.5) * this.size.z + (fallen ? 0 : Math.cos(t * 1.1 + i * 2) * 0.3)).add(center);
      if (fallen) q.setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.1, 0, hash(i, 27) * 6));
      else q.setFromEuler(new THREE.Euler(Math.sin(t * 2 + i) * 1.1, t * 0.8 + i, Math.cos(t * 1.7 + i) * 0.9));
      const near = this.eye ? smooth(1.3, 1.8, p.distanceTo(this.eye)) : 1;
      s.setScalar(on ? (0.6 + hash(i, 28) * 0.6) * near : 0);
      this.mesh.setMatrixAt(i, m.compose(p, q, s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Shadow imp: a painted silhouette that dances on a wall. */
export class Imp {
  readonly mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: impTexture(), transparent: true, opacity: 0.8, depthWrite: false }));
  place(x: number, y: number, z: number, ry: number, size: number, t: number, mood = 1): void {
    const m = this.mesh;
    m.visible = true;
    const hop = Math.abs(Math.sin(t * 5.2));
    m.position.set(x, y + size * 0.5 + hop * 0.07 * size * mood, z);
    m.rotation.set(0, ry, Math.sin(t * 5.2) * 0.1 * mood);
    m.scale.set(size * (1 + 0.04 * hop), size * (1 - 0.05 * hop), 1);
  }
}

// ---------------------------------------------------------------- animals

export class Goat {
  readonly root = new THREE.Group();
  readonly neck = new THREE.Group();
  readonly head = new THREE.Group();
  readonly hat = cushion("teal", 0, 0.56, 0.17, 0.4);
  private ears: THREE.Object3D[] = [];
  private jaw: THREE.Mesh;
  constructor() {
    const w = M(0xf4efe4, 0.95);
    const pink = M(0xd9a48c, 0.8);
    const dark = M(0x2a1d16, 0.5);
    const horn = M(0xb09468, 0.7);
    const patch = M(0xb98a68, 0.95);
    // Sitting like a dog: rump down, chest up.
    this.root.add(ell(0.17, 0.2, 0.24, w, 0, 0.2, -0.16));
    const chest = ell(0.135, 0.29, 0.15, w, 0, 0.37, 0.02);
    chest.rotation.x = 0.32;
    this.root.add(chest, ell(0.1, 0.1, 0.12, patch, 0.09, 0.3, -0.2));
    for (const s of [1, -1]) {
      this.root.add(between(V(s * 0.075, 0.34, 0.1), V(s * 0.075, 0.03, 0.15), 0.034, 0.045, w), ell(0.036, 0.03, 0.05, dark, s * 0.075, 0.025, 0.165));
      this.root.add(ell(0.075, 0.11, 0.16, w, s * 0.15, 0.12, -0.08), ell(0.04, 0.03, 0.08, dark, s * 0.17, 0.025, 0.1));
    }
    const tail = ell(0.04, 0.09, 0.04, w, 0, 0.26, -0.4);
    tail.rotation.x = -0.7;
    this.root.add(tail);
    this.neck.position.set(0, 0.55, 0.05);
    this.root.add(this.neck);
    this.neck.add(between(V(0, -0.06, -0.01), V(0, 0.22, 0.05), 0.1, 0.065, w));
    this.head.position.set(0, 0.26, 0.06);
    this.neck.add(this.head);
    const skull = ell(0.083, 0.09, 0.11, w);
    this.head.add(skull);
    const muzzle = ell(0.056, 0.058, 0.11, w, 0, -0.055, 0.12);
    muzzle.rotation.x = 0.35;
    this.head.add(muzzle, ell(0.04, 0.028, 0.03, pink, 0, -0.075, 0.215));
    this.jaw = ell(0.04, 0.024, 0.075, w, 0, -0.112, 0.12);
    this.head.add(this.jaw);
    const beard = mesh(new THREE.ConeGeometry(0.028, 0.12, 8), w, 0, -0.18, 0.12);
    beard.rotation.x = Math.PI;
    this.head.add(beard);
    const amber = M(0xe5a824, 0.25);
    for (const s of [1, -1]) {
      this.head.add(ell(0.026, 0.026, 0.02, amber, s * 0.068, 0.02, 0.066, 14));
      const pu = mesh(new THREE.BoxGeometry(0.022, 0.008, 0.012), dark, s * 0.075, 0.02, 0.082);
      pu.rotation.y = s * 0.5;
      this.head.add(pu);
      const ear = new THREE.Group();
      ear.position.set(s * 0.075, 0.03, 0);
      ear.add(ell(0.085, 0.022, 0.04, w, s * 0.075, 0, 0), ell(0.062, 0.014, 0.028, pink, s * 0.078, 0.003, 0.016));
      this.head.add(ear);
      this.ears.push(ear);
      const h = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.035, 0.07, 0), V(s * 0.05, 0.15, -0.02), V(s * 0.065, 0.2, -0.08)]), 10, 0.017, 7), horn);
      this.head.add(h);
    }
    this.hat.position.set(0, 0.2, 0.0);
    this.head.add(this.hat);
    shadowed(this.root);
  }
  at(x: number, z: number, ry: number, t: number, hat = true, y = 0): this {
    this.root.visible = true;
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, ry, 0);
    this.hat.visible = hat;
    this.hat.rotation.set(0, 0.15, Math.sin(t * 1.4) * 0.05);
    this.head.rotation.set(0.1 + Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.7) * 0.12, 0);
    this.jaw.position.set(Math.sin(t * 7) * 0.01, -0.112 - Math.abs(Math.sin(t * 7)) * 0.008, 0.12);
    this.ears.forEach((e, i) => (e.rotation.z = (i ? 1 : -1) * (0.25 + 0.3 * Math.max(0, Math.sin(t * 1.9 + i * 2)) ** 8)));
    return this;
  }
}

export class Hen {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  constructor(rooster = false) {
    const c = M(rooster ? 0x9a3f1e : 0xc4622a, 0.9);
    const red = M(0xd02a1e, 0.7);
    const yel = M(0xe8a92c, 0.6);
    const tail = M(rooster ? 0x145a5c : 0x8a3c1a, 0.7);
    this.root.add(ell(0.11, 0.12, 0.17, c, 0, 0.24, 0));
    const chest = ell(0.09, 0.12, 0.1, M(rooster ? 0xc8662a : 0xd27a3a, 0.9), 0, 0.29, 0.09);
    this.root.add(chest);
    for (const s of [1, -1]) {
      const wing = ell(0.03, 0.08, 0.13, M(rooster ? 0x5e2a16 : 0xa84e20, 0.9), s * 0.1, 0.25, -0.03);
      this.root.add(wing, between(V(s * 0.045, 0.15, 0.02), V(s * 0.045, 0.0, 0.03), 0.01, 0.01, yel));
      this.root.add(ell(0.03, 0.008, 0.045, yel, s * 0.045, 0.008, 0.05, 10));
    }
    for (let i = 0; i < (rooster ? 7 : 4); i++) {
      const a = (i - 3) * 0.14;
      const L = rooster ? 0.25 : 0.15;
      const f = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.28, -0.12), V(a * 0.4, 0.28 + L * 0.8, -0.2 - L * 0.25), V(a, 0.28 + L * (0.75 - i * 0.05), -0.22 - L * 0.95)]), 10, 0.022, 6), tail);
      this.root.add(f);
    }
    this.head.position.set(0, 0.42, 0.13);
    this.root.add(this.head);
    this.head.add(ell(0.055, 0.075, 0.055, c, 0, -0.04, -0.01), ell(0.05, 0.05, 0.055, c));
    const beak = mesh(new THREE.ConeGeometry(0.018, 0.055, 8), yel, 0, -0.005, 0.07);
    beak.rotation.x = Math.PI / 2;
    this.head.add(beak, ell(0.016, 0.028, 0.012, red, 0, -0.045, 0.055, 10));
    for (let i = 0; i < 3; i++) this.head.add(ell(0.01, rooster ? 0.034 : 0.022, 0.02, red, 0, 0.055, 0.03 - i * 0.03, 10));
    for (const s of [1, -1]) this.head.add(ell(0.009, 0.011, 0.009, M(0x0c0806, 0.2), s * 0.043, 0.01, 0.025, 8));
    shadowed(this.root);
  }
  at(x: number, z: number, ry: number, t: number, y = 0): this {
    this.root.visible = true;
    const peck = Math.max(0, Math.sin(t * 2.3 + x * 3)) ** 6;
    this.root.position.set(x, y, z);
    this.root.rotation.set(peck * 0.5, ry, 0);
    this.head.rotation.x = Math.sin(t * 6 + x) * 0.08;
    this.head.position.z = 0.13 + Math.sin(t * 6 + x) * 0.012;
    return this;
  }
}

export class Bird {
  readonly root = new THREE.Group();
  private wings: THREE.Object3D[] = [];
  constructor() {
    const b = M(0x4a5fb8, 0.7);
    this.root.add(ell(0.07, 0.075, 0.13, b), ell(0.052, 0.052, 0.055, b, 0, 0.09, 0.1), ell(0.055, 0.055, 0.09, M(0x9aa8e0, 0.8), 0, -0.02, 0.04));
    const tail = ell(0.04, 0.012, 0.12, M(0x33438c, 0.7), 0, 0.01, -0.2);
    const beak = mesh(new THREE.ConeGeometry(0.012, 0.045, 8), M(0xe0902a, 0.5), 0, 0.085, 0.17);
    beak.rotation.x = Math.PI / 2;
    this.root.add(tail, beak);
    for (const s of [1, -1]) {
      this.root.add(ell(0.009, 0.009, 0.009, M(0x080808, 0.2), s * 0.042, 0.1, 0.125, 8));
      const w = new THREE.Group();
      w.position.set(s * 0.05, 0.03, 0);
      w.add(ell(0.15, 0.012, 0.075, M(0x3a4ca0, 0.7), s * 0.14, 0, -0.01));
      this.root.add(w);
      this.wings.push(w);
    }
    shadowed(this.root);
  }
  flap(t: number, amt: number) {
    this.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * lerp(-1.35, Math.sin(t * 26) * 0.8, amt)));
  }
}

// ---------------------------------------------------------------- hero props

export function burntBread(): THREE.Group {
  const g = new THREE.Group();
  const brass = M(0xc9962f, 0.32, { metalness: 0.85 });
  const plate = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.27, 0.025], [0.3, 0.045], [0.29, 0.05], [0.2, 0.015], [0, 0.012]].map(([a, b]) => new THREE.Vector2(a, b)), 48), brass);
  g.add(plate);
  const geo = new THREE.SphereGeometry(1, 40, 24);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = Math.sin(x * 9 + Math.sin(z * 7) * 2) * Math.sin(z * 8 + y * 5 + Math.sin(x * 5));
    const k = 1 + 0.06 * n;
    p.setXYZ(i, x * 0.19 * k, 0.075 + y * 0.085 * k, z * 0.15 * k);
    const ember = Math.abs(n) < 0.035 && y > 0.1;
    (ember ? new THREE.Color(1.15, 0.17, 0.0) : new THREE.Color(0x1d1816)).toArray(col, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
  return shadowed(g);
}

export function coin(r = 0.12): THREE.Group {
  const g = new THREE.Group();
  const gold = M(0xe0ac34, 0.3, { metalness: 0.9, emissive: 0x3a2400 });
  const c = mesh(new THREE.CylinderGeometry(r, r, r * 0.16, 40), gold);
  c.rotation.x = Math.PI / 2;
  g.add(c);
  for (const s of [1, -1]) {
    const ring = mesh(new THREE.TorusGeometry(r * 0.86, r * 0.05, 8, 40), gold, 0, 0, s * r * 0.08);
    const ring2 = mesh(new THREE.TorusGeometry(r * 0.3, r * 0.05, 8, 24), gold, 0, 0, s * r * 0.08);
    g.add(ring, ring2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(ell(r * 0.06, r * 0.16, r * 0.05, gold, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, s * r * 0.08, 10));
      g.children[g.children.length - 1].rotation.z = a - Math.PI / 2;
    }
  }
  return shadowed(g);
}

export function pouch(): THREE.Group {
  const g = new THREE.Group();
  const leather = M(0x9a5a30, 0.8);
  g.add(ell(0.15, 0.12, 0.14, leather, 0, 0.12, 0, 32));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.075, 0.08, 24, 1, true), M(0xa8683a, 0.8, { side: THREE.DoubleSide }));
  const p = neck.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 9) * 0.013);
  neck.position.y = 0.26;
  g.add(neck);
  const cord = mesh(new THREE.TorusGeometry(0.083, 0.012, 8, 32), M(0xe8b52e, 0.6), 0, 0.225, 0);
  cord.rotation.x = Math.PI / 2;
  g.add(cord, between(V(0.06, 0.22, 0.07), V(0.09, 0.07, 0.15), 0.007, 0.007, M(0xe8b52e, 0.6)), ell(0.018, 0.018, 0.018, M(0xc23a22, 0.6), 0.09, 0.06, 0.155, 12));
  return shadowed(g);
}

/** Hand puppets: little stuffed cushions dressed as the husband, wife and goat. */
export function puppet(who: "man" | "wife" | "goat"): THREE.Group {
  const g = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ map: puppetFace(who), roughness: 0.9 });
  if (who === "wife") {
    const geo = new THREE.SphereGeometry(1, 40, 28);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const w = y < 0 ? Math.pow(Math.max(0, 1 - y * y), 0.22) / Math.max(0.05, Math.sqrt(Math.max(0, 1 - y * y))) : 1;
      p.setXYZ(i, p.getX(i) * 0.15 * Math.min(w, 4), 0.16 + y * 0.165, p.getZ(i) * 0.12 * Math.min(w, 4));
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, face);
    m.rotation.y = -Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(m);
    g.add(holder);
  } else {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(who === "man" ? 0.105 : 0.085, who === "man" ? 0.17 : 0.1, 8, 36), face);
    body.position.y = who === "man" ? 0.19 : 0.13;
    body.rotation.y = -Math.PI / 2;
    g.add(body);
    if (who === "man") {
      const tw = M(0xf8f3e6, 0.9);
      for (let i = 0; i < 3; i++) {
        const r = mesh(new THREE.TorusGeometry(0.095 - i * 0.012, 0.032, 10, 30), tw, 0, 0.32 + i * 0.03, 0);
        r.rotation.x = Math.PI / 2 + (i - 1) * 0.14;
        g.add(r);
      }
      g.add(ell(0.08, 0.035, 0.08, M(0xc4452c, 0.8), 0, 0.395, 0));
    } else {
      for (const s of [1, -1]) {
        g.add(ell(0.045, 0.016, 0.024, M(0xe3b9a4, 0.9), s * 0.1, 0.2, 0));
        const h = mesh(new THREE.ConeGeometry(0.014, 0.08, 8), M(0xb09468, 0.7), s * 0.04, 0.29, 0);
        h.rotation.z = -s * 0.25;
        g.add(h);
      }
    }
  }
  return shadowed(g);
}

export function clayPot(r = 0.42, color = 0xc96a3a, band = 0xe6b98a): THREE.Group {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.55, 0], [0.86, 0.3], [1, 0.72], [0.93, 1.15], [0.68, 1.45], [0.66, 1.58], [0.82, 1.68], [0.84, 1.75], [0.76, 1.76], [0.6, 1.6], [0.6, 1.4], [0.85, 0.8], [0, 0.35]].map(([a, b]) => new THREE.Vector2(a * r, b * r));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 44), M(color, 0.85, { side: THREE.DoubleSide })));
  for (const y of [0.55, 0.98]) {
    const t = mesh(new THREE.TorusGeometry(r * (y < 0.7 ? 0.98 : 0.985), r * 0.035, 8, 44), M(band, 0.9), 0, y * r, 0);
    t.rotation.x = Math.PI / 2;
    g.add(t);
  }
  return shadowed(g);
}

export function flowerPot(petal: number, pot = 0x1a8a92): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.28, 20), M(pot, 0.6), 0, 0.14, 0), mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20), M(pot, 0.6), 0, 0.29, 0));
  const leaf = M(0x4f8f34, 0.85, { side: THREE.DoubleSide });
  const fl = M(petal, 0.7);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const r = 0.06 + hash(i, 31) * 0.2;
    const y = 0.4 + hash(i, 32) * 0.24;
    g.add(ell(0.075, 0.02, 0.06, leaf, Math.cos(a) * r, y, Math.sin(a) * r, 10));
    g.children[g.children.length - 1].rotation.set(hash(i, 33) - 0.5, a, 0.4);
    if (i % 2) {
      const f = V(Math.cos(a) * r * 0.85, y + 0.13 + hash(i, 34) * 0.08, Math.sin(a) * r * 0.85);
      for (let k = 0; k < 4; k++) g.add(ell(0.028, 0.024, 0.028, fl, f.x + Math.cos(k * 1.57) * 0.024, f.y, f.z + Math.sin(k * 1.57) * 0.024, 8));
    }
  }
  return shadowed(g);
}

/** Broad shade tree: forked trunk with a crown of alpha-masked leaf cards. */
export function shadeTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ map: timber("#a37a52"), roughness: 0.95 });
  bark.map!.wrapS = bark.map!.wrapT = THREE.RepeatWrapping;
  bark.map!.repeat.set(3, 1);
  bark.map!.rotation = Math.PI / 2;
  const limb = (pts: THREE.Vector3[], r0: number, r1: number) => {
    const c = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(c, 20, 1, 12);
    const p = geo.attributes.position;
    const o = new THREE.Vector3();
    for (let i = 0; i <= 20; i++) {
      c.getPointAt(i / 20, o);
      for (let j = 0; j <= 12; j++) {
        const n = i * 13 + j;
        const r = lerp(r0, r1, i / 20) * (1 + 0.08 * Math.sin(j * 3.1)) * (i === 0 ? 1.35 : i === 1 ? 1.15 : 1);
        p.setXYZ(n, o.x + (p.getX(n) - o.x) * r, o.y + (p.getY(n) - o.y) * r, o.z + (p.getZ(n) - o.z) * r);
      }
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, bark));
  };
  limb([V(0, 0, 0), V(0.03, 0.9, 0), V(0, 1.85, 0.02)], 0.19, 0.16);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    limb([V(0, 1.6, 0), V(Math.cos(a) * 0.28, 2.25, Math.sin(a) * 0.28), V(Math.cos(a) * 0.9, 3.0, Math.sin(a) * 0.9)], 0.11, 0.05);
  }
  const N = 1150;
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: leafSpray(["#5f9e34", "#78b542", "#4b8629", "#8fc653"]), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x1c3208 }), N);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const n = new THREE.Vector3();
  const rnd = mulberry32(61);
  for (let i = 0; i < N; i++) {
    const u = rnd() * Math.PI * 2;
    const cy = rnd() * 1.55 - 0.55;
    const y = Math.max(-0.5, Math.min(1, cy));
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * (0.72 + rnd() * 0.32) * (1 + 0.1 * Math.sin(u * 5));
    const p = V(Math.cos(u) * r * 1.5, 3.3 + y * 0.88, Math.sin(u) * r * 1.5);
    n.set(p.x, (p.y - 2.95) * 1.7, p.z).normalize().add(V(rnd() - 0.5, rnd() * 0.6, rnd() - 0.5)).normalize();
    q.setFromUnitVectors(V(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rnd() * 6));
    m.compose(p, q, V(1, 1, 1).multiplyScalar(0.8 + rnd() * 0.5));
    leaves.setMatrixAt(i, m);
    leaves.setColorAt(i, new THREE.Color().setHSL(0.26 + rnd() * 0.03, 0.25, 0.6 + 0.3 * clamp01(y * 0.6 + 0.4)));
  }
  g.add(leaves);
  g.scale.setScalar(scale);
  shadowed(g);
  leaves.frustumCulled = false;
  return g;
}

export function palm(h = 3.4, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const lean = (hash(seed, 41) - 0.5) * 0.7;
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(lean * 0.3, h * 0.5, 0), V(lean, h, 0)]), 12, 0.1, 8), M(0x9a7a52, 1)));
  const geo = new THREE.PlaneGeometry(1.7, 0.9, 10, 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 0.85;
    p.setXYZ(i, x, -0.36 * x * x + 0.35 * x - Math.abs(p.getY(i)) * 0.35, p.getY(i));
  }
  geo.computeVertexNormals();
  const fr = new THREE.MeshStandardMaterial({ map: palmFrond(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, emissive: 0x161c06 });
  for (let i = 0; i < 13; i++) {
    const f = new THREE.Mesh(geo, fr);
    f.position.set(lean, h, 0);
    f.rotation.set(0, i * 2.4 + seed, (i % 3) * 0.28 - 0.12, "YXZ");
    g.add(f);
  }
  return shadowed(g);
}

export function lamp(): THREE.Group {
  const g = new THREE.Group();
  const brass = M(0xb58a34, 0.35, { metalness: 0.8 });
  g.add(mesh(new THREE.BoxGeometry(0.13, 0.2, 0.13), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.1, 0.45) })), mesh(new THREE.ConeGeometry(0.12, 0.1, 4), brass, 0, 0.15, 0), mesh(new THREE.BoxGeometry(0.16, 0.03, 0.16), brass, 0, -0.115, 0));
  g.children[1].rotation.y = Math.PI / 4;
  return g;
}

export function awningStall(a: string, b: string, seed: number): THREE.Group {
  const g = new THREE.Group();
  const wood = M(0x7a4d2a, 0.9);
  for (const [x, z, h] of [[-0.95, 0.55, 1.75], [0.95, 0.55, 1.75], [-0.95, -0.6, 2.15], [0.95, -0.6, 2.15]]) g.add(between(V(x, 0, z), V(x, h, z), 0.035, 0.035, wood));
  const geo = new THREE.PlaneGeometry(2.1, 1.45, 16, 8);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -0.09 * Math.cos((p.getX(i) / 2.1) * Math.PI) + 0.02 * Math.sin(p.getX(i) * 9));
  geo.computeVertexNormals();
  const aw = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: stripes(a, b, 10), side: THREE.DoubleSide, roughness: 0.9 }));
  aw.rotation.x = -Math.PI / 2 + 0.3;
  aw.position.y = 2.02;
  g.add(aw, mesh(new THREE.BoxGeometry(1.8, 0.07, 0.8), wood, 0, 0.72, 0), mesh(new THREE.BoxGeometry(1.8, 0.68, 0.7), M(0x9a6a3c, 1), 0, 0.35, 0));
  const cs = [0xe08a2a, 0xc23a22, 0x6f9a34, 0xe8c040, 0x7a3a5a, 0xd96a3a];
  for (let i = 0; i < 8; i++) {
    const bx = -0.7 + (i % 4) * 0.46;
    const bz = i < 4 ? 0.2 : -0.18;
    g.add(mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.12, 16), M(0xb98a50, 0.9), bx, 0.81, bz));
    for (let k = 0; k < 5; k++) g.add(ell(0.075, 0.07, 0.075, M(cs[(i + seed) % 6], 0.7), bx + Math.cos(k * 1.26) * 0.08, 0.89 + (k === 4 ? 0.06 : 0), bz + Math.sin(k * 1.26) * 0.08, 10));
  }
  return shadowed(g);
}

export function books(n: number, seed: number, upright = true): THREE.Group {
  const g = new THREE.Group();
  const cs = [0x8a2f22, 0x2f5a5e, 0x7a5426, 0x3a3f66, 0x5e6b34, 0xa8703a];
  let x = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.045 + hash(i + seed, 51) * 0.035;
    const h = 0.2 + hash(i + seed, 52) * 0.08;
    const b = upright ? mesh(new THREE.BoxGeometry(w, h, 0.16), M(cs[(i + seed) % 6], 0.8), x + w / 2, h / 2, 0) : mesh(new THREE.BoxGeometry(h * 1.1, w, 0.19), M(cs[(i + seed) % 6], 0.8), (hash(i, seed) - 0.5) * 0.04, x + w / 2, 0);
    if (!upright) b.rotation.y = (hash(i, seed + 3) - 0.5) * 0.5;
    g.add(b);
    x += w + 0.004;
  }
  return shadowed(g);
}

export { M, mesh, ell, between, V, hash };
