import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { CHAPTERS, DURATION } from "../src/scene/timeline";

const FONT = "'Inter', 'Helvetica Neue', Arial, sans-serif";

/** A wipe drawn with an alpha mask: everything left of \`p\` shows, with a soft edge. */
const wipe = (p: number, soft = 12) =>
  `linear-gradient(90deg, #000 ${p * (100 + soft) - soft}%, transparent ${p * (100 + soft)}%)`;

export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;
  const s = height / 1080;

  const chapter = CHAPTERS.find((c) => t >= c.start - 0.1 && t <= c.end + 0.1);
  let caption: React.ReactNode = null;
  if (chapter) {
    const enter = interpolate(t, [chapter.start, chapter.start + 0.9], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
    const exit = interpolate(t, [chapter.end - 0.6, chapter.end], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });
    const p = Math.min(enter, exit);
    const mask = wipe(p);
    caption = (
      <div style={{ position: "absolute", left: 96 * s, bottom: 92 * s, color: "#fff", fontFamily: FONT, textShadow: "0 2px 18px rgba(0,0,0,0.55)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 * s, WebkitMaskImage: mask, maskImage: mask }}>
          <span style={{ fontSize: 20 * s, letterSpacing: 6 * s, opacity: 0.75, fontWeight: 500 }}>{chapter.kicker}</span>
          <span style={{ width: 64 * s * p, height: 2 * s, background: "rgba(255,214,160,0.9)" }} />
          <span style={{ fontSize: 46 * s, fontWeight: 600, letterSpacing: -0.5 * s }}>{chapter.title}</span>
        </div>
        <div style={{ marginTop: 10 * s, fontSize: 21 * s, opacity: 0.8 * p, maxWidth: 1100 * s, WebkitMaskImage: wipe(interpolate(p, [0.3, 1], [0, 1], { extrapolateLeft: "clamp" })), maskImage: wipe(interpolate(p, [0.3, 1], [0, 1], { extrapolateLeft: "clamp" })) }}>
          {chapter.detail}
        </div>
      </div>
    );
  }

  // Opening title and end card.
  const titleIn = interpolate(t, [0.3, 1.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  const titleOut = interpolate(t, [3.6, 4.6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const title = Math.min(titleIn, titleOut);
  const endIn = interpolate(t, [DURATION - 3.2, DURATION - 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  const endOut = interpolate(t, [DURATION - 0.7, DURATION], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const end = Math.min(endIn, endOut);

  const bar = 70 * s;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: bar, background: "#000" }} />
      <div style={{ position: "absolute", bottom: bar, left: 0, right: 0, height: 300 * s, background: "linear-gradient(0deg, rgba(0,0,0,0.5), rgba(0,0,0,0))" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: bar, background: "#000" }} />
      {title > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: "#fff", fontFamily: FONT }}>
          <div style={{ fontSize: 132 * s, fontWeight: 700, letterSpacing: 28 * s * (1.4 - 0.4 * title), opacity: title, WebkitMaskImage: wipe(titleIn, 30), maskImage: wipe(titleIn, 30), textShadow: "0 0 40px rgba(255,190,120,0.45)" }}>
            LUMEN GROVE
          </div>
          <div style={{ marginTop: 8 * s, fontSize: 24 * s, letterSpacing: 8 * s, opacity: 0.8 * title }}>A REAL-TIME THREE.JS FILM</div>
        </AbsoluteFill>
      )}
      {end > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: "#fff", fontFamily: FONT, background: `rgba(0,0,0,${0.25 * end})` }}>
          <div style={{ fontSize: 96 * s, fontWeight: 700, letterSpacing: 20 * s, opacity: end, WebkitMaskImage: wipe(endIn, 30), maskImage: wipe(endIn, 30) }}>LUMEN GROVE</div>
          <div style={{ marginTop: 14 * s, fontSize: 22 * s, letterSpacing: 5 * s, opacity: 0.85 * end }}>THREE.JS · REMOTION · HYPERFRAMES</div>
        </AbsoluteFill>
      )}
      {caption}
    </AbsoluteFill>
  );
};
