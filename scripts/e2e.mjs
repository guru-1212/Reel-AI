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
  assert.deepEqual(errors, [], "errors in the page");
  console.log("All steps passed.");
} catch (e) {
  if (shots) await page.screenshot({ path: path.join(shots, "failed.png") });
  console.error("FAILED:", e.message.split("\n").slice(0, 6).join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
