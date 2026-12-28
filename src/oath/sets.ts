import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture, lerp, mulberry32, shadowed } from "../jar/util";
import { type KilimScheme, adobe, dirt, kilim, timber } from "./textures";
import { M, V, awningStall, between, books, clayPot, cushion, ell, flowerPot, hash, lamp, mesh, palm, shadeTree } from "./props";

const PI = Math.PI;

type Hole = { x: number; y: number; w: number; h: number; arch?: boolean };

// ---------------------------------------------------------------- shared materials

const cache: Record<string, THREE.MeshStandardMaterial> = {};
const mat = (key: string, make: () => THREE.MeshStandardMaterial) => (cache[key] ??= make());
/** Adobe plaster, mapped in metres. */
const plaster = (v = 0) =>
  mat("plaster" + v, () => {
    const map = adobe(["#efd8b0", "#e8cda2", "#f3dfbc", "#efd2a2"][v], 5 + v * 7, [7, 9, 5, 3][v]);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  });
const wood = (c = "#7a4a28") => mat("wood" + c, () => new THREE.MeshStandardMaterial({ map: timber(c), roughness: 0.85 }));
const stone = () => mat("stone", () => new THREE.MeshStandardMaterial({ map: adobe("#d6c3a0", 31, 0), roughness: 0.95 }));

/** Box-projected UVs so textures keep one scale on every surface. */
export function metreUV(g: THREE.BufferGeometry, scale = 1 / 6): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  const p = n.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const f = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    f.copy(b).sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(f.x);
    const ay = Math.abs(f.y);
    const az = Math.abs(f.z);
    [a, b, c].forEach((q, k) => {
      const u = ax > ay && ax > az ? q.z : q.x;
      const v = ay >= ax && ay >= az ? q.z : q.y;
      uv[(i + k) * 2] = u * scale;
      uv[(i + k) * 2 + 1] = v * scale;
    });
  }
  n.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return n;
}

/** Bakes the translation into the geometry so neighbouring walls do not repeat the same bricks. */
const block = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material, r = 0.06) => {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  g.translate(x, y, z);
  return new THREE.Mesh(metreUV(g), m);
};

function archShape(w: number, h: number, arch = true, x = 0, y = 0): THREE.Path {
  const s = new THREE.Path();
  const spring = arch ? h - w * 0.62 : h;
  s.moveTo(x - w / 2, y);
  s.lineTo(x - w / 2, y + spring);
  if (arch) {
    s.quadraticCurveTo(x - w / 2, y + h - w * 0.16, x, y + h);
    s.quadraticCurveTo(x + w / 2, y + h - w * 0.16, x + w / 2, y + spring);
  } else s.lineTo(x + w / 2, y + spring);
  s.lineTo(x + w / 2, y);
  s.closePath();
  return s;
}

const solidArch = (w: number, h: number, m: THREE.Material, arch = true, depth = 0.04) => {
  const s = new THREE.Shape(archShape(w, h, arch).getPoints(10));
  return new THREE.Mesh(metreUV(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }), 0.6), m);
};

const archFrame = (w: number, h: number, t: number, m: THREE.Material, depth = 0.08, arch = true) => {
  const outer = archShape(w + t * 2, h + t, arch).getPoints(12).slice(0, -1);
  const inner = archShape(w, h, arch).getPoints(12).slice(0, -1).reverse();
  const s = new THREE.Shape([...outer, ...inner]);
  return new THREE.Mesh(metreUV(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false })), m);
};

/** Wall in the XY plane (front face at z = 0, body behind) with openings and a softly uneven top. */
function wall(w: number, h: number, d: number, m: THREE.Material, holes: Hole[] = [], wob = 0.05): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  // Doorways reach the ground, so they are notches in the outline rather than holes.
  for (const o of holes.filter((q) => q.y < 0.02).sort((a, b) => a.x - b.x)) archShape(o.w, o.h, o.arch ?? true, o.x, 0).getPoints(12).slice(0, -1).forEach((p) => s.lineTo(p.x, p.y));
  s.lineTo(w / 2, 0);
  const N = 14;
  for (let i = 0; i <= N; i++) s.lineTo(w / 2 - (w * i) / N, h + Math.sin(i * 1.7 + w) * wob + Math.sin(i * 3.1) * wob * 0.5);
  s.closePath();
  for (const o of holes) if (o.y >= 0.02) s.holes.push(new THREE.Path(archShape(o.w, o.h, o.arch ?? true, o.x, o.y).getPoints(12)));
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  g.translate(0, 0, -d - 0.03);
  return new THREE.Mesh(metreUV(g), m);
}

const fringeTex = () =>
  canvasTexture(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.strokeStyle = "#f3ead6";
    g.lineWidth = 7;
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.moveTo(8 + i * 16, 0);
      g.quadraticCurveTo(8 + i * 16 + Math.sin(i * 2.3) * 7, s * 0.6, 8 + i * 16 + Math.sin(i * 1.9) * 6, s);
      g.stroke();
    }
  });
let fringeMat: THREE.MeshStandardMaterial | undefined;
const kilims: Record<string, THREE.MeshStandardMaterial> = {};
const kilimMat = (k: KilimScheme) => (kilims[k] ??= new THREE.MeshStandardMaterial({ map: kilim(k), roughness: 0.95, side: THREE.DoubleSide }));

/** Woven rug lying on the floor; fringed at both short ends. */
export function rug(scheme: KilimScheme, w: number, d: number, x = 0, z = 0, ry = 0, y = 0.012): THREE.Group {
  const g = new THREE.Group();
  const alongX = w >= d;
  const L = Math.max(w, d);
  const S = Math.min(w, d);
  const geo = new THREE.PlaneGeometry(L, S, 24, 12);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.006 + 0.006 * Math.sin(p.getX(i) * 3 + p.getY(i) * 2) + (Math.abs(p.getX(i)) > L * 0.48 ? 0.004 : 0));
  geo.computeVertexNormals();
  const top = new THREE.Mesh(geo, kilimMat(scheme));
  top.rotation.x = -Math.PI / 2;
  g.add(top);
  fringeMat ??= new THREE.MeshStandardMaterial({ map: fringeTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
  for (const s of [1, -1]) {
    const n = Math.max(1, Math.round(S / 0.7));
    const fg = new THREE.PlaneGeometry(S, 0.13);
    const uv = fg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * n);
    const f = new THREE.Mesh(fg, fringeMat);
    f.position.set(s * (L / 2 + 0.06), 0.006, 0);
    f.rotation.set(-Math.PI / 2, 0, (s * Math.PI) / 2);
    g.add(f);
  }
  g.position.set(x, y, z);
  g.rotation.y = ry + (alongX ? 0 : Math.PI / 2);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
  });
  return g;
}

/** Textile hanging down a wall face (faces +z, hung from its top edge). */
export function hanging(scheme: KilimScheme, w: number, h: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(h, w, 20, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.02 + 0.015 * Math.sin(p.getY(i) * 11));
  g.computeVertexNormals();
  g.rotateZ(-Math.PI / 2);
  g.translate(0, -h / 2, 0);
  return shadowed(new THREE.Mesh(g, kilimMat(scheme)));
}

const beamEnds = (g: THREE.Group, x0: number, x1: number, y: number, z: number, n: number, axis: "x" | "z", dir = 1) => {
  const m = M(0x7b5230, 0.9);
  for (let i = 0; i < n; i++) {
    const u = lerp(x0, x1, (i + 0.5) / n);
    const c = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 10), m);
    if (axis === "x") {
      c.rotation.x = Math.PI / 2;
      c.position.set(u, y, z + dir * 0.13);
    } else {
      c.rotation.z = Math.PI / 2;
      c.position.set(z + dir * 0.13, y, u);
    }
    g.add(c);
  }
};

/** Wall decoration facing +z: shuttered window or studded door. */
function shutterWindow(w: number, h: number, color: number, open = 1): THREE.Group {
  const g = new THREE.Group();
  const dark = mat("dark", () => new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 1 }));
  const paint = M(color, 0.75);
  g.add(solidArch(w, h, dark, true, 0.01), archFrame(w, h, 0.07, paint, 0.06));
  for (const s of [1, -1]) {
    const sh = new THREE.Group();
    sh.add(mesh(new RoundedBoxGeometry(w * 0.52, h * 0.86, 0.05, 1, 0.015), paint, (s * w * 0.52) / 2, h * 0.43, 0));
    for (let i = 0; i < 3; i++) sh.add(mesh(new THREE.BoxGeometry(w * 0.4, 0.02, 0.065), M(color, 0.9), (s * w * 0.52) / 2, h * (0.18 + i * 0.25), 0));
    sh.position.set((s * w) / 2 + s * 0.05, 0, 0.04);
    sh.rotation.y = -s * (1 - open) * 2.6 - s * 0.12;
    g.add(sh);
  }
  return g;
}

function archDoor(w: number, h: number, color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(archFrame(w, h, 0.17, stone(), 0.09));
  const m = M(color, 0.75);
  g.add(solidArch(w, h, m, true, 0.05));
  const stud = M(0x5a3a20, 0.5, { metalness: 0.4 });
  for (let i = -2; i <= 2; i++) g.add(mesh(new THREE.BoxGeometry(0.012, h * 0.82, 0.012), M(0x173a3a, 1), (i * w) / 5, h * 0.41, 0.055));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) g.add(ell(0.018, 0.018, 0.018, stud, -w * 0.42 + i * w * 0.168, 0.2 + r * h * 0.2, 0.055, 8));
  return g;
}

function hangingHerbs(kind: number): THREE.Group {
  const g = new THREE.Group();
  const c = [0xc23322, 0x5f8a34, 0xe8dcc0][kind % 3];
  g.add(between(V(0, 0, 0), V(0, -0.1, 0), 0.006, 0.006, M(0x8a6a40)));
  for (let i = 0; i < 9; i++) {
    const e = ell(kind % 3 === 0 ? 0.018 : 0.026, kind % 3 === 2 ? 0.026 : 0.055, 0.02, M(c, 0.7), Math.sin(i * 2.1) * 0.035, -0.12 - i * 0.026, Math.cos(i * 2.4) * 0.025, 8);
    e.rotation.z = Math.sin(i * 1.7) * 0.7;
    g.add(e);
  }
  return g;
}

function shelf(w: number, color: number, stuff: "bowls" | "books" | "mixed", seed = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, 0.045, 0.24), M(color, 0.85), 0, 0, 0.12));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.04, 0.12, 0.18), M(color, 0.85), s * w * 0.38, -0.08, 0.09));
  let x = -w / 2 + 0.12;
  let i = 0;
  while (x < w / 2 - 0.12) {
    const k = stuff === "bowls" ? 0 : stuff === "books" ? 1 : (i + seed) % 3;
    if (k === 1) {
      const n = 3 + Math.floor(hash(i, seed) * 3);
      const b = books(n, seed * 7 + i);
      b.position.set(x - 0.06, 0.022, 0.11);
      g.add(b);
      x += n * 0.068 + 0.14;
    } else {
      const c = [0x1f8f96, 0xd9772e, 0xe9dcc0, 0xc2452e, 0x2f6fa8][(i + seed) % 5];
      const r = 0.065 + hash(i, seed + 4) * 0.03;
      if (k === 0 && i % 3 !== 2) {
        const bowl = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.4, 0], [0.85, 0.45], [1, 0.8], [0.92, 0.8], [0.7, 0.35], [0, 0.18]].map(([a, b]) => new THREE.Vector2(a * r, b * r)), 20), M(c, 0.5, { side: THREE.DoubleSide }));
        bowl.position.set(x, 0.024, 0.12);
        g.add(bowl);
      } else {
        const p = clayPot(r * 0.8, c, 0xf0dcb0);
        p.position.set(x, 0.022, 0.12);
        g.add(p);
      }
      x += 0.24;
    }
    i++;
  }
  return shadowed(g);
}

/** One old-town house, front at z = 0 facing +z. */
export function house(w: number, h: number, d: number, seed: number, o: { door?: number; win?: number; plain?: boolean; m?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const m = plaster(o.m ?? seed % 3);
  g.add(block(0, h / 2 - 0.1, -d / 2, w, h + 0.2, d, m, 0.08));
  // Parapet
  g.add(block(0, h + 0.1, -0.1, w, 0.32, 0.2, m), block(0, h + 0.1, -d + 0.1, w, 0.32, 0.2, m), block(-w / 2 + 0.1, h + 0.1, -d / 2, 0.2, 0.32, d, m), block(w / 2 - 0.1, h + 0.1, -d / 2, 0.2, 0.32, d, m));
  if (!o.plain) {
    beamEnds(g, -w / 2 + 0.2, w / 2 - 0.2, h - 0.3, 0, Math.round(w * 1.4), "x");
    const col = o.win ?? [0x2f7fa6, 0x1d8f93, 0x3a6fa0][seed % 3];
    if (o.door !== undefined) {
      const dr = archDoor(0.95, 1.95, o.door);
      dr.position.set(((seed % 3) - 1) * w * 0.2, 0, 0);
      g.add(dr);
    }
    if (h > 3) {
      const n = Math.max(1, Math.floor(w / 1.6));
      for (let i = 0; i < n; i++) {
        const win = shutterWindow(0.44, 0.75, col, hash(i, seed) > 0.4 ? 1 : 0.2);
        win.position.set(lerp(-w / 2, w / 2, (i + 0.5) / n), h - 1.35, 0.01);
        g.add(win);
      }
    }
    if (seed % 4 === 1) {
      const r = hanging((["red", "teal", "green", "blue"] as const)[seed % 4], 0.8, 1.2);
      r.position.set(w * 0.3, h + 0.27, 0.03);
      g.add(r);
    }
  }
  // Roof life
  const p = clayPot(0.2 + hash(seed, 3) * 0.12, seed % 2 ? 0xc46a3c : 0x2a8a94);
  p.position.set((hash(seed, 5) - 0.5) * w * 0.6, h, -d * 0.6);
  g.add(p);
  if (seed % 2) g.add(rug((["blue", "red", "yellow"] as const)[seed % 3], 1.4, 0.95, w * 0.12, -d * 0.45, 0.2, h + 0.02));
  return g;
}

function tower(h: number, night: { value: number }): THREE.Group {
  const g = new THREE.Group();
  const m = plaster(1);
  g.add(block(0, h * 0.36, 0, 1.7, h * 0.72, 1.7, m), block(0, h * 0.74, 0, 2.0, 0.2, 2.0, m), block(0, h * 0.86, 0, 1.3, h * 0.26, 1.3, m), block(0, h * 1.0, 0, 1.5, 0.16, 1.5, m));
  const glow = new THREE.MeshBasicMaterial({ color: 0x3b2818 });
  (glow as unknown as { nightLit: boolean }).nightLit = true;
  for (let f = 0; f < 4; f++)
    for (const [y, zf, w] of [[h * 0.42, 0.86, 0.3], [h * 0.8, 0.66, 0.26]] as const)
      for (const s of [-1, 1]) {
        const a = solidArch(w, w * 1.9, glow, true, 0.02);
        const q = new THREE.Group();
        a.position.set(s * w * 0.75, y, zf);
        q.add(a);
        q.rotation.y = (f * Math.PI) / 2;
        g.add(q);
      }
  for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) g.add(block(i * 0.5, h * 1.04, s * 0.65, 0.22, 0.24, 0.16, m), block(s * 0.65, h * 1.04, i * 0.5, 0.16, 0.24, 0.22, m));
  void night;
  return g;
}

const ground = (size: number, rep: number) => {
  const t = dirt();
  t.repeat.set(rep, rep);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  return g;
};

const slabs = (g: THREE.Group, x: number, z: number, w: number, d: number, seed: number) => {
  const r = mulberry32(seed);
  for (let i = 0; i < 16; i++) {
    const s = block(0, 0, 0, 0.45 + r() * 0.4, 0.05, 0.35 + r() * 0.3, stone(), 0.02);
    s.position.set(x + (r() - 0.5) * w, 0.002, z + (r() - 0.5) * d);
    s.rotation.y = (r() - 0.5) * 0.5;
    s.receiveShadow = true;
    g.add(s);
  }
};

function laundry(len: number): THREE.Group {
  const g = new THREE.Group();
  const w = M(0x6a4526);
  g.add(between(V(-len / 2, 0, 0), V(-len / 2, 1.05, 0), 0.03, 0.03, w), between(V(len / 2, 0, 0), V(len / 2, 1.05, 0), 0.03, 0.03, w), between(V(-len / 2, 1, 0), V(len / 2, 1, 0), 0.012, 0.012, w));
  const k: (KilimScheme | number)[] = ["red", 0xf4ecdc, "teal", 0xd98a3a];
  k.forEach((c, i) => {
    const x = lerp(-len / 2, len / 2, (i + 0.62) / 4.3);
    if (typeof c === "number") {
      const geo = new THREE.PlaneGeometry(len * 0.19, 0.8, 10, 6);
      const p = geo.attributes.position;
      for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(p.getX(j) * 18) * 0.025);
      geo.computeVertexNormals();
      g.add(mesh(geo, M(c, 0.95, { side: THREE.DoubleSide }), x, 0.6, 0));
    } else {
      const h = hanging(c, len * 0.19, 0.85);
      h.position.set(x, 1.01, 0);
      g.add(h);
    }
  });
  return g;
}

function bush(r: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const cs = [0x5d8f36, 0x74a544, 0x4c7a2c];
  for (let i = 0; i < 26; i++) {
    const a = hash(i, seed) * 6.28;
    const q = Math.sqrt(hash(i, seed + 1)) * r;
    const e = ell(0.16, 0.1, 0.16, M(cs[i % 3], 0.95), Math.cos(a) * q, 0.12 + hash(i, seed + 2) * r * 0.7, Math.sin(a) * q, 7);
    e.rotation.set(hash(i, 9), a, hash(i, 8));
    g.add(e);
  }
  return g;
}

function chair(c: number): THREE.Group {
  const g = new THREE.Group();
  const w = M(0x7a4d2a);
  for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) g.add(between(V(x, 0, z), V(x, z < 0 ? 0.95 : 0.4, z), 0.02, 0.02, w));
  g.add(mesh(new RoundedBoxGeometry(0.46, 0.07, 0.46, 2, 0.03), M(c, 0.9), 0, 0.41, 0), mesh(new RoundedBoxGeometry(0.42, 0.34, 0.04, 2, 0.015), M(c, 0.9), 0, 0.76, -0.2));
  return g;
}

function townBackdrop(g: THREE.Group, seed: number, zone: (x: number, z: number) => boolean, n = 60, R = 42) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 2 * R;
    const z = (r() - 0.5) * 2 * R;
    const w = 3 + r() * 3.5;
    const d = 3 + r() * 3;
    const h = 2.2 + r() * 2.8;
    const pr = r();
    if (!zone(x, z)) continue;
    const b = block(0, h / 2, 0, w, h, d, plaster(i % 3), 0.08);
    b.position.set(x, 0, z);
    g.add(b);
    for (let k = 0; k < 2; k++) {
      const a = solidArch(0.3, 0.6, M(0x4a3220, 1), true, 0.02);
      a.position.set(x + (k - 0.5) * 1.1, h * 0.62, z + d / 2 + 0.005);
      g.add(a);
    }
    if (pr > 0.72) {
      const p = palm(4 + pr * 2, i);
      p.position.set(x + w * 0.65, 0, z + d * 0.6);
      g.add(p);
    } else if (pr > 0.5) {
      const p = clayPot(0.3, pr > 0.6 ? 0xc46a3c : 0x2a8a94);
      p.position.set(x + 0.4, h, z);
      g.add(p);
    } else if (pr > 0.36) g.add(rug("red", 1.8, 1.1, x, z, pr, h + 0.02));
  }
}

// ---------------------------------------------------------------- courtyard

export class Courtyard {
  readonly group = new THREE.Group();
  readonly gate = new THREE.Group();
  readonly frontWall = new THREE.Group();
  readonly tree: THREE.Group;
  readonly chairs = new THREE.Group();
  readonly doodle = new THREE.Group();
  readonly bigPots = new THREE.Group();
  readonly lookout = new THREE.Group();
  readonly fire: THREE.Mesh;
  constructor() {
    const g = this.group;
    const A = plaster(0);
    g.add(ground(120, 16));
    slabs(g, -2.8, 5.6, 3, 1.6, 3);
    slabs(g, 2.6, -3.4, 1.6, 1.2, 8);

    // Back wall
    const back = wall(11.6, 2.9, 0.5, A);
    back.position.set(0, 0, -6);
    g.add(back);
    beamEnds(g, -2.5, 5, 2.55, -6, 7, "x");
    const sh1 = shelf(1.7, 0x1d8f93, "bowls", 1);
    sh1.position.set(2.75, 1.95, -5.97);
    const sh2 = shelf(1.7, 0x1d8f93, "bowls", 3);
    sh2.position.set(2.75, 1.5, -5.97);
    g.add(sh1, sh2);
    for (let i = 0; i < 4; i++) {
      const h = hangingHerbs(i);
      h.position.set(4.15 + i * 0.16, 2.05, -5.9);
      g.add(h);
    }
    g.add(between(V(4.0, 2.06, -5.9), V(4.8, 2.06, -5.9), 0.012, 0.012, M(0x6a4526)));

    // Right wall: arched window with a dotted curtain, shelf, herbs
    const right = wall(12.6, 2.9, 0.4, A, [{ x: -0.2, y: 0.95, w: 0.85, h: 1.15 }]);
    right.rotation.y = -Math.PI / 2;
    right.position.set(5.5, 0, 0.2);
    g.add(right);
    const win = new THREE.Group();
    const teal = M(0x1d8f9c, 0.7);
    win.add(archFrame(0.85, 1.15, 0.09, teal, 0.1));
    for (const s of [1, -1]) {
      const sh = new THREE.Group();
      sh.add(mesh(new RoundedBoxGeometry(0.44, 0.95, 0.05, 1, 0.015), teal, s * 0.22, 0.48, 0));
      for (let i = 0; i < 3; i++) sh.add(mesh(new THREE.BoxGeometry(0.34, 0.22, 0.07), M(0x177a86, 0.8), s * 0.22, 0.2 + i * 0.28, 0));
      sh.position.set(s * 0.5, 0, 0.06);
      sh.rotation.y = -s * 0.25;
      win.add(sh);
    }
    const curtain = canvasTexture(256, (c, s) => {
      c.fillStyle = "#8a2540";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) {
          c.fillStyle = (i + j) % 2 ? "#f0d9b0" : "#e0913a";
          c.beginPath();
          c.arc(16 + i * 32, 16 + j * 32, 5, 0, 7);
          c.fill();
        }
    });
    win.add(mesh(new THREE.PlaneGeometry(0.95, 1.2), new THREE.MeshStandardMaterial({ map: curtain, roughness: 1 }), 0, 0.6, -0.3));
    win.position.set(5.5, 0.95, 0.0);
    win.rotation.y = -Math.PI / 2;
    g.add(win);
    const sh3 = shelf(1.5, 0x8a5a30, "bowls", 2);
    sh3.position.set(5.48, 1.35, -1.75);
    sh3.rotation.y = -Math.PI / 2;
    g.add(sh3);
    for (let i = 0; i < 5; i++) {
      const h = hangingHerbs(i);
      h.position.set(5.38, 2.0, -3.1 + i * 0.17);
      g.add(h);
    }
    g.add(between(V(5.4, 2.0, -3.2), V(5.4, 2.0, -2.3), 0.012, 0.012, M(0x6a4526)));
    beamEnds(g, -5.6, 6, 2.5, 5.5, 11, "z", -1);
    for (const [y, z, r, c] of [[2.05, 1.35, 0.24, 0xc4862e], [1.75, 1.95, 0.3, 0xb5562c], [2.2, 2.5, 0.2, 0xd8b060]] as const) {
      for (let k = 0; k < 4; k++) {
        const t = mesh(new THREE.TorusGeometry(r * (1 - k * 0.24), r * 0.09, 8, 26), M(k % 2 ? 0xe8d2a0 : c, 0.95), 5.44, y, z);
        t.rotation.y = Math.PI / 2;
        g.add(t);
      }
    }
    // Neighbouring roof on the right (with the street artist's scribbles) and laundry
    g.add(block(9.1, 1.15, 0.5, 6.6, 2.3, 13, plaster(2)));
    const ln = laundry(3.2);
    ln.position.set(6.6, 2.3, -2.4);
    ln.rotation.y = -Math.PI / 2;
    g.add(ln);
    const red = M(0xb23a22, 0.9);
    const rr = mulberry32(8);
    for (let i = 0; i < 46; i++) {
      const s = mesh(new THREE.BoxGeometry(0.16 + rr() * 0.12, 0.012, 0.035), red, 7.3 + rr() * 1.5, 2.31, 1.6 + rr() * 1.3);
      s.rotation.y = rr() * 3;
      this.doodle.add(s);
    }
    g.add(this.doodle);
    for (const [x, z, h, s] of [[8.0, -8.8, 5.6, 1], [10.6, -5, 5.2, 4], [7.6, -11, 6.2, 9]] as const) {
      const p = palm(h, s);
      p.position.set(x, 0, z);
      g.add(p);
    }

    // Left: house with roof terrace, stair along the wall
    g.add(block(-8.6, 1.4, 0.3, 6.2, 2.8, 12.8, A));
    g.add(block(-8.6, 3.0, 6.5, 6.2, 0.5, 0.25, A), block(-11.6, 3.0, 0.3, 0.25, 0.5, 12.8, A), block(-8.6, 3.0, -6, 6.2, 0.5, 0.25, A));
    for (let i = 0; i < 11; i++) {
      const y = ((i + 1) / 11) * 2.8;
      g.add(block(-5.0, y / 2, 0.4 - i * 0.44, 1.05, y, 0.46, plaster(2), 0.03));
    }
    const ld = archDoor(0.85, 1.75, 0x2f7fb0);
    ld.position.set(-5.48, 0, 3.0);
    ld.rotation.y = Math.PI / 2;
    g.add(ld);
    beamEnds(g, 0.9, 6, 2.4, -5.5, 5, "z", 1);
    g.add(rug("blue", 2.2, 1.4, -8.4, -3.2, 0.1, 2.82), rug("teal", 1.8, 1.2, -9.6, 4.4, 0.3, 2.82));
    for (let i = 0; i < 4; i++) {
      const c = chair([0x3f7a4a, 0xa8432e, 0xd0902e, 0x2f6f9a][i]);
      c.position.set(-6.7, 2.8, -0.2 + i * 1.05);
      c.rotation.y = Math.PI / 2;
      this.chairs.add(c);
    }
    g.add(this.chairs);
    const bs = bush(0.9, 4);
    bs.position.set(-6.8, 2.8, -5.0);
    g.add(bs);
    for (const [x, y, z, c] of [[-6.1, 2.8, 5.4, 0x2a8a94], [-10.8, 2.8, -1.4, 0xc46a3c], [-10.6, 2.8, 1.4, 0x2a8a94]] as const) {
      const p = clayPot(0.24, c);
      p.position.set(x, y, z);
      g.add(p);
    }

    // Tree in a stone ring
    this.tree = shadeTree(1.02);
    this.tree.position.set(0, 0.2, -4);
    g.add(this.tree);
    const ring = new THREE.Group();
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2;
      const s = block(0, 0.21, 0, 0.5, 0.42 + (i % 3) * 0.012, 0.36, stone(), 0.05);
      s.position.set(Math.cos(a) * 1.22, 0, -4 + Math.sin(a) * 1.22);
      s.rotation.y = -a + Math.PI / 2;
      ring.add(s);
    }
    const soil = mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.34, 24), M(0x8a6240, 1), 0, 0.17, -4);
    ring.add(soil);
    g.add(ring);
    for (const [x, z, c, p] of [[-0.95, -5.2, 0xd8352c, 0x1a8a92], [1.0, -4.9, 0xd8352c, 0xc4663a], [1.75, -4.6, 0xe85a9a, 0x1a8a92], [4.9, -2.6, 0xe06ab0, 0x2a8a94], [4.95, 1.2, 0xd8352c, 0xc4663a]] as const) {
      const f = flowerPot(c, p);
      f.position.set(x, x > -1 && x < 1.1 ? 0.33 : 0, z);
      g.add(f);
    }

    // Oven
    const ov = new THREE.Group();
    ov.add(mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.5, 28), mat("brick", () => new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.95 })), 0, 0.25, 0));
    ov.add(ell(0.66, 0.62, 0.62, M(0xd9a468, 0.95), 0, 0.5, 0, 30));
    const mouth = solidArch(0.42, 0.38, new THREE.MeshBasicMaterial({ color: 0x1c0f08 }), true, 0.12);
    mouth.position.set(0, 0.52, 0.52);
    const mf = archFrame(0.42, 0.38, 0.08, M(0xb5683a, 0.95), 0.16);
    mf.position.set(0, 0.52, 0.5);
    this.fire = ell(0.13, 0.09, 0.05, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.9, 0.2) }), 0, 0.6, 0.64, 14);
    ov.add(mouth, mf, this.fire);
    ov.position.set(4.2, 0, -4.7);
    ov.rotation.y = -0.5;
    g.add(ov);
    for (const [x, z, r, c] of [[5.0, -3.5, 0.3, 0xc96a3a], [3.0, -5.4, 0.26, 0xb85a34], [5.0, 3.6, 0.36, 0xc96a3a], [4.7, 4.5, 0.24, 0x2a8a94]] as const) {
      const p = clayPot(r, c);
      p.position.set(x, 0, z);
      g.add(p);
    }

    // Rugs
    g.add(rug("red", 3.7, 2.4, 0, 1.1), rug("yellow", 1.5, 2.3, -2.1, 3.9), rug("blue", 1.5, 2.4, 2.15, 4.1), rug("teal", 1.7, 2.1, 2.5, -1.7));

    // A neighbour's roof across the lane, with the best seat for the fight
    this.lookout.add(block(-0.6, 1.1, 10.3, 2.6, 2.2, 2.0, plaster(2)));
    const lc = chair(0x7a5a34);
    lc.position.set(-0.45, 2.2, 10.1);
    lc.rotation.y = PI;
    this.lookout.add(lc);
    g.add(this.lookout);

    // Two huge clay jars (only for the shout)
    const pa = clayPot(0.62, 0xd9733a);
    pa.position.set(-2.1, 0, 3.6);
    const pb = clayPot(0.55, 0x2a7f9a, 0xe6b98a);
    pb.position.set(2.0, 0, 3.4);
    this.bigPots.add(pa, pb);
    g.add(this.bigPots);

    // Low front wall draped with rugs
    const fw = this.frontWall;
    fw.add(block(0, 0.5, 6.4, 11.6, 1.0, 0.42, A));
    for (const [k, x, w] of [["blue", -0.9, 0.75], ["green", 0.95, 0.9], ["red", -3.6, 0.8], ["teal", 3.7, 0.8]] as const) {
      const a = hanging(k, w, 0.85);
      a.position.set(x, 1.04, 6.63);
      const b = hanging(k, w, 0.5);
      b.position.set(x, 1.04, 6.17);
      b.rotation.y = Math.PI;
      const c = mesh(new THREE.BoxGeometry(w, 0.02, 0.46), kilimMat(k), x, 1.03, 6.4);
      fw.add(a, b, c);
    }
    const iv = bush(0.55, 11);
    iv.position.set(5.0, 0.7, 6.6);
    const iv2 = bush(0.5, 14);
    iv2.position.set(-5.2, 0.6, 6.7);
    fw.add(iv, iv2);
    g.add(fw);

    // Gatehouse (swapped in for shots through the doorway)
    const gt = this.gate;
    const gw = wall(9, 3.4, 0.5, A, [{ x: 0, y: -0.01, w: 1.8, h: 2.35, arch: false }], 0.09);
    gw.position.set(-1.4, 0, 6.8);
    gt.add(gw);
    const T = wood("#8a5730");
    const gx = -1.4;
    gt.add(block(gx - 1.02, 1.2, 6.82, 0.22, 2.4, 0.34, T, 0.03), block(gx + 1.02, 1.2, 6.82, 0.22, 2.4, 0.34, T, 0.03), block(gx, 2.45, 6.84, 2.75, 0.26, 0.42, T, 0.04));
    const cols = [0xd9642e, 0xf0e2c4, 0x1f8f96, 0xd9642e, 0xf0e2c4, 0xc23a22, 0x1f8f96, 0xf0e2c4, 0x1f8f96];
    cols.forEach((c, i) => {
      const d = mesh(new RoundedBoxGeometry(0.15, 0.15, 0.05, 1, 0.015), M(c, 0.5), gx - 0.92 + i * 0.23, 2.76 + Math.sin((i / 8) * Math.PI) * 0.06, 6.84);
      d.rotation.z = Math.PI / 4;
      gt.add(d);
    });
    const la = lamp();
    la.scale.setScalar(1.5);
    la.position.set(gx + 1.55, 2.0, 7.05);
    gt.add(la, between(V(gx + 1.55, 2.35, 7.05), V(gx + 1.55, 2.38, 6.8), 0.015, 0.015, M(0x5a3a20)));
    const leaf = block(0, 1.15, 0, 0.06, 2.3, 0.95, M(0x1d8f93, 0.8), 0.02);
    leaf.position.set(gx - 0.9, 0, 6.3);
    leaf.rotation.y = 0.12;
    const fp = flowerPot(0xd8352c, 0xc4663a);
    fp.scale.setScalar(1.35);
    fp.position.set(gx - 1.55, 0, 7.6);
    gt.add(leaf, fp);
    slabs(gt, gx, 7.2, 1.6, 1.2, 6);
    gt.visible = false;
    g.add(gt);

    // City beyond the walls
    const tw = tower(9, { value: 0 });
    tw.position.set(3.4, 0, -15);
    g.add(tw);
    const h1 = house(3.4, 4.4, 3, 2, { m: 0 });
    h1.position.set(5.2, 0, -7.4);
    const h2 = house(4, 3.6, 3, 4, { m: 1 });
    h2.position.set(-3.6, 0, -10);
    g.add(h1, h2);
    townBackdrop(g, 12, (x, z) => (Math.abs(x) > 14 || Math.abs(z) > 14) && !(Math.abs(x - 3.4) < 3.5 && z > -18 && z < -10) && z < 13, 70, 40);
    townBackdrop(g, 29, (x, z) => z > 15 && Math.abs(x) > 3, 24, 34);
    shadowed(g);
    this.tree.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    this.bigPots.visible = false;
  }
}

const brickTex = () =>
  canvasTexture(256, (g, s) => {
    g.fillStyle = "#d8b48a";
    g.fillRect(0, 0, s, s);
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 13; c++) {
        g.fillStyle = ["#b8683e", "#c47a4c", "#a85c36", "#cc8656"][(r * 3 + c * 5) % 4];
        g.fillRect(((c + (r % 2) * 0.5) * s) / 12 - 10, (r * s) / 5 + 3, s / 12 - 4, s / 5 - 6);
      }
  });

// ---------------------------------------------------------------- street

export class Street {
  readonly group = new THREE.Group();
  readonly stalls = new THREE.Group();
  constructor() {
    const g = this.group;
    g.add(ground(140, 20));
    const L = [
      [3.6, 3.4], [4.2, 4.8], [3.2, 3.0], [4.4, 4.2], [3.6, 5.0], [4.2, 3.2], [4, 4.4], [4, 3.4],
    ] as const;
    const doors = [0x2a7fa0, 0x2f7a4a, 0x8a4a2a, 0x1d8f93];
    for (const s of [-1, 1]) {
      let z = 16;
      L.forEach(([w, h0], i) => {
        const h = s > 0 ? h0 * 0.8 : h0;
        const b = house(w, h, 5, i * 2 + (s > 0 ? 1 : 0), { door: doors[(i + (s > 0 ? 2 : 0)) % 4] });
        b.rotation.y = (-s * Math.PI) / 2;
        b.position.set(s * (2.9 + (i % 2) * 0.12), 0, z - w / 2);
        g.add(b);
        z -= w - 0.02;
      });
    }
    // Dead end: a tall house with a green door
    const end = house(9, 5.2, 5, 5, { door: 0x2f7a4a, m: 0 });
    end.position.set(-1.6, 0, -14.6);
    g.add(end);
    const aw = [["#e8452e", "#fff4e0"], ["#1d8f9c", "#fff4e0"], ["#efb02c", "#fff4e0"], ["#2f62b8", "#fff4e0"], ["#e8743a", "#fff4e0"], ["#a83c9a", "#fff4e0"]];
    aw.forEach(([a, b], i) => {
      const st = awningStall(a, b, i);
      st.rotation.y = Math.PI / 2;
      st.position.set(-2.05, 0, 12.6 - i * 3.6);
      this.stalls.add(st);
    });
    g.add(this.stalls);
    for (const [x, z, c, p] of [[2.45, 9, 0xd8352c, 0xc4663a], [2.5, 1.2, 0xe85a9a, 0x1a8a92], [2.5, -6, 0xd8352c, 0x1a8a92]] as const) {
      const f = flowerPot(c, p);
      f.scale.setScalar(1.2);
      f.position.set(x, 0, z);
      g.add(f);
    }
    for (const [x, z, r] of [[2.4, 4.4, 0.32], [2.3, -2.4, 0.36], [2.5, -2.9, 0.25], [-2.4, -9.4, 0.3]] as const) {
      const p = clayPot(r);
      p.position.set(x, 0, z);
      g.add(p);
    }
    // Bunting across the far end
    for (let i = 0; i < 16; i++) {
      const u = i / 15;
      const t = new THREE.Mesh(new THREE.CircleGeometry(0.17, 3), M(i % 2 ? 0xd8452e : 0xfff2dc, 0.9, { side: THREE.DoubleSide }));
      t.rotation.z = -Math.PI / 2;
      t.position.set(lerp(-2.8, 2.8, u), 3.5 - Math.sin(u * Math.PI) * 0.45, -9.5);
      g.add(t);
    }
    const iv = bush(0.7, 3);
    iv.position.set(-2.7, 3.2, 5.6);
    g.add(iv);
    townBackdrop(g, 5, (x, z) => Math.abs(x) > 9.5 || z < -22, 80, 48);
    for (let i = 0; i < 9; i++) {
      const p = palm(5.5 + hash(i, 2) * 2.5, i + 2);
      p.position.set(-12 + i * 3.4, 0, -21 - hash(i, 7) * 6);
      g.add(p);
    }
    shadowed(g);
  }
}

// ---------------------------------------------------------------- rooms

const latticeWindow = (w: number, h: number) => {
  const g = new THREE.Group();
  g.add(archFrame(w, h, 0.07, plaster(2), 0.05));
  g.add(solidArch(w, h, M(0xd9bb8c, 0.95), true, 0.02));
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.3) });
  const n = 6;
  for (let r = 0; r < 10; r++)
    for (let c = 0; c < n; c++) {
      const x = (c - (n - 1) / 2 + (r % 2) * 0.5 - 0.25) * (w / n);
      const y = 0.07 + r * (h / 10.6);
      const lim = y > h - w * 0.62 ? (w / 2) * Math.sqrt(Math.max(0, (h - y) / (w * 0.62))) : w / 2;
      if (Math.abs(x) < lim - 0.03) g.add(mesh(new THREE.CircleGeometry(w * 0.05, 10), lit, x, y, 0.026));
    }
  return g;
};

const glowNiche = (w: number, h: number) => {
  const g = new THREE.Group();
  const t = canvasTexture(128, (c, s) => {
    const gr = c.createRadialGradient(s / 2, s * 0.72, 4, s / 2, s * 0.65, s * 0.7);
    gr.addColorStop(0, "#fff0b8");
    gr.addColorStop(0.35, "#ffb348");
    gr.addColorStop(1, "#9a4a14");
    c.fillStyle = gr;
    c.fillRect(0, 0, s, s);
  });
  const shape = new THREE.ShapeGeometry(new THREE.Shape(archShape(w, h).getPoints(10)));
  const p = shape.attributes.position;
  const uv = shape.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
  g.add(mesh(shape, new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.25, 1.2, 1.1) }), 0, 0, 0.012), archFrame(w, h, 0.045, plaster(2), 0.05));
  g.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.1, 10), M(0xf6ecd8), 0, 0.05, 0.04), ell(0.012, 0.03, 0.012, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1) }), 0, 0.13, 0.04, 8));
  return g;
};

const bookNiche = (w: number, h: number, seed: number) => {
  const g = new THREE.Group();
  g.add(solidArch(w, h, M(0x8a6038, 1), true, 0.01), archFrame(w, h, 0.07, plaster(2), 0.16));
  const n = Math.floor((h - 0.5) / 0.42);
  for (let i = 0; i < n; i++) {
    const y = 0.08 + i * 0.42;
    g.add(mesh(new THREE.BoxGeometry(w * 0.96, 0.03, 0.2), M(0x6a4426), 0, y, 0.1));
    const flat = (i + seed) % 2 === 0;
    const b = books(flat ? 3 : Math.floor(w / 0.09), seed * 5 + i, !flat);
    b.position.set(flat ? -w * 0.2 : -w * 0.4, y + 0.015, 0.1);
    g.add(b);
    if (flat) {
      const b2 = books(4, seed * 3 + i, true);
      b2.position.set(w * 0.08, y + 0.015, 0.1);
      g.add(b2);
    }
  }
  return g;
};

const ornamentBand = () => {
  const t = canvasTexture(256, (g, s) => {
    g.fillStyle = "#d9b27a";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "#8a5a2c";
    g.lineWidth = 10;
    g.strokeRect(-20, 14, s + 40, s - 28);
    g.lineWidth = 12;
    for (let i = 0; i < 2; i++) {
      const x = i * 128 + 64;
      g.beginPath();
      g.moveTo(x, 50);
      g.lineTo(x + 52, 128);
      g.lineTo(x, 206);
      g.lineTo(x - 52, 128);
      g.closePath();
      g.stroke();
      g.fillStyle = "#8a5a2c";
      g.beginPath();
      g.arc(x, 128, 18, 0, 7);
      g.fill();
    }
  });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
};

const band = (w: number, h: number, m: THREE.MeshStandardMaterial) => {
  const g = new THREE.BoxGeometry(w, h, 0.04);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * w) / (h * 2));
  return new THREE.Mesh(g, m);
};

export function lowDesk(book: number, open = false): THREE.Group {
  const g = new THREE.Group();
  const w = wood("#8a5730");
  g.add(block(0, 0.27, 0, 0.8, 0.05, 0.4, w, 0.015), block(-0.35, 0.13, 0, 0.05, 0.26, 0.36, w, 0.015), block(0.35, 0.13, 0, 0.05, 0.26, 0.36, w, 0.015));
  if (open) {
    for (const s of [1, -1]) {
      const p = mesh(new RoundedBoxGeometry(0.2, 0.03, 0.26, 2, 0.01), M(0xf6edd6), s * 0.1, 0.315, 0);
      p.rotation.z = s * 0.1;
      g.add(p);
    }
    g.add(mesh(new THREE.BoxGeometry(0.44, 0.012, 0.29), M(book), 0, 0.3, 0), mesh(new THREE.BoxGeometry(0.02, 0.006, 0.36), M(0xb52a22), 0, 0.335, 0.03));
  } else {
    g.add(mesh(new RoundedBoxGeometry(0.27, 0.06, 0.2, 2, 0.012), M(book, 0.7), 0, 0.328, 0), mesh(new THREE.BoxGeometry(0.255, 0.04, 0.19), M(0xf3e8cc), 0.008, 0.328, 0.008));
  }
  return shadowed(g);
}

const bracket = (o: THREE.Object3D) => o.traverse((c) => ((c as THREE.Mesh).castShadow = false));

/** Sufyan's small plain study. */
export class SufyanRoom {
  readonly group = new THREE.Group();
  readonly front = new THREE.Group();
  readonly gobo = new THREE.Group();
  constructor() {
    const g = this.group;
    const P = mat("roomA", () => new THREE.MeshStandardMaterial({ map: adobe("#eedcbb", 77, 0), roughness: 0.95 }));
    const shell = new THREE.Group();
    const back = wall(7.2, 3.6, 0.3, P, [], 0);
    back.position.z = -3;
    const lw = wall(7.2, 3.6, 0.3, P, [], 0);
    lw.rotation.y = Math.PI / 2;
    lw.position.set(-3.4, 0, 0);
    const rw = wall(7.2, 3.6, 0.3, P, [], 0);
    rw.rotation.y = -Math.PI / 2;
    rw.position.set(3.4, 0, 0);
    shell.add(back, lw, rw, block(0, 3.6, 0, 7.2, 0.1, 7, M(0x6b4527, 1)));
    for (let i = 0; i < 6; i++) shell.add(block(-2.9 + i * 1.16, 3.42, 0, 0.2, 0.24, 6.6, wood("#6a4224"), 0.03));
    g.add(shell);
    // Straw mats with dark red bindings
    const straw = canvasTexture(256, (c, s) => {
      c.fillStyle = "#dca83c";
      c.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        c.fillStyle = y % 8 ? "rgba(150,96,20,0.20)" : "rgba(255,226,140,0.22)";
        c.fillRect(0, y, s, 2);
      }
    }, 3);
    const mt = new THREE.MeshStandardMaterial({ map: straw, roughness: 0.95 });
    const bd = M(0x6a2a1c, 0.95);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) g.add(mesh(new THREE.BoxGeometry(2.26, 0.02, 2.04), mt, -2.27 + i * 2.27, 0, -2 + j * 2.05));
    for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.09, 0.03, 6.2), bd, -3.4 + i * 2.27, 0, 0), mesh(new THREE.BoxGeometry(6.8, 0.03, 0.09), bd, 0, 0, -3.02 + i * 2.05));
    g.add(rug("white", 2.7, 1.9, 0.55, -1.0, 0, 0.03));
    g.add(block(0.75, 0.06, -1.35, 1.25, 0.07, 0.85, M(0x5f8a34, 1), 0.03));
    // Back wall dressing
    const sh = shelf(2.9, 0x6a4224, "mixed", 5);
    sh.position.set(-1.1, 2.25, -2.98);
    g.add(sh);
    for (let i = 0; i < 6; i++) {
      const h = hangingHerbs(i);
      h.position.set(-2.4 + i * 0.52, 2.2, -2.8);
      g.add(h);
    }
    const lat = latticeWindow(0.55, 0.85);
    lat.position.set(1.7, 2.0, -2.99);
    const gn = glowNiche(0.36, 0.62);
    gn.position.set(0.5, 1.25, -2.99);
    g.add(lat, gn);
    const cloak = new THREE.PlaneGeometry(0.62, 1.05, 14, 8);
    const cp = cloak.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i) / 1.05 + 0.5;
      cp.setX(i, cp.getX(i) * lerp(1.1, 0.35, y * y));
      cp.setZ(i, 0.05 + Math.sin(cp.getX(i) * 26) * 0.03 * (1 - y * 0.5));
    }
    cloak.computeVertexNormals();
    g.add(mesh(cloak, M(0x8a6a52, 1, { side: THREE.DoubleSide }), -1.45, 1.35, -2.96));
    const gd = new THREE.Group();
    gd.add(ell(0.12, 0.14, 0.1, M(0xd09a50, 0.7), 0, 0, 0), ell(0.055, 0.1, 0.055, M(0xd09a50, 0.7), 0, 0.16, 0), between(V(0, 0.24, 0), V(0, 0.42, -0.06), 0.008, 0.008, M(0x6a4526)));
    gd.position.set(-0.5, 1.45, -2.85);
    g.add(gd);
    const jar = clayPot(0.33, 0xc4603a);
    jar.scale.y = 1.4;
    jar.position.set(1.85, 0, -2.5);
    g.add(jar);
    const chest = block(-1.35, 0.25, -2.6, 0.95, 0.5, 0.5, wood("#6a4224"), 0.03);
    g.add(chest);
    for (const [x, y, z, n, s] of [[-1.55, 0.5, -2.6, 5, 2], [-1.1, 0.5, -2.6, 3, 5], [-2.6, 0, -2.2, 7, 4], [2.6, 0, -1.9, 6, 9], [2.35, 0, -2.4, 4, 12], [-2.9, 0, -1.4, 4, 15]] as const) {
      const b = books(n, s, false);
      b.position.set(x, y + 0.01, z);
      g.add(b);
    }
    // Side walls: niche shelves left and right
    for (const s of [-1, 1]) {
      const n = bookNiche(0.95, 1.9, 3 + s);
      n.rotation.y = (-s * Math.PI) / 2;
      n.position.set(s * 3.38, 0.5, -0.6);
      g.add(n);
      const l2 = latticeWindow(0.5, 0.8);
      l2.rotation.y = (-s * Math.PI) / 2;
      l2.position.set(s * 3.38, 1.9, 1.1);
      g.add(l2);
    }
    const sh2 = shelf(1.3, 0x6a4224, "mixed", 8);
    sh2.rotation.y = Math.PI / 2;
    sh2.position.set(-3.38, 1.9, -2.0);
    g.add(sh2);
    const cb = clayPot(0.36, 0xc96a3a);
    cb.scale.y = 1.35;
    cb.position.set(-2.75, 0, 0.35);
    g.add(cb);
    shadowed(g);
    bracket(shell);
    // Street front with the pointed archway
    const f = this.front;
    const fw = wall(12, 6, 0.4, plaster(0), [{ x: 0, y: 0.05, w: 2.6, h: 3.2 }], 0.05);
    fw.position.z = 3.6;
    f.add(fw, block(0, 0.02, 3.5, 2.9, 0.1, 0.7, stone(), 0.03));
    const dl = block(0, 1.35, 0, 0.09, 2.7, 1.15, wood("#5e3a20"), 0.02);
    dl.position.set(1.22, 0, 2.7);
    dl.rotation.y = -0.12;
    f.add(dl);
    const gr = ground(40, 6);
    gr.position.set(0, -0.03, 23.2);
    f.add(gr);
    for (let i = 0; i < 6; i++) f.add(block(-2.6 + i * 1.05, 0.02, 4.5 + hash(i, 3) * 0.15, 0.85, 0.09, 0.4, stone(), 0.03));
    const jug = clayPot(0.13, 0xb8505a);
    jug.position.set(-0.75, 0, 5.0);
    f.add(jug);
    shadowed(f);
    bracket(fw);
    g.add(f);
    // Shadow-only window frame that throws bars of light on the mats
    const gm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (const [x, y, w, h] of [[0, 1.6, 4.4, 0.7], [0, -1.6, 4.4, 0.7], [-1.9, 0, 0.7, 3], [1.9, 0, 0.7, 3], [0, 0, 0.12, 3], [0, 0.35, 4, 0.12]] as const) this.gobo.add(mesh(new THREE.BoxGeometry(w, h, 0.05), gm, x, y, 0));
    this.gobo.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    g.add(this.gobo);
    this.gobo.visible = false;
  }
}

/** Abu Hanifa's hall: dais with rugs, niches, big studded doors onto the street. */
export class HanifaRoom {
  readonly group = new THREE.Group();
  readonly doors: THREE.Group[] = [];
  readonly backdropArch = new THREE.Group();
  readonly frontWall: THREE.Mesh;
  readonly outside = new THREE.Group();
  readonly facade = new THREE.Group();
  constructor() {
    const g = this.group;
    const P = mat("roomB", () => new THREE.MeshStandardMaterial({ map: adobe("#edd3a6", 91, 0), roughness: 0.95 }));
    const shell = new THREE.Group();
    const H = 4.0;
    const back = wall(9.4, H, 0.3, P, [], 0);
    back.position.z = -5;
    const lw = wall(10.4, H, 0.3, P, [], 0);
    lw.rotation.y = Math.PI / 2;
    lw.position.set(-4.6, 0, -0.2);
    const rw = wall(10.4, H, 0.3, P, [], 0);
    rw.rotation.y = -Math.PI / 2;
    rw.position.set(4.6, 0, -0.2);
    this.frontWall = wall(9.4, H, 0.4, P, [{ x: 0, y: -0.01, w: 2.3, h: 3.1, arch: false }], 0);
    this.frontWall.position.z = 5.0;
    shell.add(back, lw, rw, this.frontWall, block(0, H + 0.05, -0.2, 9.4, 0.1, 10.4, M(0xb9824a, 1)));
    for (let i = 0; i < 9; i++) shell.add(block(0, H - 0.12, -4.6 + i * 1.12, 9.2, 0.24, 0.2, wood("#6a4224"), 0.03));
    g.add(shell);
    const fl = block(0, -0.05, -0.2, 9.4, 0.1, 10.4, mat("floorB", () => new THREE.MeshStandardMaterial({ map: adobe("#d9ae74", 44, 0), roughness: 0.95 })), 0.01);
    g.add(fl);
    const B = ornamentBand();
    // Dais
    const dz = -3.35;
    g.add(block(0, 0.16, dz, 9.2, 0.32, 3.3, mat("dais", () => new THREE.MeshStandardMaterial({ map: adobe("#d8a868", 23, 0), roughness: 0.9 })), 0.03));
    g.add(block(0, 0.325, dz + 1.62, 9.2, 0.06, 0.14, wood("#7a4a28"), 0.02));
    const db = band(9.2, 0.16, B);
    db.position.set(0, 0.14, dz + 1.66);
    g.add(db);
    g.add(rug("white", 3.0, 2.2, -1.55, dz + 0.3, 0, 0.34), rug("red", 3.0, 2.2, 1.55, dz + 0.3, 0, 0.345), rug("yellow", 2.4, 2, 0, dz + 0.25, 0, 0.35));
    // Floor rugs
    g.add(rug("white", 5.6, 3.6, 0, 0.35, 0, 0.012), rug("red", 4.8, 2.9, 0, 0.35, 0, 0.026), rug("teal", 3.0, 1.35, 0, 3.6, 0, 0.012));
    // Back wall
    const lat = latticeWindow(0.8, 1.1);
    lat.position.set(0, 2.5, -4.99);
    g.add(lat);
    const bb = band(9.2, 0.16, B);
    bb.position.set(0, 2.38, -4.98);
    g.add(bb);
    for (const x of [-1.9, 1.9, -3.4, 3.4]) {
      const n = Math.abs(x) < 2.5 ? glowNiche(0.34, 0.5) : glowNiche(0.3, 0.46);
      n.position.set(x, 2.85, -4.99);
      g.add(n);
    }
    const sh = shelf(2.6, 0x6a4224, "books", 3);
    sh.position.set(0, 1.85, -4.98);
    g.add(sh);
    for (const x of [-2.25, 2.25]) {
      const h = hanging("teal", 0.8, 1.5);
      h.position.set(x, 2.22, -4.93);
      g.add(h, between(V(x - 0.5, 2.24, -4.92), V(x + 0.5, 2.24, -4.92), 0.018, 0.018, M(0x6a4526)));
    }
    for (const x of [-3.7, 3.7]) {
      const n = bookNiche(0.9, 1.75, x > 0 ? 2 : 5);
      n.position.set(x, 0.35, -4.99);
      g.add(n);
    }
    // Low bench with books and bolsters
    g.add(block(0, 0.45, -4.7, 7.6, 0.24, 0.42, P, 0.03));
    for (let i = 0; i < 11; i++) {
      const b = books(2 + (i % 3), i * 3 + 2, false);
      b.position.set(-2.9 + i * 0.58, 0.58, -4.68);
      g.add(b);
    }
    for (const [x, z, k] of [[-0.95, -3.0, "teal"], [0.95, -2.95, "teal"], [2.9, -4.0, "orange"], [-2.9, -4.0, "orange"]] as const) {
      const c = cushion(k, 1, 0.62, 0.16, 0.44);
      c.position.set(x, 0.43, z);
      c.rotation.y = x;
      g.add(c);
    }
    // Side walls
    for (const s of [-1, 1]) {
      for (const z of [-2.4, 0.2, 2.4]) {
        const n = bookNiche(0.95, 2.0, Math.round(z + 4 + s));
        n.rotation.y = (-s * Math.PI) / 2;
        n.position.set(s * 4.58, 0.35, z);
        g.add(n);
      }
      for (const z of [-1.1, 1.4, 3.4]) {
        const n = glowNiche(0.32, 0.5);
        n.rotation.y = (-s * Math.PI) / 2;
        n.position.set(s * 4.58, 2.85, z);
        g.add(n);
      }
      const b = band(10.2, 0.16, B);
      b.rotation.y = Math.PI / 2;
      b.position.set(s * 4.58, 2.55, -0.2);
      g.add(b);
    }
    for (const [x, z, r, c] of [[-3.9, 4.2, 0.36, 0xc96a3a], [3.9, 4.1, 0.4, 0xc4603a], [4.0, 1.3, 0.22, 0xb5562c]] as const) {
      const p = clayPot(r, c);
      p.scale.y = 1.3;
      p.position.set(x, 0, z);
      g.add(p);
    }
    for (const [x, z, c] of [[-2.9, 3.3, 0xc4304a], [3.2, 3.0, 0x2f55b8], [2.5, 3.5, 0xc4304a]] as const) {
      const cu = ell(0.36, 0.08, 0.28, M(c, 0.95), x, 0.08, z);
      cu.rotation.y = z;
      g.add(cu);
    }
    // Hanging lamps
    for (const x of [-2.3, 2.3]) {
      const l = new THREE.Group();
      const br = M(0xb58a34, 0.35, { metalness: 0.8 });
      l.add(mesh(new THREE.LatheGeometry([[0, 0], [0.12, 0.03], [0.24, 0.12], [0.22, 0.13], [0, 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 24), br), ell(0.03, 0.06, 0.03, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.4, 0.9) }), 0, 0.17, 0, 10));
      for (let i = 0; i < 3; i++) l.add(between(V(Math.cos(i * 2.1) * 0.22, 0.13, Math.sin(i * 2.1) * 0.22), V(0, 0.75, 0), 0.006, 0.006, br));
      l.position.set(x, 2.85, -1.6);
      g.add(l);
    }
    // Doors
    for (const s of [-1, 1]) {
      const d = new THREE.Group();
      const leaf = new THREE.Group();
      leaf.add(block((-s * 1.13) / 2, 1.55, 0, 1.12, 3.06, 0.1, wood("#6e4425"), 0.015));
      const st = M(0xb5883a, 0.35, { metalness: 0.8 });
      const fr = wood("#54321a");
      for (const f of [1, -1]) {
        for (let k = 0; k < 3; k++) {
          const dm = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 4, 4), fr);
          dm.position.set((-s * 1.13) / 2, 0.55 + k * 1.0, f * 0.055);
          leaf.add(dm, ell(0.055, 0.055, 0.03, st, (-s * 1.13) / 2, 0.55 + k * 1.0, f * 0.06, 14));
        }
        for (const y of [0.1, 1.05, 2.05, 3.0]) for (let k = 0; k < 5; k++) leaf.add(ell(0.026, 0.026, 0.02, st, -s * (0.1 + k * 0.23), y, f * 0.055, 10));
      }
      d.add(leaf);
      d.position.set(s * 1.14, 0, 4.85);
      g.add(d);
      this.doors.push(d);
    }
    // Side archway into the next room, used as a foreground frame
    const fa = wall(9, 5, 0.35, P, [{ x: 0, y: -0.01, w: 2.7, h: 3.5 }], 0);
    this.backdropArch.add(fa);
    this.backdropArch.visible = false;
    g.add(this.backdropArch);
    shadowed(g);
    bracket(shell);
    bracket(this.backdropArch);
    // Street outside
    const o = this.outside;
    const gr = ground(60, 9);
    gr.position.set(0, -0.04, 34.7);
    o.add(gr);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const h = house(4, 4.4 + (i % 2) * 0.8, 3, i + (s > 0 ? 3 : 0), { door: i % 2 ? 0x2a7fa0 : 0x2f7a4a });
        h.rotation.y = (-s * Math.PI) / 2;
        h.position.set(s * (2.5 + (i % 2) * 0.2), 0, 8.2 + i * 4);
        o.add(h);
      }
    const st = awningStall("#e8743a", "#fff4e0", 2);
    st.rotation.y = -Math.PI / 2;
    st.position.set(1.7, 0, 13);
    const eh = house(8, 3.4, 3, 6, { door: 0x8a4a2a });
    eh.rotation.y = Math.PI;
    eh.position.set(0, 0, 25);
    o.add(st, eh);
    for (let i = 0; i < 4; i++) {
      const p = palm(6, i);
      p.position.set(-5 + i * 3, 0, 30);
      o.add(p);
    }
    shadowed(o);
    g.add(o);
    // Facade seen from the street
    const fc = this.facade;
    const fw = wall(9.4, 5.2, 0.12, plaster(0), [{ x: 0, y: -0.01, w: 2.3, h: 3.1, arch: false }], 0.05);
    fw.position.z = 5.16;
    fc.add(fw);
    fc.add(block(0, 3.28, 5.2, 3.1, 0.3, 0.2, wood("#6e4425"), 0.02));
    const fb = band(3.6, 0.2, B);
    fb.position.set(0, 3.56, 5.2);
    fc.add(fb, block(0, 0, 5.3, 2.7, 0.1, 0.5, stone(), 0.02));
    shadowed(fc);
    bracket(fw);
    g.add(fc);
  }
}

// ---------------------------------------------------------------- sunset roof

export class RoofTop {
  readonly group = new THREE.Group();
  readonly sails: THREE.Object3D[] = [];
  readonly water: THREE.Mesh;
  constructor() {
    const g = this.group;
    const A = plaster(3);
    const fl = block(0, -1.6, 2.2, 7.6, 3.2, 8.0, A, 0.05);
    g.add(fl);
    g.add(block(0, 0.14, -1.68, 7.6, 0.28, 0.28, A), block(-3.66, 0.25, 2.2, 0.28, 0.5, 8, A), block(3.66, 0.25, 2.2, 0.28, 0.5, 8, A));
    g.add(rug("blue", 3.6, 1.7, 0, -0.35));
    const tk = hanging("teal", 1.0, 1.75);
    tk.rotation.y = Math.PI;
    tk.position.set(-0.75, 0.3, -1.85);
    g.add(tk, mesh(new THREE.BoxGeometry(1.0, 0.02, 0.32), kilimMat("teal"), -0.75, 0.29, -1.68));
    beamEnds(g, -3.5, -1.5, -0.65, -1.8, 2, "x", -1);
    beamEnds(g, 0.2, 3.5, -0.65, -1.8, 4, "x", -1);
    const back = ground(90, 12);
    back.position.set(0, -0.35, 51.3);
    g.add(back);
    const w = new THREE.Group();
    w.add(block(0, 0.55, 0, 0.7, 1.1, 0.06, M(0x2f7fb0, 0.8), 0.01), block(0, 1.15, -0.03, 0.95, 0.12, 0.14, wood("#7a4a28"), 0.02));
    w.position.set(1.0, -2.3, -1.83);
    g.add(w);
    for (const [x, z, c, p] of [[-2.3, -1.15, 0x7a9a3a, 0x1a8a92], [2.4, -1.15, 0xd8352c, 0xc4663a]] as const) {
      const f = flowerPot(c, p);
      f.position.set(x, 0, z);
      g.add(f);
    }
    const jar = clayPot(0.3);
    jar.position.set(-3.0, 0, 0.9);
    g.add(jar);
    // Lower roofs down to the river
    const r = mulberry32(17);
    for (let i = 0; i < 26; i++) {
      const x = -13 + (i % 9) * 3.2 + r();
      const z = -5.4 - Math.floor(i / 9) * 4.2 - r();
      const h = 2.3 - Math.floor(i / 9) * 0.75 + r() * 0.5;
      const b = block(0, 0, 0, 3 + r() * 0.8, h, 3.6, A, 0.06);
      b.position.set(x, -3.2 + h / 2, z);
      g.add(b);
      const w2 = block(0, 0, 0, 3.1, 0.2, 0.16, A);
      w2.position.set(x, -3.2 + h + 0.08, z + 1.7);
      g.add(w2);
      if (i % 4 === 1) g.add(rug((["red", "blue"] as const)[i % 2], 1.6, 1, x, z, 0.1, -3.18 + h));
      if (i % 5 === 2) {
        const p = clayPot(0.28);
        p.position.set(x + 0.5, -3.2 + h, z);
        g.add(p);
      }
    }
    const tw = tower(8.6, { value: 1 });
    tw.position.set(4.6, -3.2, -14);
    g.add(tw);
    for (let i = 0; i < 5; i++) {
      const p = block(0, 0, 0, 2.6, 3, 2.6, A);
      p.position.set(8.4 + i * 2.2, -1.9, -14 - (i % 2));
      g.add(p);
    }
    // River
    const wt = canvasTexture(512, (c, s) => {
      const gr = c.createLinearGradient(0, 0, 0, s);
      gr.addColorStop(0, "#ecc08c");
      gr.addColorStop(1, "#c09078");
      c.fillStyle = gr;
      c.fillRect(0, 0, s, s);
      const q = mulberry32(3);
      for (let i = 0; i < 420; i++) {
        c.fillStyle = q() > 0.45 ? "rgba(255,226,160,0.35)" : "rgba(120,72,62,0.28)";
        c.fillRect(q() * s, q() * s, 14 + q() * 60, 1.5 + q() * 1.5);
      }
    });
    wt.repeat.set(5, 2);
    this.water = mesh(new THREE.PlaneGeometry(160, 34), new THREE.MeshBasicMaterial({ map: wt }), 0, -3.4, -33);
    this.water.rotation.x = -Math.PI / 2;
    g.add(this.water);
    const glint = canvasTexture(256, (c, s) => {
      c.clearRect(0, 0, s, s);
      const q = mulberry32(5);
      for (let i = 0; i < 260; i++) {
        const v = q();
        const sp = 0.12 + 0.22 * v;
        c.fillStyle = "rgba(255,238,190," + (0.35 + q() * 0.6) + ")";
        c.fillRect(s / 2 + (q() - 0.5) * 2 * sp * s * 0.9, v * s, 6 + q() * 22, 1.6);
      }
    });
    const gl = mesh(new THREE.PlaneGeometry(9, 32), new THREE.MeshBasicMaterial({ map: glint, transparent: true, depthWrite: false, color: new THREE.Color(1.5, 1.3, 1) }), 3.2, -3.38, -33);
    gl.rotation.x = -Math.PI / 2;
    g.add(gl);
    // Dhows
    for (const [x, z, s] of [[-5.5, -25, 1.1], [1.2, -34, 0.9], [9, -28, 1.2], [15, -38, 1], [-13, -36, 1]] as const) {
      const b = new THREE.Group();
      const hull = ell(1.5, 0.3, 0.42, M(0x6a4028), 0, 0.05, 0);
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.Float32BufferAttribute([-0.9, 0.7, 0, 1.0, 0.45, 0.06, 0.75, 3.0, 0], 3));
      sg.setIndex([0, 1, 2]);
      sg.computeVertexNormals();
      b.add(hull, between(V(0.1, 0, 0), V(0.2, 2.3, 0), 0.04, 0.03, M(0x5a3a22)), new THREE.Mesh(sg, M(0xd9824a, 0.9, { side: THREE.DoubleSide, emissive: 0x4a2008 })));
      b.position.set(x, -3.4, z);
      b.scale.setScalar(s);
      g.add(b);
      this.sails.push(b);
    }
    // Far bank: palm silhouettes and hills
    const bank = M(0x8a6242, 1);
    const far = new THREE.MeshBasicMaterial({ color: 0xb98658 });
    g.add(mesh(new THREE.BoxGeometry(170, 0.8, 6), bank, 0, -3.2, -52));
    for (let i = 0; i < 34; i++) {
      const p = palm(3.6 + hash(i, 1) * 2, i);
      p.position.set(-44 + i * 2.7, -3, -51 + hash(i, 2) * 3);
      p.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !(m.material as THREE.MeshStandardMaterial).map) m.material = far;
      });
      g.add(p);
    }
    for (const [z, h, c, s] of [[-70, 9, 0xc48a5e, 1], [-86, 14, 0xd9a274, 2]] as const) {
      const sh = new THREE.Shape();
      sh.moveTo(-110, -6);
      for (let i = 0; i <= 60; i++) {
        const x = -110 + (i * 220) / 60;
        sh.lineTo(x, h * (0.45 + 0.25 * Math.sin(i * 0.37 + s * 2) + 0.14 * Math.sin(i * 0.9 + s)) - 1);
      }
      sh.lineTo(110, -6);
      g.add(mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: c, fog: false }), 0, -2, z));
    }
    // Behind the couple (seen in the reverse angle)
    townBackdrop(g, 41, (x, z) => z > 9 && z < 30, 90, 34);
    for (let i = 0; i < 7; i++) {
      const p = palm(6 + hash(i, 4) * 2, i + 5);
      p.position.set(-13 + i * 4.4, -2.4, 11 + hash(i, 5) * 8);
      g.add(p);
    }
    shadowed(g);
    this.water.receiveShadow = gl.receiveShadow = false;
  }
}

// ---------------------------------------------------------------- sky

export class Sky {
  readonly mesh: THREE.Mesh;
  private u = {
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    low: { value: new THREE.Color() },
    cloud: { value: new THREE.Color() },
    shade: { value: new THREE.Color() },
    amount: { value: 0.5 },
    stars: { value: 0 },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunCol: { value: new THREE.Color() },
    time: { value: 0 },
  };
  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(150, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.u,
        vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: /* glsl */ `
          uniform vec3 top, mid, low, cloud, shade, sunDir, sunCol;
          uniform float amount, stars, time;
          varying vec3 d;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.0-15.0)+10.0);
            return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
          float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(3.7,1.9); a*=0.5; } return s; }
          float cl(vec2 p){ return smoothstep(1.0-amount, 1.18-amount, fbm(p*vec2(1.0,1.25)) + 0.35*n(p*0.55+4.0)); }
          void main(){
            vec3 r = normalize(d);
            float y = max(r.y, 0.0);
            vec3 c = mix(low, mid, smoothstep(0.0, 0.22, y));
            c = mix(c, top, smoothstep(0.18, 0.75, y));
            float az = atan(r.x, -r.z);
            vec2 p = vec2(az*3.6 + time*0.012, y*5.0);
            // Fade into the wrapped copy near az = PI so the sky has no seam.
            vec2 p2 = p - vec2(6.2831853*3.6, 0.0);
            float w = smoothstep(2.2, 3.1415, az);
            float k = mix(cl(p), cl(p2), w) * smoothstep(0.02, 0.12, y);
            float under = mix(cl(p + vec2(0.06, 0.22)), cl(p2 + vec2(0.06, 0.22)), w);
            vec3 cc = mix(cloud, shade, 0.75*under*(1.0-0.4*k));
            c = mix(c, cc, k*0.92);
            float sd = max(dot(r, normalize(sunDir)), 0.0);
            c += sunCol * (smoothstep(0.99905, 0.9993, sd)*3.0 + pow(sd, 220.0)*0.5 + pow(sd, 14.0)*0.22);
            if (stars > 0.0) {
              vec2 g = vec2(az*40.0, r.y*52.0); vec2 id = floor(g); vec2 f = fract(g)-0.5;
              float q = h(id); vec2 o = (vec2(h(id+3.1),h(id+7.7))-0.5)*0.6;
              float s = smoothstep(0.09*q, 0.0, length(f-o)) * step(0.72, q);
              c += stars * s * (0.7+0.3*sin(time*3.0+q*40.0)) * vec3(1.6,1.65,1.8);
            }
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }
  set(m: { top: number; mid: number; low: number; cloud: number; shade: number; amount: number; stars?: number; sun?: number; sunPower?: number }, sunDir: THREE.Vector3, time: number) {
    const u = this.u;
    u.top.value.set(m.top);
    u.mid.value.set(m.mid);
    u.low.value.set(m.low);
    u.cloud.value.set(m.cloud);
    u.shade.value.set(m.shade);
    u.amount.value = m.amount;
    u.stars.value = m.stars ?? 0;
    u.sunCol.value.set(m.sun ?? 0).multiplyScalar(m.sunPower ?? 1);
    u.sunDir.value.copy(sunDir);
    u.time.value = time;
  }
}
