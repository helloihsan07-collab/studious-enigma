import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Caption } from "../../src/oath/captions";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const YELLOW = "#ffd23f";

/** One word at a time, in step with the narration. Needs Poppins 800. */
export const WordCaption: React.FC<{ captions: Caption[] }> = ({ captions }) => {
  const { fps, width } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const i = captions.findIndex((c) => t >= c.start - 0.02 && t < c.end - 0.02);
  if (i < 0) return null;
  const c = captions[i];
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
