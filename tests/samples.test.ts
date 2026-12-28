import { describe, expect, it } from "vitest";
import { readStory } from "@/lib/story/reader";
import { SAMPLES } from "@/lib/story/samples";

describe("the example stories", () => {
  for (const { name, text } of SAMPLES)
    it(`${name}: is understood without doubts`, () => {
      const s = readStory(text, { now: 1 });
      expect(s.genre).toBe(/^GENRE: (.+)$/m.exec(text)![1].toLowerCase());
      expect(s.scenes.at(-1)!.title ?? s.genre).toBeTruthy();
      // Every line says how it is spoken.
      for (const l of s.scenes.flatMap((x) => x.lines)) expect(l.style, l.text).toBeTruthy();
      expect(s.scenes.flatMap((x) => x.doubts)).toEqual([]);
      expect(s.characters.length).toBeGreaterThan(0);
      for (const x of s.scenes) if (!x.title) expect(x.actors.length, x.text).toBeGreaterThan(0);
    });
  it("puts the news in the studio, read by the anchor", () => {
    const s = readStory(SAMPLES.find((x) => x.name === "News")!.text, { now: 1 });
    expect(s.scenes.map((x) => x.place)).toEqual(["news_studio", "news_studio"]);
    expect(s.scenes[0].lines.every((l) => l.character === s.characters[0].id)).toBe(true);
    expect(s.characters[0].name).toBe("Anita");
  });
  it("shows a dance from head to toe, and an old man's daughter as a grown woman", () => {
    const comedy = readStory(SAMPLES.find((x) => x.name === "Comedy")!.text, { now: 1 });
    const scene = comedy.scenes.find((x) => x.actors.some((a) => a.actions.some((q) => q.do === "dance")))!;
    const t = scene.actors.flatMap((a) => a.actions).find((q) => q.do === "dance")!.t;
    expect(scene.shots.filter((x) => x.t <= t + 0.01).at(-1)!.shot).toBe("wide");
    const home = readStory(SAMPLES.find((x) => x.name === "Emotional")!.text, { now: 1 });
    expect(home.characters.find((x) => x.name === "Meera")!.body).toBe("woman");
  });
});
