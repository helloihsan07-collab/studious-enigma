import "@fontsource/poppins/600.css";
import "@fontsource/poppins/800.css";
import "@fontsource/kaushan-script/400.css";
import "@fontsource/cormorant-garamond/600.css";
import { useState } from "react";
import { AbsoluteFill, Audio, Easing, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CAPTIONS, CARD_AT } from "../../src/oath/captions";
import { OathCanvas } from "./OathCanvas";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const YELLOW = "#ffd23f";

const Caption: React.FC = () => {
  const { fps, width } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const i = CAPTIONS.findIndex((c) => t >= c.start - 0.02 && t < c.end - 0.02);
  if (i < 0) return null;
  const c = CAPTIONS[i];
  const u = width / 720;
  const pop = interpolate(t - c.start, [-0.02, 0.07, 0.14], [0.78, c.strong ? 1.1 : 1.04, 1], clamp);
  const size = (c.strong ? 58 : 44) * u;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: "74%", left: 0, right: 0, textAlign: "center", transform: `translateY(-50%) rotate(${c.strong ? (i % 2 ? 3 : -3) : 0}deg) scale(${pop})` }}>
        <span
          style={{
            fontFamily: "Poppins",
            fontWeight: 800,
            fontSize: size,
            lineHeight: 1.1,
            color: c.strong ? YELLOW : "#fff",
            WebkitTextStroke: `${9 * u}px #15100c`,
            paintOrder: "stroke fill",
            strokeLinejoin: "round",
            textShadow: `0 ${5 * u}px ${9 * u}px rgba(0,0,0,0.45)`,
          }}
        >
          {c.text}
        </span>
      </div>
    </AbsoluteFill>
  );
};

const Star: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="-50 -50 100 100" fill="none" stroke="#dfa928" strokeLinejoin="round">
    <rect x={-29} y={-29} width={58} height={58} strokeWidth={6} />
    <rect x={-29} y={-29} width={58} height={58} strokeWidth={6} transform="rotate(45)" />
    <circle r={11} fill="#dfa928" stroke="none" />
  </svg>
);

const EndCard: React.FC = () => {
  const { fps, width } = useVideoConfig();
  const t = useCurrentFrame() / fps - CARD_AT;
  if (t < 0) return null;
  const u = width / 720;
  const rise = (d: number) => {
    const k = interpolate(t, [d, d + 0.45], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
    return { opacity: k, transform: `translateY(${(1 - k) * 26 * u}px)` };
  };
  const pressed = t > 1.35;
  const press = interpolate(t, [1.22, 1.35, 1.55], [1, 0.92, 1], clamp);
  return (
    <AbsoluteFill style={{ alignItems: "center", color: "#dfa928", background: `rgba(48,24,14,${interpolate(t, [0, 0.5], [0, 0.5], clamp)})` }}>
      <div style={{ marginTop: 108 * u, ...rise(0.05) }}>
        <Star size={150 * u} />
      </div>
      <div style={{ marginTop: 14 * u, fontFamily: "Cormorant Garamond", fontWeight: 600, fontSize: 82 * u, letterSpacing: 5 * u, ...rise(0.15) }}>MUSAAID</div>
      <div style={{ marginTop: 34 * u, width: 340 * u, height: 2 * u, background: "linear-gradient(90deg, transparent, #dfa928, transparent)", ...rise(0.25) }} />
      <div
        style={{
          marginTop: 48 * u,
          padding: `${17 * u}px ${36 * u}px`,
          borderRadius: 60 * u,
          background: pressed ? "#2b2a2e" : "#e02a22",
          color: "#fff",
          fontFamily: "Poppins",
          fontWeight: 800,
          fontSize: 28 * u,
          letterSpacing: 1.5 * u,
          boxShadow: `0 ${8 * u}px ${24 * u}px rgba(0,0,0,0.35)`,
          opacity: rise(0.35).opacity,
          transform: `scale(${press})`,
        }}
      >
        {pressed ? "SUBSCRIBED" : "SUBSCRIBE"}
      </div>
      <div style={{ marginTop: 46 * u, fontFamily: "Poppins", fontWeight: 600, fontSize: 28 * u, color: "#fff", ...rise(0.55) }}>Islamic ebooks at</div>
      <div style={{ marginTop: 4 * u, fontFamily: "Poppins", fontWeight: 800, fontSize: 40 * u, color: YELLOW, ...rise(0.65) }}>musaaid.com</div>
    </AbsoluteFill>
  );
};

/** soundtrack: file in public/ holding the narration, or null to render silent. */
export const YouFirst: React.FC<{ soundtrack: string | null }> = ({ soundtrack }) => {
  const { fps, width } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const [handle] = useState(() => delayRender("Loading fonts"));
  useState(() => {
    Promise.all(["800 40px Poppins", "600 40px Poppins", "400 80px 'Kaushan Script'", "600 80px 'Cormorant Garamond'"].map((f) => document.fonts.load(f))).then(() => continueRender(handle));
  });
  const blur = interpolate(t, [CARD_AT - 0.1, CARD_AT + 0.5], [0, (14 * width) / 720], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={blur > 0 ? { filter: `blur(${blur}px)`, transform: `scale(${1 + blur / 300})` } : undefined}>
        <OathCanvas />
      </AbsoluteFill>
      <Caption />
      <EndCard />
      {soundtrack ? <Audio src={staticFile(soundtrack)} /> : null}
    </AbsoluteFill>
  );
};
