import { fbm2, ridged2, smoothstep } from "./noise";

// World layout: a lake basin at the origin with a small island, wooded shores
// and a ring of ridged mountains. Units are metres.
export const TERRAIN_SIZE = 240;
export const WATER_LEVEL = 0;
export const LAKE_RADIUS = 21;

/** Smooth maximum: keeps the shore above the waterline without a crease. */
function smax(a: number, b: number, k: number): number {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (a - b)) / k));
  return a * h + b * (1 - h) + k * h * (1 - h);
}

export function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const hills = fbm2(x * 0.018, z * 0.018, 5, 11) * 7.5 + fbm2(x * 0.07, z * 0.07, 3, 23) * 1.2;
  const ridges = ridged2(x * 0.011 + 3.1, z * 0.011 - 1.7, 5, 41) * 46;
  const mountains = smoothstep(55, 118, r) * ridges;
  const shore = smoothstep(LAKE_RADIUS - 6, LAKE_RADIUS + 14, r);
  const basin = -3.4 * (1 - shore);
  const island = 4.9 * (1 - smoothstep(2.5, 7.5, Math.hypot(x - 0.5, z + 0.8)));
  return basin + island + smax(hills + 2.4, 0.9, 1.2) * shore + mountains;
}
