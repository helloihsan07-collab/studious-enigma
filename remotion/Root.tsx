import { Composition } from "remotion";
import { DURATION, FPS } from "../src/scene/timeline";
import { LumenGrove } from "./LumenGrove";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="LumenGrove"
      component={LumenGrove}
      durationInFrames={DURATION * FPS}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ quality: "final" }}
    />
    <Composition
      id="LumenGroveDraft"
      component={LumenGrove}
      durationInFrames={DURATION * FPS}
      fps={FPS}
      width={960}
      height={540}
      defaultProps={{ quality: "draft" }}
    />
  </>
);
