#!/usr/bin/env node
/** Exports a story in a real browser and saves the MP4: node scripts/export-test.mjs <out folder> [size] [fps] [story.txt] */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "vite";
import { HOST, listen, openBrowser } from "./browser.mjs";

const root = process.cwd();
const out = path.resolve(process.argv[2] ?? "samples");
const size = Number(process.argv[3] ?? 1080), fps = Number(process.argv[4] ?? 30);
const text = process.argv[5] ? readFileSync(process.argv[5], "utf8") : null;
mkdirSync(out, { recursive: true });
const dist = path.join(out, "_page");
await build({ root: path.join(root, "tests/pages"), base: "/", configFile: false, logLevel: "error", publicDir: false, resolve: { alias: { "@": path.join(root, "src") } }, build: { outDir: dist, emptyOutDir: true, minify: false, rollupOptions: { input: path.join(root, "tests/pages/engine.html") } } });
const { browser, context } = await openBrowser([dist, path.join(root, "public")]);
const page = await context.newPage();
listen(page, "export");
await page.goto(`${HOST}/engine.html`);
await page.waitForFunction("window.ready");
const sounds = page.evaluate("window.soundCheck()").then((s) => {
  const wrong = Object.entries(s).filter(([k, v]) => v.bad || v.peak > 1 || (v.peak < 0.03 && k !== "music none"));
  console.log("sounds", Object.entries(s).map(([k, v]) => `${k.split(" ")[1]} ${v.peak}/${v.rms}`).join(", "));
  console.log(wrong.length ? `WRONG: ${JSON.stringify(wrong)}` : "all sounds fine");
});
await sounds;
const r = await page.evaluate(([t, size, fps]) => window.makeVideo(window.readStory(t ?? window.LAST_DOOR, { now: 1 }), { size, fps, quality: "balanced" }), [text, size, fps]);
const parts = [];
for (let at = 0; at < r.size; at += 4e6) parts.push(Buffer.from(await page.evaluate(([a, n]) => window.piece(a, n), [at, 4e6]), "base64"));
const name = path.join(out, `export-${size}-${fps}.mp4`);
writeFileSync(name, Buffer.concat(parts));
console.log(name, JSON.stringify(r));
await browser.close();
