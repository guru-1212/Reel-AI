"use client";
import { ArrowLeft, Captions, Clapperboard, Music, Pause, Play, Redo2, Undo2, Users, Video } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Player } from "@/lib/client/player";
import { saveThumb } from "@/lib/client/projects";
import { useStory } from "@/lib/client/store";
import { restVoices } from "@/lib/client/own-voices";
import { makeVoices, useVoiceMaker, voicesToMake } from "@/lib/client/voice-maker";
import { sceneAt, storyDuration } from "@/lib/story/types";
import { go } from "../App";
import { clock } from "../Home";
import { Button, cn, IconButton, Spinner } from "../ui";
import { Export } from "./Export";
import { People } from "./People";
import { Scenes } from "./Scenes";
import { SoundTab, SubtitlesTab } from "./SoundTab";

const TABS = [["scenes", "Scenes", Clapperboard], ["people", "People", Users], ["sound", "Sound", Music], ["text", "Text", Captions]] as const;
type Tab = (typeof TABS)[number][0];

export function Studio() {
  const story = useStory((s) => s.story)!;
  const { undo, redo, select, change } = useStory.getState();
  const past = useStory((s) => s.past.length), future = useStory((s) => s.future.length), saved = useStory((s) => s.saved);
  const making = useVoiceMaker((s) => s.at);
  const [tab, setTab] = useState<Tab>("scenes");
  const [exporting, setExporting] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);

  // A new player each time the export closes: only one 3D scene is in memory at once.
  useEffect(() => {
    if (exporting) return;
    const p = new Player();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlayer(p);
    return () => {
      p.close();
      setPlayer(null);
    };
  }, [exporting]);
  useEffect(() => player?.show(story), [player, story]);

  // Every line gets its voice by itself, also after a change, once the typing stops.
  useEffect(() => {
    if (exporting || making) return;
    const timer = setTimeout(() => voicesToMake(story) && void makeVoices(), 1500);
    return () => clearTimeout(timer);
  }, [story, exporting, making]);
  useEffect(() => restVoices, []);

  // Picture for the home screen, once things are ready and quiet.
  useEffect(() => {
    if (!player) return;
    const timer = setTimeout(() => void player.thumb().then((b) => b && saveThumb(story.id, b)), 1800);
    return () => clearTimeout(timer);
  }, [player, story]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key === " " && player) {
        e.preventDefault();
        if (player.state.playing) player.pause();
        else void player.play();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [player, undo, redo]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-1 border-b border-line px-2 py-2">
        <IconButton label="Your stories" size="lg" onClick={() => go("/")}><ArrowLeft size={20} /></IconButton>
        <input
          aria-label="Title of the story"
          value={story.title}
          onChange={(e) => change((s) => void (s.title = e.target.value), "title")}
          className="min-w-0 flex-1 truncate rounded-md bg-transparent px-2 py-1.5 text-sm font-semibold outline-none focus:bg-panel-2"
        />
        {saved === "failed" && <span role="alert" className="text-xs text-bad">Not saved: storage is full</span>}
        <IconButton label="Undo" size="lg" disabled={!past} onClick={undo}><Undo2 size={19} /></IconButton>
        <IconButton label="Redo" size="lg" disabled={!future} onClick={redo}><Redo2 size={19} /></IconButton>
        <Button variant="primary" className="ml-1 h-10" icon={<Video size={17} />} onClick={() => setExporting(true)}>Export</Button>
      </header>
      {making && <p role="status" className="flex items-center gap-2 border-b border-line px-4 py-2 text-xs text-muted"><Spinner className="h-3.5 w-3.5" /> {making.wait ? `Google asks to wait ${making.wait} seconds` : `Acting the voices, ${Math.min(making.done + 1, making.of)} of ${making.of}`}</p>}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex h-[44dvh] shrink-0 flex-col bg-black lg:h-auto lg:flex-1">{player && <Preview player={player} onScene={select} />}</div>
        <div className="flex min-h-0 flex-1 flex-col lg:w-[440px] lg:flex-none lg:border-l lg:border-line">
          <nav role="tablist" className="flex border-b border-line">
            {TABS.map(([id, name, Icon]) => (
              <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("flex h-12 flex-1 items-center justify-center gap-1.5 border-b-2 border-transparent text-xs font-semibold text-muted", tab === id && "border-accent text-fg")}>
                <Icon size={16} /> {name}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto pb-6">
            {tab === "scenes" && <Scenes seek={(t) => player?.seek(t)} />}
            {tab === "people" && <People />}
            {tab === "sound" && <SoundTab />}
            {tab === "text" && <SubtitlesTab />}
          </div>
        </div>
      </div>
      {exporting && <Export onClose={() => setExporting(false)} />}
    </div>
  );
}

function Preview({ player, onScene }: { player: Player; onScene: (id: string) => void }) {
  const st = useSyncExternalStore(player.subscribe, player.snapshot, player.snapshot);
  const story = useStory((s) => s.story)!;
  const total = storyDuration(story);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    player.attach(canvas.current);
    return () => player.attach(null);
  }, [player]);
  const now = sceneAt(story, st.time)?.scene.id;
  // While it plays, the editor follows the scene on screen.
  useEffect(() => {
    if (st.playing && now) onScene(now);
  }, [st.playing, now, onScene]);
  const parts = useMemo(() => story.scenes.map((s) => ({ id: s.id, w: (s.duration / total) * 100 })), [story, total]);
  return (
    <>
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <canvas ref={canvas} data-testid="preview" onClick={() => (st.playing ? player.pause() : void player.play())} className="max-h-full max-w-full" />
        {st.loading !== null && !st.error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 text-sm">
            <Spinner /> Getting people and places ready, {Math.round(st.loading * 100)}%
          </div>
        )}
        {st.error && <p role="alert" className="absolute inset-x-4 rounded-lg bg-panel px-4 py-3 text-center text-sm text-bad">{st.error}</p>}
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <button type="button" data-testid="play" data-playing={st.playing} aria-label={st.playing ? "Pause" : "Play"} disabled={st.loading !== null || st.mixing} onClick={() => (st.playing ? player.pause() : void player.play())} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-black disabled:opacity-40">
          {st.mixing ? <Spinner /> : st.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
        </button>
        <div className="relative h-11 min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex h-1.5 -translate-y-1/2 gap-0.5">
            {parts.map((p) => <span key={p.id} style={{ width: `${p.w}%` }} className={cn("rounded-full bg-line-2", p.id === now && "bg-faint")} />)}
          </div>
          <div className="pointer-events-none absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent" style={{ width: `${(st.time / total) * 100}%` }} />
          <input type="range" aria-label="Time" min={0} max={total} step={0.01} value={st.time} onChange={(e) => player.seek(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          <span className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${(st.time / total) * 100}%` }} />
        </div>
        <span data-testid="time" className="shrink-0 text-xs tabular-nums text-muted">{clock(st.time)} / {clock(total)}</span>
      </div>
    </>
  );
}
