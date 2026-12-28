"use client";
import { Music, Volume2, X } from "lucide-react";
import { useRef, useState } from "react";
import { voiceBridge } from "@/lib/client/bridge";
import { useStory } from "@/lib/client/store";
import { forgetKey, KEY_PAGE, saveKey, voiceKey } from "@/lib/client/acted";
import { makeVoices, missingLines, useVoiceMaker, voiceKind } from "@/lib/client/voice-maker";
import { phoneVoices, store } from "@/lib/client/voices";
import { APP_VOICES, appVoice } from "@/lib/audio/perform";
import { ACTED_VOICES, actedVoice } from "@/lib/story/acting";
import { label, LANGUAGES, MUSIC } from "@/lib/story/types";
import { Button, Progress, Section, Select, Slider, TextInput, Toggle } from "../ui";
import { Swatches } from "./People";

export function SoundTab() {
  const story = useStory((s) => s.story)!;
  const { change } = useStory.getState();
  const [error, setError] = useState("");
  const { at, error: voiceError } = useVoiceMaker();
  const [key, setKey] = useState(voiceKey);
  const file = useRef<HTMLInputElement>(null);
  const lines = story.scenes.flatMap((s) => s.lines);
  const missing = missingLines(story);
  const phone = voiceBridge();
  const { ready, voices } = phoneVoices(story.language);
  const kind = voiceKind(story);

  /** Speak everything again: the way of making voices changed. */
  const again = () => {
    change((st) => {
      for (const sc of st.scenes) for (const l of sc.lines) if (!l.own) delete l.audio;
    });
    void makeVoices(true);
  };
  const pick = async (f?: File) => {
    if (!f) return;
    setError("");
    try {
      const r = await store(story, "music", f, (f.name.split(".").pop() || "mp3").replace(/[^a-z0-9]/gi, "").slice(0, 5) || "mp3");
      change((s) => void (s.music.own = r.key));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Section title="Voices">
        {lines.length === 0 ? (
          <p className="text-sm text-muted">Nobody speaks in this story yet. Add speech in a scene.</p>
        ) : (
          <>
            <p className="text-sm">{missing.length ? `${missing.length} of ${lines.length} lines have no voice yet.` : `All ${lines.length} lines have a voice.`}</p>
            {at ? <Progress value={at.done / at.of} /> : (
              <div className="flex gap-2">
                {missing.length > 0 && voiceError && kind && <Button variant="primary" className="h-11 flex-1" icon={<Volume2 size={17} />} onClick={() => void makeVoices(true)}>Try again</Button>}
                {missing.length < lines.length && kind && <Button className="h-11 flex-1" onClick={again}>Say everything differently</Button>}
              </div>
            )}
            {voiceError && <p role="alert" className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{voiceError}</p>}
            {kind === "own" && <Select aria-label="Narrator's voice" className="h-11" value={story.narrator.own ?? ""} options={[{ value: "", label: `Narrator: voice that fits (${label(APP_VOICES.find((v) => v.name === appVoice(story, null))!.is)})` }, ...APP_VOICES.map((v) => ({ value: v.name, label: `Narrator: ${v.woman ? "woman" : "man"}, ${v.is}` }))]} onChange={(v) => change((st) => {
              if (v) st.narrator.own = v;
              else delete st.narrator.own;
              for (const sc of st.scenes) for (const l of sc.lines) if (!l.character && !l.own) delete l.audio;
            })} />}
            {kind === "own" && <p className="text-xs text-muted">Spoken by computer voices from Supertone, on this phone. Say so in your post. <a href="/voice/LICENSE.txt" className="underline underline-offset-4">Rules for using them</a></p>}
            {kind === "phone" && !voiceError && <p className="text-xs text-muted">The app&apos;s own voices speak English and Hindi. For {LANGUAGES[story.language]} the phone&apos;s voice is used, which has little feeling.</p>}
            {key ? (
              <>
                <Select aria-label="Narrator's voice" className="h-11" value={story.narrator.acted ?? ""} options={[{ value: "", label: `Narrator: voice that fits (${actedVoice(story, null)})` }, ...ACTED_VOICES.map((v) => ({ value: v.name, label: `Narrator: ${v.name}, ${v.woman ? "woman" : "man"}, ${v.is}` }))]} onChange={(v) => change((st) => {
                  if (v) st.narrator.acted = v;
                  else delete st.narrator.acted;
                  for (const sc of st.scenes) for (const l of sc.lines) if (!l.character && !l.own) delete l.audio;
                })} />
                <p className="flex items-center justify-between gap-3 text-xs text-muted"><span>Google&apos;s voices are on.</span><button type="button" className="h-9 shrink-0 font-medium text-fg underline underline-offset-4" onClick={() => (forgetKey(), setKey(""))}>Remove my key</button></p>
              </>
            ) : (
              <details>
                <summary className="flex h-11 cursor-pointer items-center text-sm font-medium text-muted">Use Google&apos;s voices instead</summary>
                <AddKey onAdded={() => (setKey(voiceKey()), again())} />
              </details>
            )}
            {!kind && phone && ready && voices.length === 0 && (
              <div className="space-y-3 rounded-lg bg-warn/12 p-3 text-sm">
                <p>Your phone has no offline {LANGUAGES[story.language]} voice either. Install it in the phone&apos;s speech settings, or record the lines yourself.</p>
                <Button className="h-10" onClick={() => phone.openSettings()}>Open speech settings</Button>
              </div>
            )}
          </>
        )}
        <Slider label="Volume of voices" value={story.voiceVolume} min={0} max={1.6} step={0.05} onChange={(v) => change((s) => void (s.voiceVolume = v), "voiceVolume")} />
      </Section>
      <Section title="Music">
        {story.music.own ? (
          <div className="flex items-center justify-between rounded-lg bg-panel p-3 text-sm"><span>Your own music</span><Button size="sm" className="h-9" icon={<X size={14} />} onClick={() => change((s) => void delete s.music.own)}>Remove</Button></div>
        ) : (
          <Select aria-label="Music" className="h-11" value={story.music.id} options={MUSIC.map((m) => ({ value: m, label: m === "none" ? "No music" : label(m) }))} onChange={(v) => change((s) => void (s.music.id = v))} />
        )}
        <Slider label="Volume of music" value={story.music.volume} min={0} max={1.2} step={0.05} onChange={(v) => change((s) => void (s.music.volume = v), "musicVolume")} />
        <input ref={file} type="file" accept="audio/*,.mp3,.m4a,.wav" className="hidden" onChange={(e) => (void pick(e.target.files?.[0]), (e.target.value = ""))} />
        <Button className="h-11 w-full" icon={<Music size={16} />} onClick={() => file.current?.click()}>Use my own music</Button>
        <p className="text-xs text-muted">The app&apos;s own music is free to publish. A film or chart song can get your reel muted or removed.</p>
      </Section>
      <Section title="Sound effects">
        <Slider label="Volume of sound effects" value={story.soundVolume} min={0} max={1.6} step={0.05} onChange={(v) => change((s) => void (s.soundVolume = v), "soundVolume")} />
      </Section>
      {error && <p role="alert" className="mx-4 mt-4 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
    </>
  );
}

/** Turns on Google's acted voices with the user's own key. */
function AddKey({ onAdded }: { onAdded: () => void }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const save = async () => {
    setState({ busy: true });
    try {
      await saveKey(text);
      onAdded();
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <div className="space-y-3 rounded-xl border border-line-2 p-4">
      <h3 className="font-semibold">Google&apos;s voices</h3>
      <p className="text-sm text-muted">You don&apos;t have to do this. Google&apos;s voices act in all five languages, and need your own key from Google. There is a free tier with limits.</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li><a href={KEY_PAGE} className="font-medium underline underline-offset-4">Open Google AI Studio</a> and sign in.</li>
        <li>Press Create API key and copy it.</li>
        <li>Paste it here.</li>
      </ol>
      <TextInput aria-label="Your Google key" type="password" autoComplete="off" className="h-11" value={text} onChange={(e) => setText(e.target.value)} />
      <Button variant="primary" className="h-11 w-full" disabled={!text.trim() || state.busy} onClick={() => void save()}>{state.busy ? "Checking the key" : "Turn on"}</Button>
      {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      <p className="text-xs text-muted">The words your people say are sent to Google. On the free tier Google may use them to improve its products. The key stays on this phone.</p>
    </div>
  );
}

export function SubtitlesTab() {
  const s = useStory((x) => x.story)!.subtitles;
  const { change } = useStory.getState();
  const set = (f: (x: typeof s) => void, group = "") => change((st) => void f(st.subtitles), group && `sub${group}`);
  return (
    <Section title="Subtitles">
      <Toggle checked={s.on} onChange={(v) => set((x) => void (x.on = v))} label="Show subtitles" />
      <Slider label="Size" value={s.size} min={0.6} max={1.8} step={0.05} disabled={!s.on} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((x) => void (x.size = v), "size")} />
      <Slider label="Position" value={s.position} min={0.1} max={0.92} step={0.01} disabled={!s.on} format={(v) => (v < 0.35 ? "Top" : v < 0.65 ? "Middle" : "Bottom")} onChange={(v) => set((x) => void (x.position = v), "position")} />
      <Swatches name="Colour" list={["#ffffff", "#ffe14d", "#7ee0ff", "#9dff8a", "#ff9ec4"]} value={s.color} onPick={(v) => set((x) => void (x.color = v))} />
      <Toggle checked={s.outline} onChange={(v) => set((x) => void (x.outline = v))} label="Dark outline" />
      <Toggle checked={s.background} onChange={(v) => set((x) => void (x.background = v))} label="Dark box behind the words" />
      <Toggle checked={s.names} onChange={(v) => set((x) => void (x.names = v))} label="Show who is speaking" />
    </Section>
  );
}
