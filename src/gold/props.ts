import * as THREE from "three";
import { canvasTexture, clamp01, lerp, mulberry32, shadowed, smooth } from "../jar/util";
import { M, V, between, ell, hash, mesh } from "../oath/props";
import { leafSpray, timber } from "../oath/textures";

const PI = Math.PI;

// ---------------------------------------------------------------- the jar

const clay = () =>
  canvasTexture(512, (g, s) => {
    g.fillStyle = "#c56a3c";
    g.fillRect(0, 0, s, s);
    const r = mulberry32(12);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = ["rgba(120,52,24,0.16)", "rgba(240,170,120,0.14)", "rgba(90,40,20,0.12)"][i % 3];
      g.beginPath();
      g.ellipse(r() * s, r() * s, 6 + r() * 40, 3 + r() * 10, 0, 0, 7);
      g.fill();
    }
    // Painted bands (v runs from the foot up to the rim)
    const band = (v: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(0, s * (1 - v) - h / 2, s, h);
    };
    band(0.3, 12, "#f2dcb0");
    band(0.62, 12, "#f2dcb0");
    band(0.46, 66, "#1d7f88");
    const n = 12;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * s) / n;
      const y = s * 0.54;
      g.fillStyle = "#f2dcb0";
      g.beginPath();
      g.moveTo(x, y - 25);
      g.lineTo(x + 17, y);
      g.lineTo(x, y + 25);
      g.lineTo(x - 17, y);
      g.fill();
      g.fillStyle = "#d8582c";
      g.beginPath();
      g.arc(x, y, 7, 0, 7);
      g.fill();
    }
  });

export const goldMat = () => M(0xeb9c10, 0.38, { metalness: 0.3, emissive: 0xa65a00, emissiveIntensity: 0.4 });

/** Thick toy coins: flat discs with a raised rim. */
export function coinGeo(r = 0.042): THREE.BufferGeometry {
  const h = r * 0.24;
  return new THREE.LatheGeometry([[0, -h * 0.6], [r * 0.72, -h * 0.6], [r * 0.8, -h], [r, -h * 0.8], [r, h * 0.8], [r * 0.8, h], [r * 0.72, h * 0.6], [0, h * 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 22);
}

/** The buried jar, about 0.66 high, with its lid, a heap of coins and a glow of its own. */
export class TreasureJar {
  readonly group = new THREE.Group();
  readonly lid = new THREE.Group();
  readonly light = new THREE.PointLight(0xff9c2e, 0, 5, 1.5);
  readonly gold = goldMat();
  private coins: THREE.InstancedMesh;
  private spill: THREE.InstancedMesh;
  private halo: THREE.Sprite;
  constructor() {
    const prof = [[0, 0], [0.15, 0], [0.18, 0.02], [0.265, 0.16], [0.3, 0.3], [0.28, 0.43], [0.2, 0.53], [0.165, 0.565], [0.17, 0.6], [0.205, 0.63], [0.205, 0.655], [0.175, 0.66], [0.15, 0.6], [0.15, 0.55]].map(([a, b]) => new THREE.Vector2(a, b));
    const body = new THREE.LatheGeometry(prof, 56);
    const uv = body.attributes.uv;
    const pos = body.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setY(i, clamp01(pos.getY(i) / 0.66));
    const m = new THREE.MeshStandardMaterial({ map: clay(), roughness: 0.82, side: THREE.DoubleSide });
    this.group.add(new THREE.Mesh(body, m));
    const hm = M(0xb45c32, 0.85);
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([V(s * 0.17, 0.585, 0), V(s * 0.3, 0.6, 0), V(s * 0.345, 0.5, 0), V(s * 0.27, 0.4, 0)]);
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 18, 0.026, 10), hm));
    }
    const rnd = mulberry32(5);
    const g = coinGeo(0.052);
    const mm = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.coins = new THREE.InstancedMesh(g, this.gold, 84);
    for (let i = 0; i < 84; i++) {
      const a = rnd() * 6.283;
      const r = Math.sqrt(rnd()) * 0.155;
      const y = 0.6 + 0.13 * (1 - (r / 0.165) ** 2) + rnd() * 0.02;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.25, rnd() * 3, (rnd() - 0.5) * 1.25));
      this.coins.setMatrixAt(i, mm.compose(V(Math.cos(a) * r, y, Math.sin(a) * r), q, V(1, 1, 1)));
    }
    this.spill = new THREE.InstancedMesh(g, this.gold, 26);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 6.283;
      const r = 0.34 + rnd() * 0.22;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5));
      this.spill.setMatrixAt(i, mm.compose(V(Math.cos(a) * r, 0.016 + rnd() * 0.012, Math.sin(a) * r), q, V(1, 1, 1)));
    }
    const lm = M(0xb45c32, 0.85);
    this.lid.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0.055], [0.1, 0.05], [0.2, 0.022], [0.215, 0.006], [0.2, -0.008], [0, -0.008]].map(([a, b]) => new THREE.Vector2(a, b)), 40), lm), ell(0.045, 0.04, 0.045, M(0x1d7f88, 0.6), 0, 0.085, 0, 16));
    const ring = mesh(new THREE.TorusGeometry(0.15, 0.01, 8, 36), M(0xf2dcb0, 0.8), 0, 0.04, 0);
    ring.rotation.x = PI / 2;
    this.lid.add(ring);
    const glow = canvasTexture(128, (c, s) => {
      const gr = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, "rgba(255,205,110,1)");
      gr.addColorStop(0.35, "rgba(255,165,60,0.4)");
      gr.addColorStop(1, "rgba(255,140,30,0)");
      c.fillStyle = gr;
      c.fillRect(0, 0, s, s);
    });
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.halo.position.y = 0.78;
    this.light.position.set(0, 1.4, 0.1);
    this.group.add(this.coins, this.spill, this.lid, this.halo, this.light);
    shadowed(this.group);
  }
  /** open: 0 sealed .. 1 lid resting on the ground beside it. glow: how brightly the gold shines. */
  set(o: { open: number; glow: number; spill?: boolean; lidAt?: THREE.Vector3; t?: number }): void {
    const rest = o.lidAt ?? V(0.42, 0.12, 0.2);
    const k = o.open;
    this.lid.position.set(0, 0.665, 0).lerp(rest, smooth(0.15, 1, k));
    this.lid.position.y += Math.sin(clamp01(k) * PI) * 0.26;
    this.lid.rotation.set(k * 0.35, 0, -k * 1.0);
    this.coins.visible = k > 0.01;
    this.spill.visible = o.spill ?? false;
    const f = 1 + 0.08 * Math.sin((o.t ?? 0) * 5.3) * Math.sin((o.t ?? 0) * 3.1);
    const lit = o.glow * smooth(0.02, 0.5, k) * f;
    this.gold.emissiveIntensity = 0.3 + lit * 0.12;
    this.light.intensity = lit * lit * 1.35;
    this.halo.visible = lit > 0.01;
    (this.halo.material as THREE.SpriteMaterial).opacity = lit * 0.26;
    this.halo.scale.setScalar(1.1 + lit * 0.5);
  }
}

/** A heap of loose coins, base radius r. */
export function coinHeap(r: number, h: number, n: number, seed = 3): THREE.InstancedMesh {
  const o = new THREE.InstancedMesh(coinGeo(0.055), goldMat(), n);
  const rnd = mulberry32(seed);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283;
    const k = Math.sqrt(rnd());
    q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.3, rnd() * 3, (rnd() - 0.5) * 1.3));
    o.setMatrixAt(i, m.compose(V(Math.cos(a) * r * k, 0.02 + h * (1 - k) ** 0.8 * (0.85 + rnd() * 0.2), Math.sin(a) * r * k), q, V(1, 1, 1)));
  }
  o.frustumCulled = false;
  return shadowed(o);
}

// ---------------------------------------------------------------- tools and papers

/** Spade, grip at the origin and blade tip at y = 1.25. */
export function spade(): THREE.Group {
  const g = new THREE.Group();
  const w = M(0x9a6a3c, 0.8);
  g.add(between(V(0, 0, 0), V(0, 0.98, 0), 0.022, 0.022, w), between(V(-0.09, 0, 0), V(0.09, 0, 0), 0.024, 0.024, w));
  const s = new THREE.Shape();
  s.moveTo(-0.1, 0);
  s.lineTo(0.1, 0);
  s.lineTo(0.1, 0.17);
  s.quadraticCurveTo(0.09, 0.26, 0, 0.31);
  s.quadraticCurveTo(-0.09, 0.26, -0.1, 0.17);
  s.closePath();
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), M(0x8b97a0, 0.4, { metalness: 0.35 }));
  b.position.set(0, 0.94, -0.007);
  g.add(b, mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.14, 12), M(0x6d7880, 0.45, { metalness: 0.35 }), 0, 0.92, 0));
  return shadowed(g);
}

/** The bill of sale: a hand-drawn plot of olive trees with a red seal. */
export function deed(): THREE.Group {
  const t = canvasTexture(1024, (g, s) => {
    g.fillStyle = "#ead7a6";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 200; i++) {
      g.fillStyle = i % 2 ? "rgba(150,112,58,0.07)" : "rgba(255,246,214,0.12)";
      g.beginPath();
      g.ellipse(hash(i, 1) * s, hash(i, 2) * s, 20 + hash(i, 3) * 90, 14 + hash(i, 4) * 60, 0, 0, 7);
      g.fill();
    }
    g.strokeStyle = "#5a3a1c";
    g.lineWidth = 12;
    g.setLineDash([34, 20]);
    g.beginPath();
    [[150, 190], [820, 130], [890, 700], [220, 790]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
    g.setLineDash([]);
    for (const [x, y, k] of [[330, 370, 1], [560, 310, 1.15], [760, 400, 0.95], [400, 640, 1.1], [660, 620, 1.2]] as const) {
      g.lineWidth = 16 * k;
      g.beginPath();
      g.moveTo(x, y + 90 * k);
      g.quadraticCurveTo(x - 14, y + 40, x, y);
      g.stroke();
      g.fillStyle = "#6f8a3c";
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(x + Math.cos(i * 0.9) * 42 * k, y - 20 + Math.sin(i * 0.9) * 30 * k, 34 * k, 0, 7);
        g.fill();
      }
    }
    g.fillStyle = "#b8281c";
    g.beginPath();
    for (let i = 0; i < 24; i++) g.lineTo(800 + Math.cos(i * 0.2618) * (i % 2 ? 72 : 82), 860 + Math.sin(i * 0.2618) * (i % 2 ? 72 : 82));
    g.fill();
    g.strokeStyle = "#e0614a";
    g.lineWidth = 8;
    g.beginPath();
    g.arc(800, 860, 48, 0, 7);
    g.stroke();
    g.strokeStyle = "rgba(60,36,16,0.75)";
    g.lineWidth = 7;
    for (let r = 0; r < 2; r++) {
      g.beginPath();
      for (let i = 0; i < 40; i++) g.lineTo(160 + i * 12, 860 + r * 54 + Math.sin(i * 1.3 + r) * 12 * hash(i, r + 5));
      g.stroke();
    }
  });
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.46, 0.46, 12, 12);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * Math.sin(p.getX(i) * 11) + 0.03 * Math.abs(p.getY(i) * 2.1) ** 4);
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(geo, m));
  for (const s of [-1, 1]) {
    const r = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 14), M(0xdcc48c, 0.9), 0, s * 0.235, 0.03);
    r.rotation.z = PI / 2;
    g.add(r);
  }
  return shadowed(g);
}

/** Round flat loaves in a basket, for the charity table. */
export function breadBasket(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.27, 0.13], [0.285, 0.13], [0.21, -0.01]].map(([a, b]) => new THREE.Vector2(a, b)), 30), M(0xb98a4c, 0.95, { side: THREE.DoubleSide })));
  for (let k = 0; k < 3; k++) {
    const t = mesh(new THREE.TorusGeometry(0.215 + k * 0.025, 0.012, 6, 30), M(k % 2 ? 0xd8b070 : 0x9a6c34, 0.95), 0, 0.03 + k * 0.045, 0);
    t.rotation.x = PI / 2;
    g.add(t);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const l = ell(0.095, 0.035, 0.095, M(i % 2 ? 0xd99a4e : 0xe6b068, 0.85), Math.cos(a) * 0.12, 0.13 + (i % 3) * 0.045, Math.sin(a) * 0.12, 16);
    l.rotation.set(hash(i, 2) * 0.6 - 0.3, a, hash(i, 3) * 0.6 - 0.3);
    g.add(l);
  }
  return shadowed(g);
}

// ---------------------------------------------------------------- olive trees

let bark: THREE.MeshStandardMaterial | undefined;
let olive: THREE.MeshStandardMaterial | undefined;

/** Ancient olive: a trunk of twisted strands, spreading roots and silver-green clumps of leaves. */
export function oliveTree(seed: number, o: { leaves?: number; roots?: boolean; gold?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const rnd = mulberry32(seed * 97 + 5);
  if (!bark) {
    const map = timber("#a08a6c");
    map.repeat.set(3, 1);
    map.rotation = PI / 2;
    bark = new THREE.MeshStandardMaterial({ map, roughness: 1 });
  }
  olive ??= new THREE.MeshStandardMaterial({ map: leafSpray(["#8c9e58", "#a8b878", "#6f8446", "#c0cb98"]), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x161e0a });
  const limb = (pts: THREE.Vector3[], r0: number, r1: number, seg = 18) => {
    const c = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(c, seg, 1, 10);
    const p = geo.attributes.position;
    const q = V(0, 0, 0);
    for (let i = 0; i <= seg; i++) {
      c.getPointAt(i / seg, q);
      for (let j = 0; j <= 10; j++) {
        const n = i * 11 + j;
        const r = lerp(r0, r1, i / seg) * (1 + 0.1 * Math.sin(j * 2.513 + i * 0.4) + 0.05 * Math.sin(i * 1.9 + seed));
        p.setXYZ(n, q.x + (p.getX(n) - q.x) * r, q.y + (p.getY(n) - q.y) * r, q.z + (p.getZ(n) - q.z) * r);
      }
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, bark!));
  };
  const crowns: THREE.Vector3[] = [];
  const twist = rnd() > 0.5 ? 1 : -1;
  const N = 5;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * 6.283 + rnd() * 0.4;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 4; k++) {
      const y = k * 0.34;
      const a = a0 + twist * y * 1.5;
      const r = 0.17 * (1 - 0.25 * Math.sin((k / 4) * PI)) + (k === 0 ? 0.1 : 0);
      pts.push(V(Math.cos(a) * r + 0.06 * Math.sin(y * 2.4 + seed), y - (k === 0 ? 0.08 : 0), Math.sin(a) * r));
    }
    const a = a0 + twist * 1.36 * 1.5;
    const R = 0.75 + rnd() * 0.4;
    const top = 2.15 + rnd() * 0.45;
    pts.push(V(Math.cos(a) * R * 0.45, 1.72, Math.sin(a) * R * 0.45), V(Math.cos(a) * R, top, Math.sin(a) * R));
    limb(pts, 0.17, 0.045, 26);
    crowns.push(V(Math.cos(a) * R * 1.05, top + 0.25, Math.sin(a) * R * 1.05));
  }
  crowns.push(V(0.05, 2.75, 0));
  if (o.roots !== false)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + rnd() * 0.5;
      const L = 0.75 + rnd() * 0.55;
      limb([V(Math.cos(a) * 0.18, 0.2, Math.sin(a) * 0.18), V(Math.cos(a) * 0.42, 0.045, Math.sin(a) * 0.42), V(Math.cos(a + 0.2) * L * 0.75, 0.03, Math.sin(a + 0.2) * L * 0.75), V(Math.cos(a + 0.1) * L, -0.05, Math.sin(a + 0.1) * L)], 0.1, 0.03, 12);
    }
  const n = o.leaves ?? 620;
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.4, 0.4), olive, n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const d = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const c = crowns[i % crowns.length];
    const u = rnd() * 6.283;
    const y = rnd() * 2 - 1;
    const s = Math.sqrt(1 - y * y);
    const r = 0.62 * (0.7 + rnd() * 0.35) * (i % crowns.length === crowns.length - 1 ? 1.15 : 1);
    d.set(Math.cos(u) * s, y, Math.sin(u) * s);
    const p = V(c.x + d.x * r * 1.1, c.y + d.y * r * 0.72, c.z + d.z * r * 1.1);
    d.y += 0.5;
    d.add(V(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5)).normalize();
    q.setFromUnitVectors(V(0, 0, 1), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rnd() * 6));
    leaves.setMatrixAt(i, m.compose(p, q, V(1, 1, 1).multiplyScalar(0.75 + rnd() * 0.5)));
    leaves.setColorAt(i, o.gold && rnd() > 0.45 ? new THREE.Color(1.25, 0.95, 0.4) : new THREE.Color().setHSL(0.2 + rnd() * 0.05, 0.2, 0.58 + 0.32 * clamp01(y * 0.5 + 0.5)));
  }
  g.add(leaves);
  const fruit = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), o.gold ? goldMat() : M(0x4a3a4e, 0.45), 70);
  for (let i = 0; i < 70; i++) {
    const c = crowns[i % crowns.length];
    const u = rnd() * 6.283;
    const y = rnd() * 1.2 - 0.9;
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    const k = o.gold ? 0.034 : 0.022;
    fruit.setMatrixAt(i, m.compose(V(c.x + Math.cos(u) * s * 0.68, c.y + y * 0.5, c.z + Math.sin(u) * s * 0.68), q.identity(), V(k, k * 1.35, k)));
  }
  g.add(fruit);
  shadowed(g);
  leaves.frustumCulled = fruit.frustumCulled = false;
  return g;
}

// ---------------------------------------------------------------- lanterns

const LANTERN_COLS: [number, number, number][] = [[1.5, 0.72, 0.14], [1.4, 0.3, 0.1], [0.14, 0.85, 0.8], [1.5, 0.95, 0.22], [1.15, 0.2, 0.45]];

/** A string of glowing paper lanterns sagging between two points. */
export class LanternString {
  readonly group = new THREE.Group();
  private bulbs: THREE.InstancedMesh;
  private caps: THREE.InstancedMesh;
  private pts: THREE.Vector3[] = [];
  constructor(a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number, private seed: number, private size = 0.12) {
    const at = (u: number) => a.clone().lerp(b, u).add(V(0, -sag * 4 * u * (1 - u), 0));
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => at(i / 12))), 36, 0.008, 5), M(0x4a3424)));
    for (let i = 0; i < n; i++) this.pts.push(at((i + 0.5) / n));
    const prof = [[0.35, -1.15], [0.8, -0.85], [1, -0.2], [0.95, 0.35], [0.6, 0.9], [0.35, 1.05]].map(([r, y]) => new THREE.Vector2(r, y));
    this.bulbs = new THREE.InstancedMesh(new THREE.LatheGeometry(prof, 14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    this.caps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.5, 0.45, 12), M(0xb58a34, 0.4, { metalness: 0.4 }), n);
    this.bulbs.frustumCulled = this.caps.frustumCulled = false;
    this.group.add(this.bulbs, this.caps);
    this.update(0, () => 1);
  }
  /** lit(i / n) gives each lantern's brightness, so they can be lit one after another. */
  update(t: number, lit: (u: number) => number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    const s = this.size;
    this.pts.forEach((p, i) => {
      const k = lit((i + 0.5) / this.pts.length);
      q.setFromEuler(new THREE.Euler(Math.sin(t * 1.3 + i + this.seed) * 0.09, i, Math.sin(t * 1.7 + i * 2 + this.seed) * 0.11));
      this.bulbs.setMatrixAt(i, m.compose(V(p.x, p.y - s * 1.6, p.z), q, V(s, s, s)));
      this.caps.setMatrixAt(i, m.compose(V(p.x, p.y - s * 0.42, p.z), q, V(s, s, s)));
      const col = LANTERN_COLS[(i + this.seed) % LANTERN_COLS.length];
      const f = lerp(0.12, 1 + 0.08 * Math.sin(t * 6 + i * 3), k);
      this.bulbs.setColorAt(i, c.setRGB(col[0] * f, col[1] * f, col[2] * f));
    });
    this.bulbs.instanceMatrix.needsUpdate = this.caps.instanceMatrix.needsUpdate = true;
    this.bulbs.instanceColor!.needsUpdate = true;
  }
}
