#!/usr/bin/env node
/**
 * Draws moments of stories to picture sheets: node scripts/shots.mjs <out folder> [job.json]
 * A job: [{ name, text, times | every, format?, edit? }]; without one, "The Last Door".
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "vite";
import { HOST, listen, openBrowser } from "./browser.mjs";

const root = process.cwd();
const out = path.resolve(process.argv[2] ?? "samples/shots");
const jobs = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], "utf8")) : [{ name: "last-door", every: 1.6 }];
mkdirSync(out, { recursive: true });
const dist = path.join(out, "_page");
await build({ root: path.join(root, "tests/pages"), base: "/", configFile: false, logLevel: "error", publicDir: false, resolve: { alias: { "@": path.join(root, "src") } }, build: { outDir: dist, emptyOutDir: true, minify: false, rollupOptions: { input: path.join(root, "tests/pages/engine.html") } } });
const { browser, context } = await openBrowser([dist, path.join(root, "public")]);
await Promise.all(
  jobs.map(async (j) => {
    const page = await context.newPage();
    listen(page, j.name);
    await page.goto(`${HOST}/engine.html`);
    await page.waitForFunction("window.ready");
    const r = await page.evaluate(async (j) => {
      const story = window.readStory(j.text ?? window.LAST_DOOR, { now: 1, format: j.format ?? "9:16" });
      if (j.edit) new Function("s", j.edit)(story);
      const total = story.scenes.reduce((n, s) => n + s.duration, 0);
      const times = j.times ?? Array.from({ length: Math.ceil(total / j.every) }, (_, i) => i * j.every + 0.4);
      const { out, stats } = await window.shots(story, times, j.scale ?? 0.33);
      const img = await Promise.all(out.map((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = u; })));
      const cols = j.cols ?? Math.min(8, img.length), w = img[0].width, h = img[0].height;
      const c = document.createElement("canvas");
      c.width = cols * w;
      c.height = Math.ceil(img.length / cols) * h;
      const x = c.getContext("2d");
      img.forEach((im, i) => {
        const px = (i % cols) * w, py = Math.floor(i / cols) * h;
        x.drawImage(im, px, py);
        x.fillStyle = "#fff";
        x.font = "12px sans-serif";
        x.fillText(times[i].toFixed(1), px + 5, py + 14);
      });
      return { sheet: c.toDataURL("image/jpeg", 0.88), stats, total, scenes: story.scenes.map((s) => `${s.place}/${s.light} ${s.duration}s ${s.actors.map((a) => `${a.character}${a.shadow ? "*" : ""}:${a.actions.map((q) => q.do).join(",")}`).join(" ")}`) };
    }, j);
    writeFileSync(path.join(out, `${j.name}.jpg`), Buffer.from(r.sheet.split(",")[1], "base64"));
    console.log(j.name, `${r.total.toFixed(1)}s`, JSON.stringify(r.stats), "\n  " + r.scenes.join("\n  "));
  }),
);
await browser.close();
