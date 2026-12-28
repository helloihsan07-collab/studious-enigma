import { captionsFrom } from "../oath/captions";
import { WORDS } from "./words";

export const FPS = 30;
export const FRAMES = 2700;

/** Words that land large, yellow and tilted: [word, nearest start in seconds]. */
export const CAPTIONS = captionsFrom(WORDS, [
  ["honest", 2.7], ["land", 5.6], ["ancient", 9.3], ["clay", 14.7], ["buried", 16.3], ["gold", 19.2], ["witness", 21.2], ["awe", 24.3], ["nothing", 25.2],
  ["glowed", 29.2], ["forever", 32.2], ["shook", 33.6], ["shut", 35.4], ["dawn", 36.8], ["straight", 40.3], ["gold", 42.6], ["land", 45.0], ["back", 47.1],
  ["everything", 50.1], ["untouched", 54.2], ["majlis", 58.5], ["silence", 61.0], ["honesty", 63.5], ["children", 65.3], ["son", 68.2], ["daughter", 69.7],
  ["marry", 71.1], ["bless", 73.9], ["lanterns", 76.3], ["one", 80.5], ["charity", 82.3], ["pure", 83.8], ["gold", 85.4], ["blessing", 86.9],
]);
