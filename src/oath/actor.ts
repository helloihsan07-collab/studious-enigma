import * as THREE from "three";
import { clamp01, lerp, mulberry32, smooth } from "../jar/util";
import { stripes } from "./textures";

type V3 = [number, number, number];

export interface Look {
  kind: "man" | "woman" | "scholar";
  skin?: number;
  hair?: number;
  shirt?: number;
  vest?: number;
  skirt?: number;
  sash?: number;
  /** Woman: scarf + dress. Scholar: hood + robe + turban. */
  cloth?: number;
  dress?: number;
  turban?: number;
  cap?: number;
  robe?: boolean; // long robe instead of skirt and trousers
  longBeard?: boolean;
  scale?: number;
}

export interface Pose {
  walk?: number;
  walkAmt?: number;
  sit?: number;
  lean?: number;
  twist?: number;
  roll?: number;
  yaw?: number;
  pitch?: number;
  tilt?: number;
  /** Hand targets in chest space (x is the figure's own left, y from the waist, z forward). */
  L?: V3;
  R?: V3;
  curl?: number;
  point?: boolean;
  gaze?: [number, number];
  lids?: number; // 0 wide .. 1 closed
  brow?: number; // -1 angry .. 1 raised / worried
  mouth?: number; // 0 closed .. 1 shouting
  smile?: number; // -1 frown .. 1 smile
  lift?: number;
}

export const ARMS = {
  rest: { L: [0.29, -0.12, 0.08] as V3, R: [-0.29, -0.12, 0.08] as V3 },
  cross: { L: [-0.15, 0.17, 0.17] as V3, R: [0.13, 0.13, 0.235] as V3, curl: 1.35 },
  /** Folded in front of a cape, so the hands stay outside the cloth. */
  fold: { L: [-0.07, 0.1, 0.31] as V3, R: [0.07, 0.16, 0.325] as V3, curl: 1.2 },
  lap: { L: [0.08, 0.02, 0.27] as V3, R: [-0.08, 0.02, 0.27] as V3 },
  up: { L: [0.36, 0.62, 0.08] as V3, R: [-0.36, 0.62, 0.08] as V3 },
};

const mats: Record<string, THREE.MeshStandardMaterial> = {};
function mat(color: number, rough = 0.8, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = color + "|" + rough + "|" + JSON.stringify(Object.keys(extra));
  return (mats[key] ??= new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
}

/** A closed surface r(direction): the workhorse for heads, beards, turbans and drapery. */
function blob(f: (d: THREE.Vector3, az: number) => THREE.Vector3, seg = 48, rings = 32, color?: (d: THREE.Vector3, p: THREE.Vector3) => THREE.Color): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, rings);
  const p = g.attributes.position;
  const d = new THREE.Vector3();
  const cols = color ? new Float32Array(p.count * 3) : null;
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const v = f(d, Math.atan2(d.x, d.z));
    p.setXYZ(i, v.x, v.y, v.z);
    if (cols && color) color(d, v).toArray(cols, i * 3);
  }
  if (cols) g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  weldSeam(g, seg, rings);
  return g;
}
/** Average normals across the u seam so blobs have no visible join. */
function weldSeam(g: THREE.BufferGeometry, seg: number, rings: number) {
  const n = g.attributes.normal;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let j = 0; j <= rings; j++) {
    const i0 = j * (seg + 1);
    const i1 = i0 + seg;
    a.fromBufferAttribute(n, i0).add(b.fromBufferAttribute(n, i1)).normalize();
    n.setXYZ(i0, a.x, a.y, a.z);
    n.setXYZ(i1, a.x, a.y, a.z);
  }
}

/** Lathe-like cloth: profile of [radius, y] with folds that deepen toward the hem. */
function drape(profile: [number, number][], o: { folds?: number; depth?: number; ex?: number; ez?: number; color: number; hem?: number; hemH?: number; phi?: [number, number]; sharp?: number }): THREE.Mesh {
  const seg = 56;
  const rows = 26;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c0 = new THREE.Color(o.color);
  const c1 = new THREE.Color(o.hem ?? o.color);
  const [pa, pb] = o.phi ?? [0, Math.PI * 2];
  const top = profile[0][1];
  const bot = profile[profile.length - 1][1];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const y = lerp(top, bot, v);
    let k = 0;
    while (k < profile.length - 2 && y < profile[k + 1][1]) k++;
    const q = clamp01((profile[k][1] - y) / Math.max(1e-5, profile[k][1] - profile[k + 1][1]));
    const r = lerp(profile[k][0], profile[k + 1][0], q * q * (3 - 2 * q) * 0.4 + q * 0.6);
    for (let i = 0; i <= seg; i++) {
      const a = lerp(pa, pb, i / seg);
      const w = Math.sin(a * (o.folds ?? 9) + Math.sin(a * 3) * 1.2 + v * 0.8);
      const rr = r * (1 + (o.depth ?? 0.05) * w * v);
      pos.push(Math.sin(a) * rr * (o.ex ?? 1), y, Math.cos(a) * rr * (o.ez ?? 1));
      const hem = y - bot < (o.hemH ?? 0);
      (hem ? c1 : c0).toArray(col, col.length);
      if (i < seg && j < rows) {
        const n = j * (seg + 1) + i;
        idx.push(n, n + seg + 1, n + 1, n + 1, n + seg + 1, n + seg + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (!o.phi) weldSeam(g, seg, rows);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }));
}

/** A hood with a clean oval face opening. v runs from the rim to the back of the head. */
function hoodGeo(rx: number, ry: number, rz: number, hole: [number, number], v0 = 0, v1 = 1, push = 0): THREE.BufferGeometry {
  const seg = 56;
  const rows = 22;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const v = lerp(v0, v1, j / rows);
    for (let i = 0; i <= seg; i++) {
      const u = (i / seg) * Math.PI * 2;
      const h = 1 / Math.hypot(Math.cos(u) / hole[0], Math.sin(u) / hole[1]);
      const th = lerp(h, Math.PI, v);
      const fold = 1 + 0.012 * Math.sin(th * 13 + Math.cos(u) * 2) * smooth(0.05, 0.3, v);
      const lip = 1 + 0.05 * Math.exp(-v * 22);
      const s = (1 + push) * fold * lip;
      const y = Math.sin(th) * Math.sin(u);
      pos.push(Math.sin(th) * Math.cos(u) * rx * s, y * ry * s, Math.cos(th) * rz * s);
      if (i < seg && j < rows) {
        const n = j * (seg + 1) + i;
        idx.push(n, n + 1, n + seg + 1, n + 1, n + seg + 2, n + seg + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  weldSeam(g, seg, rows);
  return g;
}

function turbanMesh(color: number): THREE.Mesh {
  const g = blob((d, az) => {
    const band = d.y * 5.2 + Math.abs(az) * 0.95 + Math.sin(az * 2) * 0.25;
    const ridge = Math.pow(Math.abs(Math.sin(band * 1.5)), 0.55);
    const k = 0.93 + 0.1 * ridge + 0.012 * Math.sin(az * 17 + d.y * 9);
    const flat = Math.sign(d.y) * Math.pow(Math.abs(d.y), 0.8);
    const w = Math.pow(Math.max(0, 1 - d.y * d.y), 0.36) / Math.max(1e-4, Math.sqrt(1 - d.y * d.y));
    return new THREE.Vector3(d.x * w * 0.25 * k, flat * 0.13 * k, d.z * w * 0.245 * k);
  }, 80, 40);
  return new THREE.Mesh(g, mat(color, 0.9));
}

function tubeAlong(pts: V3[], r: number, m: THREE.Material, taper = true): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, 18, r, 8);
  if (taper) {
    const p = g.attributes.position;
    const c = new THREE.Vector3();
    for (let i = 0; i <= 18; i++) {
      curve.getPointAt(i / 18, c);
      const k = 0.15 + 0.85 * Math.sin(Math.PI * clamp01(i / 18));
      for (let j = 0; j <= 8; j++) {
        const n = i * 9 + j;
        p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k);
      }
    }
  }
  return new THREE.Mesh(g, m);
}

const R = [0.215, 0.245, 0.205];
const faceZ = (x: number, y: number) => R[2] * Math.sqrt(Math.max(0, 1 - (x / R[0]) ** 2 - (y / R[1]) ** 2));

interface Eye {
  ball: THREE.Group;
  lid: THREE.Mesh;
}
interface ArmRig {
  shoulder: THREE.Vector3;
  upper: THREE.Mesh;
  fore: THREE.Mesh;
  elbow: THREE.Mesh;
  hand: THREE.Group;
  fingers: THREE.Object3D[];
  side: number;
}

/** A big-headed toy character with an animatable face and arms that reach for targets. */
export class Actor {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  /** Extra beard and vines used by the "how does this ever end" time-lapse. */
  readonly aged = new THREE.Group();
  private eyes: Eye[] = [];
  private brows: THREE.Mesh[] = [];
  private mouthIn?: THREE.Mesh;
  private lips?: THREE.Mesh;
  private lipLow?: THREE.Mesh;
  private teeth?: THREE.Mesh;
  private arms: ArmRig[] = [];
  private legs: THREE.Group[] = [];
  private standing: THREE.Object3D[] = [];
  private seat: THREE.Mesh;
  private waist: number;
  readonly look: Look;

  constructor(look: Look) {
    this.look = look;
    const L = { skin: 0xb5754a, hair: 0x20140f, shirt: 0xf6eedd, vest: 0xb4472c, skirt: 0xc78a3c, sash: 0x2a4c8c, cloth: 0x0d6a62, dress: 0x6d3352, turban: 0xf8f3e6, cap: 0xc4452c, ...look };
    this.waist = 0.7;
    this.root.add(this.body);
    this.body.add(this.torso);
    this.torso.add(this.head);
    this.head.position.y = 0.42;

    const woman = look.kind === "woman";
    const scholar = look.kind === "scholar";
    const gold = 0xd9a93f;

    // ---------------------------------------------------------- lower body
    const longGown = woman || scholar || look.robe;
    if (longGown) {
      const c = woman ? L.dress : scholar ? L.dress : L.skirt;
      const gown = drape([[0.17, 0.08], [0.17, 0], [0.21, -0.2], [0.24, -0.45], [0.285, -0.69]], { folds: 8, depth: 0.09, color: c, hem: woman || look.robe ? gold : c, hemH: 0.05, ez: 0.9 });
      this.body.add(gown);
      this.standing.push(gown);
    } else {
      const skirt = drape([[0.19, 0.03], [0.21, -0.1], [0.27, -0.3], [0.31, -0.42]], { folds: 7, depth: 0.08, color: L.skirt, hem: 0xf4e8cf, hemH: 0.035, ez: 0.92 });
      this.body.add(skirt);
      this.standing.push(skirt);
    }
    for (const s of [1, -1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.095, -0.24, 0);
      if (!longGown) {
        const pants = new THREE.Mesh(
          blob((d, az) => new THREE.Vector3(d.x * 0.095, d.y * 0.24, d.z * 0.1).multiplyScalar(1 + 0.05 * Math.sin(d.y * 14 + az * 2)), 20, 24),
          mat(0xf4eee0, 0.9),
        );
        pants.position.y = -0.2;
        leg.add(pants);
      }
      const shoe = new THREE.Mesh(
        blob((d) => new THREE.Vector3(d.x * 0.062, Math.max(-0.4, d.y) * 0.055 + (d.z > 0.6 ? (d.z - 0.6) ** 2 * 0.22 : 0), d.z * 0.125 + 0.035), 20, 14),
        mat(0x9a2a22, 0.5),
      );
      shoe.position.y = -0.435;
      leg.add(shoe);
      this.body.add(leg);
      this.legs.push(leg);
    }
    // Seated: the skirt becomes one draped block over folded legs.
    const seatCol = new THREE.Color(woman || scholar ? L.dress : L.skirt);
    const hemCol = new THREE.Color(scholar ? L.dress : woman ? gold : 0xf4e8cf);
    this.seat = new THREE.Mesh(
      blob(
        (d, az) => {
          const sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
          const h = Math.sqrt(Math.max(1e-6, 1 - d.y * d.y));
          const flare = d.y < 0 ? 1.08 : 1;
          const fold = 1 + 0.03 * Math.sin(az * 9) * smooth(0.5, -0.4, d.y);
          const w = Math.pow(h, 0.35) * flare * fold;
          return new THREE.Vector3(sq(d.x / h, 0.62) * w * 0.33, d.y > 0 ? Math.pow(d.y, 0.55) * 0.15 : -Math.pow(-d.y, 0.55) * 0.15, sq(d.z / h, 0.62) * w * 0.33 + 0.11);
        },
        64,
        40,
        (_d, p) => (p.y < -0.095 ? hemCol : seatCol),
      ),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    this.body.add(this.seat);

    // ---------------------------------------------------------- torso
    const chestCol = woman ? L.dress : scholar ? L.cloth : L.shirt;
    const chest = drape([[0.05, 0.4], [0.12, 0.37], [0.178, 0.3], [0.176, 0.15], [0.168, 0]], { folds: 10, depth: 0.02, color: chestCol, ez: 0.78 });
    this.torso.add(chest);
    if (look.kind === "man") {
      const vest = drape([[0.1, 0.395], [0.2, 0.355], [0.222, 0.29], [0.205, 0.15], [0.192, -0.01]], { folds: 6, depth: 0.02, color: L.vest, ez: 0.84, phi: [0.52, Math.PI * 2 - 0.52] });
      this.torso.add(vest);
      for (const s of [1, -1]) {
        const a = s * 0.52;
        const line = (r: number, y: number, k = 0): V3 => [Math.sin(a + k * s) * r, y, Math.cos(a + k * s) * r * 0.84 + 0.006];
        this.torso.add(tubeAlong([line(0.1, 0.4), line(0.19, 0.36), line(0.222, 0.29), line(0.207, 0.15), line(0.194, -0.01)], 0.017, mat(0xd6b061, 0.55), false));
        // Little embroidered diamonds down each edge.
        for (let i = 0; i < 5; i++) {
          const dm = new THREE.Mesh(new THREE.OctahedronGeometry(0.013), mat(0xe9c777, 0.5));
          dm.position.set(...line(0.217 - i * 0.004, 0.31 - i * 0.062, 0.2));
          this.torso.add(dm);
        }
        const pad = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.1, d.y * 0.07, d.z * 0.1), 20, 14), mat(L.vest, 0.75));
        pad.position.set(s * 0.185, 0.325, 0);
        this.torso.add(pad);
      }
    }
    if (!woman && !scholar) {
      for (let i = 0; i < 3; i++) {
        const sash = new THREE.Mesh(new THREE.TorusGeometry(0.19 + (i === 1 ? 0.008 : 0), 0.026, 10, 40), mat(L.sash, 0.8));
        sash.rotation.x = Math.PI / 2 + (i - 1) * 0.06;
        sash.scale.y = 0.86;
        sash.position.y = -0.03 + i * 0.03;
        this.torso.add(sash);
      }
      const tail = drape([[0.02, 0], [0.035, -0.08], [0.045, -0.2]], { folds: 4, depth: 0.2, color: L.sash, ez: 0.4 });
      tail.position.set(0.12, 0.0, 0.15);
      this.torso.add(tail);
    }
    if (woman || scholar) {
      const cape = drape([[0.1, 0.45], [0.17, 0.4], [0.25, 0.31], [0.285, 0.18], [0.31, 0.06]], { folds: 7, depth: 0.07, color: L.cloth, hem: woman ? gold : L.cloth, hemH: 0.018, ez: 0.86 });
      this.torso.add(cape);
    }

    // ---------------------------------------------------------- arms
    const sleeve = mat(woman ? L.dress : scholar ? L.dress : L.shirt, 0.85);
    const cuffMat = woman ? mat(gold, 0.45) : new THREE.MeshStandardMaterial({ map: stripes("#8a2f1c", "#efd9a8", 6), roughness: 0.7 });
    const skin = mat(L.skin, 0.62);
    for (const s of [1, -1]) {
      const seg = (r0: number, r1: number, len: number, f: number) => {
        const g = blob(
          (d, az) => {
            const y = d.y * 0.5 + 0.5;
            const w = Math.pow(Math.max(0, 1 - d.y * d.y), 0.3) / Math.max(1e-4, Math.sqrt(1 - d.y * d.y));
            const r = lerp(r0, r1, y) * (1 + f * Math.sin(y * 34 + Math.sin(az) * 2));
            return new THREE.Vector3(d.x * w * r, y * len, d.z * w * r);
          },
          20,
          28,
        );
        return new THREE.Mesh(g, sleeve);
      };
      const upper = seg(0.074, 0.066, 0.23, 0.035);
      const fore = seg(0.066, 0.052, 0.2, 0.045);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.066, 16, 12), sleeve);
      const hand = new THREE.Group();
      if (!scholar) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.065, 20, 1, false), cuffMat);
        cuff.position.y = -0.03;
        hand.add(cuff);
      }
      const hs = scholar ? mat(0xe8c8a0, 0.6) : skin;
      const palm = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.044, d.y * 0.05 + 0.04, d.z * 0.024), 18, 12), hs);
      hand.add(palm);
      const fingers: THREE.Object3D[] = [];
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Group();
        f.position.set(-0.031 + i * 0.0205, 0.072, 0);
        const len = [0.045, 0.055, 0.052, 0.04][i];
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, len, 4, 8), hs);
        m.position.y = len / 2;
        f.add(m);
        hand.add(f);
        fingers.push(f);
      }
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.035, 4, 8), hs);
      th.position.set(s * -0.05, 0.045, 0.012);
      th.rotation.z = s * 0.7;
      hand.add(th);
      hand.scale.setScalar(woman ? 0.95 : 1.12);
      this.torso.add(upper, fore, elbow, hand);
      this.arms.push({ shoulder: new THREE.Vector3(s * 0.195, 0.3, 0), upper, fore, elbow, hand, fingers, side: s });
    }

    // ---------------------------------------------------------- head
    const H = new THREE.Group();
    H.position.y = 0.2;
    this.head.add(H);
    if (scholar) {
      // Scholars are never given a face: the opening holds only light.
      const hood = new THREE.Mesh(hoodGeo(0.225, 0.275, 0.22, [0.6, 0.74]), mat(L.cloth, 0.85, { side: THREE.DoubleSide }));
      H.add(hood);
      const glow = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.17, d.y * 0.215, d.z * 0.175), 24, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.22, 1.1, 0.8) }));
      H.add(glow);
      const tb = turbanMesh(L.turban);
      tb.position.y = 0.245;
      tb.scale.set(0.95, 0.95, 0.95);
      H.add(tb);
      const neck = drape([[0.13, -0.17], [0.16, -0.22], [0.2, -0.29]], { folds: 6, depth: 0.05, color: L.cloth });
      H.add(neck);
    } else {
      const skull = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * R[0], d.y * R[1], d.z * R[2]).multiplyScalar(1 + (d.y < -0.2 ? (d.y + 0.2) * 0.06 : 0)), 48, 36), skin);
      H.add(skull);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 16), skin);
      neck.position.y = -0.24;
      H.add(neck);
      // Eyes.
      const er = woman ? 0.056 : 0.052;
      const white = mat(0xffffff, 0.22);
      const iris = mat(0x5a3018, 0.25);
      const pupil = mat(0x0b0706, 0.15);
      const lidMat = mat(new THREE.Color(L.skin).multiplyScalar(0.86).getHex(), 0.7);
      const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (const s of [1, -1]) {
        const eg = new THREE.Group();
        eg.position.set(s * 0.08, 0.035, faceZ(0.08, 0.035) - er * 0.52);
        eg.rotation.y = s * 0.14;
        const ball = new THREE.Group();
        ball.add(new THREE.Mesh(new THREE.SphereGeometry(er, 28, 20), white));
        const cap = (r: number, th: number, m: THREE.Material) => {
          const c = new THREE.Mesh(new THREE.SphereGeometry(r, 26, 10, 0, Math.PI * 2, 0, th), m);
          c.rotation.x = Math.PI / 2;
          ball.add(c);
        };
        cap(er * 1.012, 0.56, iris);
        cap(er * 1.024, 0.33, pupil);
        eg.add(ball);
        const sp = new THREE.Mesh(new THREE.SphereGeometry(er * 0.13, 10, 8), shine);
        sp.position.set(er * 0.3, er * 0.34, er * 0.89);
        eg.add(sp);
        const lid = new THREE.Mesh(new THREE.SphereGeometry(er * 1.09, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
        const lash = new THREE.Mesh(new THREE.TorusGeometry(er * 1.1, woman ? 0.0052 : 0.0034, 6, 24, Math.PI), pupil);
        lash.rotation.x = Math.PI / 2;
        lid.add(lash);
        eg.add(lid);
        const low = new THREE.Mesh(new THREE.SphereGeometry(er * 1.07, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
        low.rotation.x = Math.PI - 0.62 + 0.0;
        low.rotation.x = Math.PI + 0.72;
        eg.add(low);
        H.add(eg);
        this.eyes.push({ ball, lid });
        const by = 0.112;
        const brow = tubeAlong([[-0.05 * s, -0.006, 0.0], [-0.01 * s, 0.01, 0.012], [0.05 * s, -0.008, -0.016]], woman ? 0.0085 : 0.0145, mat(woman ? 0x24150f : L.hair, 0.95));
        brow.position.set(s * 0.082, by, faceZ(0.08, by) + 0.008);
        H.add(brow);
        this.brows.push(brow);
      }
      // Nose, ears, mouth.
      const ns = woman ? 0.72 : 1;
      const nose = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.032 * ns, d.y * 0.045 * ns, d.z * 0.042 * ns), 18, 14), skin);
      nose.position.set(0, -0.02, faceZ(0, -0.02) + 0.012);
      H.add(nose);
      for (const s of [1, -1]) {
        const nst = new THREE.Mesh(new THREE.SphereGeometry(0.02 * ns, 12, 10), skin);
        nst.position.set(s * 0.025 * ns, -0.043 * ns - 0.004, faceZ(0, -0.03) + 0.004);
        H.add(nst);
        if (!woman) {
          const ear = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.022, d.y * 0.05, d.z * 0.034), 14, 12), skin);
          ear.position.set(s * 0.222, 0.0, -0.01);
          H.add(ear);
        }
      }
      const my = -0.108;
      const lipCol = woman ? 0xc2504a : 0x9a5040;
      this.lips = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.044, d.y * 0.013, d.z * 0.018), 20, 12), mat(lipCol, 0.45));
      this.lipLow = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.034, d.y * 0.013, d.z * 0.018), 20, 12), mat(lipCol, 0.45));
      this.mouthIn = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.036, d.y * 0.034, d.z * 0.016), 20, 14), mat(0x3a0f0c, 0.6));
      const mz = faceZ(0, my);
      this.lips.position.set(0, my, mz);
      this.lipLow.position.set(0, my - 0.012, mz);
      this.mouthIn.position.set(0, my - 0.012, mz + 0.001);
      this.teeth = new THREE.Mesh(blob((d) => new THREE.Vector3(d.x * 0.031, d.y * 0.011, d.z * 0.013), 20, 10), mat(0xfbf6ea, 0.35));
      this.teeth.position.set(0, my, mz + 0.006);
      // A smile bends the corners of the mouth up; a frown bends them down.
      for (const m of [this.lips, this.lipLow, this.mouthIn, this.teeth]) {
        const p = m.geometry.attributes.position;
        const q = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const u = p.getX(i) / 0.044;
          q.set([p.getX(i), p.getY(i) + u * u * 0.02, p.getZ(i) - u * u * 0.004], i * 3);
        }
        m.geometry.morphAttributes.position = [new THREE.BufferAttribute(q, 3)];
        m.updateMorphTargets();
      }
      H.add(this.lips, this.lipLow, this.mouthIn, this.teeth);

      if (woman) {
        const cloth = mat(L.cloth, 0.8, { side: THREE.DoubleSide });
        H.add(new THREE.Mesh(hoodGeo(0.252, 0.29, 0.25, [0.88, 1.02]), cloth));
        H.add(new THREE.Mesh(hoodGeo(0.226, 0.262, 0.222, [0.82, 0.95], 0, 0.25), mat(0xf6efe4, 0.9, { side: THREE.DoubleSide })));
        H.add(new THREE.Mesh(hoodGeo(0.252, 0.29, 0.25, [0.88, 1.02], 0.045, 0.085, 0.012), mat(gold, 0.5, { side: THREE.DoubleSide })));
        const n = drape([[0.13, -0.185], [0.17, -0.235], [0.21, -0.31]], { folds: 5, depth: 0.05, color: L.cloth });
        H.add(n);
      } else {
        // Hair and beard are one shell that hugs the skull and swells where hair grows.
        const rnd = mulberry32(L.hair + 5);
        const ph = rnd() * 6;
        const top = (a: number) => (a < 0.35 ? lerp(-0.62, -0.5, a / 0.35) : a < 0.95 ? lerp(-0.5, -0.12, (a - 0.35) / 0.6) : lerp(-0.12, 1.3, (a - 0.95) / 0.3));
        const long = look.longBeard ? 2.1 : 1;
        const shell = new THREE.Mesh(
          blob(
            (d, az) => {
              const a = Math.abs(az);
              const m = smooth(0.05, -0.05, d.y - top(a));
              const back = smooth(-1.05, -0.75, d.y) + smooth(1.7, 1.1, a);
              const k = m * Math.min(1, back);
              const strand = 0.012 * Math.sin(az * 26 + Math.sin(d.y * 11 + ph) * 1.6) + 0.01 * Math.sin(az * 11 + d.y * 17);
              const s = lerp(0.93, 1.085 + strand, k);
              const p = new THREE.Vector3(d.x * R[0], d.y * R[1], d.z * R[2]).multiplyScalar(s);
              const chin = k * smooth(1.35, 0.3, a) * smooth(-0.25, -0.85, d.y);
              p.y -= chin * 0.085 * long;
              p.z += chin * 0.03;
              return p;
            },
            96,
            64,
          ),
          mat(L.hair, 0.95),
        );
        H.add(shell);
        for (const s of [1, -1])
          H.add(tubeAlong([[0, my + 0.03, faceZ(0, my + 0.03) + 0.012], [s * 0.04, my + 0.026, faceZ(0.04, my) + 0.014], [s * 0.078, my - 0.012, faceZ(0.078, my) + 0.008], [s * 0.094, my - 0.045, faceZ(0.094, my - 0.03) + 0.003]], 0.02, mat(L.hair, 0.95)));
        const tb = turbanMesh(L.turban);
        tb.position.y = 0.232;
        H.add(tb);
        const cap = new THREE.Mesh(blob((d, az) => new THREE.Vector3(d.x * 0.135, d.y * 0.07, d.z * 0.13).multiplyScalar(1 + 0.02 * Math.cos(az * 8)), 32, 14), mat(L.cap, 0.8));
        cap.position.y = 0.32;
        H.add(cap);
      }
    }
    this.head.add(this.aged);
    this.aged.visible = false;

    this.root.scale.setScalar(look.scale ?? 1);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.pose({});
  }

  at(x: number, z: number, face = 0, y = 0): this {
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, face, 0);
    this.root.visible = true;
    return this;
  }

  handPos(side: "L" | "R", out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.arms[side === "L" ? 0 : 1].hand.localToWorld(out.set(0, 0.07, 0.03));
  }

  pose(p: Pose): this {
    const sit = p.sit ?? 0;
    const amt = p.walkAmt ?? 0;
    const ph = p.walk ?? 0;
    const y = lerp(this.waist, 0.27, sit);
    this.body.position.y = y + Math.abs(Math.sin(ph)) * 0.05 * amt + (p.lift ?? 0);
    this.standing.forEach((m) => (m.visible = sit < 0.5));
    this.seat.visible = sit >= 0.5;
    this.seat.position.y = -0.12;
    this.legs.forEach((l, i) => {
      const s = i ? -1 : 1;
      l.visible = sit < 0.5;
      l.rotation.x = -Math.sin(ph) * s * (this.look.kind === "man" && !this.look.robe ? 0.75 : 0.1) * amt;
      l.position.y = -0.24 + Math.max(0, Math.cos(ph) * s) * 0.05 * amt;
    });
    this.torso.rotation.set(p.lean ?? 0, p.twist ?? 0, p.roll ?? 0);
    this.head.rotation.set(p.pitch ?? 0, p.yaw ?? 0, p.tilt ?? 0);

    const sw = Math.sin(ph) * amt;
    const def = sit > 0.5 ? ARMS.lap : ARMS.rest;
    const tL = p.L ?? (amt ? ([0.27, 0.0 + Math.abs(sw) * 0.05, 0.05 - sw * 0.26] as V3) : def.L);
    const tR = p.R ?? (amt ? ([-0.27, 0.0 + Math.abs(sw) * 0.05, 0.05 + sw * 0.26] as V3) : def.R);
    this.arms.forEach((a, i) => this.reach(a, i ? tR : tL, p.curl ?? 0.35, p.point && i === 1));

    if (this.eyes.length) {
      const [gx, gy] = p.gaze ?? [0, 0];
      const lid = lerp(-0.92, 1.35, clamp01(p.lids ?? 0.06));
      for (const e of this.eyes) {
        e.ball.rotation.set(-gy, gx, 0);
        e.lid.rotation.x = lid;
      }
      const b = p.brow ?? 0;
      this.brows.forEach((m, i) => {
        const s = i ? -1 : 1;
        m.position.y = 0.112 + (b > 0 ? b * 0.018 : b * 0.016);
        m.rotation.z = s * (b < 0 ? -b * 0.42 : -b * 0.32);
      });
      const o = clamp01(p.mouth ?? 0);
      const sm = p.smile ?? 0;
      const my = -0.108;
      this.mouthIn!.visible = o > 0.04;
      const wide = 1 + Math.max(0, sm) * 0.55 + Math.min(0, sm) * 0.15;
      this.mouthIn!.scale.set(wide, 0.25 + o * 1.05, 1);
      for (const m of [this.lips!, this.lipLow!, this.mouthIn!, this.teeth!]) m.morphTargetInfluences![0] = sm * (sm > 0 ? 1 : 0.8);
      this.teeth!.visible = o > 0.22;
      this.teeth!.scale.set(wide, 0.6 + o * 0.5 + Math.max(0, sm) * 0.35, 1);
      this.teeth!.position.y = my - 0.005 + o * 0.006;
      this.mouthIn!.position.y = my - 0.006 - o * 0.016;
      this.lips!.position.y = my + o * 0.02;
      this.lipLow!.position.y = my - 0.013 - o * 0.05;
      this.lips!.scale.set(wide - o * 0.1, 1, 1);
      this.lips!.rotation.x = 0;
      this.lipLow!.scale.set(wide, sm > 0 ? 1.2 : 0.9, 1);
    }
    return this;
  }

  private reach(a: ArmRig, t: V3, curl: number, point?: boolean) {
    const l1 = 0.225;
    const l2 = 0.195;
    const target = new THREE.Vector3(...t);
    const dir = target.clone().sub(a.shoulder);
    let d = dir.length();
    if (d > l1 + l2 - 0.004) {
      dir.multiplyScalar((l1 + l2 - 0.004) / d);
      d = l1 + l2 - 0.004;
      target.copy(a.shoulder).add(dir);
    }
    d = Math.max(d, 0.09);
    dir.normalize();
    const pole = new THREE.Vector3(a.side * 0.75, -0.75, -0.35);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = clamp01((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d) * 0.5 + 0.5) * 2 - 1;
    const elbow = a.shoulder.clone().addScaledVector(dir, cos * l1).addScaledVector(pole, Math.sqrt(1 - cos * cos) * l1);
    const up = new THREE.Vector3(0, 1, 0);
    const u = elbow.clone().sub(a.shoulder).normalize();
    a.upper.position.copy(a.shoulder);
    a.upper.quaternion.setFromUnitVectors(up, u);
    a.elbow.position.copy(elbow);
    const f = target.clone().sub(elbow).normalize();
    a.fore.position.copy(elbow);
    a.fore.quaternion.setFromUnitVectors(up, f);
    // Hand frame: fingers continue the forearm, palm turned toward the body.
    const inward = new THREE.Vector3(-a.side, 0.0, -0.35);
    const z = inward.addScaledVector(f, -inward.dot(f)).normalize();
    const x = new THREE.Vector3().crossVectors(f, z);
    a.hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, f, z));
    a.hand.position.copy(target);
    a.fingers.forEach((g, i) => {
      const idx = a.side > 0 ? i : 3 - i;
      g.rotation.x = point ? (idx === 0 || idx === 3 ? (idx === 3 ? 0 : 1.9) : 1.9) : curl * (0.8 + i * 0.12);
    });
  }
}

export const husband = () => new Actor({ kind: "man" });
export const wife = () => new Actor({ kind: "woman", skin: 0xd19a6e, scale: 0.98 });
export const sufyan = () => new Actor({ kind: "scholar", cloth: 0xb9b2a4, dress: 0x6a655c, turban: 0x2c4a3e });
export const hanifa = () => new Actor({ kind: "scholar", cloth: 0xf5efe2, dress: 0x3b2c28, turban: 0xfaf5ea });

export function townsman(i: number): Actor {
  const skins = [0xa9683f, 0x8a5434, 0xc08256];
  const hairs = [0x20140f, 0x9c968c, 0x35231a, 0xc9c3b8];
  const main = [0x2f63a8, 0xb84a3a, 0x2f7d5a, 0x8a5a9a, 0xd08a34, 0x3a8a96][i % 6];
  if (i % 4 === 3) return new Actor({ kind: "woman", skin: 0xc98f64, cloth: main, dress: [0x3a3f6e, 0x6e3a4a, 0x35564a][i % 3], scale: 0.95 });
  return new Actor({
    kind: "man",
    skin: skins[i % 3],
    hair: hairs[i % 4],
    shirt: [0xf3ead8, 0xe8dcc0][i % 2],
    vest: main,
    skirt: [0xf0e6d2, main, 0xd9c090][i % 3],
    sash: [0x7a3a5a, 0x2f7d5a, 0xb84a3a][i % 3],
    cap: [0xc4452c, 0x2f63a8, 0x2f7d5a][i % 3],
    robe: i % 3 === 1,
    scale: 0.96 + (i % 3) * 0.03,
  });
}
