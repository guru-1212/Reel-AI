/** Makes the voices a story is missing, in the background, one line after the other. */
import { create } from "zustand";
import { setLineLength } from "@/lib/story/edit";
import type { Story } from "@/lib/story/types";
import { voiceKey } from "./acted";
import { useStory } from "./store";
import { phoneVoices, speakLine, type VoiceKind } from "./voices";

interface State {
  /** Lines done and to do, while it works. */
  at: { done: number; of: number; wait: number } | null;
  error: string;
}
export const useVoiceMaker = create<State>(() => ({ at: null, error: "" }));

/** The best way this phone has to speak now, or null. */
export function voiceKind(s: Story): VoiceKind | null {
  if (voiceKey()) return "acted";
  const p = phoneVoices(s.language);
  return p.ready && p.voices.length ? "phone" : null;
}
export const missingLines = (s: Story) => s.scenes.flatMap((x) => x.lines.map((line) => ({ scene: x.id, line }))).filter((x) => !x.line.audio && x.line.text.trim());

let running: Promise<boolean> | null = null;
/** True when every line has a voice afterwards. A second call joins the one that is running. */
export function makeVoices(kind?: VoiceKind): Promise<boolean> {
  running ??= work(kind).finally(() => {
    running = null;
    useVoiceMaker.setState({ at: null });
  });
  return running;
}

async function work(kind?: VoiceKind): Promise<boolean> {
  const id = useStory.getState().story?.id;
  const tried = new Set<string>();
  useVoiceMaker.setState({ error: "" });
  for (let done = 0; ; done++) {
    // Look again each time: lines may change while voices are made.
    const story = useStory.getState().story;
    if (!story || story.id !== id) return false;
    const todo = missingLines(story).filter((x) => !tried.has(x.line.id + x.line.text));
    if (!todo.length) return missingLines(story).length === 0;
    const { line } = todo[0];
    tried.add(line.id + line.text);
    const of = done + todo.length;
    const show = (wait: number) => useVoiceMaker.setState({ at: { done, of, wait } });
    show(0);
    try {
      const use = kind ?? voiceKind(story);
      if (!use) return false;
      const r = await speakLine(story, line, use, show);
      if (useStory.getState().story?.id !== id) return false;
      useStory.getState().patch((s) => {
        const scene = s.scenes.find((x) => x.lines.some((l) => l.id === line.id));
        const l = scene?.lines.find((x) => x.id === line.id);
        if (!scene || !l || l.audio || l.text !== line.text || l.style !== line.style || l.character !== line.character) return;
        l.audio = r.key;
        delete l.own;
        setLineLength(scene, l.id, r.seconds);
      });
    } catch (e) {
      useVoiceMaker.setState({ error: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }
}
