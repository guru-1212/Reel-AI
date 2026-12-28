import { afterEach, describe, expect, it, vi } from "vitest";
import { audioIn, speakActed, waitAsked } from "@/lib/client/acted";
import { ACTED_VOICES, actedVoice, actingStyle, plainWords } from "@/lib/story/acting";
import { speechSeconds } from "@/lib/story/direct";
import { readStory } from "@/lib/story/reader";

const scene = (body: string) => readStory(`GENRE: DRAMA\n\nSCENE 1:\nA man named Rahul stands in the office. A woman named Priya stands in the office.\n${body}`, { now: 1 });

describe("how a line is said", () => {
  it.each([
    ['Rahul says in a frightened whisper: "Who is there?"', "in a frightened whisper"],
    ['Rahul says, surprised and out of breath: "Who is there?"', "surprised and out of breath"],
    ['Rahul says softly, close to tears: "Who is there?"', "softly, close to tears"],
    ['Rahul (cold and quiet): "Who is there?"', "cold and quiet"],
    ['Rahul (whispering) says: "Who is there?"', "whispering"],
    ['Rahul whispers: "Who is there?"', "whispering"],
    ['Rahul shouts: "Who is there?"', "shouting"],
    ['Rahul says to Priya: "Who is there?"', undefined],
    ['Rahul says: "Who is there?"', undefined],
    ['RAHUL (running out of patience): Who is there?', "running out of patience"],
  ])("%s", (text, style) => {
    const s = scene(text), x = s.scenes[0];
    expect(x.lines).toHaveLength(1);
    expect(x.lines[0]).toMatchObject({ text: "Who is there?", character: s.characters.find((c) => c.name === "Rahul")!.id });
    expect(x.lines[0].style).toBe(style);
    // The direction is not a movement or a sound effect.
    expect(x.actors.flatMap((a) => a.actions.map((q) => q.do)).filter((d) => d !== "idle")).toEqual([]);
    expect(x.sounds).toEqual([]);
    expect(x.doubts).toEqual([]);
  });
  it("for the narrator", () => {
    expect(scene('Narrator (low and slow): "It was late."').scenes[0].lines[0]).toMatchObject({ character: null, text: "It was late.", style: "low and slow" });
    expect(scene('Narrator: "It was late."').scenes[0].lines[0].style).toBeUndefined();
  });
  it("comes from the mood when the script doesn't say", () => {
    const s = scene('Rahul looks scared.\nRahul says: "Stop."\nPriya says: "Why?"');
    const x = s.scenes[0];
    expect(actingStyle(s, x, x.lines[0])).toMatch(/frightened/);
    expect(actingStyle(s, x, x.lines[1])).toMatch(/natural/);
  });
  it("hides sounds inside the speech", () => {
    expect(plainWords("<gasp> Who is there? <short pause> Go.")).toBe("Who is there? Go.");
    expect(plainWords("2 < 3 and 4 > 1")).toBe("2 < 3 and 4 > 1");
    expect(speechSeconds("<gasp> Who is there?", "en")).toBe(speechSeconds("Who is there?", "en"));
  });
  it("gives men and women fitting voices, all different", () => {
    const s = scene('Rahul says: "One."\nPriya says: "Two."\nA man named Kabir stands in the office.');
    const v = s.characters.map((c) => actedVoice(s, c));
    expect(new Set([...v, actedVoice(s, null)]).size).toBe(4);
    s.characters.forEach((c, i) => expect(ACTED_VOICES.find((x) => x.name === v[i])!.woman).toBe(c.body === "woman"));
  });
});

describe("Google's voices", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = { steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text" }, { type: "audio", data: btoa("RIFF"), mime_type: "audio/wav" }] }] };
  it("finds the sound in the answer", () => {
    expect(audioIn(answer)).toEqual({ data: btoa("RIFF"), mime: "audio/wav" });
    expect(audioIn({ steps: [] })).toBeNull();
    expect(waitAsked('"retryDelay": "34s"', null)).toBe(34);
    expect(waitAsked("Please retry in 2.5s.", null)).toBe(2.5);
    expect(waitAsked("", "7")).toBe(7);
  });
  it("uses the lighter model when the day's limit is reached, and says so when both are", async () => {
    const asked: string[] = [];
    let lite = true;
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const model = JSON.parse(init.body as string).model as string;
      asked.push(model);
      return model.includes("lite") && lite ? new Response(JSON.stringify(answer)) : new Response('"retryDelay": "30000s"', { status: 429 });
    });
    expect((await speakActed("Hi", "warm", "Kore")).size).toBe(4);
    expect(asked).toEqual(["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]);
    lite = false;
    await expect(speakActed("Hi", "warm", "Kore")).rejects.toThrow(/limit/);
  });
});
