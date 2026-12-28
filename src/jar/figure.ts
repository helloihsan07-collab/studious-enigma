import * as THREE from "three";
import { keffiyehTexture } from "./textures";
import { lerp, std } from "./util";

export interface FigureStyle {
  robe: number;
  sash: number;
  skin: number;
  head: "turban" | "keffiyeh" | "hijab" | "cap" | "veil";
  headColor: number;
  beard?: number;
  cloak?: number;
  height?: number;
  trim?: number;
}

/** Arm angles: forward raise, outward spread, elbow bend (radians). */
export type Arm = [number, number, number];

export interface Pose {
  walk?: number; // gait phase in radians
  walkAmt?: number; // 0 standing .. 1 full stride
  kneel?: number; // 0 standing .. 1 kneeling
  sit?: number; // 0 .. 1 cross-legged
  lean?: number; // torso pitch forward
  headYaw?: number;
  headPitch?: number;
  armL?: Arm;
  armR?: Arm;
}

interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Object3D;
}

let keffiyeh: THREE.Texture | null = null;

/**
 * A stylised, poseable storybook figure: a robe on a lathe silhouette,
 * jointed arms, a head with headwear and an optional beard and cloak.
 */
export class Figure {
  readonly root = new THREE.Group();
  readonly hips = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL: ArmRig;
  readonly armR: ArmRig;
  private skirt: THREE.Mesh;
  private feet: THREE.Mesh[] = [];
  private hipHeight: number;
  private scale: number;

  constructor(style: FigureStyle) {
    this.scale = (style.height ?? 1.75) / 1.75;
    const s = this.scale;
    this.hipHeight = 0.92;
    const robe = std(style.robe, { roughness: 0.9 });
    const skin = std(style.skin, { roughness: 0.7 });
    const sash = std(style.sash, { roughness: 0.8 });

    this.root.add(this.hips);
    this.hips.position.y = this.hipHeight;

    const skirtGeo = new THREE.LatheGeometry(
      [new THREE.Vector2(0.29, -0.92), new THREE.Vector2(0.27, -0.7), new THREE.Vector2(0.22, -0.35), new THREE.Vector2(0.18, -0.05), new THREE.Vector2(0.17, 0.04)],
      20,
    );
    this.skirt = new THREE.Mesh(skirtGeo, robe);
    this.hips.add(this.skirt);
    const footGeo = new THREE.BoxGeometry(0.09, 0.06, 0.22);
    footGeo.translate(0, 0.03, 0.05);
    const footMat = std(0x3b2a1e);
    for (const x of [-0.09, 0.09]) {
      const f = new THREE.Mesh(footGeo, footMat);
      f.position.set(x, -0.92, 0);
      this.hips.add(f);
      this.feet.push(f);
    }

    this.hips.add(this.torso);
    const torsoGeo = new THREE.LatheGeometry(
      [new THREE.Vector2(0.172, 0), new THREE.Vector2(0.19, 0.2), new THREE.Vector2(0.2, 0.36), new THREE.Vector2(0.17, 0.5), new THREE.Vector2(0.1, 0.58), new THREE.Vector2(0.05, 0.62)],
      20,
    );
    this.torso.add(new THREE.Mesh(torsoGeo, robe));
    const sashMesh = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.035, 8, 24), sash);
    sashMesh.rotation.x = Math.PI / 2;
    sashMesh.position.y = 0.04;
    this.torso.add(sashMesh);
    if (style.cloak !== undefined) {
      const cloak = new THREE.Mesh(
        new THREE.LatheGeometry([new THREE.Vector2(0.32, -0.9), new THREE.Vector2(0.27, -0.4), new THREE.Vector2(0.23, 0.1), new THREE.Vector2(0.215, 0.38), new THREE.Vector2(0.15, 0.54), new THREE.Vector2(0.09, 0.6)], 20, -Math.PI * 0.72, Math.PI * 1.44),
        std(style.cloak, { side: THREE.DoubleSide, roughness: 0.75 }),
      );
      cloak.rotation.y = Math.PI;
      this.torso.add(cloak);
      if (style.trim !== undefined) {
        const trim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 32, Math.PI * 1.44), std(style.trim, { metalness: 0.8, roughness: 0.35 }));
        trim.rotation.set(Math.PI / 2, 0, Math.PI / 2 + Math.PI * 0.28);
        trim.position.y = 0.5;
        this.torso.add(trim);
      }
    }

    const makeArm = (side: number): ArmRig => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.2, 0.5, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.32, 10), style.cloak !== undefined ? std(style.cloak, { roughness: 0.75 }) : robe);
      upper.position.y = -0.15;
      shoulder.add(upper);
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.058, 0.28, 10), robe);
      fore.position.y = -0.13;
      elbow.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), skin);
      hand.position.y = -0.3;
      elbow.add(hand);
      shoulder.add(elbow);
      this.torso.add(shoulder);
      return { shoulder, elbow, hand };
    };
    this.armL = makeArm(1);
    this.armR = makeArm(-1);

    this.head.position.y = 0.7;
    this.torso.add(this.head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 10), skin);
    neck.position.y = -0.08;
    this.head.add(neck);
    this.head.add(new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), skin));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 8), skin);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, -0.005, 0.12);
    this.head.add(nose);
    const eyeMat = std(0x1a120c, { roughness: 0.3 });
    for (const x of [-0.042, 0.042]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), eyeMat);
      eye.position.set(x, 0.025, 0.103);
      this.head.add(eye);
    }
    const browMat = std(style.beard ?? 0x2a1a10);
    for (const x of [-0.042, 0.042]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), browMat);
      brow.position.set(x, 0.05, 0.106);
      brow.rotation.z = x > 0 ? -0.15 : 0.15;
      this.head.add(brow);
    }
    if (style.beard !== undefined) {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), std(style.beard, { roughness: 1 }));
      beard.scale.set(1.02, 1.25, 1.0);
      beard.position.set(0, -0.02, 0.022);
      this.head.add(beard);
    } else {
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 12, Math.PI * 0.8), std(0x7a3a2a));
      smile.rotation.z = Math.PI + Math.PI * 0.1;
      smile.position.set(0, -0.045, 0.104);
      this.head.add(smile);
    }

    const hc = style.headColor;
    if (style.head === "turban") {
      const m = std(hc, { roughness: 0.85 });
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105 - i * 0.012, 0.035, 10, 24), m);
        ring.rotation.x = Math.PI / 2 + (i - 1) * 0.12;
        ring.position.y = 0.06 + i * 0.035;
        this.head.add(ring);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), m);
      cap.position.y = 0.08;
      this.head.add(cap);
    } else if (style.head === "keffiyeh") {
      keffiyeh ??= keffiyehTexture();
      const m = std(0xffffff, { map: keffiyeh, side: THREE.DoubleSide, roughness: 0.9 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), m);
      cap.position.y = 0.005;
      this.head.add(cap);
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.2, 0.3, 20, 1, true, Math.PI * 0.35, Math.PI * 1.3), m);
      drape.position.y = -0.14;
      this.head.add(drape);
      const agal = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.014, 8, 28), std(0x111111, { roughness: 0.5 }));
      agal.rotation.x = Math.PI / 2;
      agal.position.y = 0.06;
      this.head.add(agal);
    } else if (style.head === "cap") {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.112, 0.07, 20), std(hc));
      cap.position.y = 0.075;
      this.head.add(cap);
    } else {
      // Hijab or bridal veil: a hood that wraps the face and falls to the shoulders.
      const veil = style.head === "veil";
      const m = std(hc, { side: THREE.DoubleSide, roughness: veil ? 0.6 : 0.85, transparent: veil, opacity: veil ? 0.92 : 1 });
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 16, Math.PI * 0.72, Math.PI * 1.56, 0, Math.PI * 0.72), m);
      hood.position.y = 0.005;
      this.head.add(hood);
      const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.13, veil ? 0.32 : 0.24, veil ? 0.5 : 0.28, 24, 1, true), m);
      fall.position.y = veil ? -0.27 : -0.16;
      this.head.add(fall);
      if (veil) {
        const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.01, 6, 32), std(0xffd27a, { metalness: 1, roughness: 0.25, emissive: 0x553300 }));
        circlet.rotation.x = Math.PI / 2 - 0.25;
        circlet.position.y = 0.07;
        this.head.add(circlet);
      }
    }

    this.root.scale.setScalar(s);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.pose({});
  }

  place(x: number, z: number, faceY: number, y = 0): this {
    this.root.position.set(x, y, z);
    this.root.rotation.y = faceY;
    return this;
  }

  /** Turn to face a point on the ground. */
  face(x: number, z: number): this {
    this.root.rotation.y = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    return this;
  }

  /** World position of the right hand, for props held in it. */
  handWorld(side: "L" | "R", target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return (side === "L" ? this.armL : this.armR).hand.getWorldPosition(target);
  }

  pose(p: Pose): void {
    const walkAmt = p.walkAmt ?? 0;
    const ph = p.walk ?? 0;
    const kneel = p.kneel ?? 0;
    const sit = p.sit ?? 0;
    const low = Math.max(kneel, sit);
    const hipY = lerp(this.hipHeight, kneel > sit ? 0.5 : 0.34, low) + Math.abs(Math.sin(ph)) * 0.03 * walkAmt;
    this.hips.position.y = hipY;
    const squash = hipY / this.hipHeight;
    this.skirt.scale.set(1 + sit * 0.45 + kneel * 0.15, squash, 1 + sit * 0.35 + kneel * 0.35);
    this.skirt.position.z = kneel * 0.06;
    this.feet.forEach((f, i) => {
      const side = i === 0 ? 1 : -1;
      const stride = Math.sin(ph) * side * 0.2 * walkAmt;
      f.visible = low < 0.6;
      f.position.set(side * 0.09, -0.92 * squash + Math.max(0, Math.cos(ph) * side) * 0.05 * walkAmt, stride);
    });
    this.torso.rotation.x = (p.lean ?? 0) + kneel * 0.08;
    this.torso.position.y = 0;
    this.head.rotation.set(p.headPitch ?? 0, p.headYaw ?? 0, 0);

    const swing = Math.sin(ph) * 0.38 * walkAmt;
    const arm = (rig: ArmRig, a: Arm | undefined, side: number, sw: number) => {
      const [fwd, out, bend] = a ?? [0, 0, 0];
      rig.shoulder.rotation.set(-(fwd + sw), 0, side * (0.08 + out));
      rig.elbow.rotation.set(-(bend + Math.abs(sw) * 0.4), 0, 0);
    };
    arm(this.armL, p.armL, 1, -swing);
    arm(this.armR, p.armR, -1, swing);
  }
}

export const SKIN = { warm: 0xc08a62, deep: 0x9a6a46, light: 0xd8a882, olive: 0xb07e58 };

export const CAST = {
  buyer: (): Figure => new Figure({ robe: 0xece2cc, sash: 0x2e5d8a, skin: SKIN.warm, head: "keffiyeh", headColor: 0xffffff, beard: 0x2b1c12 }),
  seller: (): Figure => new Figure({ robe: 0x7a4a2c, sash: 0xc9a23a, skin: SKIN.olive, head: "turban", headColor: 0xe9dfca, beard: 0x8d877e, height: 1.72 }),
  elder: (): Figure => new Figure({ robe: 0xf6f1e6, sash: 0xd9c9a2, skin: SKIN.light, head: "turban", headColor: 0xffffff, beard: 0xf2f0ea, cloak: 0x3b2716, trim: 0xd6a84a, height: 1.7 }),
  son: (): Figure => new Figure({ robe: 0xd9c8a6, sash: 0x8a3b2a, skin: SKIN.warm, head: "cap", headColor: 0xf4efe2, height: 1.78 }),
  daughter: (): Figure => new Figure({ robe: 0x5a2a4a, sash: 0xd6a84a, skin: SKIN.light, head: "hijab", headColor: 0x9a3550, height: 1.62 }),
  groom: (): Figure => new Figure({ robe: 0xfbf7ee, sash: 0xd6a84a, skin: SKIN.warm, head: "cap", headColor: 0xf4efe2, cloak: 0x2a1c10, trim: 0xe0b450, height: 1.78 }),
  bride: (): Figure => new Figure({ robe: 0xf7f1ea, sash: 0xd6a84a, skin: SKIN.light, head: "veil", headColor: 0xfffaf2, height: 1.62 }),
  extra: (i: number): Figure => {
    const robes = [0x5b6e4a, 0x8a5a3a, 0x3f5370, 0xb08c5a, 0x6a3a3a, 0xa8a090, 0x4a4a5a, 0x9a6a2a];
    const heads: FigureStyle["head"][] = ["turban", "cap", "hijab", "keffiyeh", "turban", "hijab", "cap", "hijab"];
    const hc = [0xe9dfca, 0xffffff, 0x3a5a6a, 0xffffff, 0x8a2a2a, 0x2a4a3a, 0xd0c0a0, 0x6a3a5a];
    const skins = [SKIN.warm, SKIN.deep, SKIN.olive, SKIN.light];
    const head = heads[i % heads.length];
    return new Figure({
      robe: robes[i % robes.length],
      sash: 0x2a2018,
      skin: skins[i % skins.length],
      head,
      headColor: hc[i % hc.length],
      beard: head === "hijab" || i % 3 === 2 ? undefined : [0x2b1c12, 0x5a4a3a, 0x9a948a][i % 3],
      height: 1.6 + (i % 4) * 0.06,
    });
  },
};
