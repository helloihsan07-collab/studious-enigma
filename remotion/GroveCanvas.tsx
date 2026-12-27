import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { createGrove, type Grove, type Quality } from "../src/scene";

/**
 * Hosts the Three.js scene. Remotion seeks frames out of order across tabs, so
 * the scene draws each frame from \`frame / fps\` alone.
 */
export const GroveCanvas: React.FC<{ quality: Quality }> = ({ quality }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const groveRef = useRef<Grove | null>(null);
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("Baking textures and compiling shaders", { timeoutInMilliseconds: 180000 }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const grove = createGrove(canvas, { width, height, quality });
    let cancelled = false;
    grove.ready.then(() => {
      if (cancelled) return;
      groveRef.current = grove;
      setReady(true);
    });
    return () => {
      cancelled = true;
      groveRef.current = null;
      grove.dispose();
    };
  }, [width, height, quality]);

  useLayoutEffect(() => {
    if (!ready || !groveRef.current) return;
    groveRef.current.renderAt(frame / fps);
    continueRender(handle);
  }, [ready, frame, fps, handle]);

  return (
    <AbsoluteFill>
      <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
