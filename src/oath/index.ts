import * as THREE from "three";
import { ToyPost } from "./post";
import { SHOTS } from "./shots";
import { Stage } from "./stage";

export interface OathFilm {
  ready: Promise<void>;
  renderAt(t: number): void;
  dispose(): void;
}

/** "You First": every frame is staged from the time alone, so frames can render in any order. */
export function createOathFilm(canvas: HTMLCanvasElement, { width, height }: { width: number; height: number }): OathFilm {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let stage: Stage | undefined;
  let post: ToyPost | undefined;
  const ready = (async () => {
    await document.fonts.load("400 80px 'Kaushan Script'", "You first. No, YOU").catch(() => []);
    stage = new Stage();
    stage.cam.aspect = width / height;
    post = new ToyPost(renderer, stage.scene, stage.cam, width, height);
  })();
  return {
    ready,
    renderAt(t) {
      if (!stage || !post) return;
      let i = 0;
      while (i < SHOTS.length - 1 && t >= SHOTS[i + 1].at - 1e-4) i++;
      stage.begin(t);
      SHOTS[i].run(stage, t, t - SHOTS[i].at);
      renderer.toneMappingExposure = stage.exposure;
      post.render(stage.post);
    },
    dispose() {
      post?.dispose();
      renderer.dispose();
    },
  };
}
