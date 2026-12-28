import { Config } from "@remotion/cli/config";

// The scene is WebGL2; render it with ANGLE on SwiftShader when no GPU exists.
Config.setChromiumOpenGlRenderer("swangle");
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setCodec("h264");
Config.setCrf(16);
Config.setEntryPoint("remotion/index.ts");
