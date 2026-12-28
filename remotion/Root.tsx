import { Composition } from "remotion";
import { DURATION, FPS } from "../src/scene/timeline";
import { LumenGrove } from "./LumenGrove";
import { JarOfGold } from "./jar/JarOfGold";
import { YouFirst } from "./oath/YouFirst";
import { HiddenGold } from "./gold/HiddenGold";
import { FPS as GOLD_FPS, FRAMES as GOLD_FRAMES } from "../src/gold/captions";
import { FPS as OATH_FPS, FRAMES as OATH_FRAMES } from "../src/oath/captions";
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
    <Composition id="YouFirst" component={YouFirst} durationInFrames={OATH_FRAMES} fps={OATH_FPS} width={720} height={1280} defaultProps={{ soundtrack: null as string | null }} />
    <Composition id="YouFirstDraft" component={YouFirst} durationInFrames={OATH_FRAMES} fps={OATH_FPS} width={360} height={640} defaultProps={{ soundtrack: null as string | null }} />
    <Composition id="HiddenGold" component={HiddenGold} durationInFrames={GOLD_FRAMES} fps={GOLD_FPS} width={720} height={1280} />
    <Composition id="HiddenGoldDraft" component={HiddenGold} durationInFrames={GOLD_FRAMES} fps={GOLD_FPS} width={360} height={640} />
    <Composition id="JarOfGoldDraft" component={JarOfGold} durationInFrames={Math.round(JAR_DURATION * JAR_FPS)} fps={JAR_FPS} width={960} height={540} />
  </>
);
