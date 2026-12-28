import { AbsoluteFill } from "remotion";
import { JarCanvas } from "./JarCanvas";
import { StoryText } from "./StoryText";

export const JarOfGold: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: "#000" }}>
    <JarCanvas />
    <StoryText />
  </AbsoluteFill>
);
