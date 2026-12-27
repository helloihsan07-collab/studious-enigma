import * as THREE from "three";
import { mulberry32, smoothstep } from "./noise";
import { terrainHeight } from "./world";

interface Branch {
  parent: number;
  attach: number; // fraction along the parent where this branch starts
  depth: number;
  dir: THREE.Vector3;
  len: number;
  radius: number;
  birth: number;
  dur: number;
  phase: number;
}

interface Leaf {
  branch: number;
  along: number;
  offset: THREE.Vector3;
  rot: THREE.Quaternion;
  size: number;
  phase: number;
}

export interface TreeSpec {
  x: number;
  z: number;
  scale: number;
  start: number;
  palette: THREE.Color[];
}

const MAX_DEPTH = 7;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Recursive fractal trees that grow on screen. Every branch is an instance of
 * one tapered cylinder; each frame the hierarchy is re-solved from time alone
 * (growth + wind), so any frame can be rendered independently.
 */
export class FractalForest {
  readonly group = new THREE.Group();
  private branches: Branch[] = [];
  private leaves: Leaf[] = [];
  private roots: THREE.Vector3[] = [];
  private branchTree: number[] = [];
  private barkMesh: THREE.InstancedMesh;
  private leafMesh: THREE.InstancedMesh;
  private starts: THREE.Vector3[] = [];
  private ends: THREE.Vector3[] = [];
  private grown: Float32Array;

  constructor(specs: TreeSpec[], bark: { map: THREE.Texture; normal: THREE.Texture }, leafTex: THREE.Texture, seed = 7) {
    const rnd = mulberry32(seed);
    const leafColors: THREE.Color[] = [];
    specs.forEach((spec, t) => {
      const base = new THREE.Vector3(spec.x, terrainHeight(spec.x, spec.z) - 0.25, spec.z);
      this.roots.push(base);
      const lean = new THREE.Vector3((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12).normalize();
      this.grow(t, -1, 0, lean, 3.6 * spec.scale, 0.42 * spec.scale, 0, spec.start, rnd, spec, leafColors);
    });

    const barkGeo = new THREE.CylinderGeometry(0.64, 1, 1, 9, 1, true);
    barkGeo.translate(0, 0.5, 0);
    bark.map.repeat.set(1, 2);
    bark.normal.repeat.set(1, 2);
    const barkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      normalMap: bark.normal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.92,
      metalness: 0,
    });
    this.barkMesh = new THREE.InstancedMesh(barkGeo, barkMat, this.branches.length);
    this.barkMesh.castShadow = true;
    this.barkMesh.receiveShadow = true;
    this.barkMesh.frustumCulled = false;

    const leafGeo = new THREE.PlaneGeometry(1, 1);
    leafGeo.translate(0, 0.5, 0);
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.65,
      metalness: 0,
      emissive: new THREE.Color(0.32, 0.12, 0.02),
      emissiveMap: leafTex,
      emissiveIntensity: 0.18,
    });
    this.leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, this.leaves.length);
    this.leafMesh.castShadow = true;
    this.leafMesh.receiveShadow = true;
    this.leafMesh.frustumCulled = false;
    leafColors.forEach((c, i) => this.leafMesh.setColorAt(i, c));
    if (this.leafMesh.instanceColor) this.leafMesh.instanceColor.needsUpdate = true;

    this.group.add(this.barkMesh, this.leafMesh);
    this.group.name = "forest";
    this.starts = this.branches.map(() => new THREE.Vector3());
    this.ends = this.branches.map(() => new THREE.Vector3());
    this.grown = new Float32Array(this.branches.length);
  }

  get counts() {
    return { branches: this.branches.length, leaves: this.leaves.length };
  }

  private grow(
    tree: number,
    parent: number,
    attach: number,
    dir: THREE.Vector3,
    len: number,
    radius: number,
    depth: number,
    birth: number,
    rnd: () => number,
    spec: TreeSpec,
    leafColors: THREE.Color[],
  ): void {
    const dur = 0.5 + rnd() * 0.25;
    const index = this.branches.length;
    this.branches.push({ parent, attach, depth, dir: dir.clone(), len, radius, birth, dur, phase: rnd() * Math.PI * 2 });
    this.branchTree.push(tree);

    if (depth >= MAX_DEPTH || radius < 0.012) {
      const count = 4;
      for (let i = 0; i < count; i++) {
        const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * Math.PI, rnd() * Math.PI * 2, rnd() * Math.PI));
        this.leaves.push({
          branch: index,
          along: 0.35 + rnd() * 0.65,
          offset: new THREE.Vector3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3),
          rot,
          size: (0.42 + rnd() * 0.3) * Math.sqrt(spec.scale),
          phase: rnd() * Math.PI * 2,
        });
        const c = spec.palette[Math.floor(rnd() * spec.palette.length)].clone();
        c.offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08);
        leafColors.push(c);
      }
      return;
    }

    const children = depth === 0 ? 3 : rnd() < 0.38 ? 3 : 2;
    const azimuth0 = rnd() * Math.PI * 2;
    for (let c = 0; c < children; c++) {
      const leader = c === 0 && depth < 3;
      const spread = leader ? 0.12 + rnd() * 0.1 : 0.42 + rnd() * 0.32;
      const az = azimuth0 + (c / children) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
      // Build a perpendicular basis around the parent direction.
      const side = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
      const side2 = new THREE.Vector3().crossVectors(dir, side).normalize();
      const offAxis = side.multiplyScalar(Math.cos(az)).add(side2.multiplyScalar(Math.sin(az)));
      const nd = dir.clone().multiplyScalar(Math.cos(spread)).addScaledVector(offAxis, Math.sin(spread));
      nd.y += 0.12; // phototropism
      nd.normalize();
      const childLen = len * (leader ? 0.82 + rnd() * 0.08 : 0.66 + rnd() * 0.14);
      const childRadius = radius * (leader ? 0.72 : 0.58 + rnd() * 0.08);
      const at = leader ? 1 : 0.72 + rnd() * 0.28;
      this.grow(tree, index, at, nd, childLen, childRadius, depth + 1, birth + dur * (0.55 + at * 0.35), rnd, spec, leafColors);
    }
  }

  update(time: number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const d = new THREE.Vector3();
    const sway = new THREE.Quaternion();
    const windAxis = new THREE.Vector3(0.3, 0, 1).normalize();

    for (let i = 0; i < this.branches.length; i++) {
      const b = this.branches[i];
      const g = smoothstep(b.birth, b.birth + b.dur, time);
      this.grown[i] = g;
      const start = this.starts[i];
      if (b.parent < 0) start.copy(this.roots[this.branchTree[i]]);
      else start.lerpVectors(this.starts[b.parent], this.ends[b.parent], b.attach);

      const gust = Math.sin(time * 0.9 + b.phase * 0.2 + this.branchTree[i]) * 0.6 + Math.sin(time * 2.3 + b.phase) * 0.4;
      sway.setFromAxisAngle(windAxis, gust * 0.011 * (b.depth + 0.5));
      d.copy(b.dir).applyQuaternion(sway);
      this.ends[i].copy(start).addScaledVector(d, b.len * g);

      if (g <= 0) {
        m.makeScale(0, 0, 0);
      } else {
        q.setFromUnitVectors(UP, d);
        const r = b.radius * (0.35 + 0.65 * g);
        s.set(r, b.len * g, r);
        m.compose(start, q, s);
      }
      this.barkMesh.setMatrixAt(i, m);
    }
    this.barkMesh.instanceMatrix.needsUpdate = true;

    const p = new THREE.Vector3();
    const flutter = new THREE.Quaternion();
    const flutterAxis = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < this.leaves.length; i++) {
      const l = this.leaves[i];
      const b = this.branches[l.branch];
      const g = smoothstep(b.birth + b.dur * 0.6, b.birth + b.dur * 0.6 + 0.9, time);
      if (g <= 0) {
        m.makeScale(0, 0, 0);
      } else {
        p.lerpVectors(this.starts[l.branch], this.ends[l.branch], l.along).add(l.offset);
        flutter.setFromAxisAngle(flutterAxis, Math.sin(time * 3.1 + l.phase) * 0.22);
        q.copy(l.rot).multiply(flutter);
        const sz = l.size * (1 - Math.pow(1 - g, 3));
        s.set(sz * 0.62, sz, sz);
        m.compose(p, q, s);
      }
      this.leafMesh.setMatrixAt(i, m);
    }
    this.leafMesh.instanceMatrix.needsUpdate = true;
  }
}
