import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { awningTexture, plasterTexture, terracottaTexture, woodTexture } from "./textures";
import { mulberry32, shadowed, std } from "./util";

/** The clay jar of gold: lathe-turned body, handles, a lid and a heap of coins. */
export class GoldJar {
  readonly group = new THREE.Group();
  readonly lid = new THREE.Group();
  readonly light = new THREE.PointLight(0xffb347, 0, 7, 1.6);
  private gold: THREE.MeshStandardMaterial;
  private coins: THREE.InstancedMesh;
  private spill: THREE.InstancedMesh;

  constructor() {
    const profile = [
      [0.0, 0.0], [0.15, 0.0], [0.23, 0.08], [0.27, 0.22], [0.27, 0.34], [0.23, 0.46], [0.15, 0.55], [0.11, 0.6], [0.125, 0.64], [0.12, 0.66], [0.1, 0.66], [0.1, 0.62],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), std(0xffffff, { map: terracottaTexture(), roughness: 0.92, side: THREE.DoubleSide }));
    this.group.add(body);
    const handleMat = std(0xa04e2b, { roughness: 0.9 });
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 8, 16, Math.PI), handleMat);
      h.position.set(s * 0.2, 0.5, 0);
      h.rotation.z = s > 0 ? -Math.PI / 2.6 : Math.PI + Math.PI / 2.6;
      this.group.add(h);
    }
    this.gold = std(0xffc24a, { metalness: 1, roughness: 0.28, emissive: 0xff9a1a, emissiveIntensity: 0 });
    const coinGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.008, 14);
    const rnd = mulberry32(77);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.coins = new THREE.InstancedMesh(coinGeo, this.gold, 140);
    for (let i = 0; i < 140; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.13;
      const y = 0.62 + (0.13 - r) * 0.55 + rnd() * 0.03;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.4, rnd() * 3, (rnd() - 0.5) * 1.4));
      m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1));
      this.coins.setMatrixAt(i, m);
    }
    this.group.add(this.coins);
    this.spill = new THREE.InstancedMesh(coinGeo, this.gold, 36);
    for (let i = 0; i < 36; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 0.3 + rnd() * 0.35;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 3, (rnd() - 0.5) * 0.3));
      m.compose(new THREE.Vector3(Math.cos(a) * r, 0.005 + rnd() * 0.01, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1));
      this.spill.setMatrixAt(i, m);
    }
    this.group.add(this.spill);

    const lidMat = std(0x93472a, { roughness: 0.9 });
    const lidDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.13, 0.035, 28), lidMat);
    this.lid.add(lidDisk);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), lidMat);
    knob.position.y = 0.03;
    this.lid.add(knob);
    this.group.add(this.lid);
    this.light.position.set(0, 1.3, 0);
    this.group.add(this.light);
    shadowed(this.group);
    this.setState({ lid: 1, glow: 0, spill: false });
  }

  /** lid: 0 open (lid resting beside) .. 1 sealed; glow: emissive strength of the gold. */
  setState(s: { lid: number; glow: number; spill?: boolean; lidFrom?: THREE.Vector3 }): void {
    const sealed = new THREE.Vector3(0, 0.675, 0);
    const resting = s.lidFrom ?? new THREE.Vector3(0.42, 0.02, 0.18);
    this.lid.position.lerpVectors(resting, sealed, s.lid);
    this.lid.position.y += Math.sin(Math.PI * s.lid) * 0.25;
    this.lid.rotation.z = (1 - s.lid) * 0.25;
    this.gold.emissiveIntensity = s.glow * 0.45;
    this.light.intensity = s.glow * 0.8 * (1 - s.lid * 0.92);
    this.coins.visible = s.lid < 0.999;
    this.spill.visible = s.spill ?? false;
  }
}

/** A gnarled, multi-stemmed olive tree with silver-green foliage clumps. */
export function oliveTree(seed: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const rnd = mulberry32(seed);
  const bark = std(0x5e5246, { roughness: 1 });
  const stems = 2 + Math.floor(rnd() * 2);
  const crowns: THREE.Vector3[] = [];
  for (let s = 0; s < stems; s++) {
    const a = rnd() * Math.PI * 2;
    const pts = [new THREE.Vector3(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08)];
    let p = pts[0].clone();
    for (let k = 1; k < 5; k++) {
      p = p.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.55 + Math.cos(a) * 0.18, 0.55 + rnd() * 0.2, (rnd() - 0.5) * 0.55 + Math.sin(a) * 0.18));
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.13 - s * 0.025, 7), bark);
    g.add(tube);
    crowns.push(p);
    // Side limbs.
    for (let b = 0; b < 3; b++) {
      const start = curve.getPoint(0.45 + rnd() * 0.4);
      const dir = new THREE.Vector3(rnd() - 0.5, 0.45 + rnd() * 0.3, rnd() - 0.5).normalize();
      const end = start.clone().addScaledVector(dir, 0.9 + rnd() * 0.6);
      const limb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.1, 0)), end]), 8, 0.045, 5), bark);
      g.add(limb);
      crowns.push(end);
    }
  }
  const blobs: THREE.BufferGeometry[] = [];
  for (const c of crowns) {
    for (let k = 0; k < 3; k++) {
      const geo = new THREE.IcosahedronGeometry(0.42 + rnd() * 0.32, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const f = 0.82 + rnd() * 0.32;
        pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f * 0.75, pos.getZ(i) * f);
      }
      geo.translate(c.x + (rnd() - 0.5) * 0.6, c.y + 0.1 + (rnd() - 0.3) * 0.35, c.z + (rnd() - 0.5) * 0.6);
      blobs.push(geo.toNonIndexed());
    }
  }
  const merged = mergeGeometries(blobs);
  merged.computeVertexNormals();
  const leafA = std(0x7c8a55, { roughness: 0.9, flatShading: true });
  g.add(new THREE.Mesh(merged, leafA));
  g.scale.setScalar(scale);
  return shadowed(g);
}

export function hoe(): THREE.Group {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.2, 8), std(0x7a5534));
  handle.position.y = 0.6;
  g.add(handle);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.015), std(0x6d6d6d, { metalness: 0.8, roughness: 0.45 }));
  blade.position.set(0, 1.18, 0.07);
  blade.rotation.x = Math.PI / 2.3;
  g.add(blade);
  return shadowed(g);
}

/** A lantern; returns the glass material so its glow can be animated. */
export function lantern(scale = 1): { group: THREE.Group; glass: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const brass = std(0xb58a3a, { metalness: 0.9, roughness: 0.35 });
  const glass = std(0xffcf7a, { emissive: 0xffa53a, emissiveIntensity: 3, roughness: 0.4, transparent: true, opacity: 0.95 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 6), glass);
  g.add(body);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.12, 6), brass);
  top.position.y = 0.18;
  g.add(top);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.08, 0.04, 6), brass);
  bottom.position.y = -0.14;
  g.add(bottom);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), brass);
  ring.position.y = 0.26;
  g.add(ring);
  g.scale.setScalar(scale);
  return { group: g, glass };
}

const SPICES = [0xe0a020, 0xb8361e, 0x7a1f2b, 0x9a6b3a, 0x6f8a2e, 0xd96a1c, 0x4a2a1a];

/** A market stall: posts, a sagging striped awning and a table of spice cones. */
export function spiceStall(seed: number, colors: [string, string]): THREE.Group {
  const g = new THREE.Group();
  const rnd = mulberry32(seed);
  const wood = std(0xffffff, { map: woodTexture() });
  for (const [x, z] of [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, z < 0 ? 2.6 : 2.2, 8), wood);
    post.position.set(x, (z < 0 ? 2.6 : 2.2) / 2, z);
    g.add(post);
  }
  const awnGeo = new THREE.PlaneGeometry(2.5, 1.7, 16, 10);
  const pos = awnGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, -Math.cos((x / 2.5) * Math.PI) * 0.12 - Math.cos((y / 1.7) * Math.PI) * 0.05);
  }
  awnGeo.computeVertexNormals();
  const awn = new THREE.Mesh(awnGeo, std(0xffffff, { map: awningTexture(colors[0], colors[1]), side: THREE.DoubleSide, roughness: 0.95 }));
  awn.rotation.x = -Math.PI / 2 + 0.25;
  awn.position.y = 2.42;
  g.add(awn);
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 1.0), wood);
  table.position.y = 0.8;
  g.add(table);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.76, 0.02), std(0x6a2a1e, { roughness: 1 }));
  skirt.position.set(0, 0.4, 0.5);
  g.add(skirt);
  const bowl = std(0x8a5a3a, { roughness: 0.6 });
  for (let i = 0; i < 8; i++) {
    const x = -0.8 + (i % 4) * 0.53 + (rnd() - 0.5) * 0.05;
    const z = i < 4 ? 0.22 : -0.22;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.1, 16), bowl);
    b.position.set(x, 0.89, z);
    g.add(b);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.24 + rnd() * 0.1, 16), std(SPICES[Math.floor(rnd() * SPICES.length)], { roughness: 1 }));
    cone.position.set(x, 1.04, z);
    g.add(cone);
  }
  for (let i = 0; i < 3; i++) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), std(0xc2a57a, { roughness: 1 }));
    sack.scale.set(1, 1.15, 0.9);
    sack.position.set(-0.8 + i * 0.8, 0.3, 0.95);
    g.add(sack);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 14), std(SPICES[(i * 3 + seed) % SPICES.length], { roughness: 1 }));
    top.position.set(-0.8 + i * 0.8, 0.6, 0.95);
    g.add(top);
  }
  return shadowed(g);
}

/** A plastered building block with an arched doorway and windows. */
export function facade(width: number, height: number, depth: number, seed: number, tint = "#e7d3b1"): THREE.Group {
  const g = new THREE.Group();
  const rnd = mulberry32(seed);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), std(0xffffff, { map: plasterTexture(tint, seed) }));
  wall.position.y = height / 2;
  g.add(wall);
  const dark = std(0x24170f, { roughness: 1 });
  const arch = (w: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(-w / 2, h - w / 2);
    s.absarc(0, h - w / 2, w / 2, Math.PI, 0, true);
    s.lineTo(w / 2, 0);
    s.closePath();
    return new THREE.ShapeGeometry(s, 16);
  };
  const door = new THREE.Mesh(arch(1.1, 2.3), dark);
  door.position.set((rnd() - 0.5) * (width - 2), 0.01, depth / 2 + 0.01);
  g.add(door);
  const windows = Math.max(1, Math.floor(width / 2.2));
  for (let i = 0; i < windows; i++) {
    const w = new THREE.Mesh(arch(0.6, 1.0), dark);
    w.position.set(-width / 2 + (i + 0.5) * (width / windows), height * 0.62, depth / 2 + 0.01);
    g.add(w);
  }
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.14, depth + 0.2), std(0xcdb38a));
  ledge.position.y = height;
  g.add(ledge);
  return shadowed(g);
}

/** Pointed arch shape helper for majlis windows and courtyard arcades. */
export function archShape(w: number, h: number, pointed = true): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h - w * 0.55);
  if (pointed) {
    s.quadraticCurveTo(-w / 2, h - w * 0.1, 0, h);
    s.quadraticCurveTo(w / 2, h - w * 0.1, w / 2, h - w * 0.55);
  } else {
    s.absarc(0, h - w * 0.55, w / 2, Math.PI, 0, true);
  }
  s.lineTo(w / 2, 0);
  s.closePath();
  return s;
}

export function cushion(color: number, w = 1.2): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, 0.22, 0.7, 6, 2, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2);
    const z = p.getZ(i) / 0.35;
    const puff = (1 - x * x * 0.5) * (1 - z * z * 0.5);
    p.setY(i, p.getY(i) * (0.7 + puff * 0.5));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std(color, { roughness: 0.95 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Brass coffee pot (dallah) with cups on a tray. */
export function dallahTray(): THREE.Group {
  const g = new THREE.Group();
  const brass = std(0xc9963c, { metalness: 0.95, roughness: 0.3 });
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 32), brass);
  g.add(tray);
  const pot = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [0.11, 0], [0.13, 0.06], [0.1, 0.16], [0.06, 0.2], [0.08, 0.26], [0.05, 0.34], [0.0, 0.38]].map(([r, y]) => new THREE.Vector2(r, y)), 24),
    brass,
  );
  pot.position.set(-0.1, 0.015, 0);
  g.add(pot);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.22, 8), brass);
  spout.position.set(0.02, 0.2, 0);
  spout.rotation.z = -0.9;
  g.add(spout);
  for (let i = 0; i < 4; i++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.05, 12), std(0xf4efe4, { roughness: 0.3 }));
    cup.position.set(0.12 + (i % 2) * 0.1, 0.04, -0.1 + Math.floor(i / 2) * 0.2);
    g.add(cup);
  }
  return shadowed(g);
}
