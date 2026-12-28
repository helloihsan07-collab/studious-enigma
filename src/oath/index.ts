import * as THREE from "three";
import { ToyPost } from "./post";
import { SHOTS } from "./shots";
import { Stage } from "./stage";

export interface OathFilm {
  ready: Promise<void>;
  renderAt(t: number): void;
  dispose(): void;
}

export interface Size {
  width: number;
  height: number;
}

export interface Script<S extends Stage> {
  shots: { at: number; run: (g: S, t: number, s: number) => void }[];
  stage: () => S;
  /** Fonts that textures are drawn with, loaded before the stage is built. */
  fonts?: [font: string, text: string][];
}

/** Plays a shot list. Every frame is staged from the time alone, so frames can render in any order. */
export function createToyFilm<S extends Stage>(canvas: HTMLCanvasElement, { width, height }: Size, script: Script<S>): OathFilm {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const { shots } = script;
  let stage: S | undefined;
  let post: ToyPost | undefined;
  const ready = (async () => {
    await Promise.all((script.fonts ?? []).map(([font, text]) => document.fonts.load(font, text).catch(() => [])));
    stage = script.stage();
    stage.cam.aspect = width / height;
    post = new ToyPost(renderer, stage.scene, stage.cam, width, height);
  })();
  return {
    ready,
    renderAt(t) {
      if (!stage || !post) return;
      let i = 0;
      while (i < shots.length - 1 && t >= shots[i + 1].at - 1e-4) i++;
      stage.begin(t);
      shots[i].run(stage, t, t - shots[i].at);
      renderer.toneMappingExposure = stage.exposure;
      post.render(stage.post);
    },
    dispose() {
      post?.dispose();
      renderer.dispose();
    },
  };
}

/** "You First" */
export const createOathFilm = (canvas: HTMLCanvasElement, size: Size): OathFilm =>
  createToyFilm(canvas, size, { shots: SHOTS, stage: () => new Stage(), fonts: [["400 80px 'Kaushan Script'", "You first. No, YOU"]] });
