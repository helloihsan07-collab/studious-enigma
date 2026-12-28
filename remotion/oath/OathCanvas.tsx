import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { createOathFilm, type OathFilm } from "../../src/oath";

/** Hosts the Three.js story; each frame is staged from frame / fps alone. */
export const OathCanvas: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const filmRef = useRef<OathFilm | null>(null);
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("Building the sets and compiling shaders", { timeoutInMilliseconds: 180000 }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const film = createOathFilm(canvas, { width, height });
    let cancelled = false;
    film.ready.then(() => {
      if (cancelled) return;
      filmRef.current = film;
      setReady(true);
    });
    return () => {
      cancelled = true;
      filmRef.current = null;
      film.dispose();
    };
  }, [width, height]);

  useLayoutEffect(() => {
    if (!ready || !filmRef.current) return;
    filmRef.current.renderAt(frame / fps);
    continueRender(handle);
  }, [ready, frame, fps, handle]);

  return (
    <AbsoluteFill>
      <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
