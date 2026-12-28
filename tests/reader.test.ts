import { describe, expect, it } from "vitest";
import { detectLanguage, findPeople, readStory, rereadScene, sentences } from "@/lib/story/reader";
import { LAST_DOOR } from "@/lib/story/samples";

const kinds = (s: ReturnType<typeof readStory>, i: number) => s.scenes[i].actors.flatMap((a) => a.actions.map((x) => x.do));

describe("The Last Door", () => {
  const s = readStory(LAST_DOOR, { now: 1 });
  it("finds the title, genre and five scenes", () => {
    expect(s.title).toBe("THE LAST DOOR");
    expect(s.genre).toBe("horror");
    expect(s.scenes).toHaveLength(5);
    expect(s.music.id).toBe("horror");
  });
  it("finds one man called Rahul", () => {
    expect(s.characters.map((c) => [c.name, c.body])).toEqual([["Rahul", "man"]]);
  });
  it("scene 1: walks slowly in the corridor, camera behind him", () => {
    const x = s.scenes[0];
    expect(x.place).toBe("dark_corridor");
    expect(x.light).toBe("horror");
    expect(kinds(s, 0)).toEqual(["walk"]);
    expect(x.actors[0].actions[0].speed).toBeLessThan(1);
    expect(x.shots).toHaveLength(1);
    expect(x.shots[0]).toMatchObject({ t: 0, shot: "behind", move: "follow" });
  });
  it("scene 2: hears, stops, looks at the door, then speaks", () => {
    const x = s.scenes[1];
    expect(kinds(s, 1)).toEqual(["listen", "stop", "look"]);
    expect(x.actors[0].actions[2].target).toBe("door");
    expect(x.sounds.map((q) => q.sound)).toContain("strange_noise");
    expect(x.shots.some((q) => q.shot === "medium_close")).toBe(true);
    expect(x.lines).toHaveLength(1);
    expect(x.lines[0]).toMatchObject({ character: "chr_1", text: "Who is there?" });
    expect(x.lines[0].t).toBeGreaterThan(x.actors[0].actions[2].t);
  });
  it("scene 3: the door opens by itself and a shadow appears", () => {
    const x = s.scenes[2];
    expect(x.place).toBe("dark_corridor");
    expect(x.effects.map((e) => e.fx)).toEqual(["door_open"]);
    expect(x.actors.some((a) => a.shadow && a.mark === "door_behind")).toBe(true);
    expect(x.shots.some((q) => q.move === "push_in")).toBe(true);
    expect(x.sounds.map((q) => q.sound)).toContain("suspense_sting");
  });
  it("scene 4: steps back scared, light flickers then goes out", () => {
    const x = s.scenes[3];
    expect(kinds(s, 3)).toEqual(["step_back"]);
    expect(x.actors[0].moods[0].is).toBe("scared");
    expect(x.effects.map((e) => e.fx)).toEqual(["flicker", "lights_out"]);
    expect(x.effects[1].t).toBeGreaterThan(x.effects[0].t);
  });
  it("scene 5: fades to black with the title and a final hit", () => {
    const x = s.scenes[4];
    expect(x.effects.map((e) => e.fx)).toEqual(["fade_out"]);
    expect(x.title?.text).toBe("THE LAST DOOR");
    expect(x.sounds.map((q) => q.sound)).toContain("final_hit");
  });
  it("needs no corrections and is a usable length", () => {
    expect(s.scenes.flatMap((x) => x.doubts)).toEqual([]);
    const total = s.scenes.reduce((n, x) => n + x.duration, 0);
    expect(total).toBeGreaterThan(15);
    expect(total).toBeLessThan(45);
  });
  it("reads the same text the same way", () => expect(readStory(LAST_DOOR, { now: 1 })).toEqual(s));
});

describe("plain prose", () => {
  const s = readStory(
    `Priya was sitting in the park one evening. She was sad because her brother Arjun had left the city.\n\nSuddenly Arjun came running to her. "I came back for you," said Arjun. Priya smiled and hugged him.`,
    { now: 1 },
  );
  it("finds both people and who they are", () => {
    expect(s.characters.map((c) => [c.name, c.body]).sort()).toEqual([["Arjun", "man"], ["Priya", "woman"]]);
    expect(s.characters.find((c) => c.name === "Arjun")?.relation).toBe("brother");
  });
  it("lets the narrator tell it and Arjun speak", () => {
    const lines = s.scenes.flatMap((x) => x.lines);
    const arjun = s.characters.find((c) => c.name === "Arjun")!.id;
    expect(lines.find((l) => l.text.includes("came back"))?.character).toBe(arjun);
    expect(lines.filter((l) => l.character === null).length).toBeGreaterThanOrEqual(4);
  });
  it("sets the park, the sitting and the hug", () => {
    expect(s.scenes[0].place).toBe("park");
    expect(kinds(s, 0)).toContain("sit");
    expect(s.scenes.flatMap((_, i) => kinds(s, i))).toContain("hug");
    expect(s.scenes[0].actors[0].moods.map((m) => m.is)).toContain("sad");
  });
});

describe("script lines", () => {
  const s = readStory(`SCENE 1:\nOffice, morning.\nRavi: Did you finish the report?\nMeera (angry): No, I did not!\nRavi laughs.`, { now: 1 });
  it("gives each line to its speaker", () => {
    expect(s.scenes[0].lines.map((l) => [s.characters.find((c) => c.id === l.character)?.name, l.text])).toEqual([["Ravi", "Did you finish the report?"], ["Meera", "No, I did not!"]]);
    expect(s.scenes[0].place).toBe("office");
  });
  it("lines never overlap", () => {
    const l = s.scenes[0].lines;
    expect(l[1].t).toBeGreaterThanOrEqual(l[0].t + l[0].dur);
  });
});

describe("Indian languages", () => {
  it("knows the language", () => {
    expect(detectLanguage("राहुल अंधेरे गलियारे में चलता है।")).toBe("hi");
    expect(detectLanguage("राहुल अंधाऱ्या बोळातून चालत आहे आणि तो घाबरला.")).toBe("mr");
    expect(detectLanguage("రాహుల్ చీకటి కారిడార్‌లో నడుస్తున్నాడు.")).toBe("te");
    expect(detectLanguage("ராகுல் இருட்டான தாழ்வாரத்தில் நடக்கிறான்.")).toBe("ta");
  });
  it.each([
    ["hi", `दृश्य 1:\nराहुल नाम का आदमी जंगल में चल रहा है।\nराहुल: वहाँ कौन है?`, "forest", "walk"],
    ["te", `సన్నివేశం 1:\nరాహుల్ అనే వ్యక్తి అడవిలో నడుస్తున్నాడు.\nరాహుల్: ఎవరక్కడ?`, "forest", "walk"],
    ["ta", `காட்சி 1:\nராகுல் என்ற மனிதன் காட்டில் நடக்கிறான்.\nராகுல்: யார் அங்கே?`, "forest", "walk"],
    ["mr", `दृश्य 1:\nराहुल नावाचा माणूस जंगलात चालत आहे आणि तो घाबरला.\nराहुल: कोण आहे तिथे?`, "forest", "walk"],
  ])("reads a small %s scene", (lang, text, place, action) => {
    const s = readStory(text, { now: 1 });
    expect(s.language).toBe(lang);
    expect(s.characters).toHaveLength(1);
    expect(s.characters[0].body).toBe("man");
    expect(s.scenes[0].place).toBe(place);
    expect(kinds(s, 0)).toContain(action);
    expect(s.scenes[0].lines).toHaveLength(1);
    expect(s.scenes[0].lines[0].character).toBe("chr_1");
  });
});

describe("small parts", () => {
  it("doesn't cut inside a quote", () => expect(sentences('He said: "Stop. Go back." Then he ran.')).toEqual(['He said: "Stop. Go back."', "Then he ran."]));
  it("doesn't take ordinary words for names", () => expect(findPeople("The rain falls. Then the street is empty. Suddenly a car stops.", "en")).toEqual([]));
  it("reads news without a named anchor", () => {
    const s = readStory("Breaking news. Heavy rain has stopped trains in Mumbai today.", { now: 1 });
    expect(s.genre).toBe("news");
    expect(s.scenes[0].place).toBe("news_studio");
    expect(s.scenes[0].lines.length).toBeGreaterThan(0);
  });
  it("never throws on odd text", () => {
    for (const t of ["", "…", '"', "SCENE 1:", "a\n\n\nb", "😀😀", ":::", 'x "y'.repeat(50)]) expect(() => readStory(t, { now: 1 })).not.toThrow();
  });
});

describe("the ending of The Last Door", () => {
  const s = readStory(LAST_DOOR, { now: 1 });
  const end = s.scenes[4];
  it("plays the final sound with the title and lets it ring out", () => {
    const hit = end.sounds.find((x) => x.sound === "final_hit")!;
    expect(hit.t).toBeCloseTo(end.title!.t, 1);
    expect(end.duration - hit.t).toBeGreaterThan(2);
  });
  it("shows the title soon after the lights go out", () => {
    expect(end.title!.t).toBeLessThan(1);
  });
});

describe("reading one scene again", () => {
  it("keeps the scene's id, brings in new people and keeps the old ones", () => {
    const s = readStory(LAST_DOOR, { now: 1 });
    const { scene, added } = rereadScene(s, 1, 'Rahul stops. His sister Meera says: "Come back!"');
    expect(scene.id).toBe(s.scenes[1].id);
    expect(added.map((c) => c.name)).toEqual(["Meera"]);
    expect(added[0].id).toBe("chr_2");
    expect(scene.lines[0].character).toBe("chr_2");
    expect(scene.actors.some((a) => a.character === "chr_1")).toBe(true);
  });
});
