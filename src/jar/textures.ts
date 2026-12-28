import * as THREE from "three";
import { canvasTexture, mulberry32 } from "./util";

// Hand-painted look procedural textures, drawn once on 2D canvases.

function speckle(g: CanvasRenderingContext2D, s: number, seed: number, colors: string[], count: number, size: [number, number]) {
  const r = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    const w = size[0] + r() * (size[1] - size[0]);
    g.globalAlpha = 0.25 + r() * 0.5;
    g.beginPath();
    g.ellipse(r() * s, r() * s, w, w * (0.5 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export const sandTexture = () =>
  canvasTexture(512, (g, s) => {
    g.fillStyle = "#d8b98a";
    g.fillRect(0, 0, s, s);
    speckle(g, s, 3, ["#c9a46f", "#e6cda3", "#b8915e", "#efdcb8"], 2600, [1, 5]);
    speckle(g, s, 4, ["#a8835a"], 120, [6, 18]);
  }, 14);

export const soilTexture = () =>
  canvasTexture(512, (g, s) => {
    g.fillStyle = "#8a6a48";
    g.fillRect(0, 0, s, s);
    speckle(g, s, 7, ["#6f5236", "#9c7a53", "#5d432b", "#a88a62"], 3200, [1, 6]);
    speckle(g, s, 8, ["#c8b38f", "#7a7460"], 160, [2, 5]);
    // Furrows.
    g.strokeStyle = "rgba(60,40,24,0.28)";
    g.lineWidth = 6;
    for (let y = 0; y < s; y += 42) {
      g.beginPath();
      for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.04 + y) * 4);
      g.stroke();
    }
  }, 10);

export const plasterTexture = (base = "#e7d3b1", seed = 11) =>
  canvasTexture(512, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    speckle(g, s, seed, ["#d6bf98", "#f1e2c6", "#cdb38a"], 900, [8, 40]);
    speckle(g, s, seed + 1, ["#b99c74"], 600, [1, 3]);
  }, 2);

export const terracottaTexture = () =>
  canvasTexture(512, (g, s) => {
    g.fillStyle = "#a9552f";
    g.fillRect(0, 0, s, s);
    speckle(g, s, 21, ["#94452a", "#bd6a3f", "#8a3d22"], 1400, [2, 10]);
    // Painted bands and a zig-zag frieze.
    g.fillStyle = "#3b2216";
    g.fillRect(0, s * 0.3, s, 10);
    g.fillRect(0, s * 0.42, s, 6);
    g.strokeStyle = "#3b2216";
    g.lineWidth = 5;
    g.beginPath();
    for (let x = 0; x <= s; x += 32) g.lineTo(x, s * 0.36 + ((x / 32) % 2 ? -14 : 14));
    g.stroke();
    g.fillStyle = "rgba(40,24,14,0.35)";
    g.fillRect(0, s * 0.8, s, s * 0.2);
  }, 1);

export const awningTexture = (a: string, b: string) =>
  canvasTexture(256, (g, s) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect((i * s) / 8, 0, s / 8, s);
    }
    g.fillStyle = "rgba(255,255,255,0.08)";
    for (let y = 0; y < s; y += 4) g.fillRect(0, y, s, 1);
  }, 1);

export const keffiyehTexture = () =>
  canvasTexture(256, (g, s) => {
    g.fillStyle = "#f3efe6";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "#b02a2a";
    g.lineWidth = 3;
    for (let i = 0; i < s; i += 16) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + s, s);
      g.stroke();
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i - s, s);
      g.stroke();
    }
  }, 2);

/** A Persian-style carpet: border bands, a central medallion and a diamond field. */
export const carpetTexture = (field: string, border: string, accent: string) =>
  canvasTexture(1024, (g, s) => {
    g.fillStyle = border;
    g.fillRect(0, 0, s, s);
    g.fillStyle = accent;
    g.fillRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92);
    g.fillStyle = border;
    g.fillRect(s * 0.07, s * 0.07, s * 0.86, s * 0.86);
    g.fillStyle = field;
    g.fillRect(s * 0.1, s * 0.1, s * 0.8, s * 0.8);
    g.strokeStyle = accent;
    g.globalAlpha = 0.5;
    g.lineWidth = 3;
    for (let i = -s; i < s * 2; i += 48) {
      g.beginPath();
      g.moveTo(i, s * 0.1);
      g.lineTo(i + s * 0.8, s * 0.9);
      g.stroke();
      g.beginPath();
      g.moveTo(i, s * 0.9);
      g.lineTo(i + s * 0.8, s * 0.1);
      g.stroke();
    }
    g.globalAlpha = 1;
    const c = s / 2;
    for (let k = 5; k > 0; k--) {
      g.fillStyle = k % 2 ? accent : border;
      g.beginPath();
      const r = k * s * 0.055;
      g.moveTo(c, c - r * 1.4);
      g.lineTo(c + r, c);
      g.lineTo(c, c + r * 1.4);
      g.lineTo(c - r, c);
      g.closePath();
      g.fill();
    }
    const r2 = mulberry32(5);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r2() < 0.5 ? accent : "#f0e0b8";
      g.globalAlpha = 0.6;
      const x = s * 0.04 + r2() * s * 0.92;
      const y = r2() < 0.5 ? s * 0.05 + r2() * s * 0.03 : s * 0.92 + r2() * s * 0.03;
      g.fillRect(x, y, 6, 6);
      g.fillRect(y, x, 6, 6);
    }
    g.globalAlpha = 1;
  }, 1);

export const tileTexture = () =>
  canvasTexture(512, (g, s) => {
    const n = 8;
    const w = s / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        g.fillStyle = (i + j) % 2 ? "#d9cbb0" : "#c7b08a";
        g.fillRect(i * w, j * w, w, w);
        g.fillStyle = "#2f6f7a";
        g.beginPath();
        g.moveTo(i * w + w / 2, j * w + w * 0.2);
        g.lineTo(i * w + w * 0.8, j * w + w / 2);
        g.lineTo(i * w + w / 2, j * w + w * 0.8);
        g.lineTo(i * w + w * 0.2, j * w + w / 2);
        g.closePath();
        g.fill();
      }
    }
    g.strokeStyle = "rgba(80,60,40,0.6)";
    g.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      g.beginPath();
      g.moveTo(i * w, 0);
      g.lineTo(i * w, s);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i * w);
      g.lineTo(s, i * w);
      g.stroke();
    }
  }, 6);

export const woodTexture = () =>
  canvasTexture(256, (g, s) => {
    g.fillStyle = "#6b4426";
    g.fillRect(0, 0, s, s);
    const r = mulberry32(9);
    for (let x = 0; x < s; x += 3) {
      g.fillStyle = r() < 0.5 ? "rgba(40,22,10,0.25)" : "rgba(150,100,60,0.18)";
      g.fillRect(x, 0, 2, s);
    }
    g.fillStyle = "rgba(30,16,8,0.5)";
    for (let x = 0; x < s; x += s / 4) g.fillRect(x, 0, 3, s);
  }, 1);

export function setRepeat(t: THREE.Texture, x: number, y = x): THREE.Texture {
  t.repeat.set(x, y);
  return t;
}
