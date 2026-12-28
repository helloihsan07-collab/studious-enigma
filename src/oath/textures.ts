import * as THREE from "three";
import { canvasTexture, mulberry32 } from "../jar/util";

// Procedural textures for "You First": stepped kilims, cushions, adobe, foliage.

export type KilimScheme = "red" | "yellow" | "blue" | "teal" | "white" | "green";
const SCHEMES: Record<KilimScheme, { field: string; band: string; edge: string; dia: string[] }> = {
  red: { field: "#d8402a", band: "#eda92f", edge: "#1f4fae", dia: ["#f6ead0", "#1f4fae", "#f6ead0", "#19a0a4", "#eda92f"] },
  yellow: { field: "#eba42a", band: "#f6ead0", edge: "#d8402a", dia: ["#1f4fae", "#f6ead0", "#19a0a4", "#d8402a", "#f6ead0"] },
  blue: { field: "#1f55b8", band: "#f6ead0", edge: "#d8402a", dia: ["#f6ead0", "#eda92f", "#d8402a", "#f6ead0", "#19a0a4"] },
  teal: { field: "#128c94", band: "#f6ead0", edge: "#d8402a", dia: ["#f6ead0", "#eda92f", "#1f4fae", "#f6ead0", "#d8402a"] },
  white: { field: "#efe3c8", band: "#7a2a20", edge: "#2a2320", dia: ["#7a2a20", "#efe3c8", "#2a2320", "#efe3c8", "#b5562e"] },
  green: { field: "#5b6b2f", band: "#f0dfb8", edge: "#5a2a1e", dia: ["#f0dfb8", "#c8472c", "#eda92f", "#5a2a1e", "#f0dfb8"] },
};

/** A stepped-diamond kilim, drawn on a coarse weave grid so every edge is stair-stepped. */
export function kilim(scheme: KilimScheme, cols = 120, rows = 76, medallions = 2): THREE.CanvasTexture {
  const s = SCHEMES[scheme];
  const small = document.createElement("canvas");
  small.width = cols;
  small.height = rows;
  const g = small.getContext("2d")!;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const e = Math.min(x, y, cols - 1 - x, rows - 1 - y);
      const along = x < y && x < rows - 1 - y ? y : e === Math.min(y, rows - 1 - y) ? x : y;
      let c = s.field;
      if (e < 3) c = s.edge;
      else if (e < 8) c = (e - 3) > Math.abs(((along + 4) % 8) - 4) + 0.5 ? s.edge : "#f6ead0";
      else if (e < 9) c = s.edge;
      else if (e < 15) {
        const k = Math.abs((along % 10) - 5) + Math.abs(e - 11.5);
        c = k < 2 ? "#19a0a4" : k < 3.4 ? "#f6ead0" : s.band;
      } else if (e < 16) c = "#f6ead0";
      else {
        const cw = (cols - 32) / medallions;
        const lx = (x - 16) % cw;
        const d = Math.floor((Math.abs(lx - cw / 2) * (rows - 34)) / cw + Math.abs(y - rows / 2 + 0.5));
        const R = (rows - 34) / 2 + 1;
        if (d < R) {
          const b = Math.floor(((R - d) / R) * 6.2);
          c = b === 0 ? "#f6ead0" : s.dia[Math.min(4, b - 1)];
        } else if ((x * 7 + y * 13) % 97 === 0) c = s.band;
      }
      g.fillStyle = c;
      g.fillRect(x, y, 1, 1);
    }
  }
  const px = 8;
  const c = document.createElement("canvas");
  c.width = cols * px;
  c.height = rows * px;
  const o = c.getContext("2d")!;
  o.imageSmoothingEnabled = false;
  o.drawImage(small, 0, 0, c.width, c.height);
  const r = mulberry32(cols + rows);
  for (let y = 0; y < c.height; y += 3) {
    o.fillStyle = r() < 0.5 ? "rgba(40,15,5,0.10)" : "rgba(255,240,210,0.08)";
    o.fillRect(0, y, c.width, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function cushionTexture(kind: "orange" | "teal", v: number): THREE.CanvasTexture {
  const P = kind === "orange" ? ["#e2702a", "#f0a92c", "#b8321f", "#f6e6c2", "#1f4fae"] : ["#0f8f86", "#12a89a", "#0b5f6e", "#eef0dc", "#e0b040"];
  return canvasTexture(256, (g, s) => {
    g.fillStyle = P[v % 2];
    g.fillRect(0, 0, s, s);
    if (v === 0) {
      for (let row = 0; row < 7; row++) {
        g.strokeStyle = P[[2, 3, 4, 3, 2, 3, 4][row]];
        g.lineWidth = 11;
        g.beginPath();
        for (let x = -16; x <= s + 16; x += 16) g.lineTo(x, row * 38 + 14 + ((x / 16) % 2 ? 12 : -8));
        g.stroke();
      }
    } else if (v === 1) {
      for (let i = 0; i < 2; i++)
        for (let k = 4; k > 0; k--) {
          g.fillStyle = P[[3, 2, 3, 4][k - 1]];
          const cx = 64 + i * 128;
          const r = k * 15;
          g.beginPath();
          g.moveTo(cx, 128 - r * 1.7);
          g.lineTo(cx + r, 128);
          g.lineTo(cx, 128 + r * 1.7);
          g.lineTo(cx - r, 128);
          g.fill();
        }
      g.fillStyle = P[2];
      g.fillRect(0, 0, s, 16);
      g.fillRect(0, s - 16, s, 16);
    } else {
      for (let y = 0; y < s; y += 32) {
        g.fillStyle = P[[2, 3, 1, 4][(y / 32) % 4]];
        g.fillRect(0, y, s, 14);
        g.fillStyle = P[3];
        for (let x = (y / 32) % 2 ? 8 : 24; x < s; x += 32) {
          g.beginPath();
          g.arc(x, y + 23, 5, 0, 7);
          g.fill();
        }
      }
    }
    g.strokeStyle = P[4];
    g.lineWidth = 7;
    g.strokeRect(3, 3, s - 6, s - 6);
  });
}

function blotches(g: CanvasRenderingContext2D, s: number, seed: number, cols: string[], n: number, a: number, b: number, alpha: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * s;
    const y = r() * s;
    const w = a + r() * (b - a);
    const c = cols[Math.floor(r() * cols.length)];
    for (const ox of [-s, 0, s])
      for (const oy of [-s, 0, s]) {
        if (x + ox < -b || x + ox > s + b || y + oy < -b || y + oy > s + b) continue;
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, w);
        gr.addColorStop(0, c);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = alpha;
        g.fillStyle = gr;
        g.fillRect(x + ox - w, y + oy - w, w * 2, w * 2);
      }
  }
  g.globalAlpha = 1;
}

/** Warm adobe plaster with streaks and patches of exposed brick. Tiles every 6 m. */
export const adobe = (base = "#e2c08c", seed = 5, bricks = 7) =>
  canvasTexture(1024, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    blotches(g, s, seed, ["#d2aa74", "#f6e2bc", "#dcb984"], 90, 40, 190, 0.24);
    const r = mulberry32(seed + 9);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? "rgba(120,80,40,0.035)" : "rgba(255,240,205,0.05)";
      g.fillRect(r() * s, r() * s, 2 + r() * 4, 20 + r() * 90);
    }
    for (let p = 0; p < bricks; p++) {
      const cx = 90 + r() * (s - 180);
      const cy = 90 + r() * (s - 180);
      const rx = 40 + r() * 55;
      const ry = 30 + r() * 60;
      for (let y = -ry; y < ry; y += 15)
        for (let x = -rx; x < rx; x += 32) {
          const ox = Math.round(y / 15) % 2 ? 16 : 0;
          if (((x + ox) / rx) ** 2 + (y / ry) ** 2 > 0.55 + r() * 0.5) continue;
          g.fillStyle = "#b08557";
          g.fillRect(cx + x + ox - 1, cy + y - 1, 30, 14);
          g.fillStyle = ["#d3a06a", "#c78e5a", "#deb07c"][Math.floor(r() * 3)];
          g.fillRect(cx + x + ox + 1, cy + y, 27, 11);
        }
    }
  });

export const dirt = () =>
  canvasTexture(1024, (g, s) => {
    g.fillStyle = "#e6c794";
    g.fillRect(0, 0, s, s);
    blotches(g, s, 31, ["#cda36a", "#f4dcae", "#d8b27a"], 130, 30, 170, 0.28);
    const r = mulberry32(8);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = ["rgba(120,82,44,0.35)", "rgba(250,228,180,0.4)", "rgba(150,110,66,0.3)"][Math.floor(r() * 3)];
      const w = 1 + r() * 3;
      g.fillRect(r() * s, r() * s, w, w);
    }
  });

export const timber = (base = "#7a4a28") =>
  canvasTexture(256, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    const r = mulberry32(3);
    for (let i = 0; i < 140; i++) {
      g.fillStyle = r() < 0.6 ? "rgba(35,16,6,0.22)" : "rgba(220,160,100,0.13)";
      g.fillRect(0, r() * s, s, 1 + r() * 3);
    }
  });

export const stripes = (a: string, b: string, n = 8) =>
  canvasTexture(128, (g, s) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect((i * s) / n, 0, s / n + 1, s);
    }
  });

/** One card holding a spray of lobed leaves, alpha-masked. */
export const leafSpray = (hues: string[]) =>
  canvasTexture(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    const r = mulberry32(12);
    for (let i = 0; i < 15; i++) {
      const a = r() * 7;
      const d = r() * 78;
      g.save();
      g.translate(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d);
      g.rotate(r() * 7);
      g.fillStyle = hues[i % hues.length];
      g.beginPath();
      for (let k = 0; k <= 20; k++) {
        const t = (k / 20) * Math.PI * 2;
        const q = 30 + 11 * Math.cos(t * 5);
        g.lineTo(Math.cos(t) * q, Math.sin(t) * q);
      }
      g.fill();
      g.strokeStyle = "rgba(225,240,150,0.55)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-26, 0);
      g.lineTo(34, 0);
      g.stroke();
      g.restore();
    }
  });

export const palmFrond = () =>
  canvasTexture(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 34; i++) {
      const x = 6 + i * 7;
      const L = 92 * Math.sin(Math.min(1, (i + 5) / 14) * 1.5) * (1 - i / 44);
      for (const d of [-1, 1]) {
        g.strokeStyle = i % 2 ? "#6d8f35" : "#86a748";
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x, s / 2);
        g.lineTo(x + 28, s / 2 + d * L);
        g.stroke();
      }
    }
    g.fillStyle = "#a39a50";
    g.fillRect(0, s / 2 - 3, s - 12, 6);
  });

/** The mischievous shadow imp on the wall; grin and eyes are cut out of the silhouette. */
export const impTexture = () =>
  canvasTexture(512, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = "#2c1c16";
    g.strokeStyle = "#2c1c16";
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.ellipse(256, 170, 74, 62, 0, 0, 7);
    g.fill();
    g.beginPath();
    g.ellipse(256, 322, 60, 84, 0, 0, 7);
    g.fill();
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(256 + d * 24, 122);
      g.quadraticCurveTo(256 + d * 92, 92, 256 + d * 70, 22);
      g.quadraticCurveTo(256 + d * 130, 90, 256 + d * 66, 150);
      g.fill();
      g.beginPath();
      g.moveTo(256 + d * 60, 160);
      g.lineTo(256 + d * 142, 138);
      g.lineTo(256 + d * 66, 200);
      g.fill();
      g.lineWidth = 26;
      g.beginPath();
      g.moveTo(256 + d * 40, 270);
      g.quadraticCurveTo(256 + d * 120, 290, 256 + d * 138, d > 0 ? 210 : 226);
      g.stroke();
      g.lineWidth = 9;
      for (const f of [-0.5, 0, 0.5]) {
        g.beginPath();
        g.moveTo(256 + d * 138, d > 0 ? 210 : 226);
        g.lineTo(256 + d * (138 + Math.sin(f) * 40), (d > 0 ? 210 : 226) - 38);
        g.stroke();
      }
      g.lineWidth = 26;
      g.beginPath();
      g.moveTo(256 + d * 26, 384);
      g.lineTo(256 + d * 48, 462);
      g.lineTo(256 + d * 82, 470);
      g.stroke();
    }
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(206, 372);
    g.bezierCurveTo(120, 430, 60, 380, 92, 310);
    g.stroke();
    g.beginPath();
    g.moveTo(72, 322);
    g.lineTo(98, 268);
    g.lineTo(118, 326);
    g.fill();
    g.globalCompositeOperation = "destination-out";
    g.lineWidth = 9;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(256 + d * 28, 164, 14, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(206, 184);
    g.quadraticCurveTo(256, 206, 306, 184);
    g.quadraticCurveTo(256, 252, 206, 184);
    g.fill();
  });

export const featherTexture = () =>
  canvasTexture(64, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = "#fffdf6";
    g.beginPath();
    g.moveTo(4, 32);
    g.quadraticCurveTo(26, 8, 60, 28);
    g.quadraticCurveTo(34, 54, 4, 32);
    g.fill();
    g.strokeStyle = "#cfc6b4";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(2, 33);
    g.lineTo(58, 29);
    g.stroke();
  });

/** Puppet faces: painted on the front half of a u-wrapped cylinder (front centred at u = 0.5). */
export const puppetFace = (who: "man" | "wife" | "goat") =>
  canvasTexture(512, (g, s) => {
    const m = s / 2;
    g.fillStyle = who === "man" ? "#c23a22" : who === "wife" ? "#0f7a52" : "#efe6d6";
    g.fillRect(0, 0, s, s);
    if (who === "man") {
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i % 3 === 0 ? "#f0b43c" : i % 3 === 1 ? "#8e2316" : "#f6ead0";
        g.fillRect(i * 43, 0, 9, s);
      }
      g.fillStyle = "#1c120d";
      g.beginPath();
      g.ellipse(m, 225, 104, 118, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = who === "goat" ? "#efe6d6" : who === "man" ? "#a9683c" : "#e0a070";
    g.beginPath();
    g.ellipse(m, who === "man" ? 178 : 215, who === "man" ? 84 : 108, who === "man" ? 72 : 118, 0, 0, 7);
    g.fill();
    if (who === "wife") {
      g.strokeStyle = "#e6b33c";
      g.lineWidth = 15;
      g.stroke();
    }
    const ey = who === "man" ? 172 : 195;
    for (const d of [-1, 1]) {
      g.fillStyle = "#fff";
      g.beginPath();
      g.ellipse(m + d * 42, ey, 27, 30, 0, 0, 7);
      g.fill();
      g.fillStyle = "#15100e";
      g.beginPath();
      g.arc(m + d * 40, ey + 2, 18, 0, 7);
      g.fill();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(m + d * 40 + 6, ey - 5, 6, 0, 7);
      g.fill();
      g.strokeStyle = "#15100e";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(m + d * 20, ey - 42);
      g.quadraticCurveTo(m + d * 45, ey - 58, m + d * 70, ey - 40);
      g.stroke();
      if (who === "wife") {
        for (let k = 0; k < 3; k++) {
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(m + d * (58 + k * 4), ey - 18 + k * 9);
          g.lineTo(m + d * (78 + k * 3), ey - 32 + k * 13);
          g.stroke();
        }
        g.fillStyle = "rgba(235,95,80,0.75)";
        g.beginPath();
        g.arc(m + d * 66, 258, 17, 0, 7);
        g.fill();
      }
    }
    g.strokeStyle = "#c2332a";
    g.lineWidth = 9;
    g.beginPath();
    g.arc(m, who === "man" ? 226 : 262, 20, 0.25, Math.PI - 0.25);
    g.stroke();
  });
