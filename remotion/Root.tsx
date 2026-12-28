import { Composition } from "remotion";
import { DURATION, FPS } from "../src/scene/timeline";
import { LumenGrove } from "./LumenGrove";
import { JarOfGold } from "./jar/JarOfGold";
import { DURATION as JAR_DURATION, FPS as JAR_FPS } from "../src/jar/story";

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
    <Composition id="JarOfGold" component={JarOfGold} durationInFrames={Math.round(JAR_DURATION * JAR_FPS)} fps={JAR_FPS} width={1920} height={1080} />
    <Composition id="JarOfGoldDraft" component={JarOfGold} durationInFrames={Math.round(JAR_DURATION * JAR_FPS)} fps={JAR_FPS} width={960} height={540} />
  </>
);
