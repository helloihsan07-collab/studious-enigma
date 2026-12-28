import "@fontsource/poppins/800.css";
import { useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { createGoldFilm } from "../../src/gold";
import { CAPTIONS, FPS, FRAMES } from "../../src/gold/captions";
import { OathCanvas } from "../oath/OathCanvas";
import { WordCaption } from "../oath/WordCaption";

export const HiddenGold: React.FC = () => {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useState(() => {
    document.fonts.load("800 40px Poppins").then(() => continueRender(handle));
  });
  const fade = interpolate(useCurrentFrame() / FPS, [FRAMES / FPS - 0.7, FRAMES / FPS - 0.05], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={{ opacity: fade }}>
        <OathCanvas create={createGoldFilm} />
      </AbsoluteFill>
      <WordCaption captions={CAPTIONS} />
      <Audio src={staticFile("hidden-gold.m4a")} />
    </AbsoluteFill>
  );
};
