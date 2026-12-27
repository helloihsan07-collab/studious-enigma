import { AbsoluteFill } from "remotion";
import type { Quality } from "../src/scene";
import { GroveCanvas } from "./GroveCanvas";
import { Captions } from "./Captions";

export interface LumenGroveProps extends Record<string, unknown> {
  quality: Quality;
}

export const LumenGrove: React.FC<LumenGroveProps> = ({ quality }) => (
  <AbsoluteFill style={{ backgroundColor: "#000" }}>
    <GroveCanvas quality={quality} />
    <Captions />
  </AbsoluteFill>
);
