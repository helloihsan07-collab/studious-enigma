#!/usr/bin/env node
// Bundles the shared scene for the Hyperframes composition and vendors GSAP
// next to it, so the composition renders from local files only.
import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("hyperframes/lib", { recursive: true });
await build({
  entryPoints: ["src/hyperframes/entry.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  minify: true,
  outfile: "hyperframes/lib/lumen-grove.js",
  logLevel: "warning",
});
await copyFile("node_modules/gsap/dist/gsap.min.js", "hyperframes/lib/gsap.min.js");
console.log("hyperframes/lib ready");
