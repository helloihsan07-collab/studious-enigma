import * as THREE from "three";
import { canvasTexture, clamp01, lerp, shadowed, smooth } from "../jar/util";
import { type Actor, type Pose, ARMS, hanifa, husband, sufyan, townsman, wife } from "./actor";
import { Bird, CushionField, CushionWall, Feathers, Goat, Hen, Imp, M, V, burntBread, clayPot, coin, cushion, ell, hash, mesh, pouch, puppet } from "./props";
import { Courtyard, HanifaRoom, RoofTop, Sky, Street, SufyanRoom, lowDesk } from "./sets";

export type Mood = "day" | "late" | "dusk" | "night" | "study" | "hall" | "sunset" | "pink" | "moon" | "dawn" | "feast" | "golden";

interface MoodDef {
  sun: number;
  sunI: number;
  dir: [number, number, number];
  hemi: [number, number, number];
  points: [number, number, number, number, number, number][]; // x y z colour intensity range
  sky: Parameters<Sky["set"]>[0];
  fog: [number, number, number];
  exposure: number;
  bloom: number;
  vignette: number;
}

const DAY_SKY = { top: 0x1f62bf, mid: 0x4f97dc, low: 0xc3def0, cloud: 0xffffff, shade: 0xa9bfd8, amount: 0.5 };
const MOODS: Record<Mood, MoodDef> = {
  day: { sun: 0xfff0d6, sunI: 4.7, dir: [0.5, 0.95, 0.68], hemi: [0xdbe8ff, 0xe8c08c, 1.95], points: [], sky: DAY_SKY, fog: [0xd6dbd6, 26, 130], exposure: 1, bloom: 0.12, vignette: 0.18 },
  late: { sun: 0xffe2b4, sunI: 4.4, dir: [0.95, 0.8, 0.45], hemi: [0xd6e0f8, 0xdcb07c, 1.7], points: [], sky: DAY_SKY, fog: [0xd6dbd6, 26, 130], exposure: 1, bloom: 0.12, vignette: 0.2 },
  dusk: { sun: 0xffd8bc, sunI: 3.4, dir: [0.7, 0.8, 0.7], hemi: [0xecd4ee, 0xcfa088, 1.9], points: [], sky: { top: 0xa98bbb, mid: 0xcda3c4, low: 0xe9cbd0, cloud: 0xf6dce4, shade: 0xb596b8, amount: 0.42 }, fog: [0xdcbcc8, 20, 100], exposure: 0.98, bloom: 0.15, vignette: 0.25 },
  night: { sun: 0xa9c4ff, sunI: 1.9, dir: [0.5, 1, 0.75], hemi: [0x86a8f0, 0x6a5f8c, 1.55], points: [[3.6, 0.9, -3.6, 0xff9a4a, 5, 4], [0, 3.0, 4.6, 0xffd9b0, 9, 8]], sky: { top: 0x061a40, mid: 0x0d3068, low: 0x2b5c94, cloud: 0x3a659c, shade: 0x17386a, amount: 0.24, stars: 1 }, fog: [0x1c3a68, 14, 70], exposure: 1.05, bloom: 0.35, vignette: 0.35 },
  study: { sun: 0xffe6bc, sunI: 3.4, dir: [-0.35, 0.95, 1.0], hemi: [0xfff0dc, 0xd8b080, 1.65], points: [[0.5, 1.6, -2.1, 0xffb868, 2.2, 3.5], [-1.2, 2.2, 1.6, 0xffe6c4, 4, 7]], sky: DAY_SKY, fog: [0xe6c890, 24, 90], exposure: 1, bloom: 0.25, vignette: 0.32 },
  hall: { sun: 0xffdca6, sunI: 2.5, dir: [0.25, 1.1, 0.85], hemi: [0xffecca, 0xd8a870, 1.45], points: [[0, 2.7, -2.6, 0xffc888, 7, 7], [0, 2.7, 1.8, 0xffd09a, 6, 8]], sky: DAY_SKY, fog: [0xe6c890, 24, 90], exposure: 1, bloom: 0.3, vignette: 0.34 },
  sunset: { sun: 0xffc688, sunI: 3.4, dir: [0.1, 0.2, -1], hemi: [0xf8dcd2, 0xc4a4aa, 2.05], points: [], sky: { top: 0xbf8078, mid: 0xe8aa7a, low: 0xfcd592, cloud: 0xf9c4a0, shade: 0xb97a78, amount: 0.46, sun: 0xffe6b4, sunPower: 0.8 }, fog: [0xe8bc94, 34, 170], exposure: 1, bloom: 0.16, vignette: 0.24 },
  moon: { sun: 0xa9c4ff, sunI: 2.0, dir: [-0.55, 1, 0.75], hemi: [0x7f9ff0, 0x5c5684, 1.3], points: [], sky: { top: 0x061a40, mid: 0x0d3068, low: 0x2b5c94, cloud: 0x3a659c, shade: 0x17386a, amount: 0.2, stars: 1 }, fog: [0x1c3a68, 14, 80], exposure: 1.05, bloom: 0.35, vignette: 0.35 },
  dawn: { sun: 0xffcf98, sunI: 4.0, dir: [0.75, 0.5, 0.8], hemi: [0xe6dcf4, 0xdcae88, 1.75], points: [], sky: { top: 0x5a8fd4, mid: 0xb9b6d8, low: 0xffcf9e, cloud: 0xffe2c4, shade: 0xc9a0a8, amount: 0.44 }, fog: [0xf0cfae, 24, 110], exposure: 1, bloom: 0.18, vignette: 0.22 },
  feast: { sun: 0xb4bcff, sunI: 1.3, dir: [0.4, 1, 0.7], hemi: [0x8f90e6, 0xb88468, 1.4], points: [[0, 3.0, 0.2, 0xffa858, 7, 10], [-1.4, 2.9, 10.2, 0xffb468, 6, 9]], sky: { top: 0x101f52, mid: 0x37407e, low: 0xa8707c, cloud: 0x6a5c8c, shade: 0x2c2f64, amount: 0.3, stars: 0.8 }, fog: [0x463f68, 16, 80], exposure: 1.05, bloom: 0.26, vignette: 0.32 },
  golden: { sun: 0xffdcaa, sunI: 4.3, dir: [-0.75, 0.62, 0.7], hemi: [0xf4e4dc, 0xdcb080, 1.8], points: [], sky: { top: 0x3f86d0, mid: 0x9cc0e0, low: 0xffe2a8, cloud: 0xfff2d8, shade: 0xe8b890, amount: 0.46 }, fog: [0xf4dcb0, 26, 130], exposure: 1, bloom: 0.16, vignette: 0.24 },
  pink: { sun: 0xffd096, sunI: 3.6, dir: [0.32, 0.42, -1], hemi: [0xf4d6de, 0xd8b0a0, 2.0], points: [], sky: { top: 0xa86f88, mid: 0xcf94a4, low: 0xecbcb0, cloud: 0xe3a9b2, shade: 0xa87890, amount: 0.5 }, fog: [0xdca49c, 18, 80], exposure: 1, bloom: 0.2, vignette: 0.25 },
};

export type CamKey = [t: number, px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov?: number];

export const talk = (t: number) => 0.18 + 0.6 * Math.abs(Math.sin(t * 9.5) * Math.sin(t * 4.1 + 1)) + 0.12 * Math.abs(Math.sin(t * 17));
export const faceTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(bx - ax, bz - az);

function vines(r: number, turns: number, h: number, seed: number, leaves: number): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= turns * 12; i++) {
    const u = i / (turns * 12);
    const a = u * turns * 6.283 + seed;
    const k = r * (1 + 0.07 * Math.sin(i * 1.7));
    pts.push(V(Math.cos(a) * k, u * h, Math.sin(a) * k));
  }
  const c = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(c, turns * 26, 0.009, 6), M(0x5a7a2c)));
  for (let i = 0; i < leaves; i++) {
    const p = c.getPoint(i / leaves);
    const l = ell(0.04, 0.012, 0.028, M(i % 3 ? 0x5f9a34 : 0x7db648), p.x * 1.05, p.y, p.z * 1.05, 8);
    l.rotation.set(hash(i, seed) * 2 - 1, i * 2.1, hash(i, seed + 1) * 2 - 1);
    g.add(l);
    if (i % 6 === 2) g.add(ell(0.02, 0.016, 0.02, M(0xfff6e8), p.x * 1.12, p.y + 0.015, p.z * 1.12, 8));
  }
  return shadowed(g);
}

function greyBeard(len: number, w = 0.12): THREE.Group {
  const g = new THREE.Group();
  const m = M(0xd9d5cb, 0.95);
  for (let j = 0; j < 17; j++) {
    const i = ((j % 9) - 4) * 0.75;
    const x = (i / 3) * w;
    const L = len * (1 - Math.abs(i) * 0.13) * (j > 8 ? 0.72 : 1) + hash(j, 3) * 0.09;
    const c = new THREE.CatmullRomCurve3([V(x, -0.14, 0.2), V(x * 1.1, -0.26, 0.25 + (j > 8 ? 0.025 : 0)), V(x * 0.95 + 0.02 * Math.sin(j * 2.1), -0.26 - L * 0.5, 0.29), V(x * 0.4 + 0.03 * Math.sin(j * 1.7), -0.26 - L, 0.3)]);
    const geo = new THREE.TubeGeometry(c, 14, 0.042, 8);
    const p = geo.attributes.position;
    const o = V(0, 0, 0);
    for (let a = 0; a <= 14; a++) {
      c.getPointAt(a / 14, o);
      const k = 1 - 0.75 * (a / 14) ** 2;
      for (let b = 0; b <= 8; b++) {
        const n = a * 9 + b;
        p.setXYZ(n, o.x + (p.getX(n) - o.x) * k, o.y + (p.getY(n) - o.y) * k, o.z + (p.getZ(n) - o.z) * k);
      }
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, m));
  }
  return shadowed(g);
}

const parchment = (text: string[]) =>
  canvasTexture(1024, (g, s) => {
    g.fillStyle = "#e2cd98";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = i % 2 ? "rgba(150,112,58,0.07)" : "rgba(255,244,210,0.10)";
      g.beginPath();
      g.ellipse(hash(i, 1) * s, hash(i, 2) * s, 20 + hash(i, 3) * 90, 14 + hash(i, 4) * 60, 0, 0, 7);
      g.fill();
    }
    const e = g.createRadialGradient(s / 2, s / 2, s * 0.35, s / 2, s / 2, s * 0.75);
    e.addColorStop(0, "rgba(120,80,30,0)");
    e.addColorStop(1, "rgba(110,70,24,0.5)");
    g.fillStyle = e;
    g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(110,76,34,0.25)";
    g.fillRect(s / 2 - 2, 0, 3, s);
    // The sheet is 3:2, so stretch the lettering vertically to compensate.
    g.save();
    g.scale(1, 1.5);
    g.fillStyle = "#1d1410";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const size = text.length > 1 ? 230 : 226;
    g.font = "400 " + size + "px 'Kaushan Script', cursive";
    text.forEach((l, i) => g.fillText(l, s / 2, s / 3 + (i - (text.length - 1) / 2) * 235));
    g.beginPath();
    g.arc(s * 0.86, 520, 7, 0, 7);
    g.arc(s * 0.88, 545, 4, 0, 7);
    g.fill();
    g.restore();
  });

/** Everything that can appear on screen, plus helpers for staging one frame. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(38, 9 / 16, 0.25, 320);
  readonly court = new Courtyard();
  readonly street = new Street();
  readonly study = new SufyanRoom();
  readonly hall = new HanifaRoom();
  readonly roof = new RoofTop();
  readonly sky = new Sky();
  readonly H = husband();
  readonly H2 = husband();
  readonly W = wife();
  readonly S = sufyan();
  readonly A = hanifa();
  readonly folk: Actor[] = Array.from({ length: 11 }, (_, i) => townsman(i));
  readonly goat = new Goat();
  readonly hens = [new Hen(true), new Hen(), new Hen()];
  readonly bird = new Bird();
  readonly imp = new Imp();
  readonly wall = new CushionWall();
  readonly loose = new CushionField(96, (i) => (i % 2 ? "teal" : "orange"));
  readonly stack = new THREE.Group();
  readonly feathers = new Feathers(260);
  readonly bread = burntBread();
  readonly gold = coin(0.13);
  readonly purse = pouch();
  readonly man = puppet("man");
  readonly lady = puppet("wife");
  readonly kid = puppet("goat");
  readonly desk = lowDesk(0xa8231c);
  readonly deskOpen = lowDesk(0x7a2a1c, true);
  readonly shoe = new THREE.Group();
  readonly table = new THREE.Group();
  readonly salt: THREE.InstancedMesh;
  readonly mountain: THREE.Mesh;
  readonly saltPot = clayPot(0.13, 0xc97a44, 0x2f55b8);
  readonly cup = clayPot(0.06, 0x2a8a94);
  readonly dust: THREE.InstancedMesh;
  readonly note = new THREE.Group();
  readonly notes: THREE.MeshBasicMaterial[];
  readonly flyer = cushion("teal", 1, 1.0, 0.16, 0.74);
  readonly birds: THREE.InstancedMesh;
  private agedParts: THREE.Object3D[] = [];
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  /** Weak light from beside the lens so faces turned from the sun stay readable. */
  readonly fill = new THREE.DirectionalLight(0xffe9d2, 0.7);
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private pts = [new THREE.PointLight(0xffffff, 0), new THREE.PointLight(0xffffff, 0)];
  private fog = new THREE.Fog(0xffffff, 20, 100);
  private windows: THREE.MeshBasicMaterial[] = [];
  private once: THREE.Object3D[];
  /** Work that needs this frame's camera (cushions keep clear of the lens). */
  private deferred: (() => void)[] = [];
  post = { bloom: 0.12, vignette: 0.2, saturation: 1.08 };
  exposure = 1;
  t = 0;

  constructor() {
    const s = this.scene;
    s.fog = this.fog;
    for (let i = 0; i < 3; i++) {
      const c = cushion("orange", i, 0.95, 0.19, 0.72);
      c.position.y = 0.095 + i * 0.165;
      c.rotation.y = [0.15, -0.2, 0.08][i];
      this.stack.add(c);
    }
    const shoeMat = M(0xb52f22, 0.7);
    this.shoe.add(ell(0.075, 0.05, 0.13, shoeMat), ell(0.045, 0.03, 0.06, M(0x4a1a12), 0, 0.03, -0.035));
    shadowed(this.shoe);

    // Table with stew
    const top = mesh(new THREE.CylinderGeometry(0.62, 0.6, 0.06, 40), M(0x8a5a34, 0.75), 0, 0.36, 0);
    const plate = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.18, 0], [0.31, 0.035], [0.3, 0.045], [0.18, 0.015], [0, 0.012]].map(([a, b]) => new THREE.Vector2(a, b)), 48), M(0xf6f0e2, 0.4));
    plate.position.y = 0.39;
    this.table.add(top, mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.34, 20), M(0x6a4226), 0, 0.17, 0), plate, mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.012, 36), M(0x9a3f18, 0.35), 0, 0.408, 0));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283;
      const d = mesh(new THREE.ConeGeometry(0.018, 0.04, 3), M(i % 2 ? 0x1d8f96 : 0x2f55b8, 0.5), Math.cos(a) * 0.262, 0.421, Math.sin(a) * 0.262);
      d.rotation.set(-Math.PI / 2, 0, -a - Math.PI / 2);
      d.scale.z = 0.12;
      this.table.add(d);
    }
    for (let i = 0; i < 12; i++) {
      const a = i * 0.55 + 0.2;
      const c = [0x5a2a18, 0xe88a2a, 0x4f8f34][i % 3];
      this.table.add(ell(0.032, 0.026, 0.03, M(c, 0.6), Math.cos(a) * (0.13 + (i % 2) * 0.04), 0.425, Math.sin(a) * (0.13 + (i % 2) * 0.04), 12));
    }
    shadowed(this.table);
    const cone = new THREE.ConeGeometry(0.15, 0.24, 40, 10);
    const cp = cone.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const n = 1 + 0.05 * Math.sin(cp.getX(i) * 90) * Math.sin(cp.getZ(i) * 80 + cp.getY(i) * 60);
      cp.setX(i, cp.getX(i) * n);
      cp.setZ(i, cp.getZ(i) * n);
    }
    cone.translate(0, 0.12, 0);
    cone.computeVertexNormals();
    this.mountain = mesh(cone, M(0xffffff, 0.9));
    this.mountain.castShadow = this.mountain.receiveShadow = true;
    this.salt = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0052, 1), M(0xffffff, 0.7, { emissive: 0x444444 }), 260);
    this.salt.frustumCulled = false;
    this.dust = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xf2dcb4, transparent: true, opacity: 0.3, depthWrite: false }), 24);
    this.dust.frustumCulled = false;
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -0.3, 0.12, 0, -0.08, 0, 0.05, 0, 0, 0, 0.3, 0.12, 0, 0.08, 0, 0.05], 3));
    this.birds = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0x4a3a44, side: THREE.DoubleSide, fog: false }), 22);
    this.birds.frustumCulled = false;

    this.notes = [parchment(["You first."]), parchment(["No, YOU", "first."])].map((map) => new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false, color: new THREE.Color(0.92, 0.88, 0.82) }));
    const pg = new THREE.PlaneGeometry(0.6, 0.4, 14, 8);
    const pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, 0.012 * Math.sin(pp.getX(i) * 9) + 0.01 * Math.cos(pp.getY(i) * 12));
    pg.computeVertexNormals();
    this.note.add(new THREE.Mesh(pg, this.notes[0]));

    // The joke jump forward: beards and vines
    const hb = greyBeard(0.62);
    const v1 = vines(0.262, 2, 0.1, 1, 34);
    v1.position.y = 0.33;
    hb.position.y = 0.2;
    v1.scale.setScalar(1.12);
    this.H.head.add(hb, v1);
    const v2 = vines(0.3, 3, 0.26, 2, 40);
    v2.position.y = 0.02;
    this.H.torso.add(v2);
    const v3 = vines(0.2, 2, 0.08, 3, 34);
    v3.position.y = 0.41;
    this.W.head.add(v3);
    const v4 = vines(0.35, 3, 0.24, 4, 42);
    this.W.torso.add(v4);
    const gb = greyBeard(0.34, 0.03);
    gb.position.set(0, 0.03, -0.08);
    gb.scale.setScalar(0.9);
    this.goat.head.add(gb);
    const v5 = vines(0.2, 3, 0.32, 5, 34);
    v5.position.y = 0.14;
    this.goat.root.add(v5);
    this.agedParts = [hb, v1, v2, v3, v4, gb, v5];

    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.045;
    sun.shadow.radius = 3;
    s.add(sun, sun.target, this.fill, this.fill.target, this.hemi, ...this.pts, this.sky.mesh);

    for (const o of [this.bread, this.gold, this.purse, this.man, this.lady, this.kid, this.saltPot, this.cup, this.note, this.stack, this.flyer]) shadowed(o);
    this.once = [
      this.court.group, this.street.group, this.study.group, this.hall.group, this.roof.group,
      ...[this.H, this.H2, this.W, this.S, this.A, ...this.folk].map((a) => a.root),
      this.goat.root, ...this.hens.map((h) => h.root), this.bird.root, this.imp.mesh, this.wall.group, this.loose.group, this.stack, this.feathers.mesh,
      this.bread, this.gold, this.purse, this.man, this.lady, this.kid, this.desk, this.deskOpen, this.shoe, this.table, this.salt, this.mountain, this.saltPot, this.cup, this.dust, this.note, this.flyer, this.birds,
    ];
    s.add(...this.once);
    s.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && (m as unknown as { nightLit?: boolean }).nightLit && !this.windows.includes(m as THREE.MeshBasicMaterial)) this.windows.push(m as THREE.MeshBasicMaterial);
    });
  }

  /** Clear the stage. Each shot then places only what it needs. */
  begin(t: number): void {
    this.t = t;
    this.once.forEach((o) => {
      o.visible = false;
      o.scale.setScalar(o === this.H.root || o === this.H2.root || o === this.W.root || o === this.S.root || o === this.A.root || this.folk.some((f) => f.root === o) ? o.scale.x : 1);
    });
    this.agedParts.forEach((o) => (o.visible = false));
    const c = this.court;
    this.wall.field.subject = null;
    c.gate.visible = false;
    c.frontWall.visible = true;
    c.bigPots.visible = false;
    c.chairs.visible = true;
    c.doodle.visible = false;
    c.lookout.visible = false;
    this.study.front.visible = false;
    this.study.gobo.visible = false;
    this.hall.backdropArch.visible = false;
    this.hall.facade.visible = false;
    this.street.stalls.visible = true;
    this.cam.up.set(0, 1, 0);
  }

  show(...o: THREE.Object3D[]): void {
    o.forEach((x) => (x.visible = true));
  }

  aged(k: number): void {
    this.agedParts.forEach((o, i) => {
      o.visible = k > 0.01;
      o.scale.setScalar(Math.max(0.01, i === 5 ? k * 0.9 : k));
    });
  }

  /** Light the scene; the shadow map covers a square of half-size `half` around (x, z). */
  mood(name: Mood, x = 0, z = 0, half = 7, to?: Mood, k = 0, dir?: [number, number, number], y = 0): void {
    const a = MOODS[name];
    const b = to ? MOODS[to] : a;
    const mixC = (p: number, q: number) => new THREE.Color(p).lerp(new THREE.Color(q), k);
    const d = new THREE.Vector3(...(dir ?? a.dir));
    if (to && !dir) d.lerp(new THREE.Vector3(...b.dir), k);
    d.normalize();
    this.sun.color.copy(mixC(a.sun, b.sun));
    this.sun.intensity = lerp(a.sunI, b.sunI, k);
    this.sun.target.position.set(x, y, z);
    this.sun.position.copy(d).multiplyScalar(30).add(this.sun.target.position);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -half;
    sc.right = sc.top = half;
    sc.near = 5;
    sc.far = 60;
    sc.updateProjectionMatrix();
    this.hemi.color.copy(mixC(a.hemi[0], b.hemi[0]));
    this.hemi.groundColor.copy(mixC(a.hemi[1], b.hemi[1]));
    this.hemi.intensity = lerp(a.hemi[2], b.hemi[2], k);
    this.pts.forEach((p, i) => {
      const q = (k > 0.5 ? b : a).points[i];
      if (!q) {
        p.intensity = 0;
        return;
      }
      p.position.set(q[0], q[1], q[2]);
      p.color.set(q[3]);
      p.intensity = q[4] * (1 + 0.06 * Math.sin(this.t * 11 + i * 2) * Math.sin(this.t * 7.3));
      p.distance = q[5];
      p.decay = 1.6;
    });
    const sk = { ...a.sky };
    if (to) {
      for (const c of ["top", "mid", "low", "cloud", "shade"] as const) sk[c] = mixC(a.sky[c], b.sky[c]).getHex();
      sk.amount = lerp(a.sky.amount, b.sky.amount, k);
      sk.stars = lerp(a.sky.stars ?? 0, b.sky.stars ?? 0, k);
    }
    this.sky.set(sk, d, this.t);
    this.fog.color.copy(mixC(a.fog[0], b.fog[0]));
    this.fog.near = lerp(a.fog[1], b.fog[1], k);
    this.fog.far = lerp(a.fog[2], b.fog[2], k);
    this.exposure = lerp(a.exposure, b.exposure, k);
    this.post.bloom = lerp(a.bloom, b.bloom, k);
    this.post.vignette = lerp(a.vignette, b.vignette, k);
    const night = name === "night" || name === "moon" || name === "feast" ? 1 : to === "night" || to === "moon" ? k : name === "sunset" || name === "pink" ? 0.8 : 0;
    this.windows.forEach((w) => w.color.setRGB(lerp(0.045, 2.3, night), lerp(0.022, 1.35, night), lerp(0.012, 0.42, night)));
    this.fill.intensity = name === "night" || name === "moon" ? 0.22 : name === "feast" ? 0.5 : name === "sunset" ? 0.35 : 0.85;
    this.court.fire.visible = true;
    this.sky.mesh.visible = true;
  }

  /** Smooth camera path through keys (cubic Hermite with finite-difference tangents). */
  shoot(...k: CamKey[]): void {
    const t = this.t;
    const n = k.length;
    const v: number[] = [];
    if (n === 1) for (let c = 1; c <= 7; c++) v.push(k[0][c] ?? 38);
    else {
      let i = 0;
      while (i < n - 2 && t > k[i + 1][0]) i++;
      const h = Math.max(1e-3, k[i + 1][0] - k[i][0]);
      const u = clamp01((t - k[i][0]) / h);
      for (let c = 1; c <= 7; c++) {
        const val = (j: number) => k[j][c] ?? 38;
        const tan = (j: number) => {
          if (j === 0) return n > 2 ? 0 : (val(1) - val(0)) / (k[1][0] - k[0][0]);
          if (j === n - 1) return n > 2 ? 0 : (val(1) - val(0)) / (k[1][0] - k[0][0]);
          const a = (val(j) - val(j - 1)) / (k[j][0] - k[j - 1][0]);
          const b = (val(j + 1) - val(j)) / (k[j + 1][0] - k[j][0]);
          return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
        };
        const u2 = u * u;
        const u3 = u2 * u;
        v.push((2 * u3 - 3 * u2 + 1) * val(i) + (u3 - 2 * u2 + u) * h * tan(i) + (-2 * u3 + 3 * u2) * val(i + 1) + (u3 - u2) * h * tan(i + 1));
      }
    }
    this.cam.position.set(v[0], v[1], v[2]);
    this.cam.lookAt(v[3], v[4], v[5]);
    this.cam.fov = v[6];
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld(true);
    this.sky.mesh.position.copy(this.cam.position);
    this.fill.position.copy(this.cam.position).y += 0.6;
    this.fill.target.position.set(v[3], v[4], v[5]);
    this.wall.field.eye = this.loose.eye = this.feathers.eye = this.cam.position;
    this.deferred.forEach((f) => f());
    this.deferred = [];
  }

  /** Pose with natural blinking and breathing layered on. */
  act(a: Actor, p: Pose, phase = 0): void {
    const b = (((this.t + phase * 1.7) % 3.3) + 3.3) % 3.3;
    const blink = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0;
    const br = Math.sin(this.t * 2.1 + phase) * 0.012;
    a.pose({ ...p, lids: Math.max(p.lids ?? 0.06, blink), lean: (p.lean ?? 0) + br, tilt: (p.tilt ?? 0) + Math.sin(this.t * 1.1 + phase) * 0.015 });
  }

  /** Put a prop at a world position. */
  put(o: THREE.Object3D, p: THREE.Vector3 | [number, number, number], rx = 0, ry = 0, rz = 0, s = 1): void {
    o.visible = true;
    if (Array.isArray(p)) o.position.set(p[0], p[1], p[2]);
    else o.position.copy(p);
    o.rotation.set(rx, ry, rz);
    o.scale.setScalar(s);
  }

  puffs(x: number, z: number, t: number, dx: number, dz: number, amt = 1): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.dust.visible = true;
    for (let i = 0; i < 24; i++) {
      const life = (((t * 1.9 + i / 24) % 1) + 1) % 1;
      const s = (0.05 + life * 0.2) * (1 - life) * 2.4 * amt * (0.6 + hash(i, 61) * 0.7);
      this.dust.setMatrixAt(i, m.compose(V(x + dx * life * 1.5 + (hash(i, 62) - 0.5) * 0.35, 0.05 + life * 0.28, z + dz * life * 1.5 + (hash(i, 63) - 0.5) * 0.35), q, V(s, s * 0.8, s)));
    }
    this.dust.instanceMatrix.needsUpdate = true;
  }

  pour(from: THREE.Vector3, toY: number, t: number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.salt.visible = true;
    for (let i = 0; i < 260; i++) {
      const u = (((t * 2.6 + hash(i, 71)) % 1) + 1) % 1;
      const sp = 0.02 + u * 0.05;
      this.salt.setMatrixAt(i, m.compose(V(from.x + (hash(i, 72) - 0.5) * sp * 2.2, lerp(from.y, toY, u * u * 0.7 + u * 0.3), from.z + (hash(i, 73) - 0.5) * sp * 2.2), q, V(1, 1, 1).multiplyScalar(0.7 + hash(i, 74))));
    }
    this.salt.instanceMatrix.needsUpdate = true;
  }

  flock(x: number, y: number, z: number, t: number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.birds.visible = true;
    for (let i = 0; i < 22; i++) {
      const f = Math.sin(t * 9 + i * 1.7);
      q.setFromEuler(new THREE.Euler(0, 0.4, 0.15 * Math.sin(i)));
      this.birds.setMatrixAt(i, m.compose(V(x + t * 0.5 + (hash(i, 81) - 0.5) * 9, y + (hash(i, 82) - 0.5) * 2.4 + 0.1 * f, z + (hash(i, 83) - 0.5) * 4), q, V(1, 0.4 + f, 1)));
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }

  /** Cushions hurled between two people; each one lands and stays. */
  storm(ax: number, az: number, bx: number, bz: number, start: number, keep = 1): void {
    this.loose.group.visible = true;
    this.deferred.push(() => this.throwAll(ax, az, bx, bz, start, keep));
  }

  /** Stack or burst the cushion wall once the camera is known. */
  stackWall(...a: Parameters<CushionWall["update"]>): void {
    this.wall.group.visible = true;
    this.deferred.push(() => this.wall.update(...a));
  }

  /** Feathers in the air; the ones about to brush the lens are left out. */
  fluff(...a: Parameters<Feathers["update"]>): void {
    this.deferred.push(() => this.feathers.update(...a));
  }

  private throwAll(ax: number, az: number, bx: number, bz: number, start: number, keep: number): void {
    const e = new THREE.Euler();
    this.loose.set((i) => {
      if (hash(i, 90) > keep) return null;
      const t0 = start + hash(i, 91) * 2.1;
      const T = 0.75 + hash(i, 92) * 0.35;
      const u = (this.t - t0) / T;
      if (u < 0) return null;
      const left = i % 2 === 0;
      const sx = left ? ax : bx;
      const sz = left ? az : bz;
      const tx = (left ? 1 : -1) * (0.1 + hash(i, 93) * 1.3) + (hash(i, 94) - 0.5) * 1.6;
      const tz = lerp(az, bz, 0.5) - 0.5 + (hash(i, 95) - 0.5) * 3.2;
      const k = Math.min(1, u);
      const y = lerp(1.0, 0.09 + hash(i, 96) * 0.26, k) + 4 * (0.7 + hash(i, 97) * 0.8) * k * (1 - k);
      const spin = (1 - k) * 7 * (hash(i, 98) - 0.5) * 2;
      return { p: V(lerp(sx, tx, k), y, lerp(sz, tz, k)), q: new THREE.Quaternion().setFromEuler(e.set(spin + (hash(i, 99) - 0.5) * 0.5, hash(i, 89) * 6 + spin * 0.5, spin * 0.7 + (hash(i, 88) - 0.5) * 0.5)) };
    });
  }

  hand(a: Actor, side: "L" | "R", dx = 0, dy = 0, dz = 0): THREE.Vector3 {
    return a.handPos(side).add(V(dx, dy, dz));
  }
}

export { ARMS, V, smooth, lerp, clamp01, hash };
