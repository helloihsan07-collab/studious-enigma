import * as THREE from "three";
import { clamp01, fbm2, hash2, mix, mulberry32, noise2, smoothstep, worley2 } from "./noise";
import { TERRAIN_SIZE, terrainHeight } from "./world";

function dataTexture(data: Uint8Array, size: number, colorSpace: THREE.ColorSpace, repeat = 1): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = colorSpace;
  tex.wrapS = tex.wrapT = repeat === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface TerrainMaps {
  height: THREE.DataTexture;
  albedo: THREE.DataTexture;
  normal: THREE.DataTexture;
  roughness: THREE.DataTexture;
  heightMin: number;
  heightMax: number;
  /** Raw heights for CPU lookups (row 0 is v = 0). */
  heights: Float32Array;
  size: number;
}

/**
 * Bakes the terrain height field into textures. The height map drives GPU
 * displacement mapping; albedo, normal and roughness are procedural textures
 * derived from height, slope and layered noise.
 */
export function bakeTerrainMaps(size = 512): TerrainMaps {
  const heights = new Float32Array(size * size);
  let hMin = Infinity;
  let hMax = -Infinity;
  for (let j = 0; j < size; j++) {
    const v = j / (size - 1);
    const z = (0.5 - v) * TERRAIN_SIZE;
    for (let i = 0; i < size; i++) {
      const u = i / (size - 1);
      const x = (u - 0.5) * TERRAIN_SIZE;
      const h = terrainHeight(x, z);
      heights[j * size + i] = h;
      if (h < hMin) hMin = h;
      if (h > hMax) hMax = h;
    }
  }
  const range = hMax - hMin;
  const texel = TERRAIN_SIZE / (size - 1);
  const hData = new Uint8Array(size * size * 4);
  const nData = new Uint8Array(size * size * 4);
  const aData = new Uint8Array(size * size * 4);
  const rData = new Uint8Array(size * size * 4);
  const at = (i: number, j: number) => heights[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))];

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      const h = at(i, j);
      const hn = (h - hMin) / range;
      const hv = Math.round(hn * 255);
      hData[k] = hData[k + 1] = hData[k + 2] = hv;
      hData[k + 3] = 255;

      // Tangent-space normal: +u is world +x, +v is world -z.
      const dhdu = (at(i + 1, j) - at(i - 1, j)) / (2 * texel);
      const dhdv = (at(i, j + 1) - at(i, j - 1)) / (2 * texel);
      const n = new THREE.Vector3(-dhdu, -dhdv, 1).normalize();
      nData[k] = Math.round((n.x * 0.5 + 0.5) * 255);
      nData[k + 1] = Math.round((n.y * 0.5 + 0.5) * 255);
      nData[k + 2] = Math.round((n.z * 0.5 + 0.5) * 255);
      nData[k + 3] = 255;

      const slope = 1 - n.z; // 0 flat, ~0.3+ cliffs
      const u = i / (size - 1);
      const v = j / (size - 1);
      const x = (u - 0.5) * TERRAIN_SIZE;
      const z = (0.5 - v) * TERRAIN_SIZE;
      const grain = fbm2(x * 0.35, z * 0.35, 4, 91) * 0.5 + 0.5;
      const patches = fbm2(x * 0.05, z * 0.05, 3, 77) * 0.5 + 0.5;
      const cells = worley2(x * 0.22, z * 0.22, 5);

      // Layers: wet silt, sand, moss, meadow, rock, snow.
      const silt = [0.13, 0.12, 0.1];
      const sand = [0.55, 0.47, 0.34];
      const moss = [0.12, 0.22, 0.07];
      const meadow = [0.33, 0.36, 0.12];
      const rock = [0.36, 0.33, 0.3];
      const snow = [0.86, 0.88, 0.92];
      let c = silt;
      const blend = (a: number[], b: number[], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
      c = blend(c, sand, smoothstep(-0.8, 0.15, h));
      c = blend(c, moss, smoothstep(0.4, 1.6, h));
      c = blend(c, meadow, smoothstep(0.35, 0.75, patches) * smoothstep(1.2, 3, h));
      const rockiness = smoothstep(0.12, 0.3, slope + (grain - 0.5) * 0.12) + smoothstep(22, 32, h);
      c = blend(c, blend(rock, [0.26, 0.24, 0.23], smoothstep(0.1, 0.4, cells)), clamp01(rockiness));
      c = blend(c, snow, smoothstep(34, 40, h + grain * 4) * (1 - smoothstep(0.35, 0.55, slope)));
      const shade = 0.78 + grain * 0.44;
      aData[k] = Math.round(clamp01(c[0] * shade) * 255);
      aData[k + 1] = Math.round(clamp01(c[1] * shade) * 255);
      aData[k + 2] = Math.round(clamp01(c[2] * shade) * 255);
      aData[k + 3] = 255;

      const wet = 1 - smoothstep(-0.3, 0.5, h);
      const rough = clamp01(mix(0.92, 0.35, wet) - clamp01(rockiness) * 0.12 + (grain - 0.5) * 0.1);
      rData[k] = rData[k + 1] = rData[k + 2] = Math.round(rough * 255);
      rData[k + 3] = 255;
    }
  }

  const height = dataTexture(hData, size, THREE.NoColorSpace);
  height.minFilter = THREE.LinearFilter;
  height.generateMipmaps = false;
  return {
    height,
    albedo: dataTexture(aData, size, THREE.SRGBColorSpace),
    normal: dataTexture(nData, size, THREE.NoColorSpace),
    roughness: dataTexture(rData, size, THREE.NoColorSpace),
    heightMin: hMin,
    heightMax: hMax,
    heights,
    size,
  };
}

/** Tileable detail used to break up the terrain at close range. */
export function bakeDetailNormal(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const period = 8;
  const hAt = (i: number, j: number) => {
    const x = (((i % size) + size) % size) / size * period;
    const y = (((j % size) + size) % size) / size * period;
    // Periodic noise by sampling on a torus.
    const a = (x / period) * Math.PI * 2;
    const b = (y / period) * Math.PI * 2;
    return fbm2(Math.cos(a) * 2 + Math.cos(b) * 0.7, Math.sin(a) * 2 + Math.sin(b) * 0.7 + Math.cos(b) * 1.3, 4, 3);
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const dx = hAt(i + 1, j) - hAt(i - 1, j);
      const dy = hAt(i, j + 1) - hAt(i, j - 1);
      const n = new THREE.Vector3(-dx * 3, -dy * 3, 1).normalize();
      const k = (j * size + i) * 4;
      data[k] = (n.x * 0.5 + 0.5) * 255;
      data[k + 1] = (n.y * 0.5 + 0.5) * 255;
      data[k + 2] = (n.z * 0.5 + 0.5) * 255;
      data[k + 3] = 255;
    }
  }
  return dataTexture(data, size, THREE.NoColorSpace, 1);
}

/** Procedural bark: vertical fissures from stretched cellular noise. */
export function bakeBark(size = 256): { map: THREE.DataTexture; normal: THREE.DataTexture } {
  const h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const a = (i / size) * Math.PI * 2;
      const y = (j / size) * 6;
      // Wrap horizontally around the trunk.
      const cx = Math.cos(a) * 2.2;
      const cz = Math.sin(a) * 2.2;
      const fissure = worley2(cx * 1.8 + 11, y * 0.6 + cz * 1.8, 9);
      const fiber = noise2(cx * 7 + cz * 3, y * 0.9, 13) * 0.25;
      h[j * size + i] = clamp01(fissure * 1.2 + fiber);
    }
  }
  const map = new Uint8Array(size * size * 4);
  const nor = new Uint8Array(size * size * 4);
  const at = (i: number, j: number) => h[((j + size) % size) * size + ((i + size) % size)];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      const v = at(i, j);
      const tint = 0.55 + v * 0.6;
      map[k] = clamp01(0.24 * tint) * 255;
      map[k + 1] = clamp01(0.17 * tint) * 255;
      map[k + 2] = clamp01(0.12 * tint) * 255;
      map[k + 3] = 255;
      const n = new THREE.Vector3(-(at(i + 1, j) - at(i - 1, j)) * 4, -(at(i, j + 1) - at(i, j - 1)) * 4, 1).normalize();
      nor[k] = (n.x * 0.5 + 0.5) * 255;
      nor[k + 1] = (n.y * 0.5 + 0.5) * 255;
      nor[k + 2] = (n.z * 0.5 + 0.5) * 255;
      nor[k + 3] = 255;
    }
  }
  return { map: dataTexture(map, size, THREE.SRGBColorSpace, 1), normal: dataTexture(nor, size, THREE.NoColorSpace, 1) };
}

/**
 * Procedural leaf sprite. The alpha channel is a hard-edged leaf silhouette
 * that the foliage material cuts out with alphaTest (alpha masking), which
 * also masks the leaves' shadows.
 */
export function bakeLeaf(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / (size - 1) * 2 - 1; // -1..1 across
      const v = j / (size - 1); // 0 stem .. 1 tip
      const halfWidth = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.9) * 0.62;
      const serration = 0.035 * Math.sin(v * 44);
      const inside = Math.abs(u) < halfWidth + serration && v > 0.04;
      const stem = Math.abs(u) < 0.035 && v < 0.12;
      const vein = Math.abs(u) < 0.025 || Math.abs(Math.abs(u) - (v - 0.15) * 0.9 % 0.22) < 0.018;
      const k = (j * size + i) * 4;
      const edge = halfWidth > 0 ? Math.abs(u) / halfWidth : 1;
      const light = 0.85 + 0.15 * (1 - edge) - (vein ? 0.22 : 0) + (hash2(i, j, 4) - 0.5) * 0.06;
      data[k] = clamp01(light) * 255;
      data[k + 1] = clamp01(light) * 255;
      data[k + 2] = clamp01(light * 0.92) * 255;
      data[k + 3] = inside || stem ? 255 : 0;
    }
  }
  const tex = dataTexture(data, size, THREE.SRGBColorSpace);
  tex.premultiplyAlpha = false;
  return tex;
}

/**
 * Flow map for the particle field: RG encodes a 2D velocity built from the
 * curl of layered noise plus a slow vortex around the crystal island.
 */
export function bakeFlowMap(size: number, extent: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const pot = (x: number, z: number) => fbm2(x * 0.045, z * 0.045, 3, 501) * 14;
  const e = 0.5;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1) * 2 - 1) * extent;
      const z = (j / (size - 1) * 2 - 1) * extent;
      // Curl of a scalar potential is divergence free: particles swirl instead of clumping.
      let vx = (pot(x, z + e) - pot(x, z - e)) / (2 * e);
      let vz = -(pot(x + e, z) - pot(x - e, z)) / (2 * e);
      const r = Math.hypot(x, z) + 1e-3;
      const swirl = 1.6 * Math.exp(-r / 16);
      vx += (-z / r) * swirl;
      vz += (x / r) * swirl;
      // Gentle pull back toward the lake so the field stays populated.
      const pull = smoothstep(18, 30, r) * 0.6;
      vx -= (x / r) * pull;
      vz -= (z / r) * pull;
      const len = Math.hypot(vx, vz);
      const maxLen = 2.4;
      if (len > maxLen) {
        vx *= maxLen / len;
        vz *= maxLen / len;
      }
      const k = (j * size + i) * 4;
      data[k] = clamp01(vx / maxLen * 0.5 + 0.5) * 255;
      data[k + 1] = clamp01(vz / maxLen * 0.5 + 0.5) * 255;
      data[k + 2] = clamp01(len / maxLen) * 255;
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export { mulberry32 };
