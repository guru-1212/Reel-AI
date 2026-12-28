import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_VOICES, appVoice, bestTake, direct, finish, pitchOf, script, VOICE_RATE, wavFile } from "@/lib/audio/perform";
import { movedPitch } from "@/lib/client/own-voices";
import { actingStyle } from "@/lib/story/acting";
import { readStory, VOICE_PITCH } from "@/lib/story/reader";
import { SAMPLES } from "@/lib/story/samples";

/** Something like a voice: a tone with overtones. */
const hum = (hz: number, seconds = 1, move = 0) => {
  let ph = 0;
  return Float32Array.from({ length: seconds * VOICE_RATE }, (_, i) => {
    ph += (2 * Math.PI * hz * 2 ** ((move / 12) * Math.sin((6 * i) / VOICE_RATE))) / VOICE_RATE;
    return 0.15 * (Math.sin(ph) + 0.6 * Math.sin(2 * ph) + 0.4 * Math.sin(3 * ph) + 0.2 * Math.sin(9 * ph));
  });
};
const rms = (x: Float32Array) => 20 * Math.log10(Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length));
const plain = direct("");

describe("a direction becomes something that can be done", () => {
  it("whispers", () => {
    expect(direct("in a frightened whisper")).toMatchObject({ whisper: 0.85, strain: 0, take: "lively" });
    expect(direct("in a frightened whisper").tremble).toBeGreaterThan(0.4);
    expect(direct("tenderly, almost whispering").whisper).toBe(0.45);
  });
  it("shouts, cries, tells", () => {
    expect(direct("screaming in panic")).toMatchObject({ write: "shout", whisper: 0 });
    expect(direct("screaming in panic").loud).toBeGreaterThan(4);
    expect(direct("crying, voice breaking").speed).toBeLessThan(0.92);
    expect(direct("low, slow and ominous")).toMatchObject({ take: "calm" });
    expect(direct("low, slow and ominous").pitch).toBeLessThan(-1);
    expect(direct("slowly").pitch).toBe(0);
    expect(direct("not angry, matter of fact").strain).toBe(0);
    expect(plain).toMatchObject({ speed: 1, pitch: 0, loud: 0, whisper: 0, tremble: 0 });
  });
  it("means something for nearly every line of the ready scripts, and for every example in the skill", () => {
    const flat = JSON.stringify(plain);
    const styles = SAMPLES.flatMap((x) => { const s = readStory(x.text, { now: 1 }); return s.scenes.flatMap((sc) => sc.lines.map((l) => actingStyle(s, sc, l))); });
    const skill = readFileSync("public/skill/SKILL.md", "utf8").match(/loudness and speed: (.+)\./)![1].split(", ");
    expect(skill.length).toBeGreaterThan(6);
    expect(skill.filter((x) => JSON.stringify(direct(x)) === flat)).toEqual([]);
    expect(styles.filter((x) => JSON.stringify(direct(x)) === flat && !/news|confident|clear/.test(x))).toEqual([]);
  });
});

describe("the words for the engine", () => {
  it("puts every sound at the start of a piece", () => {
    expect(script("I kept your chair. <sob> Every single day.", plain)).toEqual([{ text: "I kept your chair.", pause: 0.12 }, { text: "<sigh> Every single day.", pause: 0 }]);
    expect(script("<gasp> Who is there?", plain)).toEqual([{ text: "<breath> Who is there?", pause: 0 }]);
    expect(script("Go. <scream>", plain)).toEqual([{ text: "Go.", pause: 0 }]);
  });
  it("is really silent in a pause", () => {
    expect(script("No... <short pause> you died. <long pause> Leave", plain)).toEqual([{ text: "No...", pause: 0.4 }, { text: "You died.", pause: 0.9 }, { text: "Leave.", pause: 0 }]);
  });
  it("doesn't spell stressed words", () => {
    expect(script("My OWN number is on TV.", plain)[0].text).toBe("My own number is on TV.");
    expect(script("STAY here", direct("shouting"))[0].text).toBe("Stay here!!");
  });
  it("writes the feeling", () => {
    expect(script("Go away. Now.", direct("shouting"))[0].text).toBe("Go away! Now!!");
    expect(script("I waited, every day.", direct("sad"))[0].text).toBe("I waited... every day...");
    expect(script("तुम कौन हो?", direct("sad"))[0].text).toBe("तुम कौन हो?");
    expect(script("<sigh>", plain)).toEqual([]);
  });
});

describe("the sound", () => {
  it("hears pitch", () => {
    expect(pitchOf(hum(120)).hz).toBeCloseTo(120, -1);
    expect(pitchOf(hum(210)).hz).toBeGreaterThan(200);
    expect(pitchOf(new Float32Array(9000)).hz).toBe(0);
  });
  it("keeps the take that suits", () => {
    const takes = [hum(120, 1, 1), hum(170, 1, 4), hum(95, 1, 0.5)];
    expect([bestTake(takes, "lively"), bestTake(takes, "calm"), bestTake(takes, "middle")]).toEqual([1, 2, 0]);
  });
  const say = (d = plain, pitch = 0) => finish([{ sound: hum(130), pause: 0.5 }, { sound: hum(130), pause: 0 }], d, pitch);
  it("moves the pitch and keeps the pauses", () => {
    expect(pitchOf(say(plain, 3)).hz / pitchOf(say()).hz).toBeCloseTo(2 ** 0.25, 1);
    expect(say().length / VOICE_RATE).toBeCloseTo(2.5, 1);
    expect(say().slice(1.2 * VOICE_RATE, 1.3 * VOICE_RATE).every((v) => v === 0)).toBe(true);
  });
  it("whispers without ringing, and shouts louder without clipping", () => {
    const w = say(direct("whispering")), s = say(direct("shouting"));
    expect(pitchOf(say()).voiced).toBeGreaterThan(0.8);
    expect(pitchOf(w).voiced).toBeLessThan(0.45);
    expect(rms(s) - rms(w)).toBeGreaterThan(6);
    for (const x of [w, s]) expect(x.every((v) => Number.isFinite(v) && Math.abs(v) < 0.98)).toBe(true);
  });
  it("is a WAV file", async () => {
    const b = new DataView(await wavFile(Float32Array.of(0, 1, -1)).arrayBuffer());
    expect([b.byteLength, b.getUint32(24, true), b.getInt16(46, true)]).toEqual([50, 44100, 32767]);
  });
});

describe("who speaks how", () => {
  const s = readStory("GENRE: DRAMA\n\nSCENE 1:\nA man named Rahul stands in the office. A woman named Priya stands in the office.\nA man named Kabir stands in the office.", { now: 1 });
  it("gives everybody a voice of their own", () => {
    const v = s.characters.map((c) => appVoice(s, c));
    expect(new Set([...v, appVoice(s, null)]).size).toBe(4);
    s.characters.forEach((c, i) => expect(APP_VOICES.find((x) => x.name === v[i])!.woman).toBe(c.body === "woman"));
  });
  it("counts only a pitch the user changed", () => {
    for (const c of s.characters) expect(movedPitch(c.voice.pitch, VOICE_PITCH[c.body])).toBe(0);
    expect(movedPitch(0.95, 0.85)).toBeCloseTo(1.93, 1);
  });
});
