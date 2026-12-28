import * as THREE from "three";
import { type Mood, ARMS, type Stage, V, clamp01, faceTo, hash, lerp, smooth, talk } from "./stage";

const PI = Math.PI;
const L90 = -PI / 2;
const R90 = PI / 2;

export interface Shot {
  at: number;
  run: (g: Stage, t: number, s: number) => void;
}

/** The couple back to back on the red rug with the goat between them. */
function backToBack(g: Stage, t: number) {
  g.goat.at(0.02, 0.95, 0, t);
}

/** He stands on the tree ring, she on her stack of cushions. */
const RING = { x: -0.5, z: -2.88, y: 0.42 };
const PILE = { x: 1.15, z: -0.6, y: 0.5 };
/** She plays to the lens a little: three-quarter in close shots, profile in wide ones. */
const HER_CLOSE = -1.2;
const HER_WIDE = -1.62;
const herVow = (t: number, up = false) => ({ R: (up ? [-0.3, 0.72, 0.2] : [-0.16, 0.42, 0.46]) as [number, number, number], L: [0.24, 0.1, 0.18] as [number, number, number], point: true, curl: 0.9, mouth: talk(t), brow: -0.8 });

function daily(g: Stage, front = true) {
  g.show(g.court.group);
  g.court.frontWall.visible = front;
}

/** Hanifa's hall with doors swung in by `open` (0 shut .. 1 wide). */
function hall(g: Stage, open = 1, x = 0, z = 0, half = 6, mood: Mood = "hall") {
  g.show(g.hall.group);
  g.hall.outside.visible = true;
  g.hall.doors.forEach((d, i) => (d.rotation.y = (i ? 1 : -1) * -1 * open * 1.45));
  g.mood(mood, x, z, half);
}

function study(g: Stage) {
  g.show(g.study.group);
  g.mood("study", 0, -0.5, 5);
  g.show(g.study.gobo);
  g.study.gobo.position.set(-1.7, 4.6, 4.2);
  g.study.gobo.lookAt(0.2, 0, -0.4);
}

const seatedS = { sit: 1, ...ARMS.lap };

export const SHOTS: Shot[] = [
  {
    // One long move: back to back, round to his face, round to hers, then "how does this ever end?"
    at: 0,
    run(g, t) {
      const dusk = smooth(9.2, 10.3, t);
      daily(g, false);
      g.mood("day", 0, 0.5, 8, "dusk", dusk);
      const aged = smooth(9.75, 10.25, t);
      g.aged(aged);
      const front = smooth(9.5, 10.2, t);
      const hf = lerp(L90, -0.15, front);
      const wf = lerp(R90, 0.12, front);
      g.H.at(-0.68, 1.1, hf);
      const shift = t > 6.2 && t < 7.9 ? Math.sin((t - 6.2) * 3.6) : 0;
      const huff = Math.sin(clamp01((t - 5.0) / 0.9) * PI);
      g.act(g.H, { sit: 1, ...ARMS.cross, brow: lerp(-0.75, 0.35, front), lids: t > 6 && t < 8 ? 0.2 : lerp(0.24, 0.1, front), gaze: [shift * 0.42, 0], smile: lerp(-0.7, -0.2, front), pitch: -0.05 - huff * 0.1, yaw: Math.sin(t * 0.8) * 0.05 + (t > 3.4 && t < 4.6 ? 0.25 : 0) * Math.sin(((t - 3.4) / 1.2) * PI) }, 1);
      g.W.at(0.68, 1.1, wf);
      const side = smooth(8.55, 8.85, t) * (1 - smooth(9.3, 9.6, t));
      g.act(g.W, { sit: 1, ...ARMS.fold, brow: lerp(-0.55, 0.3, front), lids: 0.18, gaze: [side * 0.55, 0], smile: -0.6, pitch: -0.04, yaw: side * 0.28 - (t > 1.4 && t < 2.6 ? 0.2 * Math.sin(((t - 1.4) / 1.2) * PI) : 0) }, 0.4);
      backToBack(g, t);
      if (t > 10.2) g.flock(-2, 7.5, -16, t - 10);
      g.shoot(
        [0, 0.5, 1.5, 7.7, 0.05, 1.18, 0.6, 38],
        [3.6, 0.1, 1.42, 7.0, 0, 1.12, 0.7, 38],
        [5.5, -1.7, 1.3, 5.2, -0.25, 0.95, 0.9, 37],
        [6.5, -3.0, 1.0, 1.5, -0.62, 0.86, 1.08, 36],
        [7.75, -2.62, 0.96, 1.3, -0.62, 0.86, 1.1, 34],
        [8.15, -0.6, 1.15, 4.1, 0.35, 0.88, 1.1, 36],
        [8.55, 2.3, 1.0, 2.5, 0.72, 0.84, 1.08, 34],
        [9.35, 2.2, 1.0, 2.75, 0.66, 0.84, 1.05, 34],
        [10.05, 0.15, 1.35, 6.6, 0, 1.2, 0.6, 38],
        [10.8, 0, 1.4, 7.1, 0, 1.28, 0.6, 38],
      );
    },
  },
  {
    // Over the market street
    at: 10.8,
    run(g, t, s) {
      g.show(g.street.group);
      g.mood("day", 0.3, 0, 15);
      g.folk.forEach((f, i) => {
        const dir = i % 2 ? 1 : -1;
        const z = 8 - i * 1.85 + dir * s * 0.75;
        f.at(-0.75 + (i % 3) * 0.95 + (i % 2) * 0.25, z, dir > 0 ? 0 : PI);
        g.act(f, { walk: t * 7 + i, walkAmt: 0.65 }, i);
      });
      g.shoot([10.8, 0.9, 6.6, 15.5, 0.3, 1.0, -3, 44], [13.7, 0.55, 4.2, 5.6, 0.2, 1.4, -13, 44]);
    },
  },
  {
    // Through the gate: a happy couple
    at: 13.7,
    run(g, t) {
      daily(g, false);
      g.show(g.court.gate);
      g.mood("day", 0, 1, 9);
      g.H.at(-0.72, 1.0, R90 - 0.35);
      g.act(g.H, { sit: 1, R: [-0.12, 0.2 + 0.12 * Math.sin(t * 3), 0.4], L: [0.18, 0.05, 0.3], smile: 0.9, brow: 0.4, mouth: t < 15 ? talk(t) * 0.5 : 0, yaw: -0.1 }, 1);
      g.W.at(0.72, 1.0, L90 + 0.35);
      g.act(g.W, { sit: 1, ...ARMS.lap, smile: 1, brow: 0.4, mouth: t > 15 ? talk(t) * 0.45 : 0, tilt: 0.06 }, 2);
      g.hens[0].at(0.05, 0.55, 0.6, t);
      g.goat.at(-2.7, 0.6, 1.2, t, false);
      g.put(g.table, [0, -0.12, 1.15], 0, 0, 0, 0.62);
      g.shoot([13.7, -1.5, 1.45, 9.6, -0.9, 1.35, 2, 42], [14.7, -1.15, 1.4, 6.5, -0.2, 1.1, 0.5, 40], [16.4, -0.45, 1.3, 5.6, 0.0, 0.98, 0.5, 40]);
    },
  },
  {
    // He carries the bread in
    at: 16.333,
    run(g, t) {
      daily(g);
      g.mood("day", 0.5, 0, 7);
      const u = smooth(16.2, 18.5, t);
      const hx = lerp(-0.2, 0.02, u);
      const hz = lerp(-2.0, -0.3, u);
      const face = faceTo(hx, hz, 0.75, 0.95);
      const walk = 1 - smooth(18.1, 18.5, t);
      g.H.at(hx, hz, face);
      g.act(g.H, { walk: t * 8.5, walkAmt: walk * 0.8, L: [0.13, 0.3, 0.4], R: [-0.13, 0.3, 0.4], curl: 0.1, smile: 1, brow: 0.5, mouth: talk(t) * 0.6, pitch: 0.05 }, 1);
      const l = g.hand(g.H, "L");
      const r = g.hand(g.H, "R");
      g.put(g.bread, l.add(r).multiplyScalar(0.5).add(V(Math.sin(face) * 0.09, 0.03, Math.cos(face) * 0.09)), 0, face, 0, 0.85);
      g.W.at(0.75, 0.95, faceTo(0.75, 0.95, hx, hz) + 0.15);
      g.act(g.W, { sit: 1, L: [0.06, 0.22, 0.27], R: [-0.06, 0.22, 0.27], smile: 1, mouth: t > 18.3 ? 0.55 + 0.3 * Math.sin(t * 16) : talk(t + 3) * 0.5, brow: 0.4, pitch: -0.12 }, 2);
      g.hens[0].at(2.6, -0.4, -2.2, t);
      g.hens[1].at(2.2, -1.0, -0.8, t);
      g.shoot([16.333, -2.75, 1.55, 4.2, 0.95, 1.2, -0.6, 46], [19.2, -2.45, 1.45, 3.9, 0.85, 1.12, -0.55, 44]);
    },
  },
  {
    // The loaf, then her face
    at: 19.133,
    run(g, t) {
      daily(g);
      g.mood("day", 0.3, 0, 5);
      g.H.at(-0.42, -0.3, faceTo(-0.42, -0.3, 0.7, 0.85));
      g.act(g.H, { sit: 1, lean: 0.12, L: [0.02, 0.18, 0.44], R: [-0.16, 0.18, 0.42], curl: 0.1, smile: 0.5, pitch: 0.25, brow: 0.4 }, 1);
      const p = g.hand(g.H, "L").add(g.hand(g.H, "R")).multiplyScalar(0.5);
      g.put(g.bread, p.add(V(0.16, 0.02, 0.1)), 0, 0.8 + t * 0.05, 0, 1.05);
      const turn = smooth(19.5, 20.1, t);
      g.W.at(0.66, 0.72, lerp(faceTo(0.66, 0.72, -0.42, -0.3), faceTo(0.66, 0.72, -1.2, 2.3), turn));
      g.act(g.W, { sit: 1, R: [lerp(-0.14, -0.09, turn), lerp(0.1, 0.5, smooth(20.4, 20.9, t)), 0.31], L: [0.14, 0.05, 0.3], lids: 0, brow: lerp(0.1, 0.95, turn), mouth: t < 21 ? talk(t) * 0.7 : 0.35, smile: -0.4, gaze: [0, lerp(-0.25, 0, turn)], pitch: lerp(0.18, 0, turn) }, 2);
      g.hens[1].at(2.3, -0.9, -0.8, t);
      g.hens[2].at(2.8, -0.2, -1.8, t);
      g.shoot([19.133, -0.85, 1.42, 1.75, 0.12, 0.55, 0.15, 47], [19.62, -0.88, 1.36, 1.8, 0.2, 0.58, 0.2, 46], [20.25, -0.95, 1.0, 2.05, 0.6, 0.82, 0.72, 38], [21.75, -0.72, 0.96, 1.88, 0.62, 0.84, 0.72, 36]);
    },
  },
  {
    at: 21.7,
    run(g, t) {
      daily(g);
      g.mood("day", 0, 1, 5);
      const o = smooth(22.0, 22.5, t);
      g.H.at(0, 1.15, 0.35);
      g.act(g.H, { sit: 1, ...ARMS.lap, lids: lerp(0.02, 0.4, o), brow: lerp(0.9, -0.55, o), smile: lerp(0, -1, o), mouth: lerp(0.15, 0, o), pitch: lerp(-0.04, 0.05, o) }, 1.3);
      g.goat.at(-0.95, 0.2, 0.5, t, false);
      g.put(g.bread, [0.45, 0.02, 2.0], 0, 0, 0, 1);
      g.shoot([21.7, 0.95, 1.05, 3.55, -0.08, 0.86, 0.8, 36], [22.9, 0.68, 1.0, 2.62, 0.0, 0.92, 1.1, 34]);
    },
  },
  {
    // One word becomes ten; ten become a fight
    at: 22.9,
    run(g, t) {
      daily(g);
      g.mood("day", 0, -0.5, 10);
      const a = { x: -1.45, z: -0.7 };
      const b = { x: 1.45, z: 0.2 };
      const k = smooth(23.3, 23.8, t);
      const throwing = (ph: number): [number, number, number] => [0, lerp(0.1, 0.35 + 0.35 * Math.sin(t * 13 + ph), k), 0.3 + 0.18 * Math.cos(t * 13 + ph) * k];
      for (const [who, p, q, ph] of [[g.H, a, b, 0], [g.W, b, a, 1.6]] as const) {
        who.at(p.x, p.z, faceTo(p.x, p.z, q.x, q.z));
        const u = throwing(ph);
        const v = throwing(ph + PI);
        g.act(who, { L: [0.2, u[1], u[2]], R: [-0.2, v[1], v[2]], mouth: talk(t + ph) * 1.1, brow: -1, lean: 0.12 * Math.sin(t * 13 + ph) * k, curl: 0.4 }, ph);
      }
      g.storm(a.x, a.z, b.x, b.z, 23.25);
      g.show(g.feathers.mesh);
      g.fluff(t, smooth(23.8, 25.2, t) * 0.8, V(0, 0, -0.6), 0);
      g.imp.place(lerp(-1.9, -1.75, smooth(22.9, 25, t)), 0.35, -5.92, 0, lerp(1.35, 2.0, smooth(24.4, 25.3, t)), t);
      g.goat.at(-3.2, 2.2, 1.9, t);
      g.hens[0].at(0.55, 6.4, -0.4, t, 1.04);
      g.court.lookout.visible = t > 24.3 && t < 25.0;
      g.folk[0].at(-0.45, 10.1, PI, 2.27);
      g.folk[0].root.visible = g.court.lookout.visible;
      g.act(g.folk[0], { sit: 1, ...ARMS.rest, yaw: 0.2 * Math.sin(t) }, 1);
      g.shoot([22.9, 0.1, 3.7, 7.0, 0, 0.75, -1.2, 42], [24.3, 0.1, 3.8, 7.2, 0, 0.75, -1.2, 42], [24.7, 0.2, 5.4, 15.2, 0, 1.2, -3.0, 44], [25.05, 0.15, 3.7, 9.2, 0, 1.0, -1.8, 42], [25.45, 0.1, 3.4, 8.5, 0, 1.05, -1.8, 41]);
    },
  },
  {
    // His vow
    at: 25.433,
    run(g, t) {
      daily(g);
      g.mood("day", -0.3, -1.5, 6);
      const hop = clamp01((t - 25.45) / 0.45);
      const y = lerp(0, RING.y, smooth(0, 0.7, hop)) + Math.sin(hop * PI) * 0.35;
      const turn = smooth(26.55, 27.0, t);
      const face = lerp(PI + 0.35, 0.35, turn);
      g.H.at(lerp(-0.6, RING.x, hop), lerp(-1.7, RING.z, hop), face, y);
      const vow = smooth(26.9, 27.2, t);
      const cross = smooth(29.2, 29.7, t);
      const wave = 0.5 + 0.5 * Math.sin(t * 3.4);
      g.act(g.H, {
        L: [lerp(0.26, -0.15, cross), lerp(lerp(-0.1, 0.24 + 0.1 * wave, vow), 0.17, cross), lerp(0.2, 0.17, cross) + 0.12 * Math.sin(cross * PI)],
        R: [lerp(-0.3, 0.13, cross), lerp(lerp(-0.1, 0.52 + 0.22 * wave, vow), 0.13, cross), lerp(0.24, 0.235, cross) + 0.12 * Math.sin(cross * PI)],
        point: vow > 0.5 && cross < 0.5,
        curl: 0.7,
        mouth: t > 27 && t < 30.6 ? talk(t) * 1.05 : 0,
        brow: -0.95,
        lids: 0.12,
        yaw: 0.35 * Math.sin(t * 1.6) * vow * (1 - cross) + cross * 0.35,
        pitch: -0.08,
      }, 1);
      g.imp.place(-2.05, 0.35, -5.92, 0, 1.75, t * lerp(1, 1.3, vow));
      g.show(g.feathers.mesh);
      g.fluff(t, 0.8, V(0, 0, -1.2), 0.15);
      g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, 0.28);
      g.shoot([25.433, 0.65, 0.8, 1.35, -0.45, 1.5, -3.2, 40], [30.8, 0.35, 0.85, 0.85, -0.42, 1.5, -3.2, 38]);
    },
  },
  {
    // She looks him straight in the eye
    at: 30.733,
    run(g, t) {
      daily(g);
      g.mood("day", 0, -1, 7);
      g.H.at(RING.x, RING.z, faceTo(RING.x, RING.z, 1.3, 1.5) - 0.1, RING.y);
      g.act(g.H, { ...ARMS.cross, brow: -0.6, lids: 0.3, smile: -0.8, gaze: [0.15 * Math.sin(t * 5), -0.1], pitch: 0.02 }, 1.8);
      g.W.at(0.72, 0.9, faceTo(0.72, 0.9, RING.x, RING.z));
      g.act(g.W, { ...ARMS.rest, brow: -0.9 }, 1);
      g.imp.place(lerp(0.9, 1.0, 0.5), 0.35, -5.92, 0, 1.6, t);
      g.show(g.feathers.mesh);
      g.fluff(t, 0.75, V(0, 0, -0.6), 0.25);
      g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, 0.4);
      g.shoot([30.733, 0.55, 2.3, 5.0, 0.05, 1.3, -2.5, 42], [31.15, 0.4, 2.15, 4.0, -0.05, 1.45, -2.7, 42], [31.62, -1.05, 1.75, -0.75, -0.4, 1.6, -2.95, 40], [32.3, -1.02, 1.76, -0.85, -0.38, 1.6, -2.95, 40]);
    },
  },
  {
    // Her vow, and then silence
    at: 32.267,
    run(g, t) {
      daily(g);
      g.mood("day", 0.8, -1, 7);
      g.put(g.stack, [PILE.x, 0, PILE.z], 0, 0.3);
      g.W.at(PILE.x, PILE.z, lerp(HER_CLOSE, HER_WIDE, smooth(33.6, 34.3, t)), PILE.y);
      const cross = smooth(35.9, 36.4, t);
      const up = 1 - smooth(33.5, 33.9, t);
      const v = herVow(t);
      g.act(g.W, {
        R: [lerp(lerp(v.R[0], -0.3, up), 0.11, cross), lerp(lerp(v.R[1], 0.66 + 0.06 * Math.sin(t * 9), up), 0.2, cross), lerp(lerp(v.R[2], 0.24, up), 0.27, cross)],
        L: [lerp(v.L[0], -0.1, cross), lerp(v.L[1], 0.13, cross), lerp(v.L[2], 0.29, cross)],
        point: cross < 0.5,
        curl: 0.8,
        mouth: t < 36 ? talk(t) * 1.1 : 0,
        brow: -0.95,
        smile: cross ? -0.8 : 0,
        lids: 0.1 + cross * 0.12,
        pitch: -0.06 - cross * 0.06,
        yaw: cross * 0.35,
      }, 1);
      g.H.at(RING.x + 0.15, RING.z + 0.12, faceTo(RING.x, RING.z, PILE.x, PILE.z), RING.y);
      g.act(g.H, { ...ARMS.cross, brow: -0.7, lids: 0.22, smile: -0.8, yaw: -cross * 0.45 + 0.03 * Math.sin(t * 2), pitch: -cross * 0.08 }, 2);
      g.imp.place(0.75, 0.35, -5.92, 0, 1.55, t * lerp(1, 0.4, cross), 1 - cross * 0.7);
      g.show(g.feathers.mesh);
      const set = smooth(35.5, 38, t);
      g.fluff(t, 0.8, V(0.4, 0, -0.3), 0.3 + 0.62 * set);
      g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, 0.12);
      g.shoot([32.267, -0.35, 0.72, 2.7, 1.1, 1.42, -1.0, 40], [33.6, -0.4, 0.75, 2.8, 1.05, 1.4, -1.0, 40], [34.5, 0.15, 0.7, 5.3, 0.48, 1.45, -2, 41], [38.3, 0.15, 0.72, 4.95, 0.49, 1.42, -2, 41]);
    },
  },
  {
    // Building the wall
    at: 38.267,
    run(g, t) {
      daily(g);
      g.mood("day", 0, 0.8, 9);
      const b = smooth(38.3, 40.5, t);
      const run = (t - 38.27) * 7;
      const down = smooth(40.35, 40.7, t);
      const hz = lerp(1.0 + 2.7 * Math.cos(run * 0.62), 1.0, down);
      const wz = lerp(1.0 - 2.7 * Math.cos(run * 0.62), 1.0, down);
      const hx = lerp(-0.95 - 0.25 * Math.sin(run), -0.95, down);
      const wx = lerp(0.95 + 0.25 * Math.sin(run), 0.95, down);
      g.H.at(hx, hz, down > 0.5 ? L90 : R90);
      g.W.at(wx, wz, down > 0.5 ? R90 : L90);
      const carry = { L: [0.2, 0.35, 0.36], R: [-0.2, 0.35, 0.36], walk: t * 14, walkAmt: 0.8, brow: -0.8 } as const;
      g.act(g.H, down > 0.5 ? { sit: 1, ...ARMS.cross, brow: -0.6 } : { ...carry, L: [0.2, 0.35, 0.36], R: [-0.2, 0.35, 0.36] }, 1);
      g.act(g.W, down > 0.5 ? { sit: 1, ...ARMS.fold, brow: -0.6 } : { ...carry, L: [0.2, 0.35, 0.36], R: [-0.2, 0.35, 0.36] }, 2);
      g.show(g.wall.group);
      g.stackWall([b, b]);
      g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, 0.45 * (1 - b));
      if (down < 0.5) {
        g.put(g.flyer, g.hand(g.W, "L").add(g.hand(g.W, "R")).multiplyScalar(0.5), 0, 0.4, 0, 0.7);
      }
      g.goat.at(0, 5.75, 0.1, t);
      g.hens[0].at(-2.9, 3.0, 1 + t * 0.4, t);
      g.hens[1].at(3.4, 2.6, -1, t);
      g.show(g.feathers.mesh);
      g.fluff(t, 0.35, V(0, 0, 0.5), 1);
      g.shoot([38.267, 0.15, 11.6, 4.4, 0.05, 0, 0.85, 48], [41.1, 0, 12.4, 4.6, 0, 0, 0.95, 48]);
    },
  },
  {
    // Days pass; the neighbours pull up chairs
    at: 41.067,
    run(g, t, s) {
      daily(g);
      const a = lerp(-0.25, 1.15, s / 1.3);
      g.mood("day", -1, 0, 12, undefined, 0, [Math.cos(a) * 0.95, 0.85 - 0.25 * Math.abs(a - 0.4), 0.75 - s * 0.55]);
      sitApart(g, t);
      for (let i = 0; i < 4; i++) {
        if (t < 41.45 + i * 0.1) continue;
        g.folk[i].at(-6.62, -0.2 + i * 1.05, R90, 2.88);
        g.act(g.folk[i], { sit: 1, ...ARMS.lap, smile: 0.7, yaw: 0.3 * Math.sin(t * 3 + i), mouth: talk(t + i) * 0.4 }, i);
      }
      g.imp.place(-0.2, 0.2, 0, R90, 1.5, t);
      g.imp.mesh.position.set(-5.44, 1.05, 1.75);
      g.shoot([41.067, 6.6, 8.8, 11.8, -3.1, 0.9, -0.3, 47], [42.4, 5.9, 8.3, 11.4, -3.2, 1.0, -0.2, 46]);
    },
  },
  {
    // No taste in the food
    at: 42.333,
    run(g, t) {
      daily(g);
      const close = t > 43.36;
      g.mood("late", -1, 1, 6);
      g.show(g.wall.group);
      g.stackWall([1, 1]);
      g.H.at(-1.65, 2.0, 0.1);
      g.act(g.H, { sit: 1, lean: 0.14, L: [0.2, 0.0, 0.3], R: [-0.1, 0.2, 0.42], curl: 0.75, lids: 0.45, brow: 0.6, smile: -0.9, pitch: 0.28, gaze: [0, -0.3], tilt: 0.1 }, 2);
      g.put(g.table, [-1.6, 0, 2.86]);
      const from = g.hand(g.H, "R");
      g.put(g.saltPot, from.clone(), 0.3, 0, -1.9, close ? 1.2 : 0.85);
      const mouth = from.clone().add(V(0.22, 0.04, 0.03));
      const grow = smooth(42.5, 43.9, t);
      g.put(g.mountain, [-1.6, 0.41, 2.86], 0, 0, 0, 0.3 + grow * 0.5);
      mouth.set(-1.6, close ? 0.86 : 0.74, 2.86);
      g.saltPot.position.set(-1.84, close ? 0.9 : 0.78, 2.84);
      g.pour(mouth, 0.41 + 0.2 * grow, t);
      if (close) g.shoot([43.36, -1.35, 1.12, 4.1, -1.6, 0.58, 2.86, 34], [43.8, -1.38, 1.05, 3.95, -1.6, 0.6, 2.86, 34]);
      else g.shoot([42.333, -1.3, 1.6, 6.0, -1.42, 0.98, 1.6, 39], [43.4, -1.35, 1.5, 5.4, -1.46, 0.9, 1.8, 38]);
    },
  },
  {
    // An empty house with two people in it
    at: 43.8,
    run(g, t) {
      daily(g);
      g.mood("late", -0.5, 0.5, 11);
      g.show(g.wall.group);
      g.stackWall([1, 1]);
      g.H.at(-1.75, 3.2, -0.5);
      g.act(g.H, { sit: 1, L: [0.16, 0.42, 0.24], R: [-0.08, 0.02, 0.28], lids: 0.5, brow: 0.7, smile: -1, pitch: 0.2, tilt: -0.18 }, 2);
      g.W.at(1.85, 1.0, 0.7);
      g.act(g.W, { sit: 1, ...ARMS.lap, pitch: 0.3, lids: 0.5, brow: 0.7 }, 1);
      g.goat.at(0, 5.75, 0.1, t);
      g.hens[0].at(-3.6, 0.4 + (t - 43.8) * 0.15, 1.8, t);
      g.shoot([43.8, -1.35, 3.0, 7.6, -1.35, 0.55, 2.0, 40], [44.5, -1.3, 3.4, 8.2, -1.3, 0.5, 1.9, 40], [45.9, 2.9, 12.6, 14.2, -1.0, 0.2, 0.6, 42], [46.2, 3.0, 13.0, 14.4, -1.0, 0.2, 0.6, 42]);
    },
  },
  {
    // Listening at the wall
    at: 46.2,
    run(g, t) {
      daily(g);
      g.mood("night", 0, 0.8, 7);
      g.show(g.wall.group);
      g.stackWall([1, 1]);
      const lean = smooth(48.3, 48.9, t);
      g.H.at(lerp(-0.72, -0.78, lean), 1.2, lerp(0.75, R90, lean));
      g.act(g.H, { roll: lerp(-0.2, 0, lean), lean: lean * 0.1, L: [lerp(0.27, 0.16, lean), lerp(0.6, 0.62, lean), lerp(0.04, 0.4, lean)], R: [-0.2, lerp(0.05, 0.6, lean), lerp(0.24, 0.4, lean)], curl: 0.5, lids: lerp(0.1, 0.35, lean), brow: 0.8, smile: -0.5, gaze: [lerp(-0.5 + 0.7 * Math.sin(t * 2.4), 0, lean), 0], tilt: lerp(-0.22, 0.05, lean) }, 2);
      if (t < 47.55) g.put(g.cup, g.hand(g.H, "L", 0.03, -0.02, 0), 0, 0, -1.4, 1.2);
      g.W.at(lerp(0.74, 0.8, lean), 1.2, lerp(-0.75, L90, lean));
      g.act(g.W, { roll: lerp(0.18, 0, lean), lean: lean * 0.1, R: [lerp(-0.27, -0.16, lean), lerp(0.58, 0.62, lean), lerp(0.05, 0.4, lean)], L: [0.2, lerp(0.05, 0.6, lean), lerp(0.24, 0.4, lean)], curl: 0.4, lids: lerp(0.12, 0.35, lean), brow: 0.8, smile: -0.4, gaze: [lerp(0.5 * Math.sin(t * 2.6), 0, lean), 0], tilt: lerp(0.2, -0.05, lean) }, 1);
      if (t < 47.45) g.shoot([46.2, -2.1, 1.3, 4.9, -0.5, 1.08, 0.5, 40], [47.45, -1.9, 1.25, 4.5, -0.48, 1.05, 0.5, 39]);
      else if (t < 48.35) g.shoot([47.45, 2.1, 1.28, 4.7, 0.5, 1.05, 0.5, 39], [48.35, 1.95, 1.25, 4.45, 0.48, 1.05, 0.5, 39]);
      else g.shoot([48.35, 0.05, 2.35, 5.6, 0, 1.25, 0.2, 40], [49.75, 0, 2.2, 5.1, 0, 1.28, 0.2, 40]);
    },
  },
  {
    at: 49.7,
    run(g, t) {
      daily(g);
      g.mood("night", 0, 0.8, 8);
      g.show(g.wall.group);
      g.stackWall([1, 1]);
      g.H.at(-1.05, 1.2, -0.6);
      g.act(g.H, { sit: 1, ...ARMS.lap, lids: 0.45 + 0.2 * smooth(51, 52, t), brow: 0.85, smile: -1, pitch: 0.18 + 0.05 * Math.sin(t), lean: 0.08 }, 2);
      g.W.at(1.05, 1.2, 0.6);
      g.act(g.W, { sit: 1, ...ARMS.lap, lids: 0.45, brow: 0.85, smile: -1, pitch: 0.2, lean: 0.08 }, 1);
      g.shoot([49.7, 0.02, 3.05, 8.3, 0.08, 1.4, -1, 42], [53.2, 0, 2.9, 7.7, 0.12, 1.5, -1, 42]);
    },
  },
  {
    // He cannot take it any more
    at: 53.133,
    run(g, t) {
      daily(g);
      g.mood("day", -0.5, 1.5, 8);
      g.show(g.wall.group, g.court.bigPots);
      g.stackWall([1, 1]);
      const top = t > 54.62;
      const run = smooth(53.75, 54.6, t);
      g.H.at(lerp(-2.5, -2.12, run), lerp(-0.9, 2.75, run), 0.05);
      if (!top) g.act(g.H, { walk: t * 13, walkAmt: run > 0.01 ? 1 : 0, L: [0.05, 0.47, 0.32], R: [-0.05, 0.49, 0.32], curl: 0.1, lids: 0, brow: 1, gaze: [Math.sin(t * 9) * 0.3 * (1 - run), 0], tilt: 0.06 * Math.sin(t * 16) }, 0);
      else g.act(g.H, { lean: 1.15, pitch: 0.5, L: [0.36, 0.3, 0.32], R: [-0.36, 0.3, 0.32], mouth: 1, roll: 0.04 * Math.sin(t * 30) }, 1);
      g.W.at(1.25, 2.35, 0.75);
      g.act(g.W, { sit: 1, ...ARMS.lap, pitch: top ? -0.75 : 0.1, brow: 1, lids: 0, yaw: -0.5 }, 1);
      g.goat.at(0, 5.75, 0.1, t);
      if (top) g.shoot([54.62, -0.2, 10.8, 5.6, -0.15, 0, 2.4, 42], [55.5, -0.2, 10.2, 5.4, -0.15, 0, 2.4, 42]);
      else g.shoot([53.133, -2.05, 1.95, 6.5, -2.2, 1.05, 0.8, 42], [53.7, -2.05, 2.0, 6.4, -2.2, 1.0, 0.9, 42], [54.62, -1.9, 3.3, 5.9, -2.05, 0.6, 1.8, 42]);
    },
  },
  {
    // Out of the gate and through the town
    at: 55.467,
    run(g, t) {
      if (t < 56.4) {
        daily(g, false);
        g.show(g.court.gate);
        g.mood("day", -1.4, 6, 8);
        const u = (t - 55.45) / 0.95;
        g.H.at(-1.4 + Math.sin(u * 5) * 0.06, lerp(4.2, 9.9, u), 0);
        g.act(g.H, { walk: t * 15, walkAmt: 1.25, lids: 0, brow: 0.9, mouth: 0.4, lean: 0.14, pitch: -0.1 }, 1);
        g.puffs(-1.4, lerp(4.2, 9.9, u) - 0.2, t, 0, -0.5, 0.8);
        g.put(g.shoe, [-1.05, 0.05, 9.4], 0, 0.8, 0.3);
        g.shoot([55.467, -1.35, 1.35, 16.0, -1.4, 1.6, 6, 38], [56.4, -1.3, 1.25, 15.6, -1.4, 1.5, 7, 38]);
      } else {
        g.show(g.street.group);
        g.street.stalls.visible = false;
        g.mood("day", -0.8, 0.5, 7);
        const u = (t - 56.4) / 1.07;
        const z = lerp(4.1, 0.1, u);
        g.H.at(-0.75, z, PI);
        g.act(g.H, { walk: t * 15, walkAmt: 1.3, lean: 0.2, L: [0.14, 0.25, 0.38], R: u > 0.55 ? [-0.34, 0.45, 0.25] : [-0.14, 0.25, 0.38], lids: 0, brow: 0.9, mouth: 0.6 }, 1);
        const p = g.hand(g.H, "L", 0, -0.18, -0.05);
        g.hens[1].at(p.x + 0.12, p.z, PI + 0.3 * Math.sin(t * 20), t * 4, p.y - 0.1);
        g.puffs(-0.75, z + 0.2, t, 0, 0.6, 1);
        const bump = (i: number, x: number, z0: number) => {
          const h = clamp01((z0 - z + 0.35) * 1.6);
          g.folk[i].at(x + Math.sin(h * PI) * -0.25, z0, faceTo(x, z0, -0.75, z) + h * 2.4);
          g.act(g.folk[i], { L: [0.33, 0.2 + 0.4 * Math.sin(h * PI), 0.1], R: [-0.33, 0.2 + 0.4 * Math.sin(h * PI), 0.1], roll: 0.22 * Math.sin(h * PI), brow: 0.9, mouth: 0.5 * Math.sin(h * PI), lids: 0 }, i);
        };
        bump(0, -1.35, 2.3);
        bump(4, -1.4, 0.35);
        g.folk[2].at(-1.5, -1.6, 0.6);
        g.act(g.folk[2], { brow: 0.8, mouth: 0.4 }, 2);
        g.hens[0].at(-0.5 + u * 0.6, 1.2 - u, 2.8, t * 2);
        const cz = lerp(z - 0.55, z - 0.2, u);
        g.shoot([56.4, 2.45, 1.15, cz + 0.35, -1.2, 1.2, cz, 50]);
      }
    },
  },
  {
    // Telling Sufyan everything
    at: 57.467,
    run(g, t) {
      study(g);
      g.study.front.visible = t < 59.05;
      if (g.study.front.visible) g.mood("study", 0, 2, 7);
      g.S.at(0.75, -1.35, -0.35, 0.05);
      g.act(g.S, { ...seatedS, tilt: 0.05 * Math.sin(t * 2) }, 1);
      g.put(g.desk, [0.45, 0.03, -0.62], 0, -0.35);
      g.H.at(-0.85, 0.35, faceTo(-0.85, 0.35, 0.75, -1.35));
      const w = Math.sin(t * 8);
      g.act(g.H, { sit: 1, L: [0.2, 0.5 + 0.08 * w, 0.36], R: [-0.16, 0.5 - 0.08 * w, 0.4], curl: 0.5, mouth: talk(t), brow: 0.8, lids: 0, lean: 0.06 * w }, 1);
      const f = faceTo(-0.85, 0.35, 0.75, -1.35);
      g.put(g.man, g.hand(g.H, "R", 0.05, -0.02, -0.03), 0, f + 1.1, 0.15 * w, 1.15);
      g.put(g.lady, g.hand(g.H, "L", 0.05, -0.02, -0.03), 0, f - 1.1, -0.15 * w, 1.15);
      if (g.study.front.visible) g.shoot([57.467, 0.0, 1.55, 9.4, 0, 1.45, 0, 38], [58.3, 0, 1.45, 7.0, -0.05, 1.3, -0.4, 38], [59.05, -0.05, 1.35, 4.6, -0.05, 1.12, -0.8, 40]);
      else g.shoot([59.05, -0.05, 1.38, 4.8, -0.2, 1.12, -0.9, 45], [59.47, -0.05, 1.36, 4.5, -0.2, 1.12, -0.9, 45]);
    },
  },
  {
    // "There is no easy way out"
    at: 59.467,
    run(g, t) {
      study(g);
      g.S.at(0.75, -1.35, -0.45, 0.05);
      const tap = t > 60.5 ? Math.max(0, Math.sin((t - 60.5) * 9)) : 0;
      g.act(g.S, { sit: 1, L: [0.16, 0.05, 0.3], R: [lerp(-0.1, -0.08, 1), lerp(0.04, 0.1 + tap * 0.1, smooth(60.1, 60.5, t)), lerp(0.3, 0.52, smooth(60.1, 60.5, t))], lean: 0.12 * smooth(60.1, 60.5, t), yaw: Math.sin(t * 2.4) * 0.12, pitch: 0.06 }, 1);
      g.put(g.desk, [0.43, 0.03, -0.72], 0, -0.45);
      g.shoot([59.467, -0.75, 1.35, 2.2, 0.62, 1.02, -1.5, 43], [61.8, -0.6, 1.3, 1.85, 0.64, 0.98, -1.5, 42]);
    },
  },
  {
    // The price of an oath
    at: 61.8,
    run(g, t) {
      study(g);
      g.study.gobo.visible = false;
      const close = t > 63.35;
      const f = 2.0;
      g.H.at(-0.75, 0.35, f);
      const lift = smooth(62.3, 62.9, t);
      g.act(g.H, { sit: 1, L: [0.09, lerp(0.02, 0.16, lift), 0.36], R: [-0.09, lerp(0.02, 0.16, lift), 0.36], curl: 0.45, lids: lerp(0.14, 0.32, lift), brow: 0.9, smile: -0.9, pitch: lerp(0, 0.34, lift), gaze: [0, -0.35 * lift], tilt: 0.06, lean: 0.05 }, 3);
      const c = g.hand(g.H, "L").add(g.hand(g.H, "R")).multiplyScalar(0.5);
      const p = lift < 0.05 ? V(-0.75 + Math.sin(f) * 0.62, 0.02, 0.35 + Math.cos(f) * 0.62) : c.add(V(Math.sin(f) * 0.06, -0.13, Math.cos(f) * 0.06));
      g.put(g.purse, p, 0, f + 0.5, 0, 1.1);
      if (lift > 0.05) g.put(g.gold, p.clone().add(V(0, lerp(0.16, 0.3, smooth(62.8, 63.3, t)), 0)), -0.25, f + 0.1 * Math.sin(t * 3), 0, 0.95);
      if (!close) g.shoot([61.8, 1.75, 1.3, -0.95, -0.72, 0.85, 0.4, 40], [63.35, 1.4, 1.2, -0.75, -0.72, 0.82, 0.4, 38]);
      else g.shoot([63.35, 0.55, 1.02, -0.35, -0.6, 0.74, 0.28, 38], [64.3, 0.48, 1.0, -0.3, -0.6, 0.74, 0.28, 37]);
    },
  },
  {
    // A heavy heart, one gold coin, one more door
    at: 64.267,
    run(g, t) {
      if (t < 65.55) {
        g.show(g.street.group);
        g.mood("day", 0, -2, 8);
        const z = lerp(-1.6, -3.0, (t - 64.267) / 1.3);
        g.H.at(0.05, z, PI);
        g.act(g.H, { walk: t * 6, walkAmt: 0.42, L: [0.25, -0.13, 0.1], R: [-0.25, -0.13, 0.1], pitch: 0.42, lean: 0.12 }, 1);
        ([[1, 1.2, -5.2, -0.8], [3, -0.95, -4.4, 0.9], [2, 0.85, -7.6, -0.2], [5, -0.8, -7.0, 0.5]] as const).forEach(([i, x, zz, f]) => {
          g.folk[i].at(x, zz, faceTo(x, zz, 0.05, z) * 0.7 + f * 0.3);
          g.act(g.folk[i], { ...ARMS.lap, brow: 0.7, smile: -0.3 }, i);
        });
        g.shoot([64.267, 0.25, 1.4, 2.0, 0.1, 1.45, -5, 40], [65.55, 0.2, 1.35, 1.0, 0.1, 1.4, -6, 40]);
        return;
      }
      if (t < 66.35) {
        // The coin escapes
        g.show(g.street.group);
        g.mood("day", 0, -8, 6);
        const u = (t - 65.55) / 0.8;
        const z = lerp(-6.2, -8.6, u);
        const drop = Math.max(0, 0.7 - u * 3.4);
        g.put(g.gold, [lerp(-0.1, 0.05, u), 0.13 + drop + 0.12 * Math.abs(Math.sin(u * 9)) * (1 - u), z], 0, R90 + 0.25, 0);
        g.gold.children[0].rotation.y = -z * 7;
        g.folk[1].at(-1.05, -8.9, 0.9);
        g.act(g.folk[1], { ...ARMS.rest, pitch: 0.25, brow: 0.8 }, 1);
        g.shoot([65.55, 0.12, 0.45, -3.9, 0, 0.75, -9.5, 42], [66.35, 0.15, 0.38, -6.2, 0.05, 0.62, -11, 42]);
        return;
      }
      const open = smooth(67.55, 68.1, t);
      const inside = t > 67.95;
      hall(g, open, 0, inside ? 0 : 5, inside ? 6 : 5, inside ? "hall" : "day");
      g.hall.facade.visible = !inside;
      if (!inside) {
        const u = clamp01((t - 66.35) / 0.68);
        const bounce = t > 67.03 ? Math.abs(Math.sin((t - 67.03) * 11)) * Math.exp(-(t - 67.03) * 5) * 0.12 : 0;
        g.put(g.gold, [lerp(0.3, -0.1, u), 0.19 + bounce, lerp(7.6, 5.42, u)], 0, R90 + 0.3 - smooth(67.03, 67.3, t) * 1.2, 0, 1.1);
        g.gold.children[0].rotation.y = u * 14;
      }
      g.A.at(0, -3.0, 0, 0.35);
      g.act(g.A, { ...seatedS, tilt: 0.04 * Math.sin(t * 1.8) }, 1);
      if (open > 0.15) {
        g.H.at(0.72, 0.0, faceTo(0.72, 0.0, 0, -3.0));
        const w = Math.sin(t * 8.5);
        g.act(g.H, { sit: t > 68.4 ? 1 : 0, L: [0.22, 0.5 + 0.12 * w, 0.32], R: [-0.24, 0.5 - 0.12 * w, 0.32], mouth: talk(t), roll: 0.08 * w, brow: 0.8 }, 1);
        g.put(g.lady, g.hand(g.H, "L", 0, -0.02, -0.03), 0, PI + 1.2, -0.2 * w, 1.2);
        g.put(g.man, g.hand(g.H, "R", 0, -0.02, -0.03), 0, PI - 1.2, 0.2 * w, 1.2);
        g.show(g.feathers.mesh);
        g.fluff(t, 0.22, V(1.6, 0, -0.6), 0);
      }
      if (inside) g.shoot([67.95, 0.05, 1.05, 5.4, 0.05, 1.45, -3, 42], [68.6, 0.0, 1.3, 4.0, 0.1, 1.3, -3, 42], [69.85, -0.1, 1.35, 3.6, 0.22, 1.22, -3, 43]);
      else g.shoot([66.35, 0.15, 0.42, 8.6, 0, 0.55, 5, 38], [67.55, 0.05, 0.42, 7.2, 0, 0.62, 5, 38], [67.95, 0.02, 0.62, 5.9, 0, 0.95, 0, 40]);
    },
  },
  {
    // "No oath is broken"
    at: 69.8,
    run(g, t) {
      hall(g, 1, 0.2, -1, 7);
      const near = t > 72.65;
      const hx = near ? 0.52 : 0.64;
      const hz = near ? -0.75 : -0.65;
      const ax = near ? -0.52 : -0.5;
      const az = near ? -0.95 : -1.55;
      const f = faceTo(hx, hz, ax, az);
      g.H.at(hx, hz, f - (near ? 0 : 0.15));
      const give = smooth(72.7, 73.05, t);
      const push = smooth(73.15, 73.55, t);
      g.act(g.H, { sit: 1, L: [0.1, 0.03, 0.28], R: near ? [-0.04, 0.12, lerp(0.35, 0.5, give) - push * 0.13] : [-0.1, 0.03, 0.28], curl: 0.15, lids: 0, brow: 0.8, mouth: t > 71.7 && t < 72.2 ? 0.4 : 0.12, yaw: 0.05 * Math.sin(t * 3), pitch: near ? 0.15 : 0 }, 2);
      const fa = faceTo(ax, az, hx, hz);
      g.A.at(ax, az, fa, near ? 0 : 0);
      g.act(g.A, { sit: 1, L: near ? [0.05, 0.16, lerp(0.3, 0.5, push)] : [0.14 + 0.05 * Math.sin(t * 4), 0.22 + 0.06 * Math.sin(t * 5), 0.34], R: [-0.1, 0.04, 0.3], curl: 0.1, pitch: 0.05 + 0.04 * Math.sin(t * 5), yaw: near ? 0 : -0.1 }, 1);
      if (near) g.put(g.gold, g.hand(g.H, "R", -0.05, 0.07, -0.03), 0.65, 0.2, 0, 0.9);
      else {
        g.put(g.deskOpen, [0.85, 0.35, -2.6], 0, 0.3);
        g.put(g.man, [1.42, 0.03, -0.35], 0, -2.2, 0, 1.1);
        g.put(g.lady, [1.5, 0.03, 0.25], 0, -2.4, 0, 1.1);
      }
      if (near) g.shoot([72.65, 0.05, 1.45, -2.95, 0.05, 0.55, -0.7, 38], [73.9, 0.0, 1.35, -2.6, 0, 0.55, -0.7, 37]);
      else g.shoot([69.8, 0.35, 1.8, -4.6, 0.02, 0.98, 0.8, 54], [72.65, 0.25, 1.7, -4.4, 0.02, 0.95, 0.6, 53]);
    },
  },
  {
    // He could not believe it
    at: 73.867,
    run(g, t) {
      hall(g, 1, 0, 0, 6);
      const joy = smooth(74.3, 74.9, t);
      g.H.at(0.25, 0.4, PI + 0.72);
      g.act(g.H, { sit: 1, ...ARMS.lap, lids: 0, brow: lerp(0.5, 1, joy), mouth: lerp(0.05, 0.95, joy), smile: lerp(-0.2, 1, joy), pitch: -0.08 * joy }, 2);
      g.shoot([73.867, 0.42, 1.0, -2.0, 0.2, 0.88, 0.6, 38], [75.07, 0.25, 0.98, -1.25, 0.24, 0.93, 0.5, 37]);
    },
  },
  {
    // Home
    at: 75.067,
    run(g, t) {
      if (t < 75.85) {
        g.show(g.street.group);
        g.mood("day", 0, 3, 7);
        const u = (t - 75.067) / 0.8;
        g.H.at(-0.1, lerp(5.4, 1.8, u), PI);
        g.act(g.H, { walk: t * 15, walkAmt: 1.35, lean: 0.16, L: [0.36, 0.55, 0.1], R: [-0.36, 0.55, 0.1] }, 1);
        g.puffs(-0.1, lerp(5.4, 1.8, u) + 0.2, t, 0, 0.6, 0.8);
        g.folk[1].at(0.95, 3.6, -0.5);
        g.act(g.folk[1], { ...ARMS.up, mouth: 0.8, smile: 1, brow: 0.9, lift: 0.08 * Math.abs(Math.sin(t * 11)) }, 1);
        g.folk[4].at(1.2, 1.6, -0.9);
        g.act(g.folk[4], { ...ARMS.up, mouth: 0.7, smile: 1 }, 1);
        g.shoot([75.067, 0.35, 1.3, 8.0, 0.1, 1.35, 1, 42], [75.85, 0.35, 1.3, 7.2, 0.1, 1.35, 0, 42]);
      } else {
        daily(g, false);
        g.show(g.court.gate);
        g.mood("day", -1.4, 6, 8);
        const u = (t - 75.85) / 0.55;
        g.H.at(-1.35, lerp(8.6, 4.0, u), PI);
        g.act(g.H, { walk: t * 15, walkAmt: 1.35, lean: 0.18 }, 1);
        g.puffs(-1.35, lerp(8.6, 4.0, u) + 0.2, t, 0, 0.6, 0.8);
        g.put(g.shoe, [-1.05, 0.05, 9.4], 0, 0.8, 0.3);
        g.shoot([75.85, -1.35, 1.35, 16.0, -1.4, 1.6, 6, 38], [76.4, -1.35, 1.25, 14.6, -1.4, 1.5, 5, 38]);
      }
    },
  },
  {
    // Through the wall
    at: 76.367,
    run(g, t) {
      daily(g, false);
      g.show(g.wall.group, g.feathers.mesh);
      const f = t - 76.45;
      g.stackWall([1, 1], f, V(-0.55, 0.55, 1.1), undefined, 1.1);
      g.goat.at(-2.2, -1.2, 1.2, t);
      if (t < 78.6) {
        g.wall.field.subject = V(lerp(-1.3, 0.55, smooth(76.2, 77.4, t)), 1.05, 1.1);
        g.mood("day", 0.2, 0.8, 6);
        const u = smooth(76.2, 77.4, t);
        g.H.at(lerp(-1.5, 0.55, u), 1.1, lerp(R90, 0.75, smooth(77.2, 77.9, t)));
        g.act(g.H, { walk: t * 12, walkAmt: 1 - smooth(76.9, 77.4, t), L: [0.4, 0.42 + 0.06 * Math.sin(t * 9), 0.24], R: [-0.4, 0.42 - 0.06 * Math.sin(t * 9), 0.24], curl: 0.1, mouth: 0.55 + talk(t) * 0.4, smile: 1, brow: 1, lids: 0, lift: 0.12 * Math.sin(clamp01((t - 76.4) / 0.6) * PI) }, 3);
        g.W.at(1.95, 0.4, -1.3);
        g.act(g.W, { L: [0.16, 0.48, 0.3], R: [-0.16, 0.48, 0.3], brow: 1, mouth: 0.6, lids: 0, smile: 0.8 }, 1);
        g.fluff(t, smooth(76.4, 76.9, t), V(0.3, 0, 0.8), 0.1);
        g.shoot([76.367, 2.6, 0.85, 4.9, 0.0, 1.1, 0.9, 44], [77.4, 2.2, 0.85, 4.6, 0.45, 1.05, 0.9, 42], [78.6, 1.5, 1.1, 4.9, 0.75, 1.05, 0.9, 40]);
      } else {
        g.mood("day", -1, 0, 12);
        g.show(g.court.doodle);
        g.court.chairs.visible = false;
        g.H.at(0.45, 1.1, 0.9);
        g.act(g.H, { ...ARMS.up, smile: 1, mouth: 0.7 }, 1);
        g.W.at(1.1, 1.5, -2.2);
        g.act(g.W, { ...ARMS.up, smile: 1, mouth: 0.7 }, 2);
        for (let i = 0; i < 9; i++) {
          g.folk[i].at(-6.6 - (i % 2) * 0.8, -2.4 + i * 0.62, R90 + (hash(i, 4) - 0.5) * 0.6, 2.8);
          g.act(g.folk[i], { ...ARMS.up, smile: 1, mouth: 0.8, lift: 0.14 * Math.abs(Math.sin(t * 9 + i)) }, i);
        }
        g.folk[10].at(7.4, 3.3, 2.2, 2.3);
        g.folk[10].root.visible = false;
        g.act(g.folk[10], { R: [-0.12, 0.3, 0.45], lean: 0.25 }, 3);
        g.imp.place(0, 0, 0, R90, 1.1, t);
        g.imp.mesh.position.set(-5.44, 0.75, 1.6);
        g.imp.mesh.scale.multiplyScalar(1 - smooth(78.7, 79.2, t) * 0.9);
        g.fluff(t, 0.5, V(0, 0, 0.8), 0.6);
        g.shoot([78.6, 5.4, 8.0, 11.4, -3.0, 0.9, 0.1, 47], [79.2, 5.2, 8.3, 11.4, -3.1, 0.9, 0.1, 47]);
      }
    },
  },
  {
    // Word reaches Sufyan
    at: 79.167,
    run(g, t) {
      study(g);
      const up = smooth(80.55, 80.95, t);
      g.S.at(0.75, -1.35, -0.2, 0.05);
      g.act(g.S, { sit: up > 0.35 ? 0 : 1, lift: up > 0.35 ? -0.3 * (1 - up) : up * 0.3, L: [0.16, 0.05, 0.3], R: [lerp(-0.1, -0.02, up), lerp(0.05, 0.36, up), 0.29], yaw: -0.25 * (1 - up), curl: 0.2 }, 1);
      g.put(g.desk, [1.6, 0.03, -0.95], 0, 0.2);
      g.folk[0].at(-0.7, -0.75, faceTo(-0.7, -0.75, 0.75, -1.35));
      const w = Math.sin(t * 9) * (1 - up);
      g.act(g.folk[0], { sit: 1, L: [0.2, 0.42 + 0.1 * w, 0.36], R: [-0.2, 0.42 - 0.1 * w, 0.36], mouth: up < 0.4 ? talk(t) : 0.5, brow: 0.8, lids: 0 }, 1);
      g.put(g.flyer, g.hand(g.folk[0], "L", 0.03, 0.05, 0), 1.1, 0.4, 0.2 * w, 0.32);
      g.put(g.stack.children[1], [0, 0, 0]);
      g.stack.children[1].position.set(0, 0.26, 0);
      g.shoot([79.167, 0.0, 1.38, 4.2, 0.2, 1.15, -1.4, 43], [81.3, 0.05, 1.32, 3.8, 0.22, 1.18, -1.4, 43]);
    },
  },
  {
    // Straight to Abu Hanifa
    at: 81.3,
    run(g, t) {
      g.show(g.street.group);
      g.mood("day", 0, 2, 9);
      const z = lerp(0.6, 3.0, (t - 81.3) / 1.6);
      g.S.at(0.05, z, 0);
      g.act(g.S, { walk: t * 9.5, walkAmt: 0.9, L: [0.25, 0.12 + 0.05 * Math.sin(t * 9), 0.2], R: [-0.25, 0.12 - 0.05 * Math.sin(t * 9), 0.2], lean: 0.1 }, 1);
      g.folk[1].at(-0.8, 4.7 + (t - 81.3) * 0.15, faceTo(-0.92, 5, 0.05, z));
      g.act(g.folk[1], { L: [0.22, 0.45, 0.35], R: [-0.22, 0.52, 0.3], mouth: talk(t) * 0.7, brow: 0.9 }, 1);
      g.folk[0].at(0.86, 4.7 + (t - 81.3) * 0.15, faceTo(0.98, 5, 0.05, z));
      g.act(g.folk[0], { ...ARMS.lap, brow: 0.9, mouth: 0.3 }, 1);
      g.put(g.flyer, g.hand(g.folk[1], "L", 0.03, 0.04, 0), 1.2, 0.3, 0.1, 0.33);
      g.folk[2].at(1.4, 1.2, -1.2);
      g.act(g.folk[2], { brow: 0.7 }, 1);
      g.folk[5].at(-1.2, -1.8, 0.9);
      g.act(g.folk[5], { brow: 0.7 }, 1);
      g.shoot([81.3, 0.05, 1.3, 7.9, 0.03, 1.38, 0, 40], [82.95, 0.05, 1.3, 7.9, 0.03, 1.38, 0, 40]);
    },
  },
  {
    // "How can you give people an answer like this?"
    at: 82.9,
    run(g, t) {
      hall(g, 1, -1, -1.5, 6);
      const a = g.hall.backdropArch;
      a.visible = true;
      a.scale.setScalar(0.27);
      a.rotation.y = R90;
      a.position.set(3.35, 0.93, -1.45);
      g.S.at(-0.9, -0.72, faceTo(-0.9, -0.72, -0.7, -2.6));
      g.act(g.S, { L: [0.22, 0.24 + 0.1 * Math.sin(t * 7), 0.4], R: [-0.24, 0.3 + 0.12 * Math.sin(t * 7 + 1), 0.36], curl: 0.1, lean: 0.07 }, 1);
      g.A.at(-0.7, -2.4, faceTo(-0.7, -2.4, -0.9, -0.72), 0.35);
      g.act(g.A, { ...seatedS, pitch: -0.12 }, 1);
      g.shoot([82.9, 4.45, 1.55, -1.45, -2, 1.45, -1.58, 50], [84.65, 4.2, 1.5, -1.45, -2, 1.42, -1.58, 50]);
    },
  },
  {
    // Calm
    at: 84.6,
    run(g, t) {
      hall(g, 1, 0, -2, 6);
      g.A.at(-1.1, -3.0, 0.35, 0.35);
      g.act(g.A, { ...seatedS, pitch: 0.03 * Math.sin(t * 2), tilt: 0.03 * Math.sin(t * 1.5) }, 1);
      g.shoot([84.6, 0.35, 1.5, 0.5, -1.2, 1.35, -3.4, 41], [86.05, 0.22, 1.45, 0.1, -1.2, 1.32, -3.4, 40]);
    },
  },
  {
    // The husband returns, with puppets
    at: 86.033,
    run(g, t) {
      const open = smooth(85.9, 86.35, t);
      hall(g, open, 0, 1, 7);
      const z = lerp(5.3, 1.2, smooth(86.1, 88.6, t));
      g.H.at(0, z, PI);
      const walk = 1 - smooth(88.3, 88.7, t);
      g.act(g.H, { walk: t * 7, walkAmt: 0.6 * walk, L: [0.18, 0.36, 0.38], R: [-0.18, 0.36, 0.42], brow: 0.8, lids: 0, mouth: 0.1 }, 1);
      g.put(g.lady, g.hand(g.H, "R", 0, -0.03, -0.09), 0, PI - 0.9, 0, 1.35);
      g.put(g.man, g.hand(g.H, "L", 0, -0.03, -0.03), 0, PI + 0.4, 0, 1.2);
      g.put(g.kid, [0, g.H.root.position.y + 1.66 + 0.05 * Math.abs(Math.sin(t * 7)) * walk, z], 0, PI, 0.05 * Math.sin(t * 7), 1.05);
      g.A.at(-0.2, -2.5, 0.35, 0.35);
      g.act(g.A, seatedS, 1);
      g.S.at(-1.3, -2.95, 0.4, 0.35);
      g.act(g.S, seatedS, 2);
      g.shoot([86.033, 1.9, 1.35, 1.5, 0.05, 1.3, 4.6, 42], [87.2, 2.5, 1.45, 2.4, -0.05, 1.2, 3.3, 47], [87.9, 2.4, 1.5, 3.5, -0.45, 1.15, 0.9, 51], [88.5, 2.2, 1.5, 4.2, -0.62, 1.1, -1.1, 53], [89.2, 2.2, 1.5, 4.2, -0.62, 1.1, -1.1, 53]);
    },
  },
  {
    // The story again, from the start
    at: 89.167,
    run(g, t) {
      hall(g, 1, 0, 1, 6);
      g.H.at(0, 0.75, PI);
      const down = smooth(92.6, 93.2, t);
      const raise = smooth(91.0, 91.4, t) * (1 - smooth(92.3, 92.7, t));
      const w = Math.sin(t * 6);
      g.act(g.H, { sit: 1, L: [0.36, lerp(lerp(0.16 + 0.05 * w, 0.62, raise), -0.02, down), lerp(0.26, 0.42, down)], R: [-0.36, lerp(0.16 - 0.05 * w, -0.02, down), lerp(0.26, 0.42, down)], curl: 0.3, mouth: talk(t), brow: 0.7, lids: 0.04, lean: down * 0.28, pitch: down * 0.3, yaw: 0.2 * Math.sin(t * 1.3) * (1 - down) }, 1);
      if (down < 1) g.put(g.kid, [0, 1.17, 0.75], 0, PI, 0.08 * Math.sin(t * 5), 1.0);
      if (down > 0) g.kid.visible = false;
      const set = down > 0.9;
      if (set) {
        g.put(g.lady, [0.4, 0.03, 0.2], 0, L90, 0, 1.35);
        g.put(g.man, [-0.4, 0.03, 0.2], 0, R90, 0, 1.35);
      } else {
        g.put(g.lady, raise > 0.5 ? V(0.42, 0.03, 0.2) : g.hand(g.H, "L", 0, -0.05, -0.04), 0, PI - 0.5, 0.1 * w, 1.3);
        g.put(g.man, g.hand(g.H, "R", 0, -0.05, -0.04), 0, PI + 0.5, -0.1 * w, 1.3);
      }
      g.shoot([89.167, 0.25, 1.35, -2.7, 0, 0.98, 1.2, 44], [91.6, 0.1, 1.45, -2.5, 0, 0.9, 1.0, 44], [93.85, 0.0, 1.85, -2.2, 0, 0.58, 0.5, 44]);
    },
  },
  {
    // "Stop there"
    at: 93.8,
    run(g, t) {
      hall(g, 1, 0, 0, 6);
      g.A.at(0.35, -1.95, 0.0, 0.35);
      const stop = smooth(94.9, 95.2, t);
      g.act(g.A, { sit: 1, L: [0.14, 0.05, 0.3], R: [-0.12, lerp(0.05, 0.42, stop), lerp(0.3, 0.44, stop)], curl: 0.05, lean: stop * 0.05 }, 1);
      g.H.at(0.35, 0.5, PI);
      g.act(g.H, { sit: 1, L: [0.2, 0.3, 0.3], R: [-0.2, 0.3, 0.3], lids: 0, brow: 0.9, mouth: t < 95.2 ? talk(t) * 0.6 : 0.2, lean: -stop * 0.08 }, 1);
      const jig = t > 95.6 ? 0.03 * Math.abs(Math.sin(t * 6)) : 0;
      g.put(g.man, [0.1, 0.03 + (t < 97 ? jig : 0), -0.75], 0, 0, 0, 1.4);
      g.put(g.lady, [0.1, 0.03 + (t > 97 ? jig : 0), 0.05], 0, PI - smooth(97.2, 98, t) * 0.0, 0, 1.4);
      if (t < 97.35) g.shoot([93.8, -4.4, 1.75, -0.5, 0.6, 1.1, -0.78, 60], [95.2, -4.2, 1.6, -0.5, 0.5, 1.0, -0.75, 58], [97.35, -1.9, 0.8, -0.55, 0.3, 0.42, -0.35, 42]);
      else g.shoot([97.35, -0.6, 0.85, -1.95, 0.1, 0.36, -0.2, 40], [98.95, -0.32, 0.72, -1.55, 0.1, 0.36, 0.05, 37]);
    },
  },
  {
    // The man froze
    at: 98.933,
    run(g, t) {
      hall(g, 1, 0, 1, 6);
      g.H.at(0, 0.7, PI);
      const real = smooth(100.7, 101.1, t);
      const think = Math.sin((t - 99.3) * 2.6) * (t > 99.6 && t < 100.8 ? 1 : 0);
      g.act(g.H, { sit: 1, L: [0.3, 0.26, 0.36], R: [-0.3, 0.26, 0.36], curl: 0.5, lids: 0, brow: lerp(0.35, 1, real), mouth: lerp(0, 0.6, real), gaze: [think * 0.4, -0.15 * (1 - real)], pitch: -0.05 * real }, 0.2);
      const pop = smooth(101.38, 101.62, t);
      if (pop > 0) g.put(g.lady, [0, lerp(0.1, 0.62, pop) + 0.02 * Math.sin(t * 9), -0.05], 0, PI, 0.05 * Math.sin(t * 8), 1.6);
      g.shoot([98.933, 0, 0.98, -1.95, 0, 0.84, 0.7, 37], [101.3, 0, 0.96, -1.65, 0, 0.88, 0.7, 37], [102.2, 0, 0.92, -1.5, 0, 0.88, 0.7, 37]);
    },
  },
  {
    // Inside the memory: she was already speaking to him
    at: 102.167,
    run(g, t) {
      daily(g);
      g.mood("day", 0.8, 0, 7);
      g.put(g.stack, [PILE.x, 0, PILE.z], 0, 0.3);
      g.show(g.feathers.mesh);
      const slow = 0.25;
      g.fluff(102 + (t - 102) * slow, 0.65, V(0.4, 0, -0.2), 0.2);
      g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, 0.04);
      g.W.at(PILE.x, PILE.z, t < 103.6 ? HER_CLOSE : HER_WIDE, PILE.y);
      g.act(g.W, herVow(t * 0.7), 1);
      if (t < 103.6) {
        g.goat.at(0.55, -1.9, 0.15, t);
        g.put(g.flyer, [0.35 + (t - 102.2) * 0.12, 2.35, 0.2], 0.9, 0.4, 0.2 + t * 0.2, 0.8);
        g.shoot([102.167, -0.3, 0.95, 2.9, 0.88, 1.36, -1.0, 41], [103.6, -0.25, 0.95, 2.65, 0.9, 1.38, -1.0, 40]);
        return;
      }
      g.goat.at(1.75, -1.7, -0.2, t);
      g.H2.at(RING.x, RING.z, faceTo(RING.x, RING.z, PILE.x, PILE.z), RING.y);
      g.act(g.H2, { ...ARMS.cross, brow: -0.7, lids: 0.25, smile: -0.8 }, 2);
      g.imp.place(1.15, 0.3, -5.92, 0, 1.5, t * 0.5);
      g.put(g.flyer, [0.0, 2.5, -0.4], 1.0, 0.2, 0.1 + t * 0.06, 0.8);
      const near = t > 105.3;
      if (!near) {
        g.H.at(0.32, 0.0, 0.3);
        const look = Math.sin((t - 103.6) * 3.2);
        g.act(g.H, { L: [0.26, 0.2, 0.26], R: [-0.26, 0.2, 0.26], lids: 0, brow: 0.9, yaw: -look * 0.75, gaze: [-look * 0.3, 0], mouth: 0.25 }, 1);
        g.shoot([103.6, 0.15, 0.95, 5.4, 0.45, 1.4, -1.6, 41], [105.3, 0.17, 0.95, 5.0, 0.46, 1.42, -1.6, 41]);
      } else {
        g.H.at(0.22, 0.75, 0.3);
        const me = smooth(105.5, 105.8, t);
        g.act(g.H, { sit: 1, R: [lerp(-0.2, 0.02, me), lerp(0.1, 0.3, me), lerp(0.3, 0.24, me)], L: [0.2, 0.05, 0.3], point: true, curl: 0.8, lids: 0, brow: 1, mouth: 0.3 + 0.4 * smooth(106.1, 106.4, t), yaw: 0.85 - 0.5 * smooth(106.3, 106.6, t), pitch: -0.25, gaze: [0.2, 0.25] }, 1);
        g.shoot([105.3, 0.2, 0.95, 4.4, 0.62, 1.25, -0.6, 43], [106.95, 0.22, 0.95, 3.8, 0.64, 1.2, -0.6, 43]);
      }
    },
  },
  {
    // He is free to talk
    at: 106.933,
    run(g, t) {
      daily(g, false);
      g.mood("day", -0.5, 0.8, 7);
      g.show(g.wall.group);
      wallTwo(g, t);
      g.H.at(-1.9, 1.7, R90 - 0.15);
      const o = smooth(107.5, 107.8, t);
      g.act(g.H, { L: [0.26, lerp(-0.1, 0.42, o), 0.25], R: [-0.26, lerp(-0.1, 0.42, o), 0.25], brow: o, lids: 0, mouth: o * 0.6, smile: o, curl: 0.15 }, 1);
      g.imp.place(3.0, 0.4, -5.92, 0, 1.3 * (1 - smooth(107.4, 108, t)) + 0.01, t);
      g.shoot([106.933, -2.35, 1.35, 6.1, -0.95, 1.15, 0.2, 43], [108.4, -2.3, 1.3, 5.8, -0.95, 1.12, 0.2, 43]);
    },
  },
  {
    // And so is she
    at: 108.367,
    run(g, t) {
      daily(g, false);
      g.show(g.wall.group);
      wallTwo(g, t);
      const o = smooth(109.7, 110.0, t);
      const wide = t > 110.05;
      g.mood("day", 0, 1, wide ? 9 : 7);
      g.W.at(1.9, 1.7, L90 + 0.15);
      g.act(g.W, { L: [0.24, lerp(-0.1, 0.45, o), 0.26], R: [-0.24, lerp(-0.1, 0.45, o), 0.26], brow: o, lids: 0.03, mouth: o * 0.6, smile: o, curl: 0.15 }, 1);
      g.H.at(-1.9, 1.7, R90 - 0.15);
      g.act(g.H, { L: [0.26, 0.42, 0.25], R: [-0.26, 0.42, 0.25], brow: 1, lids: 0, mouth: 0.6, smile: 1 }, 1);
      if (wide) {
        g.goat.at(-0.5, 2.7, 0.6, t, true, 0.15);
        g.show(g.feathers.mesh);
        g.fluff(t, 0.35, V(0, 0, 0.8), 0.3);
        g.shoot([110.05, 0.2, 5.6, 8.9, 0, 0.4, 0.4, 47], [110.8, 0.2, 6.0, 9.2, 0, 0.4, 0.4, 47]);
      } else g.shoot([108.367, 2.35, 1.35, 6.1, 0.95, 1.15, 0.2, 43], [110.05, 2.3, 1.3, 5.8, 0.95, 1.1, 0.2, 43]);
    },
  },
  {
    // Amazed
    at: 110.767,
    run(g, t) {
      hall(g, 1, 0, -2, 6);
      g.S.at(-1.1, -3.0, 0.3, 0.35);
      const k = smooth(111.2, 111.6, t);
      g.act(g.S, { sit: 1, L: [0.12, 0.04, 0.3], R: [-0.02, lerp(0.05, 0.34, k), 0.29], curl: 0.1, pitch: -0.05 * k }, 1);
      g.shoot([110.767, 0.45, 1.5, 0.4, -1.2, 1.35, -3.4, 41], [112.3, 0.15, 1.42, -0.5, -1.15, 1.25, -3.3, 40]);
    },
  },
  {
    // Side by side
    at: 112.3,
    run(g, t) {
      hall(g, 1, 0, 0, 8);
      g.hall.facade.visible = t > 113.9;
      const nod = smooth(113.0, 113.4, t) * (1 - smooth(114.2, 114.7, t));
      g.A.at(-0.72, -2.95, 0.05, 0.35);
      g.act(g.A, { ...seatedS, yaw: 0.35 * nod }, 1);
      g.S.at(0.72, -2.95, -0.05, 0.35);
      g.act(g.S, { sit: 1, L: [0.1, 0.04, 0.3], R: [-0.06, lerp(0.04, 0.32, nod), 0.29], yaw: -0.5 * nod, lean: 0.14 * nod }, 2);
      g.shoot([112.3, 0, 1.4, 2.4, 0, 1.4, -4, 42], [113.2, 0, 1.42, 3.2, 0, 1.42, -4, 42], [115.35, 0, 1.6, 9.2, 0, 1.62, -4, 40]);
    },
  },
  {
    // All those days, rewound to the moment it was already solved
    at: 115.333,
    run(g, t) {
      daily(g);
      const back = smooth(116.2, 118.0, t);
      const a = lerp(1.1, -0.2, clamp01((t - 115.3) / 2.7));
      g.mood("day", 0.5, 0.2, t > 117.8 ? 7 : 11, undefined, 0, [Math.cos(a) * 0.8 + 0.1, 0.95, 0.55]);
      g.show(g.feathers.mesh);
      g.goat.at(0, 5.75, 0.1, t);
      if (t < 117.9) {
        g.show(g.wall.group);
        g.stackWall([1 - back, 1 - back]);
        g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, back * 0.5);
        g.H.at(-1.0, 1.0, L90);
        g.act(g.H, { sit: 1, ...ARMS.cross }, 1);
        g.W.at(1.0, 1.0, R90);
        g.act(g.W, { sit: 1, ...ARMS.fold }, 1);
        g.hens[0].at(3.0, 0.4, 2 - t, -t);
        g.fluff(-t * 2.4, 0.2 + back * 0.7, V(0, 0, 0.3), 1 - back);
        g.shoot([115.333, 0.5, 12.6, 5.2, 0.2, 0, 0.9, 46], [117.0, 0.35, 10.6, 4.6, 0.2, 0, 0.7, 45], [117.9, 0.2, 5.4, 4.2, 0.7, 0.6, -0.4, 44]);
      } else {
        g.put(g.stack, [PILE.x, 0, PILE.z], 0, 0.3);
        g.W.at(PILE.x, PILE.z, -1.45, PILE.y);
        g.act(g.W, herVow(t * 0.7), 1);
        g.storm(-1.45, -0.7, 1.45, 0.2, 23.25, 0.12);
        g.fluff(-t, 0.6, V(0.6, 0, -0.2), 0.2);
        g.shoot([117.9, -0.2, 3.4, 3.6, 0.8, 0.9, -0.8, 42], [118.35, -0.3, 1.4, 3.1, 0.95, 1.25, -1.2, 42], [119.3, -0.28, 1.25, 2.8, 1.0, 1.35, -1.2, 41]);
      }
    },
  },
  {
    // Sunset on the roof
    at: 119.233,
    run(g, t, s) {
      roof(g, t);
      g.mood("sunset", 0, 1, 8);
      g.flock(1.5, 8.5, -45, s);
      g.shoot([119.233, 0.05, 2.3, 7.9, 0.1, 1.0, -4, 42], [122.7, 0, 2.05, 6.8, 0.1, 1.0, -4, 42]);
    },
  },
  {
    // Be the one who speaks first
    at: 122.667,
    run(g, t) {
      const look = smooth(123.0, 123.7, t);
      roof(g, t, look);
      g.mood("pink", 0, 0, 7);
      g.shoot([122.667, 0.05, 1.0, -6.9, 0, 0.42, 0, 42], [124.1, 0.02, 0.98, -6.6, 0, 0.44, 0, 42]);
    },
  },
  {
    // "You first."
    at: 124.1,
    run(g, t) {
      roof(g, t, t < 125.2 ? 0.6 : 0.2);
      g.mood("sunset", 0, 1, 8);
      const big = t > 125.3 && t < 127.75;
      if (t < 125.3) {
        const land = smooth(124.05, 124.6, t);
        g.put(g.bird.root, [lerp(1.9, 0.15, land), lerp(2.4, 0.29, land), lerp(-4.5, -1.62, land)], 0, lerp(-0.6, 0.35, land), 0, 1.5);
        g.bird.flap(t, 1 - smooth(124.5, 124.75, t));
        g.put(g.note, [0.15, 0.33, -1.42], 0, 0.1, 0.05, 0.22);
        g.shoot([124.1, -0.25, 2.2, 7.2, 0.95, 1.1, -4, 43], [125.3, -0.2, 2.1, 6.7, 0.95, 1.05, -4, 43]);
        return;
      }
      const flip = clamp01((t - 126.35) / 0.4);
      const second = flip > 0.5;
      (g.note.children[0] as THREE.Mesh).material = g.notes[second ? 1 : 0];
      const ang = flip < 0.5 ? flip * PI : (flip - 1) * PI;
      const hand = big ? 1 : 1 - smooth(127.75, 128.4, t);
      g.act(g.W, { sit: 1, R: [-0.1, 0.02, 0.28], L: [lerp(0.08, 0.46, hand), lerp(0.05, 0.42, hand), lerp(0.28, 0.24, hand)], curl: 0.7 }, 1);
      const p = g.hand(g.W, "L");
      g.put(g.note, p.clone().add(V(-0.12, 0.2, -0.03)), 0, ang, 0.03 * Math.sin(t * 3), 0.85);
      if (big) g.shoot([125.3, p.x - 0.16, p.y + 0.2, p.z + 2.05, p.x - 0.03, p.y + 0.08, p.z, 36], [127.75, p.x - 0.16, p.y + 0.2, p.z + 1.88, p.x - 0.03, p.y + 0.1, p.z, 36]);
      else g.shoot([127.75, 0.4, 1.5, 3.8, 0.6, 0.95, -3, 42], [128.7, 0.05, 2.0, 6.9, 0.25, 1.05, -4, 42], [131.2, 0, 2.1, 7.5, 0.25, 1.1, -4, 42]);
    },
  },
];

function sitApart(g: Stage, t: number) {
  g.show(g.wall.group);
  g.stackWall([1, 1]);
  g.H.at(-0.95, 1.0, L90);
  g.act(g.H, { sit: 1, ...ARMS.cross, brow: -0.5 }, 1);
  g.W.at(0.95, 1.0, R90);
  g.act(g.W, { sit: 1, ...ARMS.fold, brow: -0.5 }, 1);
  g.goat.at(0, 5.75, 0.1, t);
}

/** Orange falls when he is freed (107.4 s), teal when she is (109.55 s). */
function wallTwo(g: Stage, t: number) {
  g.stackWall([1, 1], [t - 107.4, t - 109.55], [V(-1.2, 0.7, 1.6), V(1.2, 0.7, 1.6)], undefined, 0.75);
}

function roof(g: Stage, t: number, look = 0.25) {
  g.show(g.roof.group);
  g.roof.sails.forEach((b, i) => {
    b.position.x = [-5.5, 1.2, 9, 15, -13][i] + (t - 119) * (i % 2 ? 0.22 : -0.18);
    b.rotation.z = Math.sin(t * 1.1 + i) * 0.03;
  });
  g.H.at(-1.05, -0.4, PI);
  g.act(g.H, { sit: 1, ...ARMS.lap, yaw: -0.62 * look, smile: 0.9, brow: 0.3, lids: 0.12 }, 1);
  g.W.at(1.05, -0.4, PI);
  g.act(g.W, { sit: 1, ...ARMS.lap, yaw: 0.62 * look, smile: 0.9, brow: 0.3, lids: 0.12 }, 2);
  g.goat.at(0.05, 0.75, PI, t);
  g.hens[0].at(-1.95, 1.0, 2.6, t);
  g.hens[1].at(-1.6, 1.45, -2.8, t);
  g.hens[2].at(-2.05, 1.7, 2.2, t);
}
