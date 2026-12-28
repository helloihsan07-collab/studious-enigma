import { type OathFilm, type Size, createToyFilm } from "../oath";
import { SHOTS } from "./shots";
import { GoldStage } from "./stage";

/** "Hidden Gold" */
export const createGoldFilm = (canvas: HTMLCanvasElement, size: Size): OathFilm => createToyFilm(canvas, size, { shots: SHOTS, stage: () => new GoldStage() });
