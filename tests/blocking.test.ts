import { describe, expect, it } from "vitest";
import { planStory, spotAt, type Floor } from "@/lib/engine/blocking";
import { readStory } from "@/lib/story/reader";
import { SAMPLES } from "@/lib/story/samples";

const m = (x: number, z: number, yaw = 0) => ({ x, z, yaw });
const floor = { marks: { a: m(0, 0), b: m(1.1, 0, -50), c: m(-1.2, 0.4, 40), door: m(2, -1.5, 180), door_behind: m(2, -3) }, path: { from: m(2.2, -1), to: m(0, 0) }, seats: [{ ...m(-1, -1.5), y: 0.4 }] } as unknown as Floor;

describe("where people stand", () => {
  for (const { name, text } of SAMPLES)
    it(`${name}: nobody stands inside someone else`, () => {
      const s = readStory(text, { now: 1 });
      const plans = planStory(s, Object.fromEntries(s.scenes.map((x) => [x.place, floor])));
      plans.forEach((p, i) => {
        const real = p.tracks.filter((t) => !t.actor.shadow);
        const hug = s.scenes[i].actors.some((a) => a.actions.some((x) => x.do === "hug"));
        const at = s.scenes[i].duration;
        real.forEach((a, k) => real.slice(k + 1).forEach((b) => {
          const [p, q] = [spotAt(a, at), spotAt(b, at)];
          expect(Math.hypot(p.x - q.x, p.z - q.z), `scene ${i + 1}`).toBeGreaterThan(hug ? 0.3 : 0.8);
        }));
      });
    });
});
