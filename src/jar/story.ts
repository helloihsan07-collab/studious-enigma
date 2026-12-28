export const FPS = 30;
export const DURATION = 78;

export type SetName = "bazaar" | "grove" | "night" | "lane" | "majlis" | "courtyard";

export interface Shot {
  set: SetName;
  start: number;
  end: number;
}

/** Shot list: one entry per beat of the script. Cuts between sets fade through black. */
export const SHOTS: Shot[] = [
  { set: "bazaar", start: 0, end: 9 },
  { set: "grove", start: 9, end: 17 },
  { set: "grove", start: 17, end: 22 },
  { set: "night", start: 22, end: 30 },
  { set: "lane", start: 30, end: 37 },
  { set: "lane", start: 37, end: 41.5 },
  { set: "majlis", start: 41.5, end: 51 },
  { set: "majlis", start: 51, end: 57 },
  { set: "majlis", start: 57, end: 62 },
  { set: "courtyard", start: 62, end: DURATION },
];

export interface Caption {
  start: number;
  end: number;
  text: string;
  dialogue?: boolean;
}

/** The script, line by line, timed to the action. */
export const CAPTIONS: Caption[] = [
  { start: 3.6, end: 8.7, text: "In a sunlit spice bazaar, two honest men sealed a simple bargain for a piece of land." },
  { start: 9.4, end: 13.4, text: "The next morning, the buyer walked beneath ancient olive trees and began turning the soil." },
  { start: 13.6, end: 16.8, text: "Suddenly, his blade struck clay\u2014a heavy jar buried deep beneath the roots, overflowing with gold." },
  { start: 17.3, end: 21.7, text: "Not a single witness stood nearby. He knelt in awe, touching nothing." },
  { start: 22.4, end: 26.5, text: "That night under the crescent moon, the gold glowed beside him\u2014enough to change his life forever." },
  { start: 26.6, end: 29.7, text: "Yet he shook his head, sealed the lid shut, and waited for dawn." },
  { start: 30.4, end: 33.6, text: "At sunrise, he carried the jar straight back to the seller." },
  { start: 33.8, end: 36.9, text: "\u201CTake your gold,\u201D he said\u2014\u201CI only bought the land.\u201D", dialogue: true },
  { start: 37.3, end: 41.2, text: "The seller stepped back. \u201CNo, I sold you the land and everything inside it.\u201D", dialogue: true },
  { start: 41.8, end: 46.4, text: "Unable to agree, they left the untouched jar between them and brought it to a wise elder\u2019s sunlit majlis." },
  { start: 46.6, end: 50.8, text: "The elder listened in silence, smiling softly at their honesty." },
  { start: 51.3, end: 56.8, text: "\u201CDo you have children?\u201D the elder asked. One had a son; the other, a daughter.", dialogue: true },
  { start: 57.3, end: 61.7, text: "\u201CThen marry them,\u201D he ruled, \u201Cand let this gold bless their home.\u201D", dialogue: true },
  { start: 62.4, end: 67.9, text: "Soon, lanterns glowed across the courtyard as two honest families became one\u2014" },
  { start: 68.2, end: 73.5, text: "sharing the rest in charity, proving a pure heart turns hidden gold into lasting blessing." },
];

export const TITLE = { start: 0.2, end: 3.4, title: "The Jar of Gold", subtitle: "A tale of two honest men" };
export const END_CARD = { start: 73.8, end: DURATION, title: "The Jar of Gold", subtitle: "A pure heart turns hidden gold into lasting blessing" };

/** Brightness multiplier that fades through black around cuts between sets. */
export function cutFade(t: number): number {
  let f = Math.min(1, t / 0.8, (DURATION - t) / 1.2);
  for (let i = 1; i < SHOTS.length; i++) {
    if (SHOTS[i].set === SHOTS[i - 1].set) continue;
    const c = SHOTS[i].start;
    const d = Math.abs(t - c);
    if (d < 0.45) f = Math.min(f, d / 0.45);
  }
  return Math.max(0, f);
}
