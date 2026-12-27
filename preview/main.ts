import { createGrove } from "../src/scene";

// Still-frame harness: /preview/?t=12&w=1280&h=720&q=final&debug=0
const params = new URLSearchParams(location.search);
const width = Number(params.get("w") ?? 1280);
const height = Number(params.get("h") ?? 720);
const time = Number(params.get("t") ?? 0);
const quality = params.get("q") === "draft" ? "draft" : "final";
const canvas = document.getElementById("grove") as HTMLCanvasElement;
canvas.width = width;
canvas.height = height;
canvas.style.width = width + "px";
canvas.style.height = height + "px";

const status = (window as unknown as { __grove: Record<string, unknown> });
status.__grove = { state: "loading" };
const t0 = performance.now();
console.log("baking + building scene");
const grove = createGrove(canvas, { width, height, quality });
console.log(`scene built in ${Math.round(performance.now() - t0)}ms, compiling`);
grove.ready
  .then(() => {
    const setup = performance.now() - t0;
    grove.setDebugView(Number(params.get("debug") ?? 0) as 0 | 1 | 2);
    const t1 = performance.now();
    grove.renderAt(time);
    const gl = canvas.getContext("webgl2");
    gl?.finish();
    const frame = performance.now() - t1;
    status.__grove = { state: "done", setup, frame, ...grove.stats() };
  })
  .catch((err: unknown) => {
    status.__grove = { state: "error", message: String((err as Error)?.stack ?? err) };
  });
