import type { Actor, Pose } from "../oath/actor";
import { ARMS, V, clamp01, faceTo, lerp, smooth, talk } from "../oath/stage";
import { PIT } from "./sets";
import type { GoldStage } from "./stage";

const PI = Math.PI;
const L90 = -PI / 2;
const R90 = PI / 2;

export interface Shot {
  at: number;
  run: (g: GoldStage, t: number, s: number) => void;
}

/** 0 → 1 → 0 between a and b. */
const bump = (a: number, b: number, t: number) => Math.sin(clamp01((t - a) / (b - a)) * PI);
/** 0 → 1 with a little overshoot, for things that pop into view. */
const pop = (t: number, a: number, d = 0.35) => {
  const u = clamp01((t - a) / d) - 1;
  return t < a ? 0 : 1 + 2.4 * u * u * u + 1.4 * u * u;
};

const happy = { smile: 1, brow: 0.35, mouth: 0.2 } as const;
const WALK = 7.6;

function grove(g: GoldStage, depth = 0) {
  g.show(g.grove.group);
  g.grove.dig(depth);
  g.grove.behind.visible = true;
}

/** The buyer digs behind the hole, facing the lens. Returns the moments soil flew. */
const DIG = 1.1;
function dig(g: GoldStage, t: number, t0: number, depth: number, extra: Pose = {}) {
  const c = (t - t0) / DIG;
  const u = c - Math.floor(c);
  const push = smooth(0, 0.22, u);
  const lift = smooth(0.42, 0.68, u);
  const back = smooth(0.78, 1, u);
  const x = PIT.x - 0.05;
  const z = PIT.z - 0.78;
  g.H.at(x, z, 0.12);
  const down = V(PIT.x + 0.02, lerp(0.3, -depth - 0.1, push), PIT.z - 0.1);
  const up = V(PIT.x + 0.72, 0.5, PIT.z + 0.05);
  const tip = down.lerp(up, lift).lerp(V(PIT.x + 0.02, 0.3, PIT.z - 0.1), back);
  const grip = V(x - 0.1 - lift * 0.12 * (1 - back), lerp(0.94, 0.78, push) + 0.08 * back, z + 0.36);
  const [a, b] = g.hold(grip, tip, 0.2);
  const lean = 0.2 + 0.24 * push * (1 - back);
  g.grab(g.H, { lean, pitch: 0.12, twist: -0.25 * lift * (1 - back), brow: 0.1, smile: 0.2, gaze: [0, -0.3], curl: 1.1, ...extra }, b, a, 1);
  const n = Math.floor(c);
  const throws = [n - 1, n].filter((k) => k >= 0).map((k) => t0 + (k + 0.6) * DIG);
  g.toss(throws, V(PIT.x + 0.65, 0.5, PIT.z), V(PIT.x + 1.15, 0, PIT.z + 0.1));
}

/** Night camp under the old tree. */
const CAMP = { x: -2.75, z: 1.15 };
const POT = { x: -1.98, z: 1.35 };
function camp(g: GoldStage, open: number, glow: number, t: number) {
  grove(g, 0.5);
  g.put(g.mat, [-2.6, 0.01, 1.2]);
  g.put(g.jar.group, [POT.x, 0.02, POT.z], 0, -0.2);
  g.jar.set({ open, glow, spill: open > 0.5, t });
  g.put(g.lamp, [-3.75, 0.14, 1.35], 0, 0.5, 0, 1.15);
}

/** Outside the seller's gate. */
const GX = -1.4;
function gate(g: GoldStage, dir: [number, number, number] | undefined = [0.55, 0.6, 0.85]) {
  g.show(g.court.group, g.court.gate);
  g.court.frontWall.visible = false;
  g.mood("dawn", GX, 8.6, 7, undefined, 0, dir);
}

function hall(g: GoldStage, open: number, close = false) {
  g.show(g.hall.group);
  g.hall.outside.visible = true;
  g.hall.doors.forEach((d, i) => (d.rotation.y = (i ? 1 : -1) * -open * 1.45));
  g.mood("hall", 0, -0.5, 6);
  g.shafts.visible = !close;
  g.motes("dust", close ? 0 : 0.4);
}

/** The two men on the rug before the elder, the jar between them. */
const SEAT = { x: 0.74, z: -0.75 };
function petition(g: GoldStage, hp: Pose, sp: Pose, open = 0, glow = 0) {
  g.H.at(-SEAT.x, SEAT.z, PI - 0.28);
  g.act(g.H, { sit: 1, ...hp }, 1);
  g.seller.at(SEAT.x, SEAT.z, PI + 0.28);
  g.act(g.seller, { sit: 1, ...sp }, 2.2);
  g.put(g.jar.group, [0, 0.03, SEAT.z - 0.15], 0, PI, 0, 0.95);
  g.jar.set({ open, glow, t: g.t, lidAt: V(0.44, 0.13, 0.12) });
}

const ELDER_Y = 0.345;
function elder(g: GoldStage, p: Pose) {
  g.elder.at(0, -2.75, 0, ELDER_Y);
  g.act(g.elder, { sit: 1, brow: 0.25, smile: 0.35, ...p }, 0.6);
}

/** Wedding night in the courtyard. */
function feast(g: GoldStage, half = 8) {
  g.show(g.court.group);
  g.court.frontWall.visible = false;
  g.mood("feast", 0, 0, half);
}

const clapping = (t: number, k: number): Pose => {
  const c = 0.05 + 0.07 * Math.abs(Math.sin(t * 7 + k));
  return { L: [c, 0.3, 0.34], R: [-c, 0.3, 0.34], curl: 0.1, smile: 1, brow: 0.4, mouth: 0.25 + 0.2 * Math.sin(t * 5 + k) };
};

const walkers = (g: GoldStage, t: number, list: [a: Actor, x: number, z: number, dir: 1 | -1, speed: number][], s: number) =>
  list.forEach(([a, x, z, dir, v], i) => {
    a.at(x, z + dir * s * v, dir > 0 ? 0 : PI);
    g.act(a, { walk: t * 7 * (v / 0.75) + i * 1.3, walkAmt: 0.65, ...happy }, i);
  });

export const SHOTS: Shot[] = [
  {
    // Down over the awnings into the spice bazaar
    at: 0,
    run(g, t, s) {
      g.show(g.street.group);
      g.mood("day", -0.3, 3, 11);
      const f = g.folk;
      walkers(g, t, [[f[1], 1.2, 3.2, 1, 0.6], [f[2], 0.4, -4.5, 1, 0.8], [f[3], 1.5, -1.5, -1, 0.6], [f[4], -0.2, -7.5, 1, 0.7], [f[5], 0.9, -9, 1, 0.6], [f[7], 1.8, 6.2, -1, 0.7], [f[8], 0.2, 0.2, -1, 0.75]], s);
      g.H.at(-0.95, 5.3, R90 - 0.3);
      g.act(g.H, { ...happy, R: [-0.2, 0.25, 0.35], mouth: talk(t) * 0.5 }, 1);
      g.seller.at(0.1, 5.3, L90 + 0.3);
      g.act(g.seller, { ...happy, L: [0.2, 0.3, 0.35] }, 2);
      g.shoot([0, 0.9, 6.4, 13.6, -0.2, 1.6, -4, 46], [2.45, 0.25, 2.3, 10.4, -0.4, 1.3, 0, 42]);
    },
  },
  {
    // A handshake seals it, and the purse changes hands
    at: 2.4,
    run(g, t, s) {
      g.show(g.street.group);
      g.mood("day", -0.4, 4.5, 7);
      const f = g.folk;
      walkers(g, t, [[f[2], 1.6, -2.5, 1, 0.8], [f[3], 0.9, -1, -1, 0.6], [f[4], -0.6, -7.5, 1, 0.7], [f[5], 1.7, -6, 1, 0.6]], s);
      const shake = smooth(2.9, 3.3, t) * (1 - smooth(4.0, 4.25, t));
      const give = smooth(4.05, 4.45, t);
      const beat = Math.sin((t - 3.25) * 15) * 0.045 * (t > 3.25 ? shake : 0);
      const mid = V(-0.42, 0.98 + beat, 5.42);
      g.H.at(-0.83, 5.3, R90 - 0.42);
      g.seller.at(-0.01, 5.3, L90 + 0.42);
      const pocket = V(-0.72, 0.78, 5.62);
      const own = V(-0.1, 0.92, 5.66);
      const purse = pocket.clone().lerp(own, smooth(4.35, 4.8, t));
      purse.y += bump(4.35, 4.8, t) * 0.06;
      g.grab(g.H, { ...happy, lean: 0.05, mouth: t > 4.4 ? 0.3 : 0, gaze: [0.15, -0.1], curl: 0.5 }, give > 0 ? purse.clone().add(V(-0.09, 0.02, 0)) : null, V(-0.66, 0.85, 5.5).lerp(mid.clone().add(V(-0.05, 0, 0)), shake), 1);
      g.grab(g.seller, { ...happy, lean: 0.05, mouth: t < 4 ? talk(t) * 0.5 : 0.35, gaze: [-0.15, -0.1], pitch: 0.05, curl: 0.5 }, give > 0 ? purse.clone().add(V(0.09, -0.01, 0)) : null, V(-0.18, 0.85, 5.5).lerp(mid.clone().add(V(0.05, 0, 0.02)), shake), 2);
      if (t > 4.05) g.put(g.purse, purse.clone().add(V(0, -0.1, 0.05)), 0, 0, Math.sin(t * 9) * 0.1, 1.15);
      g.shoot([2.4, -0.1, 1.5, 10.6, -0.42, 1.08, 5.3, 36], [4.95, -0.3, 1.36, 9.7, -0.42, 1.06, 5.3, 35]);
    },
  },
  {
    // The land itself, drawn on the bill of sale
    at: 4.92,
    run(g, t, s) {
      g.show(g.street.group);
      g.mood("day", -0.4, 4.5, 6);
      walkers(g, t, [[g.folk[2], 1.3, -2.5, 1, 0.8], [g.folk[4], -0.6, -5.5, 1, 0.7]], s);
      g.H.at(-0.4, 4.6, 0);
      const c = V(-0.4, 0.8 + 0.02 * Math.sin(t * 2), 5.08);
      const k = pop(t, 4.85, 0.4);
      g.grab(g.H, { ...happy, smile: 1, mouth: 0.25, gaze: [0.05 * Math.sin(t * 3), t > 5.7 ? 0.05 : -0.25], pitch: t > 5.7 ? -0.06 : 0.12, curl: 0.9 }, c.clone().add(V(0.24, 0.04, -0.03)), c.clone().add(V(-0.24, 0.04, -0.03)), 1);
      g.put(g.deed, c, -0.12, 0, 0.02 * Math.sin(t * 2.2), Math.max(0.05, k));
      g.shoot([4.92, -0.05, 1.35, 7.5, -0.4, 1.08, 4.8, 34], [6.55, -0.3, 1.28, 6.95, -0.4, 1.04, 4.8, 34]);
    },
  },
  {
    // Next morning, under the ancient olives
    at: 6.5,
    run(g, t, s) {
      grove(g);
      g.grove.near.visible = true;
      g.mood("day", -0.6, 0, 9);
      g.fill.intensity = 1.9;
      const z = -7.6 + s * 1.5;
      const x = 1.35 - s * 0.24;
      g.H.at(x, z, -0.12);
      const look = bump(8.6, 10.4, t);
      g.act(g.H, { walk: t * WALK, walkAmt: 0.75, ...happy, L: [0.2, 0.3, 0.2], R: [-0.27, 0.02 + 0.05 * Math.sin(t * WALK), 0.05 + 0.2 * Math.sin(t * WALK)], yaw: look * 0.35, pitch: -look * 0.22, gaze: [look * 0.25, look * 0.15] }, 1);
      // Spade over the shoulder
      const h = g.hand(g.H, "L");
      g.hold(h.clone().add(V(0.02, -0.2, 0.12)), h.clone().add(V(0.12, 0.62, -0.62)));
      g.fluff(t, 0.12, V(0, 0, -2), 0.1);
      g.goat.at(3.4, -5.2, -0.8, t, false);
      g.shoot([6.5, 0.1, 2.5, 3.6, 0.7, 1.9, -6, 42], [8.6, 0.0, 1.35, 1.6, 0.75, 1.5, -5, 40], [10.7, -0.25, 1.1, 1.5, 0.35, 1.35, -3, 40]);
    },
  },
  {
    // Turning the soil
    at: 10.65,
    run(g, t) {
      const depth = lerp(0.06, 0.3, smooth(10.65, 13, t));
      grove(g, depth);
      g.mood("day", 0, 0, 6);
      dig(g, t, 10.45, depth, { mouth: 0.1 });
      g.hens[1].at(1.75, 0.35, -1.0, t);
      g.shoot([10.65, 1.5, 1.35, 4.6, 0.3, 0.85, 0.1, 38], [12.95, 1.05, 1.15, 4.0, 0.36, 0.85, 0.1, 38]);
    },
  },
  {
    // Clay!
    at: 12.92,
    run(g, t) {
      const hit = 14.3;
      const depth = t < hit ? 0.3 : lerp(0.3, 0.46, smooth(hit, hit + 0.18, t));
      grove(g, depth);
      g.mood("day", PIT.x, PIT.z, 4);
      const x = PIT.x - 0.05;
      const z = PIT.z - 0.78;
      g.H.at(x, z, 0.1);
      const up = 1 - smooth(13.95, hit, t) + bump(hit, hit + 0.35, t) * 0.12;
      const tip = V(PIT.x - 0.02, lerp(-0.3, 0.5, up), PIT.z - 0.02);
      const grip = V(x - 0.08, 0.9 + up * 0.3, z + 0.34);
      const [a, b] = g.hold(grip, tip, 0.2);
      const shock = smooth(hit, hit + 0.22, t);
      g.grab(g.H, { lean: lerp(0.32, 0.22, shock), pitch: lerp(0.15, 0.24, shock), curl: 1.1, brow: lerp(-0.1, 1, shock), lids: lerp(0.1, 0, shock), mouth: shock * 0.55, gaze: [0.05, -0.32], tilt: shock * 0.1 }, b, a, 1);
      g.put(g.jar.group, [PIT.x, t < hit ? -1.4 : -0.97, PIT.z + 0.1]);
      g.jar.set({ open: 0, glow: 0 });
      g.toss([12.5, hit], V(PIT.x + 0.1, -0.2, PIT.z), V(PIT.x + 0.85, 0, PIT.z + 0.1));
      g.burst(V(PIT.x, -0.2, PIT.z + 0.1), t - hit, 0.5, 0.8);
      const j = t > hit ? Math.exp(-(t - hit) * 9) * 0.03 : 0;
      const jx = j * Math.sin(t * 90);
      const jy = j * Math.cos(t * 73);
      g.shoot([12.92, 1.05, 1.15, 2.35, PIT.x + jx, 0.12 + jy, 0.45, 36], [14.7, 0.7, 1.2, 2.15, PIT.x + jx, 0.02 + jy, 0.6, 36], [15.5, 0.65, 1.3, 2.9, PIT.x, 0.6, 0.2, 40]);
    },
  },
  {
    // Down through the earth: the jar held by the roots
    at: 15.42,
    run(g, t) {
      g.show(g.cut.group);
      g.mood("day", 0, 1, 6, undefined, 0, [0.35, 0.62, 1.0], -0.8);
      const J = g.cut.jarAt;
      g.put(g.jar.group, J, 0, 0, 0, 0.95);
      g.jar.set({ open: 0, glow: 0 });
      g.H.at(J.x - 0.66, -0.52, 0.75);
      const tap = 0.06 * Math.abs(Math.sin(t * 5)) * (1 - smooth(16.2, 16.6, t));
      const [a, b] = g.hold(V(J.x - 0.2, 0.41 + tap, -0.36), V(J.x - 0.02, -0.83 + tap, -0.42), 0.4);
      g.grab(g.H, { lean: 0.62, pitch: 0.2, brow: 0.9, lids: 0, mouth: 0.35, gaze: [0.1, -0.35], curl: 1.1 }, b, a, 1);
      const pulse = smooth(17.4, 18.1, t);
      g.motes("gold", 0.7 * pulse, V(J.x, J.y - 0.25, J.z + 0.35), 0.7);
      g.shoot([15.42, 0.05, 1.0, 5.2, 0.0, 0.75, -0.4, 40], [16.2, 0.1, 0.3, 4.9, 0.1, 0.05, -0.4, 40], [17.6, 0.3, -1.0, 3.7, 0.3, -1.0, -0.4, 38], [18.25, 0.32, -1.08, 3.35, 0.32, -1.1, -0.4, 38]);
    },
  },
  {
    // Overflowing with gold
    at: 18.2,
    run(g, t) {
      grove(g, 0.5);
      g.mood("day", PIT.x, PIT.z, 4);
      const open = smooth(18.3, 18.85, t);
      g.put(g.jar.group, [PIT.x, -0.34, PIT.z + 0.02]);
      g.jar.set({ open, glow: 0.6, t, lidAt: V(0.62, 0.42, 0.0) });
      g.H.at(PIT.x - 0.02, PIT.z - 0.98, 0.02);
      const awe = smooth(18.6, 19.0, t);
      const back = smooth(18.7, 19.1, t);
      const lid = V(PIT.x, 0.42, PIT.z - 0.08);
      g.grab(g.H, { sit: 1, lift: 0.16, lean: lerp(0.5, 0.22, back), pitch: 0.12, brow: lerp(0.2, 1, awe), lids: lerp(0.15, 0, awe), mouth: awe * 0.8, smile: awe * 0.2, gaze: [0, -0.34], curl: 0.2 }, lid.clone().add(V(0.14, 0, 0)).lerp(V(PIT.x + 0.4, 0.86, PIT.z - 0.55), back), lid.clone().add(V(-0.14, 0, 0)).lerp(V(PIT.x - 0.42, 0.86, PIT.z - 0.55), back), 1);
      const c = V(PIT.x, 0.45, PIT.z);
      g.burst(c, t - 18.55, 1.0, 1.2);
      g.motes("gold", awe * 0.9, V(PIT.x, -0.2, PIT.z), 1);
      g.shoot([18.2, 0.55, 1.35, 3.6, PIT.x, 0.52, 0.2, 37], [20.35, 0.42, 1.12, 2.95, PIT.x, 0.55, 0.2, 36]);
    },
  },
  {
    // No one saw. Well, almost no one
    at: 20.3,
    run(g, t) {
      grove(g, 0.5);
      g.mood("day", 0.6, -1, 9);
      g.put(g.jar.group, [PIT.x, -0.34, PIT.z + 0.02]);
      g.jar.set({ open: 1, glow: 0.8, t, lidAt: V(0.62, 0.42, 0.0) });
      g.H.at(PIT.x - 0.02, PIT.z - 0.98, 0.1);
      const yaw = -0.95 * bump(20.4, 21.4, t) + 0.95 * bump(21.4, 22.4, t);
      g.act(g.H, { yaw, twist: yaw * 0.25, gaze: [yaw * 0.4, 0], brow: 0.7, lids: 0, mouth: 0.15, L: [0.2, 0.18, 0.3], R: [-0.2, 0.18, 0.3], curl: 0.3 }, 1);
      const walk = smooth(21.2, 22.5, t);
      g.goat.at(lerp(4.4, 1.75, walk), lerp(-1.6, -0.85, walk), lerp(L90 + 0.2, -0.7, smooth(22.1, 22.6, t)), t, false);
      g.shoot([20.3, 0.7, 1.7, 5.4, 0.45, 1.1, -0.3, 40], [21.5, 1.3, 3.3, 8.6, 0.6, 1.15, -0.8, 42], [23.35, 1.4, 3.6, 9.2, 0.6, 1.15, -0.8, 42]);
    },
  },
  {
    // He kneels, and touches nothing
    at: 23.3,
    run(g, t) {
      grove(g, 0.5);
      g.mood("day", PIT.x, PIT.z, 4);
      g.put(g.jar.group, [PIT.x, -0.34, PIT.z + 0.02]);
      g.jar.set({ open: 1, glow: 0.6, t, lidAt: V(0.62, 0.42, 0.0) });
      g.motes("gold", 0.8, V(PIT.x, -0.2, PIT.z), 1);
      const kneel = smooth(23.3, 23.75, t);
      g.H.at(PIT.x - 0.02, PIT.z - 1.02, 0);
      const near = smooth(23.9, 24.55, t) * (1 - smooth(24.8, 25.25, t));
      const away = smooth(24.8, 25.25, t);
      const hover = 0.02 * Math.sin(t * 9) * near;
      const to = (s: number) => V(PIT.x + s * 0.36, 0.72, PIT.z - 0.62).lerp(V(PIT.x + s * 0.17, 0.68 + hover, PIT.z - 0.34), near).lerp(V(PIT.x + s * 0.12, 0.72, PIT.z - 0.66), away);
      g.grab(g.H, { sit: 1, lift: lerp(0.17, 0.12, kneel), lean: lerp(0.1, 0.26, near) + 0.05, pitch: lerp(0.12, -0.02, away), brow: lerp(0.9, 0.5, away), lids: lerp(0, 0.12, away), mouth: lerp(0.35, 0, away), smile: away * 0.35, gaze: [0, lerp(-0.34, -0.2, away)], tilt: away * 0.06, curl: 0.12 }, to(1), to(-1), 1);
      g.goat.at(1.75, -0.95, -0.75, t, false);
      g.shoot([23.3, 0.1, 1.25, 3.5, PIT.x, 0.68, 0, 36], [26.45, 0.22, 1.02, 2.75, PIT.x, 0.66, 0, 35]);
    },
  },
  {
    // Under the crescent moon
    at: 26.38,
    run(g, t) {
      g.mood("moon", -2.2, 0.5, 6);
      camp(g, 1, smooth(28.4, 29.4, t) * 0.35 + 0.75, t);
      g.H.at(CAMP.x, CAMP.z, 0.35);
      g.act(g.H, { sit: 1, ...ARMS.lap, brow: 0.4, smile: 0.1, lids: 0.12, gaze: [0.35, -0.2], yaw: 0.35 * smooth(28.6, 29.4, t), pitch: 0.05 }, 1);
      g.motes("fireflies", 0.8);
      g.motes("gold", 0.7, V(POT.x, 0.1, POT.z), 0.9);
      g.shoot([26.38, -3.0, 1.5, 7.2, -3.3, 5.0, -4, 42], [27.4, -3.0, 1.45, 6.9, -3.2, 3.9, -4, 42], [28.8, -2.6, 1.2, 5.4, -2.4, 1.15, 0.5, 40], [30.75, -2.4, 1.05, 4.6, -2.36, 0.9, 1.0, 38]);
      g.crescent(-12.5, 17.5, -46, 9);
    },
  },
  {
    // Enough to change his life forever... then he shakes his head
    at: 30.7,
    run(g, t) {
      g.mood("moon", -2.4, 1, 5);
      camp(g, 1, 1.1, t);
      const on = 31.3;
      const off = 33.3;
      const dream = t >= on && t < off;
      const p = V(CAMP.x, 0.7, CAMP.z);
      if (dream) {
        const k = pop(t, on, 0.4);
        g.put(g.heap, [CAMP.x, 0, CAMP.z - 0.05], 0, 0, 0, Math.max(0.05, k));
        g.rich.at(CAMP.x, CAMP.z, 0.2, 0.36 * k);
        const sway = Math.sin(t * 3.2);
        g.act(g.rich, { sit: 1, L: [0.36, 0.42 + 0.06 * sway, 0.22], R: [-0.36, 0.42 - 0.06 * sway, 0.22], curl: 0.1, smile: 1, mouth: 0.45, brow: 0.7, lids: 0.22, pitch: -0.12, tilt: sway * 0.07 }, 1);
        g.hens[0].at(CAMP.x - 0.86, CAMP.z + 0.35, 0.5, t);
        g.goat.at(CAMP.x + 0.55, CAMP.z - 1.15, 0.1, t);
      } else {
        g.H.at(CAMP.x, CAMP.z, 0.3);
        const no = t > off ? Math.sin((t - off) * 10.5) * 0.42 * (1 - smooth(34.2, 34.6, t)) : 0;
        const calm = smooth(33.4, 34.4, t);
        g.act(g.H, { sit: 1, ...ARMS.lap, brow: t < on ? 0.8 : lerp(-0.1, 0.2, calm), smile: t < on ? 0.3 : 0.25 * calm, lids: t < on ? 0.02 : 0.32, gaze: t < on ? [0.3, -0.15] : [0, 0], yaw: t < on ? 0.3 : no, mouth: t < on ? 0.3 * smooth(30.8, 31.2, t) : 0 }, 1);
      }
      g.burst(p, t - on, 1.5, 1.5);
      g.burst(p, t - off, 1.6, 1.3);
      g.motes("fireflies", 0.7);
      g.motes("gold", 0.8, V(POT.x, 0.1, POT.z), 0.9);
      g.shoot([30.7, -2.3, 1.15, 5.0, -2.5, 0.85, 1.1, 38], [33.2, -2.4, 1.2, 5.0, -2.55, 0.95, 1.1, 38], [34.6, -2.5, 1.05, 4.1, -2.6, 0.82, 1.1, 35]);
    },
  },
  {
    // The lid goes back on
    at: 34.58,
    run(g, t) {
      g.mood("moon", -2.2, 1.2, 4);
      const shut = smooth(34.65, 35.38, t);
      camp(g, 1 - shut, 1.1, t);
      g.H.at(CAMP.x + 0.1, CAMP.z - 0.1, 0.95);
      g.jar.group.updateMatrixWorld(true);
      const lid = g.jar.lid.getWorldPosition(V(0, 0, 0));
      const press = bump(35.35, 35.7, t) * 0.02;
      g.grab(g.H, { sit: 1, lift: 0.08, lean: 0.26, pitch: 0.0, brow: -0.1, smile: 0.3, lids: 0.22, gaze: [0.05, -0.3], curl: 0.5 }, lid.clone().add(V(0.02, 0.1 - press, 0.1)), lid.clone().add(V(-0.13, 0.08 - press, 0.02)), 1);
      g.burst(V(POT.x, 0.7, POT.z), t - 35.36, 0.4, 0.7);
      g.motes("fireflies", 0.6);
      g.motes("gold", 0.8 * (1 - shut), V(POT.x, 0.1, POT.z), 0.9);
      g.shoot([34.58, -1.6, 1.15, 4.4, -2.3, 0.68, 1.2, 34], [35.95, -1.72, 1.1, 4.1, -2.3, 0.7, 1.2, 34]);
    },
  },
  {
    // Waiting for dawn
    at: 35.92,
    run(g, t) {
      const k = 1 - smooth(36.2, 37.7, t);
      g.mood("dawn", -2.2, 0.5, 7, "moon", k);
      camp(g, 0, 0, t);
      g.H.at(CAMP.x, CAMP.z, 0.25);
      const nod = bump(36.1, 36.9, t) * 0.32;
      const wake = smooth(37.0, 37.3, t);
      g.act(g.H, { sit: 1, L: [0.34, 0.16, 0.3], R: [-0.08, 0.02, 0.27], pitch: nod, lids: lerp(0.45 + nod * 1.7, 0.05, wake), brow: wake * 0.5, smile: 0.2 + wake * 0.6, yaw: -0.25 * wake }, 1);
      g.motes("fireflies", 0.6 * k);
      if (t > 36.9) g.flock(-9, 7.5, -22, (t - 36.9) * 3);
      g.shoot([35.92, -2.6, 1.25, 6.6, -2.7, 1.65, 0, 42], [38, -2.6, 1.35, 7.2, -2.7, 1.8, 0, 42]);
      if (k > 0.05) g.crescent(-9.5, lerp(8, 19, k), -44, 7.5);
    },
  },
  {
    // At sunrise he sets off with the jar
    at: 37.95,
    run(g, t, s) {
      g.show(g.street.group);
      g.mood("dawn", -0.2, 0, 8, undefined, 0, [0.3, 0.62, 0.85]);
      const z = -5 + s * 2.05;
      g.H.at(0.05, z, 0.03);
      g.carry(g.H, { walk: t * 10.5, walkAmt: 0.9, smile: 0.7, brow: -0.15, mouth: 0.15, lean: -0.06, tilt: 0.05 * Math.sin(t * 5.2) }, 1);
      g.jar.set({ open: 0, glow: 0 });
      g.puffs(0.05, z - 0.1, t, 0, -0.5, 0.75);
      g.folk[1].at(1.35, 0.4, -0.9);
      g.act(g.folk[1], { ...happy, R: [-0.3, 0.6 + 0.08 * Math.sin(t * 9), 0.15], curl: 0.05 }, 2);
      g.folk[3].at(-1.35, -2.6, 0.9);
      g.act(g.folk[3], { ...happy, L: [0.1, 0.2, 0.3], R: [-0.1, 0.2, 0.3], yaw: 0.2 }, 3);
      g.hens[0].at(-0.95, -3.4, 0.6, t);
      g.shoot([37.95, 0.5, 1.15, 1.6, 0.0, 1.35, -5, 40], [40.2, 0.35, 1.15, 4.4, 0.0, 1.15, -0.5, 38]);
    },
  },
  {
    // Straight back to the seller's door
    at: 40.15,
    run(g, t) {
      gate(g);
      const u = smooth(40.0, 41.5, t);
      const walk = 1 - smooth(41.3, 41.6, t);
      const x = lerp(-0.2, -1.95, u);
      const z = lerp(11.4, 8.75, u);
      g.H.at(x, z, lerp(faceTo(-0.2, 11.4, -1.95, 8.75), R90 - 0.35, smooth(41.3, 41.7, t)) );
      g.carry(g.H, { walk: t * 10, walkAmt: walk * 0.85, smile: 0.7, brow: 0.2 }, 1);
      g.jar.set({ open: 0, glow: 0 });
      const out = smooth(40.5, 41.5, t);
      g.seller.at(lerp(-1.4, -0.85, out), lerp(6.6, 8.55, out), lerp(0, L90 + 0.4, smooth(41.2, 41.7, t)));
      g.act(g.seller, { walk: t * 7, walkAmt: 0.6 * (1 - smooth(41.3, 41.6, t)), smile: 0.8, brow: lerp(0.3, 0.9, smooth(41.3, 41.6, t)), mouth: 0.2, ...(t > 41 ? { R: [-0.28, 0.5 + 0.08 * Math.sin(t * 9), 0.2] as [number, number, number] } : {}) }, 2);
      g.hens[1].at(-3.0, 8.9, 1.1, t);
      g.shoot([40.15, -0.5, 1.75, 14.4, -1.3, 1.5, 7.5, 40], [42.05, -1.2, 1.4, 12.9, -1.4, 1.22, 8.2, 38]);
    },
  },
  {
    // "Take your gold"
    at: 42.0,
    run(g, t) {
      gate(g);
      g.H.at(-1.98, 8.7, R90 - 0.45);
      const out = smooth(42.0, 42.35, t);
      g.carry(g.H, { mouth: t < 43.1 ? talk(t) : 0.05, brow: 0.35, smile: 0.4, lean: 0.12 * out, pitch: -0.05 }, 1, out * 0.09);
      const open = 0;
      g.jar.set({ open, glow: 0 });
      g.seller.at(-0.82, 8.6, L90 + 0.45);
      const wow = smooth(42.6, 43.0, t);
      g.act(g.seller, { brow: 0.4 + wow * 0.6, lids: lerp(0.08, 0, wow), mouth: wow * 0.4, gaze: [-0.1, -0.25], pitch: 0.06, L: [0.3, 0.15 + wow * 0.25, 0.22], R: [-0.3, 0.15 + wow * 0.25, 0.22], curl: 0.1 }, 2);
      g.shoot([42.0, -1.35, 1.35, 14.2, -1.4, 1.08, 8.6, 37], [44.05, -1.35, 1.3, 13.6, -1.4, 1.06, 8.6, 37]);
    },
  },
  {
    // "I only bought the land"
    at: 44.02,
    run(g, t) {
      gate(g);
      g.put(g.jar.group, [-1.36, 0.06, 8.95], 0, 0.2, 0, 0.9);
      g.jar.set({ open: 0, glow: 0 });
      g.H.at(-1.98, 8.7, 0.62);
      const down = smooth(44.5, 44.8, t);
      const tap = 0.05 * Math.sin((t - 44.8) * 11) * down;
      g.act(g.H, { mouth: t < 45.45 ? talk(t) : 0, brow: 0.5, smile: 0.35, R: [lerp(-0.16, -0.24, down), lerp(0.32, -0.04 + tap, down), lerp(0.24, 0.3, down)], L: [0.13, 0.24, 0.2], point: true, curl: 0.2, tilt: 0.08 * Math.sin(t * 2.4), yaw: 0.25, gaze: [0.3, lerp(0, -0.05, down)] }, 1);
      g.seller.at(-0.72, 9.25, -2.2);
      g.act(g.seller, { ...ARMS.rest, brow: 0.6 }, 2);
      g.shoot([44.02, -1.0, 1.25, 11.6, -1.78, 1.1, 8.7, 32], [46.1, -1.12, 1.22, 11.2, -1.8, 1.1, 8.7, 32]);
    },
  },
  {
    // The seller steps back
    at: 46.05,
    run(g, t) {
      gate(g);
      g.put(g.jar.group, [-1.42, 0.06, 8.95], 0, 0.2, 0, 0.9);
      g.jar.set({ open: 0, glow: 0 });
      const b = smooth(46.6, 47.4, t);
      const hop = Math.abs(Math.sin(b * PI * 2)) * 0.05;
      g.seller.at(lerp(-0.9, -0.42, b), lerp(8.75, 8.35, b), -0.55, hop);
      const up = smooth(46.35, 46.7, t);
      const wag = Math.sin(t * 13) * 0.05 * up;
      g.act(g.seller, { L: [0.25 + wag, lerp(0, 0.36, up), 0.34], R: [-0.25 + wag, lerp(0, 0.36, up), 0.34], curl: 0.02, brow: 0.8, lids: 0, mouth: 0.25 * up, smile: -0.2, lean: -0.14 * b, yaw: Math.sin(t * 8) * 0.16 * up, gaze: [-0.25, -0.1] }, 2);
      g.H.at(-2.05, 9.3, 2.0);
      g.act(g.H, { ...ARMS.rest, brow: 0.6, smile: 0.2, mouth: 0.1 }, 1);
      g.shoot([46.05, -1.3, 1.3, 12.0, -0.85, 1.05, 8.6, 34], [47.95, -1.25, 1.25, 12.2, -0.75, 1.05, 8.6, 34]);
    },
  },
  {
    // "The land and everything inside it": the jar goes back and forth
    at: 47.88,
    run(g, t) {
      gate(g);
      // Each shove: he wins, then the other
      const w = smooth(48.3, 48.75, t) - smooth(49.35, 49.75, t) + smooth(50.1, 50.5, t) - smooth(50.95, 51.3, t) * 0.5;
      const x = lerp(-1.18, -1.72, w);
      const c = V(x, 0.62 + 0.05 * Math.abs(Math.sin(w * PI)), 8.85);
      g.put(g.jar.group, c, 0, 0, (0.5 - w) * 0.24, 0.88);
      g.jar.set({ open: 0, glow: 0 });
      g.H.at(-2.12, 8.62, R90 - 0.5);
      g.grab(g.H, { lean: lerp(0.24, -0.08, w), brow: lerp(-0.35, 0.8, w), mouth: w > 0.6 ? 0.35 : 0.15, smile: -0.1, gaze: [0.1, 0], curl: 0.3 }, V(x - 0.24, 0.98, 9.02), V(x - 0.24, 0.92, 8.92), 1);
      g.seller.at(-0.7, 8.62, L90 + 0.5);
      g.grab(g.seller, { lean: lerp(-0.08, 0.24, w), brow: lerp(0.6, -0.3, w), mouth: t < 51.4 ? talk(t) : 0.1, smile: 0.1, gaze: [-0.1, 0], curl: 0.3 }, V(x + 0.24, 0.92, 8.92), V(x + 0.24, 0.98, 9.02), 2);
      g.goat.at(-3.15, 8.4, 0.7, t, false);
      g.shoot([47.88, -1.4, 1.4, 14.5, -1.42, 1.06, 8.7, 37], [52.0, -1.4, 1.32, 13.7, -1.42, 1.04, 8.7, 37]);
    },
  },
  {
    // Neither will have it
    at: 51.95,
    run(g, t) {
      gate(g, [0.4, 0.8, 0.85]);
      g.put(g.jar.group, [GX, 0.05, 9.1], 0, 0, 0, 1);
      g.jar.set({ open: 0, glow: 0 });
      const peek = bump(53.6, 54.6, t);
      const peek2 = bump(54.3, 55.4, t);
      g.H.at(GX - 0.74, 9.0, L90 + 0.75);
      g.act(g.H, { sit: 1, ...ARMS.cross, brow: -0.6, lids: 0.24, smile: -0.7, yaw: peek * 0.75, gaze: [peek * 0.4, 0] }, 1);
      g.seller.at(GX + 0.74, 9.0, R90 - 0.75);
      g.act(g.seller, { sit: 1, ...ARMS.cross, brow: -0.6, lids: 0.24, smile: -0.7, yaw: -peek2 * 0.75, gaze: [-peek2 * 0.4, 0] }, 2);
      const h = smooth(52.6, 53.9, t);
      g.hens[1].at(lerp(GX + 2.6, GX + 0.12, h), 9.75, lerp(L90, PI - 0.4, smooth(53.7, 54.1, t)), t);
      g.shoot([51.95, GX + 0.1, 1.5, 16.0, GX, 1.05, 8.8, 38], [55.95, GX, 1.2, 14.9, GX, 0.9, 8.8, 37]);
    },
  },
  {
    // Into the wise elder's majlis
    at: 55.9,
    run(g, t, s) {
      const open = smooth(55.9, 56.7, t);
      hall(g, open);
      const z = lerp(6.4, 1.5, smooth(-0.6, 4.1, s));
      const w = { walk: t * 7.6, walkAmt: 0.6 } as const;
      const j = V(0, 0.42 + 0.03 * Math.abs(Math.sin(t * 7.6)), z - 0.1);
      g.put(g.jar.group, j, 0, PI, 0, 0.95);
      g.jar.set({ open: 0, glow: 0 });
      g.H.at(-0.56, z, PI - 0.12);
      g.grab(g.H, { ...w, brow: 0.5, smile: 0.1, yaw: -0.1 }, null, j.clone().add(V(-0.3, 0.42, 0)), 1);
      g.H.root.updateMatrixWorld(true);
      g.seller.at(0.56, z, PI + 0.12);
      g.grab(g.seller, { ...w, walk: t * 7.6 + 0.6, brow: 0.5, smile: 0.1, yaw: 0.1 }, j.clone().add(V(0.3, 0.42, 0)), null, 2);
      elder(g, { ...ARMS.lap });
      g.shoot([55.9, 0.75, 1.75, -4.45, 0.1, 1.2, 3.5, 44], [59.65, 0.55, 1.6, -4.3, 0.05, 1.0, 1.0, 42]);
    },
  },
  {
    // The elder listens
    at: 59.6,
    run(g, t) {
      hall(g, 1);
      const a = t < 60.8;
      petition(
        g,
        { mouth: a ? talk(t) : 0, R: [-0.24, 0.3 + 0.12 * Math.sin(t * 6), 0.34], L: [0.12, 0.1, 0.3], yaw: a ? 0.1 : 0.5, brow: 0.3 },
        { mouth: a ? 0 : talk(t), L: [0.24, 0.3 + 0.12 * Math.sin(t * 5.4 + 1), 0.34], R: [-0.12, 0.1, 0.3], yaw: a ? -0.5 : -0.1, brow: 0.3 },
      );
      elder(g, { ...ARMS.lap, gaze: [lerp(-0.3, 0.3, smooth(60.6, 60.95, t)), -0.12], yaw: lerp(-0.2, 0.2, smooth(60.6, 60.95, t)), pitch: 0.06 + 0.05 * Math.sin(t * 3.2), smile: 0.15 });
      g.shoot([59.6, 0.25, 1.75, 2.9, 0, 0.98, -2.2, 38], [62.05, 0.1, 1.6, 2.3, 0, 1.0, -2.3, 37]);
    },
  },
  {
    // A soft smile at their honesty
    at: 62.0,
    run(g, t) {
      hall(g, 1, true);
      const sm = smooth(62.1, 63.0, t);
      elder(g, { L: [0.1, 0.06, 0.3], R: [lerp(-0.08, -0.05, sm), lerp(0.02, 0.24, sm), 0.27], smile: lerp(0.1, 1, sm), mouth: 0.24 * sm, lids: lerp(0.08, 0.2, sm), brow: lerp(0.1, 0.65, sm), tilt: 0.09 * sm, pitch: 0.05 + 0.06 * bump(63.0, 64.0, t), gaze: [0.18 * Math.sin((t - 62) * 1.7), -0.12] });
      g.shoot([62.0, 0.45, 1.2, 0.05, 0.02, 1.02, -2.75, 30], [64.7, 0.32, 1.14, -0.45, 0.02, 1.03, -2.75, 30]);
    },
  },
  {
    // "Do you have children?"
    at: 64.68,
    run(g, t) {
      hall(g, 1);
      const ask = smooth(64.7, 65.05, t);
      elder(g, { mouth: t < 65.95 ? talk(t) * 0.8 : 0, L: [lerp(0.1, 0.3, ask), lerp(0.06, 0.26, ask), 0.33], R: [lerp(-0.08, -0.3, ask), lerp(0.02, 0.26, ask), 0.33], curl: 0.08, smile: 0.7, brow: 0.8, tilt: 0.08, gaze: [t < 66.2 ? -0.22 : 0.22, -0.12], yaw: lerp(-0.12, 0.14, smooth(66.1, 66.4, t)) });
      petition(g, { ...ARMS.lap, yaw: 0.05 }, { ...ARMS.lap, yaw: -0.05 });
      g.shoot([64.68, -0.15, 1.35, 1.35, 0, 1.0, -2.4, 36], [67.65, -0.05, 1.28, 0.9, 0, 1.02, -2.4, 35]);
    },
  },
  {
    // A son; a daughter
    at: 67.6,
    run(g, t) {
      hall(g, 1);
      const son = 67.95;
      const girl = 69.35;
      const pan = smooth(68.7, 69.15, t);
      petition(
        g,
        { smile: 1, brow: 0.5, mouth: t > 67.7 && t < 68.6 ? talk(t) * 0.7 : 0.1, R: [-0.36, 0.3, 0.2], L: [0.08, 0.05, 0.28], yaw: -0.3 * smooth(67.9, 68.3, t), curl: 0.1 },
        { smile: 1, brow: 0.5, mouth: t > 69 && t < 70.3 ? talk(t) * 0.7 : 0.1, L: [0.36, 0.3, 0.2], R: [-0.08, 0.05, 0.28], yaw: 0.3 * smooth(69.2, 69.6, t), curl: 0.1 },
      );
      if (t > son) {
        const k = pop(t, son);
        g.groom.at(-1.3, -0.15, PI - 0.25);
        g.groom.root.scale.setScalar(0.97 * Math.max(0.05, k));
        g.act(g.groom, { smile: 1, brow: 0.5, R: [-0.28, 0.5 + 0.08 * Math.sin(t * 10), 0.2], curl: 0.05, mouth: 0.2 }, 3);
      }
      if (t > girl) {
        const k = pop(t, girl);
        g.bride.at(1.3, -0.15, PI + 0.25);
        g.bride.root.scale.setScalar(0.93 * Math.max(0.05, k));
        g.act(g.bride, { smile: 0.9, brow: 0.5, tilt: 0.1, L: [0.05, 0.12, 0.3], R: [-0.05, 0.12, 0.3], lids: 0.2, gaze: [0.2, -0.1] }, 4);
      }
      g.burst(V(-1.3, 0.8, -0.3), t - son, 0.9, 1);
      g.burst(V(1.3, 0.8, -0.3), t - girl, 0.9, 1);
      const x = lerp(-1.02, 1.02, pan);
      g.shoot([67.6, x * 0.6, 1.25, -4.3, x, 0.92, -0.6, 32], [70.8, x * 0.6, 1.25, -4.15, x, 0.92, -0.6, 32]);
    },
  },
  {
    // "Then marry them"
    at: 70.75,
    run(g, t) {
      hall(g, 1, true);
      const join = smooth(71.05, 71.6, t);
      const nod = bump(72.0, 72.6, t);
      elder(g, { L: [lerp(0.34, 0.035, join), 0.27, lerp(0.28, 0.36, join)], R: [lerp(-0.34, -0.035, join), 0.27, lerp(0.28, 0.36, join)], curl: lerp(0.1, 0.5, join), mouth: t < 71.95 ? talk(t) : 0, smile: 0.9, brow: 0.7, pitch: 0.02 + nod * 0.14, lids: 0.1 + nod * 0.3, gaze: [0, -0.1] });
      g.burst(V(0, 0.8, -2.3), t - 71.6, 0.55, 0.6);
      g.shoot([70.75, 0.12, 1.2, 0.4, 0, 0.98, -2.7, 31], [73.05, 0.05, 1.15, -0.15, 0, 0.98, -2.7, 31]);
    },
  },
  {
    // "And let this gold bless their home"
    at: 73.0,
    run(g, t) {
      hall(g, 1);
      const open = smooth(73.2, 73.8, t);
      const joy = smooth(73.6, 74.1, t);
      petition(
        g,
        { smile: joy, brow: 0.8, mouth: 0.4 * joy, lids: 0, yaw: lerp(0.5, 0.35, joy), L: [0.3, 0.1 + 0.35 * joy, 0.25], R: [-0.3, 0.1 + 0.35 * joy, 0.2], curl: 0.05 },
        { smile: joy, brow: 0.8, mouth: 0.4 * joy, lids: 0, yaw: lerp(-0.5, -0.35, joy), L: [0.3, 0.1 + 0.35 * joy, 0.2], R: [-0.3, 0.1 + 0.35 * joy, 0.25], curl: 0.05 },
        open,
        1.1,
      );
      g.groom.at(0.33, 0.15, PI + 0.35);
      g.act(g.groom, { smile: 1, brow: 0.5, yaw: 0.25, L: [0.1, 0.1, 0.3], R: [-0.1, 0.1, 0.3], gaze: [0.25, -0.05] }, 3);
      g.bride.at(-0.33, 0.15, PI - 0.35);
      g.act(g.bride, { smile: 0.9, brow: 0.5, yaw: -0.2, lids: 0.18, L: [0.06, 0.12, 0.31], R: [-0.06, 0.12, 0.31], tilt: 0.08, gaze: [-0.2, -0.15] }, 4);
      g.burst(V(0, 0.75, -0.95), t - 73.5, 1.2, 1.3);
      g.motes("gold", open, V(0, 0.1, -0.9), 1.3);
      g.shoot([73.0, 0.35, 1.45, -4.4, 0, 0.82, -0.5, 37], [75.7, 0.1, 1.3, -4.1, 0, 0.88, -0.4, 37]);
    },
  },
  {
    // Lanterns wake across the courtyard
    at: 75.62,
    run(g, t) {
      feast(g, 9);
      const wave = smooth(75.9, 78.0, t) * 1.25;
      g.strings(g.courtLights, (u) => smooth(u - 0.05, u + 0.12, wave));
      g.groom.at(-0.34, -1.75, 0.3);
      g.act(g.groom, { ...happy, L: [0.2, 0.05, 0.25] }, 3);
      g.bride.at(0.34, -1.75, -0.3);
      g.act(g.bride, { ...happy, ...{ L: [0.06, 0.12, 0.31], R: [-0.06, 0.12, 0.31] } }, 4);
      g.H.at(-1.15, -1.45, 0.4);
      g.act(g.H, clapping(t, 0), 1);
      g.seller.at(1.15, -1.45, -0.4);
      g.act(g.seller, clapping(t, 1), 2);
      const ring: [number, number][] = [[-2.3, -0.5], [2.3, -0.6], [-2.6, 0.8], [2.6, 0.7], [-2.1, 2.1], [2.2, 2.2], [-3.4, -1.4], [3.4, -1.5]];
      ring.forEach(([x, z], i) => {
        const f = g.folk[i];
        f.at(x, z, faceTo(x, z, 0, -1.4));
        g.act(f, clapping(t, i + 2), i);
      });
      g.goat.at(-1.55, 0.4, 0.9, t);
      g.shoot([75.62, 0, 5.3, 9.4, 0, 2.2, -3, 44], [77.4, 0, 3.4, 8.3, 0, 1.75, -2.5, 43], [78.75, 0, 2.2, 7.3, 0, 1.5, -2, 42]);
    },
  },
  {
    // Two families become one
    at: 78.7,
    run(g, t) {
      feast(g, 6);
      g.strings(g.courtLights, () => 1);
      const join = smooth(79.8, 80.45, t);
      const mid = V(0, 0.86, -1.32);
      g.groom.at(-0.31, -1.6, 0.45);
      g.grab(g.groom, { smile: 1, brow: 0.5, mouth: 0.12, yaw: 0.25, gaze: [0.25, 0], R: [-0.25, -0.06, 0.12] }, V(-0.13, 0.76, -1.3).lerp(mid.clone().add(V(-0.03, 0, 0)), join), null, 3);
      g.bride.at(0.31, -1.6, -0.45);
      g.grab(g.bride, { smile: 1, brow: 0.5, lids: 0.16, yaw: -0.2, tilt: 0.07, gaze: [-0.25, -0.05], L: [0.16, 0.08, 0.28] }, null, V(0.16, 0.76, -1.3).lerp(mid.clone().add(V(0.03, 0.01, 0.02)), join), 4);
      g.H.at(-0.98, -1.75, 0.35);
      g.act(g.H, { ...clapping(t, 0), yaw: 0.2 }, 1);
      g.seller.at(0.98, -1.75, -0.35);
      g.act(g.seller, { ...clapping(t, 1.4), yaw: -0.2 }, 2);
      g.elder.at(0, -2.62, 0, 0.0);
      g.act(g.elder, { ...ARMS.rest, smile: 1, brow: 0.4, lids: 0.25 }, 5);
      g.folk[3].at(-1.62, -2.2, 0.5);
      g.act(g.folk[3], clapping(t, 3), 3);
      g.folk[7].at(1.62, -2.2, -0.5);
      g.act(g.folk[7], clapping(t, 4), 4);
      g.show(g.feathers.mesh);
      g.fluff(t, 0.55, V(0, 0.3, -1.2), 0.15);
      g.burst(V(0, 0.85, -1.25), t - 80.45, 0.8, 0.8);
      g.shoot([78.7, 0.35, 1.5, 4.3, 0, 1.3, -1.7, 36], [81.25, 0.05, 1.4, 3.3, 0, 1.22, -1.7, 35]);
    },
  },
  {
    // The rest goes to those in need
    at: 81.2,
    run(g, t) {
      g.show(g.court.group, g.court.gate);
      g.court.frontWall.visible = false;
      g.mood("feast", GX, 8.6, 6);
      g.strings(g.gateLights, () => 1);
      g.put(g.bench, [GX, 0, 8.6]);
      g.put(g.jar.group, [GX, 0.46, 8.55], 0, 0, 0, 0.8);
      g.jar.set({ open: 1, glow: 0.8, t, lidAt: V(0.05, -0.02, -0.45) });
      g.put(g.basket, [GX + 0.5, 0.46, 8.6]);
      const give = smooth(81.3, 81.8, t);
      const palm = V(GX - 0.5, 0.82, 9.15);
      const c = V(GX - 0.42, 1.1, 8.75).lerp(palm, give);
      g.H.at(GX - 0.5, 8.05, 0.1);
      g.grab(g.H, { smile: 1, brow: 0.4, lean: 0.24, pitch: 0.14, gaze: [0, -0.25], curl: 0.5, mouth: 0.15 }, null, c.clone().add(V(0, 0.05, -0.05)), 1);
      g.put(g.alms, c.clone().add(V(0, 0.01, 0.04)), 0.5, t * 2);
      const child = g.girls[0];
      child.at(GX - 0.62, 9.6, PI - 0.55);
      g.grab(child, { smile: 1, brow: 0.8, pitch: -0.25, mouth: 0.25, curl: 0.1 }, V(GX - 0.5, 0.72, 9.25), V(GX - 0.4, 0.7, 9.28), 6);
      g.seller.at(GX + 0.5, 8.05, -0.1);
      const loaf = smooth(82.1, 82.6, t);
      g.grab(g.seller, { smile: 1, brow: 0.4, lean: 0.2, pitch: 0.12, gaze: [0, -0.25], curl: 0.3 }, V(GX + 0.62, 0.72, 8.6).lerp(V(GX + 0.75, 0.92, 9.0), loaf), null, 2);
      const f = g.folk[1];
      f.at(GX + 1.0, 9.55, PI + 0.6);
      g.grab(f, { smile: 1, brow: 0.6, curl: 0.1 }, null, V(GX + 0.82, 0.9, 9.2), 3);
      g.girls[1].at(GX - 1.2, 9.2, PI - 0.9);
      g.act(g.girls[1], { ...happy, lift: 0.06 * Math.abs(Math.sin(t * 8)), L: [0.3, 0.5, 0.15], R: [-0.3, 0.5, 0.15], curl: 0.05 }, 5);
      g.motes("gold", 0.6, V(GX, 0.5, 8.55), 0.8);
      g.shoot([81.2, GX + 0.45, 2.0, 14.9, GX, 0.95, 8.6, 37], [83.25, GX + 0.15, 1.9, 14.4, GX, 0.95, 8.6, 37]);
    },
  },
  {
    // Hidden gold becomes a lasting blessing: an olive grows from the jar
    at: 83.2,
    run(g, t) {
      grove(g);
      g.grove.behind.visible = false;
      g.mood("golden", 0, 0, 8);
      const J = V(0.25, 0, 1.3);
      g.put(g.jar.group, J, 0, 0, 0, 1);
      const grow = smooth(84.4, 87.2, t);
      g.jar.set({ open: 1, glow: 0.7 - 0.3 * grow, spill: true, t, lidAt: V(0.5, 0.13, 0.12) });
      if (grow > 0.001) {
        const k = 0.52 * grow * (1 + 0.04 * Math.sin(grow * PI));
        g.put(g.sapling, J.clone().add(V(0, 0.64, 0)), Math.sin(t * 1.2) * 0.012, grow * 1.2, Math.sin(t * 0.9) * 0.015, k);
      }
      g.burst(J.clone().add(V(0, 0.8, 0)), t - 84.5, 1.1, 1.2);
      g.motes("gold", 1, J.clone(), 1.5);
      const w = smooth(85.6, 87.6, t);
      const face = (x: number, z: number) => faceTo(x, z, 0.25, 1.9);
      const stand = (a: Actor, x: number, z: number, p: Pose, k: number) => {
        a.at(x, z, face(x, z));
        g.act(a, { smile: 1, brow: 0.4, mouth: 0.18, gaze: [0, -0.1], ...p }, k);
      };
      stand(g.H, -0.95, -0.1, { L: [0.2, 0.12, 0.3], R: [-0.28, 0.0, 0.1] }, 1);
      stand(g.seller, 1.45, -0.1, { R: [-0.2, 0.12, 0.3], L: [0.28, 0.0, 0.1] }, 2);
      stand(g.groom, -0.12, -0.75, { L: [0.2, 0.02, 0.2] }, 3);
      stand(g.bride, 0.6, -0.75, { L: [0.06, 0.12, 0.31], R: [-0.06, 0.12, 0.31], lids: 0.15 }, 4);
      stand(g.girls[0], -0.62, 0.75, { L: [0.3, 0.5, 0.15], R: [-0.3, 0.5, 0.15], curl: 0.05, lift: 0.05 * Math.abs(Math.sin(t * 7)) }, 5);
      stand(g.girls[1], 1.12, 0.8, { L: [0.05, 0.25, 0.3], R: [-0.05, 0.25, 0.3], lift: 0.05 * Math.abs(Math.sin(t * 7 + 1)) }, 6);
      g.goat.at(1.95, 0.75, -0.8, t, w > 0);
      if (t > 86) g.flock(-7, 7, -20, (t - 86) * 2.4);
      g.shoot([83.2, 0.4, 1.2, 3.9, 0.25, 0.66, 1.2, 35], [84.4, 0.36, 1.15, 3.7, 0.25, 0.78, 1.2, 36], [86.4, 0.3, 1.35, 5.9, 0.25, 1.2, 0.6, 39], [90, 0.25, 1.75, 7.9, 0.25, 1.62, 0, 41]);
    },
  },
];

