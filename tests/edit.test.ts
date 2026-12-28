import { describe, expect, it } from "vitest";
import { copyScene, moveScene, removeScene, setLineLength, setLineText, unusedAudio } from "@/lib/story/edit";
import { readStory } from "@/lib/story/reader";
import { LAST_DOOR } from "@/lib/story/samples";

const story = () => readStory(LAST_DOOR, { now: 1 });
const ids = () => {
  let n = 0;
  return (p: string) => `${p}_new${++n}`;
};

describe("editing a story", () => {
  it("measures a voice and makes room for it", () => {
    const s = story().scenes[1];
    const line = s.lines[0];
    setLineLength(s, line.id, 6);
    expect(line.dur).toBe(6);
    expect(s.duration).toBeGreaterThanOrEqual(line.t + 6);
  });
  it("moves what comes after a line, keeps what happens during it, and never lets an answer overlap", () => {
    const s = story().scenes[1];
    const line = s.lines[0];
    line.t = 1;
    line.dur = 2;
    s.actors[0].actions = [{ id: "a", t: 2, dur: 1, do: "point" }, { id: "b", t: 3, dur: 1, do: "nod" }];
    s.lines.push({ ...line, id: "answer", t: 2.9 });
    setLineLength(s, line.id, 4);
    expect(s.actors[0].actions.map((a) => a.t)).toEqual([2, 5]);
    expect(s.lines[1].t).toBe(4.9);
    setLineLength(s, line.id, 1);
    expect(s.actors[0].actions[1].t).toBe(2);
    expect(s.lines[1].t).toBeGreaterThanOrEqual(1.85);
  });
  it("leaves a length the user chose alone", () => {
    const s = story().scenes[1];
    s.auto = false;
    s.duration = 5;
    setLineLength(s, s.lines[0].id, 6);
    expect(s.duration).toBe(5);
  });
  it("drops the voice when the words change", () => {
    const s = story();
    const line = s.scenes[1].lines[0];
    line.audio = "audio/x.wav";
    setLineText(s, s.scenes[1].id, line.id, "Who is standing there behind the door?");
    expect(line.audio).toBeUndefined();
    expect(line.dur).toBeGreaterThan(1.5);
  });
  it("moves, copies and removes scenes", () => {
    const s = story();
    const first = s.scenes[0].id;
    moveScene(s, 0, 2);
    expect(s.scenes[2].id).toBe(first);
    const copy = copyScene(s, first, ids());
    expect(s.scenes[3].id).toBe(copy);
    expect(new Set(s.scenes.map((x) => x.id)).size).toBe(6);
    expect(removeScene(s, copy!)).toBe(true);
    s.scenes = s.scenes.slice(0, 1);
    expect(removeScene(s, s.scenes[0].id)).toBe(false);
  });
  it("finds recordings nobody uses", () => {
    const s = story();
    s.scenes[1].lines[0].audio = "audio/a.wav";
    expect(unusedAudio(s, ["audio/a.wav", "audio/b.wav"])).toEqual(["audio/b.wav"]);
  });
});
