import { WORDS } from "./words";

export const FPS = 30;
export const FRAMES = 3930;
/** The end card takes over here. */
export const CARD_AT = 128.35;

export interface Caption {
  start: number;
  end: number;
  text: string;
  strong: boolean;
}

/** Words that land large, yellow and tilted: [word, nearest start in seconds]. */
const STRONG: [string, number][] = [
  ["end", 10.2], ["husband", 13.9], ["laughing", 18.6], ["wrong", 20.2], ["one", 21.3], ["stopped", 22.2], ["ten", 23.8], ["fight", 25.1], ["anger", 26.0],
  ["eye", 31.9], ["silence", 37.5], ["win", 40.5], ["passed", 41.7], ["food", 42.5], ["taste", 43.2], ["sorry", 49.3], ["anymore", 55.0], ["ran", 55.6],
  ["sufyan", 57.8], ["everything", 59.1], ["hanifa", 67.6], ["broken", 72.4], ["anything", 73.4], ["ran", 75.3], ["over", 78.8], ["shocked", 80.8], ["calm", 85.6],
  ["again", 87.8], ["stop", 95.2], ["froze", 99.3], ["me", 101.3], ["free", 107.5], ["free", 109.8], ["amazed", 111.5], ["mind", 114.6], ["before", 118.0],
  ["first", 123.5], ["send", 124.4], ["first", 127.3],
];

const bare = (w: string) => w.toLowerCase().replace(/[^a-z'-]/g, "");

/** One caption per spoken word. */
export const captionsFrom = (words: [number, number, string][], strong: [string, number][]): Caption[] =>
  words.map(([start, end, word], i) => {
    const next = words[i + 1]?.[0] ?? end + 0.4;
    return {
      start,
      // Hold each word until the next one, but let real pauses breathe.
      end: Math.min(next, Math.max(end, start + 0.12) + 0.35),
      text: word.replace(/[“”]/g, "").replace(/[,.;]$/, ""),
      strong: strong.some(([w, t]) => w === bare(word) && Math.abs(t - start) < 0.35),
    };
  });

export const CAPTIONS = captionsFrom(WORDS, STRONG).filter((c) => c.start < CARD_AT - 0.05);
