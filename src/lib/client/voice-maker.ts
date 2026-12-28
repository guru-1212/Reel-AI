/** Makes the voices a story is missing, in the background, one line after the other. Nobody has to ask for it. */
import { create } from "zustand";
import { setLineLength } from "@/lib/story/edit";
import type { Line, Story, VoiceKind } from "@/lib/story/types";
import { voiceKey } from "./acted";
import { hasOwnVoices } from "./own-voices";
import { useStory } from "./store";
import { phoneVoices, speakLine } from "./voices";

interface State {
  /** Lines done and to do, while it works. */
  at: { done: number; of: number; wait: number } | null;
  error: string;
}
export const useVoiceMaker = create<State>(() => ({ at: null, error: "" }));

/** The ways to speak this story's language now, the best first. */
export function voiceKinds(s: Story): VoiceKind[] {
  const p = phoneVoices(s.language);
  return [...(voiceKey() ? ["google" as const] : []), ...(hasOwnVoices(s.language) ? ["own" as const] : []), ...(p.ready && p.voices.length ? ["phone" as const] : [])];
}
export const voiceKind = (s: Story): VoiceKind | null => voiceKinds(s)[0] ?? null;

/** No voice yet, or only the phone's flat one while there is a better one. */
const needsVoice = (l: Line, best: VoiceKind | null) => !!l.text.trim() && (!l.audio || (!l.own && (l.by ?? "phone") === "phone" && best !== null && best !== "phone"));
const wanted = (s: Story) => {
  const best = voiceKind(s);
  return s.scenes.flatMap((x) => x.lines).filter((l) => needsVoice(l, best));
};
export const missingLines = (s: Story) => s.scenes.flatMap((x) => x.lines).filter((l) => !l.audio && l.text.trim());

const what = (l: Line) => JSON.stringify([l.id, l.text, l.style, l.character]);
/** Lines no voice could speak: not tried again by itself. */
const failed = new Set<string>();
export const voicesToMake = (s: Story) => voiceKind(s) !== null && wanted(s).some((l) => !failed.has(what(l)));

let running: Promise<boolean> | null = null;
/** True when every line has a voice afterwards. A second call joins the one that is running. */
export function makeVoices(again = false): Promise<boolean> {
  if (again) failed.clear();
  running ??= work().finally(() => {
    running = null;
    useVoiceMaker.setState({ at: null });
  });
  return running;
}

async function work(): Promise<boolean> {
  const id = useStory.getState().story?.id;
  const over = new Set<VoiceKind>();
  useVoiceMaker.setState({ error: "" });
  for (let done = 0; ; done++) {
    // Look again each time: lines may change while voices are made.
    const story = useStory.getState().story;
    if (!story || story.id !== id) return false;
    const todo = wanted(story).filter((l) => !failed.has(what(l)));
    if (!todo.length) return missingLines(story).length === 0;
    const line = todo[0];
    const show = (wait: number) => useVoiceMaker.setState({ at: { done, of: done + todo.length, wait } });
    show(0);
    const kinds = voiceKinds(story).filter((k) => !over.has(k) && !(k === "phone" && line.audio));
    let made: { key: string; seconds: number } | null = null, by: VoiceKind = "own", error = "";
    for (by of kinds) {
      try {
        made = await speakLine(story, line, by, show);
        break;
      } catch (e) {
        // The next best voice goes on by itself: Google's free voices may be used up for today.
        error ||= e instanceof Error ? e.message : String(e);
        if (by !== "phone") over.add(by);
      }
    }
    if (useStory.getState().story?.id !== id) return false;
    if (!made) {
      failed.add(what(line));
      if (error) useVoiceMaker.setState({ error });
      continue;
    }
    // It still speaks, but the reason has to be seen: this voice is the flat one.
    if (by === "phone" && error) useVoiceMaker.setState({ error: `The app's own voices could not start, so the phone's voice was used. ${error}` });
    useStory.getState().patch((s) => {
      const scene = s.scenes.find((x) => x.lines.some((l) => l.id === line.id));
      const l = scene?.lines.find((x) => x.id === line.id);
      if (!scene || !l || l.audio !== line.audio || what(l) !== what(line)) return;
      l.audio = made.key;
      l.by = by;
      delete l.own;
      setLineLength(scene, l.id, made.seconds);
    });
  }
}
