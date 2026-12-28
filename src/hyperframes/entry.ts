// Browser bundle for the Hyperframes composition: exposes the shared scene
// on window so the composition's classic scripts can drive it.
import { CHAPTERS, DURATION, createGrove } from "../scene";

(window as unknown as { LumenGrove: unknown }).LumenGrove = { createGrove, CHAPTERS, DURATION };
