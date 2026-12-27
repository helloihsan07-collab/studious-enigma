import * as THREE from "three";
import { installPCSS } from "./pcss";
import { bakeBark, bakeDetailNormal, bakeFlowMap, bakeLeaf, bakeTerrainMaps } from "./textures";
import { createTerrain } from "./terrain";
import { createSky } from "./sky";
import { createWater } from "./water";
import { FractalForest, type TreeSpec } from "./trees";
import { CrystalCluster, CRYSTAL_CENTER } from "./crystals";
import { FlowParticles } from "./particles";
import { GrovePipeline } from "./pipeline";
import { mulberry32, smoothstep } from "./noise";
import { LAKE_RADIUS, terrainHeight } from "./world";
import { CHAPTERS, DURATION } from "./timeline";

export { CHAPTERS, DURATION };
export type { Chapter } from "./timeline";

export type Quality = "draft" | "final";

export interface GroveOptions {
  width: number;
  height: number;
  quality?: Quality;
}

export interface Grove {
  /** Resolves once textures are baked and every shader has compiled. */
  ready: Promise<void>;
  /** Draws the frame at \`time\` seconds. Pure function of time. */
  renderAt(time: number): void;
  setDebugView(view: 0 | 1 | 2): void;
  stats(): Record<string, number>;
  dispose(): void;
}

// Camera keyframes, one every five seconds.
const KEY_POS = [
  [-66, 34, 84],
  [-44, 17, 54],
  [-27, 6.5, 33],
  [-12, 2.2, 17],
  [8, 2.8, 19],
  [4.6, 2.4, 9.2],
  [14, 9, 16.5],
].map((p) => new THREE.Vector3(...(p as [number, number, number])));
const KEY_TARGET = [
  [0, 6, 0],
  [-8, 5, 4],
  [-14, 5.5, 8],
  [4, 2.8, -8],
  [12, 7.5, -30],
  [0.5, 3.2, -0.8],
  [0.5, 2.6, -0.8],
].map((p) => new THREE.Vector3(...(p as [number, number, number])));

const posCurve = new THREE.CatmullRomCurve3(KEY_POS, false, "centripetal");
const targetCurve = new THREE.CatmullRomCurve3(KEY_TARGET, false, "centripetal");

function cameraAt(time: number, camera: THREE.PerspectiveCamera) {
  const x = Math.min(1, Math.max(0, time / DURATION));
  // Ease in and out of the whole move without stalling in the middle.
  const u = x < 0.08 ? (x * x) / 0.16 : x > 0.92 ? 1 - ((1 - x) * (1 - x)) / 0.16 : x;
  const p = posCurve.getPoint(u);
  const tgt = targetCurve.getPoint(u);
  // A touch of handheld drift, derived from time only.
  p.x += Math.sin(time * 0.71) * 0.12 + Math.sin(time * 1.93) * 0.04;
  p.y += Math.sin(time * 0.53 + 1.0) * 0.08;
  const ground = terrainHeight(p.x, p.z);
  p.y = Math.max(p.y, Math.max(ground, 0) + 1.2);
  camera.position.copy(p);
  camera.lookAt(tgt);
  camera.fov = 42 - 6 * smoothstep(20, 27, time);
  camera.updateProjectionMatrix();
}

function treeSpecs(): TreeSpec[] {
  const rnd = mulberry32(4242);
  const amber = [new THREE.Color(0.95, 0.42, 0.1), new THREE.Color(0.85, 0.28, 0.06), new THREE.Color(0.98, 0.66, 0.18)];
  const crimson = [new THREE.Color(0.72, 0.1, 0.06), new THREE.Color(0.9, 0.22, 0.08), new THREE.Color(0.6, 0.08, 0.1)];
  const gold = [new THREE.Color(0.96, 0.78, 0.22), new THREE.Color(0.85, 0.62, 0.12), new THREE.Color(0.7, 0.72, 0.2)];
  const green = [new THREE.Color(0.32, 0.5, 0.12), new THREE.Color(0.45, 0.58, 0.16), new THREE.Color(0.62, 0.6, 0.14)];
  const palettes = [amber, crimson, gold, amber, green, crimson];
  // Hand-placed trees backlit against the sun, plus a seeded scatter.
  const anchors: [number, number][] = [
    [-6, -27], [4, -25], [12, -28], [-15, -24], [-13, 21], [-22, 15], [-30, 24], [-19, 31], [20, 18], [27, 6],
  ];
  const pts: [number, number][] = [...anchors];
  let guard = 0;
  while (pts.length < 22 && guard++ < 4000) {
    const a = rnd() * Math.PI * 2;
    const r = LAKE_RADIUS + 1 + rnd() * 22;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (terrainHeight(x, z) < 0.9) continue;
    if (pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 7.5)) continue;
    pts.push([x, z]);
  }
  return pts.map(([x, z], i) => ({
    x,
    z,
    scale: 0.85 + rnd() * 0.45,
    start: 4.2 + (i % 11) * 0.28 + rnd() * 0.3,
    palette: palettes[i % palettes.length],
  }));
}

export function createGrove(canvas: HTMLCanvasElement | OffscreenCanvas, opts: GroveOptions): Grove {
  const quality = opts.quality ?? "final";
  const final = quality === "final";
  installPCSS();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(opts.width, opts.height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap; // PCSS replaces the basic sampler
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, opts.width / opts.height, 0.3, 900);

  const sunDir = new THREE.Vector3(0.28, 0.2, -1).normalize();
  const sunColor = new THREE.Color(1.0, 0.7, 0.46);
  const maps = bakeTerrainMaps(final ? 512 : 384);
  const detail = bakeDetailNormal(256);
  const bark = bakeBark(256);
  const leaf = bakeLeaf(128);
  const flowExtent = 34;
  const flow = bakeFlowMap(256, flowExtent);

  const sky = createSky(sunDir);
  scene.add(sky);
  scene.add(createTerrain(maps, detail, final ? 420 : 280));

  const water = createWater(maps, sunDir, [Math.round(opts.width * 0.5), Math.round(opts.height * 0.5)]);
  scene.add(water);

  const forest = new FractalForest(treeSpecs(), bark, leaf);
  scene.add(forest.group);

  const crystals = new CrystalCluster();
  scene.add(crystals.group);

  const particles = new FlowParticles(flow, flowExtent, final ? 7000 : 4000, terrainHeight);
  scene.add(particles.points);

  const sun = new THREE.DirectionalLight(sunColor, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(final ? 2048 : 1024, final ? 2048 : 1024);
  const sc = sun.shadow.camera;
  sc.left = -56;
  sc.right = 56;
  sc.top = 56;
  sc.bottom = -56;
  sc.near = 1;
  sc.far = 260;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0x8fa6d8, 0x3a2a1c, 0.75);
  scene.add(hemi);

  const pipeline = new GrovePipeline(renderer, scene, camera, {
    width: opts.width,
    height: opts.height,
    msaa: final ? 4 : 0,
    effectScale: 0.5,
  });

  const ambientFog = new THREE.Color(0.22, 0.25, 0.36);
  const sunScatter = new THREE.Color();

  function renderAt(time: number) {
    // The sun sinks a few degrees over the film, sweeping shadows and shafts.
    const elev = THREE.MathUtils.degToRad(13.5 - 4 * (time / DURATION));
    const az = THREE.MathUtils.degToRad(-74);
    sunDir.set(Math.cos(elev) * Math.cos(az), Math.sin(elev), Math.cos(elev) * Math.sin(az)).normalize();
    sun.position.copy(sunDir).multiplyScalar(130);
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();

    cameraAt(time, camera);
    sky.position.copy(camera.position);
    (sky.material as THREE.ShaderMaterial).uniforms.time.value = time;
    (water.material as THREE.ShaderMaterial).uniforms.time.value = time;

    forest.update(time);
    const glow = 0.4 + 0.35 * smoothstep(14, 18, time) + 1.15 * smoothstep(21.5, 26.5, time);
    crystals.update(time, glow);
    particles.update(time, smoothstep(11.5, 15, time) * (1 + 0.6 * smoothstep(22, 27, time)), opts.height);

    renderer.shadowMap.needsUpdate = true;
    sunScatter.copy(sunColor).multiplyScalar(2.2 + 2.6 * smoothstep(16, 20.5, time) * (1 - 0.5 * smoothstep(25, 28, time)));
    pipeline.render({
      sun,
      sunDir,
      sunColor: sunScatter,
      ambientColor: ambientFog,
      time,
      fade: smoothstep(0, 1.2, time) * (1 - smoothstep(DURATION - 0.8, DURATION, time)),
      bloomStrength: 0.32 + 0.3 * smoothstep(21, 26, time),
      fogDensity: 0.0045 + 0.004 * smoothstep(15, 20, time) * (1 - smoothstep(24, 29, time)),
    });
  }

  const ready = (async () => {
    cameraAt(0, camera);
    // compileAsync polls KHR_parallel_shader_compile, which can stall in headless
    // renderers; a synchronous compile is deterministic and fine at load.
    await Promise.resolve();
    renderer.compile(scene, camera);
    // Warm every pass (shadow map, post chain) once so the first real frame is cheap.
    renderAt(0);
  })();

  return {
    ready,
    renderAt,
    setDebugView: (v) => {
      pipeline.debugView = v;
    },
    stats: () => ({
      ...forest.counts,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      crystalY: CRYSTAL_CENTER.y,
    }),
    dispose: () => {
      pipeline.dispose();
      renderer.dispose();
    },
  };
}
