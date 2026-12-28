/**
 * Lets the app speak its ready scripts by itself and saves every line, to listen to or measure:
 *   node scripts/voices.mjs <folder> [part of a title ...]     (after npm run build:mobile)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { HOST, listen, openBrowser } from "./browser.mjs";

const [out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { browser, context } = await openBrowser(["out-mobile"], { viewport: { width: 420, height: 860 }, mobile: true });
const first = await context.newPage();
await first.goto(`${HOST}/#/scripts`);
await first.getByTestId("script").first().waitFor();
const cards = await first.getByTestId("script").allInnerTexts();
await first.close();
const all = [], todo = cards.map((text, i) => ({ text, i })).filter((c) => !only.length || only.some((o) => c.text.toLowerCase().includes(o.toLowerCase())));
async function speak({ i }) {
  const page = await context.newPage();
  listen(page, `script ${i}`);
  await page.goto(`${HOST}/#/scripts`);
  await page.getByTestId("script").nth(i).getByRole("button", { name: "Use this script" }).click();
  await page.getByRole("button", { name: "Make scenes" }).click();
  const t = Date.now();
  await page.getByRole("tab", { name: "Sound" }).click();
  await page.getByText(/All \d+ lines have a voice/).waitFor({ timeout: 280000 });
  const took = (Date.now() - t) / 1000;
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(), files = {}, stories = [];
    const walk = async (d, at) => {
      for await (const [n, h] of d.entries()) {
        if (h.kind === "directory") await walk(h, `${at}${n}/`);
        else if (n.endsWith(".wav")) {
          const b = new Uint8Array(await (await h.getFile()).arrayBuffer());
          let s = "";
          for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
          files[at + n] = btoa(s);
        } else if (n.endsWith(".json")) stories.push(JSON.parse(await (await h.getFile()).text()));
      }
    };
    await walk(root, "");
    return { files, stories: stories.filter((s) => s?.scenes) };
  });
  const title = (await page.getByLabel("Title of the story").inputValue());
  const story = r.stories.find((s) => s.title === title);
  let n = 0;
  for (const l of story.scenes.flatMap((s) => s.lines)) {
    const name = `${title.replace(/\W+/g, "-")}-${++n}.wav`;
    writeFileSync(path.join(out, name), Buffer.from(r.files[l.audio], "base64"));
    all.push({ name, text: l.text, style: l.style, by: l.by, who: story.characters.find((c) => c.id === l.character)?.body ?? "narrator", dur: l.dur });
  }
  console.log(`${title}: ${n} lines, ${took.toFixed(0)} s`);
  await page.close();
}
await Promise.all([0, 1, 2].map(async () => { while (todo.length) await speak(todo.shift()).catch((e) => console.log("FAILED", e.message.slice(0, 300))); }));
writeFileSync(path.join(out, "lines.json"), JSON.stringify(all.sort((a, b) => a.name.localeCompare(b.name)), null, 1));
await browser.close();
