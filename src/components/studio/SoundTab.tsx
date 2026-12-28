"use client";
import { Music, Volume2, X } from "lucide-react";
import { useRef, useState } from "react";
import { voiceBridge } from "@/lib/client/bridge";
import { useStory } from "@/lib/client/store";
import { phoneVoices, speakLine, store } from "@/lib/client/voices";
import { setLineLength } from "@/lib/story/edit";
import { label, LANGUAGES, MUSIC } from "@/lib/story/types";
import { Button, Progress, Section, Select, Slider, Toggle } from "../ui";
import { Swatches } from "./People";

export function SoundTab() {
  const story = useStory((s) => s.story)!;
  const { change } = useStory.getState();
  const [error, setError] = useState("");
  const [at, setAt] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const lines = story.scenes.flatMap((s) => s.lines);
  const missing = lines.filter((l) => !l.audio);
  const phone = voiceBridge();
  const { ready, voices } = phoneVoices(story.language);

  const makeAll = async () => {
    setError("");
    try {
      for (const [i, l] of missing.entries()) {
        setAt(i / missing.length);
        const st = useStory.getState().story;
        if (st?.id !== story.id) return;
        const r = await speakLine(st, l, st.characters.find((c) => c.id === l.character)?.voice ?? st.narrator);
        change((s) => {
          const sc = s.scenes.find((x) => x.lines.some((y) => y.id === l.id));
          const line = sc?.lines.find((y) => y.id === l.id);
          if (!sc || !line || line.text !== l.text) return;
          line.audio = r.key;
          delete line.own;
          setLineLength(sc, l.id, r.seconds);
        }, "voices");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setAt(null);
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
        ) : phone ? (
          <>
            <p className="text-sm">{missing.length ? `${missing.length} of ${lines.length} lines have no voice yet.` : `All ${lines.length} lines have a voice.`}</p>
            {ready && voices.length === 0 ? (
              <div className="space-y-3 rounded-lg bg-warn/12 p-3 text-sm">
                <p>Your phone has no offline {LANGUAGES[story.language]} voice. Install it in the phone&apos;s speech settings, or record the lines yourself.</p>
                <Button className="h-10" onClick={() => phone.openSettings()}>Open speech settings</Button>
              </div>
            ) : (
              missing.length > 0 && <Button variant="primary" className="h-11 w-full" icon={<Volume2 size={17} />} disabled={at !== null} onClick={() => void makeAll()}>{at === null ? "Make all voices" : "Making voices"}</Button>
            )}
            {at !== null && <Progress value={at} />}
          </>
        ) : (
          <p className="text-sm text-muted">Voices are made by the phone app. Here you can record each line in its scene.</p>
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
