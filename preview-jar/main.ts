import { createJarFilm } from "../src/jar";

// Still-frame harness: /preview-jar/?t=12&w=1280&h=720
const params = new URLSearchParams(location.search);
const width = Number(params.get("w") ?? 1280);
const height = Number(params.get("h") ?? 720);
const time = Number(params.get("t") ?? 0);
const canvas = document.getElementById("grove") as HTMLCanvasElement;
canvas.width = width;
canvas.height = height;
const status = window as unknown as { __grove: Record<string, unknown> };
status.__grove = { state: "loading" };
const t0 = performance.now();
const film = createJarFilm(canvas, { width, height });
film.ready
  .then(() => {
    const setup = performance.now() - t0;
    film.renderAt(time);
    status.__grove = { state: "done", setup };
  })
  .catch((err: unknown) => {
    status.__grove = { state: "error", message: String((err as Error)?.stack ?? err) };
  });
