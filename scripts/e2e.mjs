#!/usr/bin/env node
/**
 * Uses the phone build like a person would, on a phone-sized screen: writes a story, plays it,
 * edits, undoes, exports a video and finds the story again. Run `npm run build:mobile` first.
 *   node scripts/e2e.mjs [folder for screenshots]
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { HOST, listen, openBrowser } from "./browser.mjs";

if (!existsSync("out-mobile/index.html")) throw new Error("Run `npm run build:mobile` first.");
const shots = process.argv[2] ? path.resolve(process.argv[2]) : null;
if (shots) mkdirSync(shots, { recursive: true });
const { browser, context } = await openBrowser([path.resolve("out-mobile")], { viewport: { width: 412, height: 915 }, mobile: true });
const page = await context.newPage();
listen(page, "app");
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const t0 = Date.now();
const step = async (name, f) => {
  await f();
  if (shots) await page.screenshot({ path: path.join(shots, `${name.replace(/\W+/g, "-")}.png`) });
  console.log(`ok  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${name}`);
};
const seconds = async () => {
  const [m, s] = (await page.getByTestId("time").innerText()).split("/")[0].trim().split(":").map(Number);
  return m * 60 + s;
};
/** The preview shows a picture, not one flat colour. */
const painted = () => page.evaluate(() => {
  const c = document.querySelector('[data-testid="preview"]');
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const seen = new Set();
  for (let i = 0; i < d.length; i += 4 * 997) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
  return seen.size;
});

/** Stands in for Google's voices: asks to wait once, then answers with a short sound. */
const KEY = "test-key-0123456789abcdef";
const spoken = [];
let refused = 0;
const wav = (() => {
  const n = 24000 * 1.4, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i / 18) * Math.abs(Math.sin(i / 2400))), 44 + i * 2);
  return b.toString("base64");
})();
await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
  const r = route.request();
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  if (r.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
  if (r.headers()["x-goog-api-key"] !== KEY) return json(400, { error: { message: "API key not valid" } });
  if (r.method() === "GET") return json(200, { name: "models/x" });
  if (!refused++) return json(429, { error: { message: "Please retry in 1.2s." } });
  spoken.push(r.postDataJSON());
  return json(200, { steps: [{ type: "model_output", content: [{ type: "audio", mime_type: "audio/wav", data: wav }] }] });
});

try {
  await step("1 home is empty", async () => {
    await page.goto(`${HOST}/`);
    await page.getByRole("button", { name: "Start a story" }).waitFor();
  });
  await step("2 write a story", async () => {
    await page.getByRole("button", { name: "Start a story" }).click();
    await page.getByRole("button", { name: "Horror" }).click();
    await page.getByText("5 scenes").waitFor();
  });
  await step("3 scenes are made and drawn", async () => {
    await page.getByRole("button", { name: "Make scenes" }).click();
    await page.getByTestId("scene-chip").first().waitFor();
    assert.equal(await page.getByTestId("scene-chip").count(), 5);
    await page.waitForFunction(() => !document.querySelector('[data-testid="play"]').disabled, null, { timeout: 40000 });
    await page.getByTestId("scene-chip").nth(1).click();
    assert.ok((await painted()) > 12, "the preview is empty");
  });
  await step("4 it plays", async () => {
    await page.getByTestId("play").click();
    await page.locator('[data-testid="play"][data-playing="true"]').waitFor({ timeout: 40000 });
    const a = await seconds();
    await page.waitForTimeout(2500);
    assert.ok((await seconds()) > a, "the time doesn't move");
    await page.getByTestId("play").click();
  });
  await step("5 edit and undo", async () => {
    await page.getByTestId("scene-chip").nth(1).click();
    await page.getByLabel("Words").fill("Who is there? Show yourself right now!");
    await page.getByLabel("Place", { exact: true }).selectOption("bedroom");
    await page.getByTestId("scene-chip").nth(1).getByText("Bedroom").waitFor();
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByTestId("scene-chip").nth(1).getByText("Dark corridor").waitFor();
    assert.match(await page.getByLabel("Words").inputValue(), /Show yourself/);
  });
  await step("6 read a scene again", async () => {
    await page.getByTestId("scene-chip").nth(3).click();
    await page.getByLabel("Text of the scene").fill('Rahul steps backwards in fear. His sister Meera says: "Run, Rahul!"');
    await page.getByRole("button", { name: "Read again" }).click();
    assert.equal(await page.getByLabel("Words").inputValue(), "Run, Rahul!");
  });
  await step("7 people", async () => {
    await page.getByRole("tab", { name: "People" }).click();
    assert.deepEqual(await page.getByLabel("Name").evaluateAll((x) => x.map((i) => i.value)), ["Rahul", "Meera"]);
    await page.waitForFunction(() => !document.querySelector('[data-testid="play"]').disabled, null, { timeout: 40000 });
  });
  await step("8 sound", async () => {
    await page.getByRole("tab", { name: "Sound" }).click();
    await page.getByLabel("Music", { exact: true }).selectOption("suspense");
  });
  await step("8a the app speaks by itself: no key, no press", async () => {
    await page.getByText(/All \d+ lines have a voice/).waitFor({ timeout: 200000 });
    assert.equal(spoken.length, 0);
    const by = await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory(), out = [];
      const walk = async (d) => { for await (const [n, h] of d.entries()) if (h.kind === "directory") await walk(h); else if (n.endsWith(".wav")) out.push((await h.getFile()).size); };
      await walk(root);
      return out;
    });
    assert.ok(by.length >= 3 && by.every((x) => x > 40000), `sounds: ${by}`);
  });
  await step("8b Google's voices, if somebody wants them", async () => {
    await page.getByText("Use Google's voices instead").click();
    await page.getByLabel("Your Google key").fill("wrong-key-0123456789abcdef");
    await page.getByRole("button", { name: "Turn on" }).click();
    await page.getByText("Google doesn't accept this key").waitFor();
    await page.getByLabel("Your Google key").fill(KEY);
    await page.getByRole("button", { name: "Turn on" }).click();
    await page.getByText(/All \d+ lines have a voice/).waitFor({ timeout: 20000 });
    const said = spoken.map((x) => x.input[0].content[0]);
    assert.ok(spoken.every((x) => x.store === false && x.generation_config.speech_config[0].voice), "voice or privacy setting missing");
    const line = said.find((x) => /Show yourself/.test(x.text));
    assert.equal(line.annotations[0].style, "in a frightened whisper");
    assert.ok(new Set(spoken.map((x) => x.generation_config.speech_config[0].voice)).size >= 3, "narrator, Rahul and Meera need their own voices");
  });
  await step("9 subtitles", async () => {
    await page.getByRole("tab", { name: "Text" }).click();
    await page.getByText("Show who is speaking").click();
  });
  await step("10 export can be cancelled", async () => {
    await page.getByRole("button", { name: "Export" }).click();
    await page.getByRole("button", { name: "720p, faster" }).click();
    await page.getByRole("button", { name: "24 fps, film" }).click();
    await page.getByRole("button", { name: /Make the video/ }).click();
    await page.getByTestId("exporting").waitFor();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: /Make the video/ }).waitFor({ timeout: 20000 });
  });
  await step("11 export a video", async () => {
    await page.getByRole("button", { name: /Make the video/ }).click();
    await page.getByTestId("exported").waitFor({ timeout: 120000 });
    const v = await page.locator("video").evaluate((x) => [x.videoWidth, x.videoHeight, x.duration]);
    assert.deepEqual(v.slice(0, 2), [720, 1280]);
    assert.ok(v[2] > 15);
    console.log("     ", (await page.getByText(/Made in/).innerText()).trim());
  });
  await step("12 the story is still there", async () => {
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Your stories" }).click();
    await page.getByTestId("project").getByText("THE LAST DOOR").waitFor();
    await page.reload();
    await page.getByTestId("project").getByText("THE LAST DOOR").waitFor();
  });
  await step("13 scripts to copy and use", async () => {
    await page.getByRole("tab", { name: "Scripts" }).click();
    await page.getByLabel("Your idea").fill("a lamp that tells the truth");
    await page.getByLabel("People speak").selectOption("te");
    await page.getByRole("button", { name: "Copy the prompt" }).click();
    await page.getByText("Copied").waitFor();
    await page.getByRole("button", { name: "Read the prompt" }).click();
    const text = await page.locator("pre").first().innerText();
    assert.match(text, /^You write scripts for ReelStory/);
    assert.match(text, /a lamp that tells the truth[\s\S]*30 seconds[\s\S]*Telugu/);
    if (shots) await page.screenshot({ path: path.join(shots, "13-prompt.png") });
    const thriller = page.getByTestId("script").filter({ hasText: "UNKNOWN NUMBER" });
    await thriller.getByRole("button", { name: "Use this script" }).click();
    assert.match(await page.getByLabel("Your story").inputValue(), /UNKNOWN NUMBER/);
    await page.getByText("5 scenes").waitFor();
  });
  await step("14 a new story gets its voices by itself", async () => {
    const before = spoken.length;
    await page.getByRole("button", { name: "Make scenes" }).click();
    await page.getByRole("tab", { name: "Sound" }).click();
    await page.getByText(/All \d+ lines have a voice/).waitFor({ timeout: 30000 });
    assert.equal(spoken.length - before, 4);
  });
  assert.deepEqual(errors, [], "errors in the page");
  console.log("All steps passed.");
} catch (e) {
  if (shots) await page.screenshot({ path: path.join(shots, "failed.png") });
  console.error("FAILED:", e.message.split("\n").slice(0, 6).join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
