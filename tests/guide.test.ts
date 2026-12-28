/** public/skill/SKILL.md tells other AIs what to write: everything it promises must be understood. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readStory, rereadScene } from "@/lib/story/reader";

const guide = readFileSync("public/skill/SKILL.md", "utf8").replace(/\r/g, "");
const example = guide.slice(guide.indexOf("\nEXAMPLE\n") + 9, guide.indexOf("\nBefore you answer"));
const phrases = guide.split("\n").filter((l) => l.includes(". | ")).flatMap((l) => l.split(" | "));
const bodies = (text: string) => Object.fromEntries(readStory(text, { now: 1 }).characters.map((c) => [c.name, c.body]));

describe("the script guide", () => {
  it.each(phrases)("understands: %s", (p) => {
    const s = readStory(`GENRE: DRAMA\n\nSCENE 1:\nA man named Rahul stands in the bedroom. A woman named Priya stands in the bedroom.\n\nSCENE 2:\n${p}`, { now: 1 });
    const x = s.scenes[1];
    expect(x.doubts).toEqual([]);
    const some = x.effects.length + x.sounds.length + x.actors.reduce((n, a) => n + a.actions.length + a.moods.length + (a.shadow ? 1 : 0), 0);
    if (!p.startsWith("The camera")) expect(some).toBeGreaterThan(0);
  });
  it("knows every place it lists", () => {
    const places = /exactly these words:\n\s*(.+)/.exec(guide)![1].split(", ");
    expect(places).toHaveLength(15);
    for (const p of places) expect(readStory(`SCENE 1:\nA man named Rahul stands in the ${p} at night.`, { now: 1 }).scenes[0].place).toBe(p.replace(" ", "_"));
  });
  it("fits into the instructions of a custom GPT", () => expect(guide.length).toBeLessThan(7900));
  it("reads its example without doubts", () => {
    const s = readStory(example, { now: 1 });
    expect(s.scenes).toHaveLength(5);
    expect(s.scenes.flatMap((x) => x.doubts)).toEqual([]);
    expect(s.characters.map((c) => `${c.name} ${c.body}`)).toEqual(["Rohan man", "Isha woman"]);
  });
});

describe("who people are", () => {
  it("gives each person only their own description", () => {
    expect(bodies("SCENE 1:\nA man named Rahul stands in the park. A woman named Priya walks. A boy named Aryan runs.\n\nSCENE 2:\nA girl named Diya stands in the school. An old man named Ramesh sits. An old woman named Kamala sits."))
      .toEqual({ Rahul: "man", Priya: "woman", Aryan: "boy", Diya: "girl", Ramesh: "old_man", Kamala: "old_woman" });
    expect(bodies("SCENE 1:\nAn old man meets a girl named Tina in the park. Bala, an old man, waves. Bala's wife Usha nods.\nBala says: \"Come in.\"")).toMatchObject({ Tina: "girl", Bala: "old_man", Usha: "woman" });
  });
  it("sees PRIYA and Priya as one person", () => {
    expect(readStory('SCENE 1:\nPriya stands in the office.\nPRIYA: Please listen.\nPriya says: "Now."', { now: 1 }).characters).toHaveLength(1);
  });
});

describe("English directions with speech in another language", () => {
  it.each([["te", "అమ్మా, నేను వచ్చాను.", "ఇంత ఆలస్యం ఎందుకు?"], ["hi", "माँ, मैं आ गया हूँ।", "इतनी देर क्यों लगाई बेटा?"], ["ta", "அம்மா, நான் வந்துவிட்டேன்.", "ஏன் இவ்வளவு தாமதம்?"], ["mr", "आई, मी आलो आहे.", "इतका उशीर का झाला आहे?"]])("%s", (lang, one, two) => {
    const s = readStory(`TITLE: HOME\nGENRE: EMOTIONAL\n\nSCENE 1:\nA man named Ravi walks into the kitchen. Ravi looks sad.\nRavi says: "${one}"\n\nSCENE 2:\nA woman named Lakshmi stands in the kitchen.\nLakshmi hugs Ravi.\nLakshmi says: "${two}"\nNarrator: "${one}"`, { now: 1 });
    expect(s.language).toBe(lang);
    expect(s.characters.map((c) => c.name).sort()).toEqual(["Lakshmi", "Ravi"]);
    expect(s.scenes.flatMap((x) => x.doubts)).toEqual([]);
    expect(s.scenes.map((x) => x.place)).toEqual(["kitchen", "kitchen"]);
    expect(s.scenes[1].actors.flatMap((a) => a.actions.map((x) => x.do))).toContain("hug");
    expect(s.scenes[1].lines.map((l) => l.text)).toEqual([two, one]);
    expect(rereadScene(s, 0, s.scenes[0].text).scene.lines[0].character).toBe(s.scenes[0].lines[0].character);
  });
});
