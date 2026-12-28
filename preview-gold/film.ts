import { createGoldFilm } from "../src/gold";

// Still-frame harness: film.html?t=12&w=720&h=1280
const params = new URLSearchParams(location.search);
const W = Number(params.get("w") ?? 720);
const H = Number(params.get("h") ?? 1280);
const canvas = document.getElementById("grove") as HTMLCanvasElement;
canvas.width = W;
canvas.height = H;
const status = window as unknown as { __grove: Record<string, unknown>; __film: unknown };
status.__grove = { state: "loading" };
const film = createGoldFilm(canvas, { width: W, height: H });
film.ready
  .then(() => {
    film.renderAt(Number(params.get("t") ?? 0));
    status.__film = film;
    status.__grove = { state: "done" };
  })
  .catch((e: unknown) => {
    status.__grove = { state: "error", message: String((e as Error)?.stack ?? e) };
  });
