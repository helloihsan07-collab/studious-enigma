export const DURATION = 30;
export const FPS = 30;

export interface Chapter {
  start: number;
  end: number;
  kicker: string;
  title: string;
  detail: string;
}

/** The on-screen chapters both renderers caption. */
export const CHAPTERS: Chapter[] = [
  { start: 1.2, end: 5.2, kicker: "01", title: "Displacement mapping", detail: "A 420² mesh lifted by a baked fBm height field · procedural albedo, normal and roughness" },
  { start: 5.6, end: 10.4, kicker: "02", title: "Fractal trees", detail: "Recursive L-branches grown from time alone · alpha-masked foliage cards" },
  { start: 10.8, end: 15.2, kicker: "03", title: "PCSS soft shadows · GTAO", detail: "Blocker search widens penumbrae · horizon-based ambient occlusion from depth" },
  { start: 15.6, end: 20.2, kicker: "04", title: "Planar reflection · flow-map particles", detail: "Mirrored-camera lake · 7,000 particles advected through a curl-noise flow map" },
  { start: 20.6, end: 25.2, kicker: "05", title: "Volumetric lighting", detail: "Raymarched height fog sampling the sun's shadow map for light shafts" },
  { start: 25.6, end: 29.4, kicker: "06", title: "Emissive + bloom", detail: "Pulsing crystal emission bleeding through a threshold bloom" },
];
