import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource/cormorant-garamond/700.css";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { CAPTIONS, END_CARD, TITLE } from "../../src/jar/story";

const SERIF = "'Cormorant Garamond', Georgia, serif";
const GOLD = "#f3d08a";

/** Alpha-mask wipe: shows everything left of p with a soft feathered edge. */
const wipe = (p: number, soft = 18) => `linear-gradient(90deg, #000 ${p * (100 + soft) - soft}%, transparent ${p * (100 + soft)}%)`;

const ease = (t: number, a: number, b: number) =>
  interpolate(t, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });

const Ornament: React.FC<{ s: number; p: number }> = ({ s, p }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14 * s, opacity: p }}>
    <span style={{ width: 120 * s * p, height: 1.5 * s, background: GOLD }} />
    <span style={{ width: 9 * s, height: 9 * s, transform: "rotate(45deg)", border: `${1.5 * s}px solid ${GOLD}` }} />
    <span style={{ width: 120 * s * p, height: 1.5 * s, background: GOLD }} />
  </div>
);

const Card: React.FC<{ t: number; start: number; end: number; title: string; subtitle: string; s: number }> = ({ t, start, end, title, subtitle, s }) => {
  const inP = ease(t, start, start + 1.4);
  const out = 1 - ease(t, end - 0.9, end);
  const p = Math.min(inP, out);
  if (p <= 0) return null;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: SERIF, color: "#fff8ea", background: `radial-gradient(ellipse at center, rgba(0,0,0,${0.45 * p}) 0%, rgba(0,0,0,0) 70%)` }}>
      <Ornament s={s} p={p} />
      <div style={{ fontSize: 124 * s, fontWeight: 700, letterSpacing: 2 * s, margin: `${10 * s}px 0`, opacity: out, WebkitMaskImage: wipe(inP, 30), maskImage: wipe(inP, 30), textShadow: `0 0 ${40 * s}px rgba(255,190,110,0.55)` }}>
        {title}
      </div>
      <div style={{ fontSize: 34 * s, fontStyle: "italic", color: GOLD, opacity: p, letterSpacing: 1 * s }}>{subtitle}</div>
      <div style={{ marginTop: 18 * s }}>
        <Ornament s={s} p={p} />
      </div>
    </AbsoluteFill>
  );
};

export const StoryText: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;
  const s = height / 1080;
  const cap = CAPTIONS.find((c) => t >= c.start && t <= c.end);
  let caption: React.ReactNode = null;
  if (cap) {
    const inP = ease(t, cap.start, cap.start + 0.9);
    const out = 1 - ease(t, cap.end - 0.45, cap.end);
    caption = (
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 74 * s, display: "flex", justifyContent: "center" }}>
        <div
          style={{
            maxWidth: 1380 * s,
            textAlign: "center",
            fontFamily: SERIF,
            fontSize: 46 * s,
            lineHeight: 1.28,
            fontWeight: 500,
            fontStyle: cap.dialogue ? "italic" : "normal",
            color: cap.dialogue ? GOLD : "#fff8ea",
            opacity: out,
            textShadow: `0 ${2 * s}px ${14 * s}px rgba(0,0,0,0.85)`,
            WebkitMaskImage: wipe(inP),
            maskImage: wipe(inP),
          }}
        >
          {cap.text}
        </div>
      </div>
    );
  }
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 320 * s, background: "linear-gradient(0deg, rgba(0,0,0,0.6), rgba(0,0,0,0))" }} />
      <Card t={t} s={s} {...TITLE} />
      <Card t={t} s={s} {...END_CARD} />
      {caption}
    </AbsoluteFill>
  );
};
