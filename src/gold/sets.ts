import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture, lerp, mulberry32, shadowed, smooth } from "../jar/util";
import { M, V, between, ell, hash, mesh, palm } from "../oath/props";
import { house, metreUV } from "../oath/sets";
import { adobe, dirt } from "../oath/textures";
import { oliveTree } from "./props";

const PI = Math.PI;

/** Where the jar is buried in the grove. */
export const PIT = { x: 0.3, z: 0.75 };
const PATCH = 2.4;

const stoneMat = () => new THREE.MeshStandardMaterial({ map: adobe("#cdbd9e", 33, 0), roughness: 0.95 });

/** Dry grass: small fans of curved blades, instanced. */
function grass(n: number, seed: number, zone: (x: number, z: number) => boolean, R: [number, number, number, number]): THREE.InstancedMesh {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.ConeGeometry(0.016, 0.24 + hash(i, 3) * 0.14, 4, 3);
    b.translate(0, 0.12, 0);
    const p = b.attributes.position;
    for (let k = 0; k < p.count; k++) p.setX(k, p.getX(k) + p.getY(k) ** 2 * 1.6);
    b.rotateY(i * 0.9);
    b.translate(Math.cos(i * 0.9) * 0.03, 0, -Math.sin(i * 0.9) * 0.03);
    blades.push(b);
  }
  const o = new THREE.InstancedMesh(mergeGeometries(blades), M(0xffffff, 0.95), n);
  const r = mulberry32(seed);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  let i = 0;
  for (let k = 0; k < n * 6 && i < n; k++) {
    const x = lerp(R[0], R[1], r());
    const z = lerp(R[2], R[3], r());
    const patchy = Math.sin(x * 1.3 + 2) * Math.sin(z * 1.1) + r() * 0.9;
    if (patchy < 0.25 || !zone(x, z)) continue;
    q.setFromAxisAngle(V(0, 1, 0), r() * 6.28);
    const s = 0.6 + r() * 0.7;
    o.setMatrixAt(i, m.compose(V(x, -0.01, z), q, V(s, s * (0.7 + r() * 0.5), s)));
    o.setColorAt(i++, c.setHSL(0.13 + r() * 0.1, 0.42, 0.42 + r() * 0.14));
  }
  o.count = i;
  o.frustumCulled = false;
  return shadowed(o, false, true);
}

function rockWall(n: number, seed: number, at: (u: number) => [number, number, number]): THREE.InstancedMesh {
  const geo = metreUV(new RoundedBoxGeometry(1, 1, 1, 2, 0.16), 0.3);
  const o = new THREE.InstancedMesh(geo, stoneMat(), n * 3);
  const r = mulberry32(seed);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < n * 3; i++) {
    const row = i % 3;
    const [x, z, ry] = at((Math.floor(i / 3) + (row % 2) * 0.5 + 0.2 * r()) / n);
    const h = 0.2 + r() * 0.05;
    m.compose(V(x, 0.1 + row * 0.205, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 0.1, ry + (r() - 0.5) * 0.16, r() * 0.1 - 0.05)), V(0.4 + r() * 0.14, h, 0.34 - row * 0.03));
    o.setMatrixAt(i, m);
    o.setColorAt(i, c.setHSL(0.09, 0.16, 0.66 + r() * 0.2));
  }
  o.frustumCulled = false;
  return shadowed(o);
}

/** Smooth random bumps. */
const lumps = (x: number, z: number): number => {
  let s = 0;
  for (const [f, a] of [[5, 0.6], [11, 0.3], [23, 0.18]]) {
    const u = x * f + 40;
    const v = z * f + 40;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const p = smooth(0, 1, u - i);
    const q = smooth(0, 1, v - j);
    s += a * (lerp(lerp(hash(i, j), hash(i + 1, j), p), lerp(hash(i, j + 1), hash(i + 1, j + 1), p), q) * 2 - 1);
  }
  return s;
};

/** The land that was sold: ancient olives, a dry-stone wall and a patch of soil that can be dug. */
export class Grove {
  readonly group = new THREE.Group();
  /** Out of the way for wide shots from the front. */
  readonly near = new THREE.Group();
  /** Stones right behind the digging spot, which low shots can do without. */
  readonly behind = new THREE.Group();
  private patch: THREE.Mesh;
  private last = -1;
  constructor() {
    const g = this.group;
    const t = dirt();
    const soil = new THREE.MeshStandardMaterial({ map: t, roughness: 1, vertexColors: true });
    const tone = (geo: THREE.BufferGeometry) => {
      const p = geo.attributes.position;
      const uv = new Float32Array(p.count * 2);
      const col = new Float32Array(p.count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        uv[i * 2] = p.getX(i) / 7;
        uv[i * 2 + 1] = p.getZ(i) / 7;
        c.setRGB(1.0, 0.9, 0.75).toArray(col, i * 3);
      }
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      return geo;
    };
    // Ground with a square opening where the diggable patch sits
    const S = 80;
    const h = PATCH / 2;
    for (const [x0, x1, z0, z1] of [[-S, PIT.x - h, -S, S], [PIT.x + h, S, -S, S], [PIT.x - h, PIT.x + h, -S, PIT.z - h], [PIT.x - h, PIT.x + h, PIT.z + h, S]]) {
      const p = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 8, 8);
      p.rotateX(-PI / 2);
      p.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const o = new THREE.Mesh(tone(p), soil);
      o.receiveShadow = true;
      g.add(o);
    }
    const pg = new THREE.PlaneGeometry(PATCH, PATCH, 120, 120);
    pg.rotateX(-PI / 2);
    pg.translate(PIT.x, 0, PIT.z);
    this.patch = new THREE.Mesh(tone(pg), soil);
    this.patch.castShadow = this.patch.receiveShadow = true;
    g.add(this.patch);
    this.dig(0);

    // The old tree over the hole, then the rest of the grove
    const hero = oliveTree(1, { leaves: 1000 });
    hero.scale.setScalar(1.22);
    hero.position.set(-1.35, 0, -1.7);
    g.add(hero);
    const kinds = [oliveTree(2), oliveTree(3), oliveTree(4)];
    const spots: [number, number, number][] = [[2.7, -3.6, 1.15], [-4.6, -3.9, 1.2], [0.9, -7.6, 1.1], [5.6, -6.4, 1.2], [-3.4, -8.2, 1.15], [-7.6, -7.4, 1.2], [3.6, -11.2, 1.1], [-1.2, -12.2, 1.1], [8.6, -10.6, 1.2], [-6.2, -12.6, 1.2], [-5.6, 1.2, 1.2], [5.4, 0.6, 1.2], [7.6, -2.6, 1.2], [-8.6, -1.6, 1.2], [6.4, 5.2, 1.2], [-6.6, 5.6, 1.2]];
    spots.forEach(([x, z, s], i) => {
      const o = kinds[i % 3].clone();
      o.position.set(x, 0, z);
      o.rotation.y = i * 1.9;
      o.scale.setScalar(s * (0.95 + hash(i, 4) * 0.15));
      (z > 0 ? this.near : g).add(o);
    });
    g.add(this.near);
    const clear = (x: number, z: number) => Math.hypot(x - PIT.x, z - PIT.z) > 1.3 && Math.hypot(x + 2.3, z - 1.2) > 1.0;
    g.add(grass(900, 9, clear, [-9, 9, -13, 6]));
    g.add(rockWall(52, 4, (u) => [lerp(-14, 14, u), -14.2 + Math.sin(u * 7) * 0.5, 0]), rockWall(26, 6, (u) => [-9.8 + Math.sin(u * 5) * 0.3, lerp(-14, 3, u), PI / 2]));
    const st = stoneMat();
    for (let i = 0; i < 34; i++) {
      const x = (hash(i, 11) - 0.5) * 15;
      const z = -10 + hash(i, 12) * 15;
      if (!clear(x, z)) continue;
      const s = 0.04 + hash(i, 13) ** 3 * 0.22;
      const o = mesh(metreUV(new THREE.DodecahedronGeometry(1, 1), 0.3), st, x, s * 0.3, z);
      o.scale.set(s * 1.3, s * 0.8, s);
      o.rotation.y = i;
      (Math.abs(x - PIT.x) < 1 && z > -6 && z < PIT.z ? this.behind : g).add(o);
    }
    g.add(this.behind);
    // Hills, a village and palms beyond the wall
    const hill = [0xb9a566, 0x9faa62, 0xcdb478, 0x8c9c58];
    for (let i = 0; i < 11; i++) {
      const x = -52 + i * 10.4;
      const o = ell(13 + hash(i, 5) * 9, 4.5 + hash(i, 6) * 6, 10, M(hill[i % 4], 1), x, -1.4, -44 - hash(i, 7) * 22, 28);
      g.add(o);
      for (let k = 0; k < 9; k++) {
        const a = hash(i * 9 + k, 8) * 2 - 1;
        const b = hash(i * 9 + k, 9);
        const yy = Math.sqrt(Math.max(0, 1 - a * a * 0.8 - b * b * 0.7));
        g.add(ell(0.75, 0.6, 0.75, M(0x6d8046, 1), x + a * o.scale.x * 0.9, -1.4 + yy * o.scale.y + 0.2, o.position.z + b * 8.4, 8));
      }
    }
    for (let i = 0; i < 9; i++) {
      const b = house(3 + hash(i, 21) * 1.6, 2.2 + hash(i, 22) * 2, 3, i, {});
      b.position.set(-15 + i * 3.6 + hash(i, 23), 0, -23 - hash(i, 24) * 6);
      g.add(b);
      if (i % 2) {
        const p = palm(4.6 + hash(i, 25) * 2, i);
        p.position.set(b.position.x + 2, 0, b.position.z + 2);
        g.add(p);
      }
    }
    shadowed(g);
  }

  /** Lowers the soil into a round hole with a raised, freshly turned rim. */
  dig(depth: number): void {
    const d = Math.round(depth * 500) / 500;
    if (d === this.last) return;
    this.last = d;
    const p = this.patch.geometry.attributes.position;
    const col = this.patch.geometry.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color();
    const dry = new THREE.Color(1.0, 0.9, 0.75);
    const wet = new THREE.Color(0.52, 0.34, 0.22);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) - PIT.x;
      const z = p.getZ(i) - PIT.z;
      const n = lumps(x, z);
      const a = Math.atan2(z, x);
      const r = Math.hypot(x, z) / (0.5 + 0.03 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 7));
      const edge = smooth(1, 0.86, Math.max(Math.abs(x), Math.abs(z)) / (PATCH / 2));
      const k = Math.min(1, d / 0.12);
      const bowl = -d * (1 - smooth(0.62, 1.05, r));
      const rim = Math.min(0.13, d * 0.34) * Math.exp(-(((r - 1.38) / 0.27) ** 2)) * (1 + 0.55 * n + 0.2 * Math.sin(a * 2 + 1));
      p.setY(i, (bowl + rim + 0.03 * n * k * smooth(2.1, 1.4, r)) * edge);
      c.copy(dry).lerp(wet, k * smooth(2.05, 1.5, r + n * 0.16) * edge);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    p.needsUpdate = col.needsUpdate = true;
    this.patch.geometry.computeVertexNormals();
  }
}

/** The same spot cut open like a slice of cake: turf, roots, stones and the buried jar. */
export class Cutaway {
  readonly group = new THREE.Group();
  /** Where the jar's foot stands, and the centre of the dug shaft. */
  readonly jarAt = V(0.35, -1.52, -0.42);
  constructor() {
    const g = this.group;
    const strata = canvasTexture(1024, (c, s) => {
      const r = mulberry32(17);
      const layers: [number, string][] = [[0, "#9c7444"], [0.035, "#7d5430"], [0.17, "#94613a"], [0.33, "#7a4a2c"], [0.5, "#8c5a38"], [0.7, "#6a4028"], [1, "#6a4028"]];
      for (let i = 0; i < layers.length - 1; i++) {
        c.fillStyle = layers[i][1];
        c.beginPath();
        c.moveTo(0, layers[i][0] * s);
        for (let x = 0; x <= s; x += 16) c.lineTo(x, layers[i][0] * s + (i ? Math.sin((x / s) * 6.283 * 2 + i * 2) * 9 + Math.sin((x / s) * 6.283 * 5 + i) * 5 : 0));
        c.lineTo(s, s);
        c.lineTo(0, s);
        c.fill();
      }
      for (let i = 0; i < 900; i++) {
        c.fillStyle = ["rgba(40,20,8,0.22)", "rgba(230,180,120,0.16)", "rgba(150,96,56,0.35)"][i % 3];
        c.beginPath();
        c.ellipse(r() * s, 24 + r() * s, 2 + r() * 9, 1.5 + r() * 5, r(), 0, 7);
        c.fill();
      }
    });
    const mat = new THREE.MeshStandardMaterial({ map: strata, roughness: 1 });
    // Front slab, notched by the shaft he has dug down to the lid
    const X = this.jarAt.x;
    const s = new THREE.Shape();
    s.moveTo(-8, 0);
    for (let i = 1; i < 24; i++) s.lineTo(lerp(-8, X - 0.5, i / 24), 0.02 * Math.sin(i * 1.7));
    s.lineTo(X - 0.46, 0);
    s.bezierCurveTo(X - 0.36, -0.3, X - 0.34, -0.7, X - 0.36, -0.95);
    s.bezierCurveTo(X - 0.5, -1.15, X - 0.42, -1.55, X - 0.12, -1.56);
    s.lineTo(X + 0.12, -1.56);
    s.bezierCurveTo(X + 0.42, -1.55, X + 0.5, -1.15, X + 0.36, -0.95);
    s.bezierCurveTo(X + 0.32, -0.6, X + 0.38, -0.3, X + 0.48, 0);
    s.lineTo(8, 0);
    s.lineTo(8, -5);
    s.lineTo(-8, -5);
    s.closePath();
    const front = new THREE.ExtrudeGeometry(s, { depth: 0.85, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 14 });
    front.translate(0, 0, -0.88);
    const back = new THREE.BoxGeometry(16, 5, 26);
    back.translate(0, -2.5, -13.9);
    for (const geo of [front, back]) g.add(new THREE.Mesh(metreUV(geo, 1 / 5), mat));
    const top = new THREE.PlaneGeometry(16, 26);
    top.rotateX(-PI / 2);
    top.translate(0, 0.012, -13.9);
    const lawn = new THREE.MeshStandardMaterial({ map: dirt(), roughness: 1, color: 0xead2a8 });
    g.add(new THREE.Mesh(metreUV(top, 1 / 7), lawn));

    const rock = [0xb8a68c, 0x9c8468, 0xcab89a];
    for (let i = 0; i < 30; i++) {
      const x = (hash(i, 41) - 0.5) * 7;
      const y = -0.35 - hash(i, 42) * 3.6;
      if (Math.abs(x - X) < 0.75 && y > -1.9) continue;
      const q = 0.05 + hash(i, 43) ** 2 * 0.16;
      const o = ell(q * 1.4, q, 0.07, M(rock[i % 3], 0.95), x, y, -0.02, 12);
      o.rotation.z = hash(i, 44) * 3;
      g.add(o);
    }
    // Roots reach down from the tree and hug the jar
    const bark = M(0x9a7c58, 1);
    const root = (pts: [number, number, number][], r0: number, r1: number) => {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
      const geo = new THREE.TubeGeometry(c, 40, 1, 9);
      const p = geo.attributes.position;
      const o = V(0, 0, 0);
      for (let i = 0; i <= 40; i++) {
        c.getPointAt(i / 40, o);
        const k = lerp(r0, r1, (i / 40) ** 0.7) * (1 + 0.12 * Math.sin(i * 1.3 + r0 * 90));
        for (let j = 0; j <= 9; j++) {
          const n = i * 10 + j;
          p.setXYZ(n, o.x + (p.getX(n) - o.x) * k, o.y + (p.getY(n) - o.y) * k, o.z + (p.getZ(n) - o.z) * k);
        }
      }
      geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, bark));
    };
    const T = -0.95; // trunk
    root([[T + 0.1, 0.12, -0.35], [T + 0.3, -0.35, 0.0], [T + 0.55, -0.95, 0.05], [X - 0.52, -1.5, 0.08], [X - 0.1, -1.72, 0.06], [X + 0.42, -1.62, 0.05], [X + 0.72, -1.3, 0.02]], 0.105, 0.028);
    root([[T - 0.1, 0.1, -0.35], [T - 0.18, -0.5, 0.0], [T - 0.05, -1.2, 0.03], [T + 0.25, -1.9, 0.04], [T + 0.7, -2.4, 0.02]], 0.12, 0.02);
    root([[T - 0.2, 0.1, -0.3], [T - 0.55, -0.4, 0.0], [T - 0.9, -1.0, 0.03], [T - 0.95, -1.8, 0.02]], 0.1, 0.02);
    root([[T + 0.35, -0.42, 0.0], [T + 0.7, -0.7, 0.05], [X - 0.4, -0.98, 0.1], [X - 0.33, -1.22, 0.12]], 0.05, 0.018);
    root([[T + 0.15, -1.05, 0.0], [T - 0.3, -1.5, 0.04], [T - 0.45, -2.2, 0.02]], 0.05, 0.014);
    root([[X + 0.5, -0.25, -0.1], [X + 0.62, -0.7, 0.0], [X + 0.95, -1.2, 0.02], [X + 1.2, -2.0, 0.02]], 0.04, 0.012);
    root([[T + 0.55, -1.0, 0.02], [T + 0.62, -1.45, 0.05], [T + 0.9, -2.0, 0.04], [X + 0.1, -2.5, 0.02]], 0.05, 0.012);

    const hero = oliveTree(1, { leaves: 900 });
    hero.scale.setScalar(1.2);
    hero.position.set(T, 0, -0.75);
    g.add(hero);
    for (const [x, z, k] of [[3.2, -3.6, 2], [-3.8, -4.2, 3], [0.9, -6.5, 4], [-1.4, -10, 2], [4.8, -8.5, 3]] as const) {
      const o = oliveTree(k, { leaves: 420 });
      o.position.set(x, 0, z);
      o.scale.setScalar(1.15);
      g.add(o);
    }
    g.add(grass(260, 12, (x, z) => Math.abs(x - X) > 0.7 || z < -1.2, [-5, 5, -9, -0.12]));
    // A worm with somewhere to be
    const w = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.07, 0.05, 0.02), V(0.15, 0, 0.02), V(0.23, 0.04, 0)]), 20, 0.02, 8), M(0xd98a7a, 0.6));
    w.position.set(1.25, -0.72, 0.03);
    g.add(w);
    // Heap of turned soil by the shaft
    for (let i = 0; i < 40; i++) {
      const o = mesh(new THREE.DodecahedronGeometry(0.05 + hash(i, 51) * 0.07, 0), M([0x8a5c36, 0x7a4e2c, 0x9c6c42][i % 3], 1), X + 0.78 + (hash(i, 52) - 0.5) * 0.55, 0.03 + hash(i, 53) * 0.12, -0.45 + (hash(i, 54) - 0.5) * 0.55);
      o.rotation.set(i, i * 2, 0);
      g.add(o);
    }
    void between;
    shadowed(g);
  }
}
