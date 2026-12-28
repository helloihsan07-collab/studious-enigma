#!/usr/bin/env node
// Renders still frames of the scene in headless Chrome (software WebGL) and
// writes PNGs straight from the canvas. Used to review shots and time frames.
//   node scripts/still.mjs --t 12 --t 20 --w 1280 --h 720 --q final --out out/stills
import { createServer } from "node:http";
import { readFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const times = args.flatMap((a, i) => (a === "--t" ? [Number(args[i + 1])] : []));
if (times.length === 0) times.push(0);
const width = Number(opt("w", 1280));
const height = Number(opt("h", 720));
const quality = opt("q", "final");
const debug = opt("debug", "0");
const pageDir = opt("page", "preview");
const outDir = resolve(opt("out", "out/stills"));
async function findBrowser() {
  // \`npx remotion browser ensure\` downloads chrome-headless-shell here.
  const base = resolve("node_modules/.remotion/chrome-headless-shell");
  for (const version of await readdir(base).catch(() => [])) {
    return join(base, version, "linux64/chrome-headless-shell-linux64/chrome-headless-shell");
  }
  throw new Error("No browser found: run \`npx remotion browser ensure\` or pass --browser");
}
const browserPath = opt("browser", process.env.GROVE_BROWSER) ?? (await findBrowser());

const root = resolve(".");
const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff" };
const server = createServer(async (req, res) => {
  try {
    const path = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    const file = path.endsWith("/") ? join(path, "index.html") : path;
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: browserPath,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"],
  protocolTimeout: 0,
});
await mkdir(outDir, { recursive: true });
try {
  let page;
  for (const t of times) {
    // Pages that expose window.__film are built once and then asked for each time in turn.
    if (page && (await page.evaluate(() => !!window.__film))) {
      const ms = await page.evaluate((x) => {
        const a = performance.now();
        window.__film.renderAt(x);
        window.__png = document.getElementById("grove").toDataURL("image/png");
        return Math.round(performance.now() - a);
      }, t);
      const data = await page.evaluate(() => window.__png);
      await writeFile(join(outDir, `t${String(t).replace(".", "_")}.png`), Buffer.from(data.split(",")[1], "base64"));
      console.log(`t=${t} ${ms}ms`);
      continue;
    }
    page = await browser.newPage();
    page.on("console", (m) => console.log("[page]", m.text()));
    page.on("pageerror", (e) => console.log("[pageerror]", e.message));
    await page.setViewport({ width, height });
    await page.goto(`http://localhost:${port}/${pageDir}${pageDir.endsWith(".html") ? "" : "/"}?t=${t}&w=${width}&h=${height}&q=${quality}&debug=${debug}`);
    await page.waitForFunction(() => window.__grove && window.__grove.state !== "loading", { timeout: 0, polling: 500 });
    const status = await page.evaluate(() => window.__grove);
    console.log(`t=${t}`, JSON.stringify(status));
    if (status.state === "done") {
      const data = await page.evaluate(() => document.getElementById("grove").toDataURL("image/png"));
      const file = join(outDir, `t${String(t).replace(".", "_")}${debug !== "0" ? "-debug" + debug : ""}.png`);
      await writeFile(file, Buffer.from(data.split(",")[1], "base64"));
      console.log("wrote", file);
    }
    if (!(await page.evaluate(() => !!window.__film))) {
      await page.close();
      page = undefined;
    }
  }
} finally {
  await browser.close();
  server.close();
}
