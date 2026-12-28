"use client";
import { ArrowDown, ArrowUp, Camera, Copy, Footprints, MessageSquareQuote, Mic, MoreVertical, Plus, RefreshCw, Smile, Sparkles, Square, Trash2, Volume2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useVoiceMaker, voiceKind } from "@/lib/client/voice-maker";
import { actingStyle } from "@/lib/story/acting";
import { newId, useStory } from "@/lib/client/store";
import { record, speakLine, store, type Recording } from "@/lib/client/voices";
import { actionLength, speechSeconds } from "@/lib/story/direct";
import { copyScene, moveScene, refit, removeLine, removeScene, setLineLength, setLineText } from "@/lib/story/edit";
import { readScene, rereadScene } from "@/lib/story/reader";
import { ACTIONS, EFFECTS, EXPRESSIONS, label, LIGHTS, MOVES, PLACES, SHOTS, SOUNDS, WEATHERS, type Line, type Scene, type VoiceKind } from "@/lib/story/types";
import { Button, cn, IconButton, Menu, NumberInput, Section, Select, Toggle } from "../ui";

const opts = <T extends string>(list: readonly T[]) => list.map((value) => ({ value, label: label(value) }));
const FX_LENGTH: Record<string, number> = { flicker: 1.6, lights_out: 0.4, door_open: 2.6, door_close: 0.7, fade_out: 1.2, fade_in: 1, flash: 0.4, fire: 4, lightning: 0.8 };

export function Scenes({ seek }: { seek: (t: number) => void }) {
  const story = useStory((s) => s.story)!;
  const sceneId = useStory((s) => s.sceneId);
  const { change, select } = useStory.getState();
  const i = Math.max(0, story.scenes.findIndex((s) => s.id === sceneId));
  const scene = story.scenes[i];
  const start = (n: number) => story.scenes.slice(0, n).reduce((a, s) => a + s.duration, 0);
  const open = (n: number) => {
    const s = useStory.getState().story!;
    const x = s.scenes[Math.min(n, s.scenes.length - 1)];
    select(x.id);
    seek(s.scenes.slice(0, s.scenes.indexOf(x)).reduce((a, y) => a + y.duration, 0) + Math.min(0.6, x.duration / 3));
  };
  const add = () => {
    change((s) => {
      const { scene: fresh } = readScene("", { lang: s.language, genre: s.genre, people: [], characters: [], place: scene.place, light: scene.light, last: null, script: true });
      const who = scene.actors.find((a) => !a.shadow)?.character ?? s.characters[0]?.id;
      Object.assign(fresh, { id: newId("scn"), doubts: [], actors: who ? [{ character: who, mark: "a", moods: [], actions: [] }] : [], shots: [{ id: newId("sht"), t: 0, shot: "medium", move: "push_in", target: who }] });
      s.scenes.splice(i + 1, 0, fresh);
    });
    open(i + 1);
  };

  return (
    <>
      <div className="no-bar flex gap-2 overflow-x-auto border-b border-line px-4 py-3">
        {story.scenes.map((s, n) => (
          <button key={s.id} type="button" data-testid="scene-chip" onClick={() => open(n)} aria-current={n === i} className={cn("h-14 w-28 shrink-0 rounded-lg border border-line bg-panel px-2.5 text-left", n === i && "border-accent bg-accent-soft")}>
            <span className="flex items-center justify-between text-xs font-semibold"><span>Scene {n + 1}</span>{s.doubts.length > 0 && <span aria-label="Please check" className="h-2 w-2 rounded-full bg-warn" />}</span>
            <span className="mt-0.5 block truncate text-xs text-muted">{label(s.place)}, {s.duration.toFixed(1)} s</span>
          </button>
        ))}
        <button type="button" onClick={add} aria-label="Add a scene" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-line-2 text-muted hover:text-fg"><Plus size={18} /></button>
      </div>
      {scene && <SceneEditor key={scene.id} scene={scene} index={i} start={start(i)} seek={seek} open={open} />}
    </>
  );
}

function SceneEditor({ scene, index, start, seek, open }: { scene: Scene; index: number; start: number; seek: (t: number) => void; open: (n: number) => void }) {
  const story = useStory((s) => s.story)!;
  const { change } = useStory.getState();
  const [text, setText] = useState(scene.text);
  const edit = (f: (s: Scene) => void, group = "") =>
    change((st) => {
      const s = st.scenes.find((x) => x.id === scene.id);
      if (!s) return;
      f(s);
      refit(s);
    }, group && `${scene.id}/${group}`);
  const people = story.characters.map((c) => ({ value: c.id, label: c.name }));
  const lead = scene.actors.find((a) => !a.shadow)?.character ?? story.characters[0]?.id;
  const visible = scene.actors.filter((a) => !a.shadow);
  const nameOf = (id?: string | null) => story.characters.find((c) => c.id === id)?.name ?? "Narrator";
  const end = Math.max(0, ...scene.lines.map((l) => l.t + l.dur), ...scene.actors.flatMap((a) => a.actions.map((x) => x.t + x.dur)));
  /** Add someone to the scene if they aren't in it yet. */
  const actor = (s: Scene, id: string) => {
    let a = s.actors.find((x) => x.character === id && !x.shadow);
    if (!a) s.actors.push((a = { character: id, mark: ["a", "b", "c"][s.actors.filter((x) => !x.shadow).length] ?? "c", moods: [], actions: [] }));
    return s.actors.find((x) => x.character === id && !x.shadow)!;
  };
  const again = () => {
    change((st) => {
      const n = st.scenes.findIndex((x) => x.id === scene.id);
      const r = rereadScene(JSON.parse(JSON.stringify(st)), n, text);
      st.characters.push(...r.added);
      st.scenes[n] = r.scene;
    });
    seek(start + 0.4);
  };

  return (
    <>
      {scene.doubts.length > 0 && (
        <div role="status" className="mx-4 mt-4 flex items-center gap-3 rounded-lg bg-warn/12 px-3 py-2.5 text-sm">
          <p className="flex-1">{DOUBTS(scene.doubts)}</p>
          <Button size="sm" className="h-9" onClick={() => edit((s) => void (s.doubts = []))}>Looks right</Button>
        </div>
      )}
      <Section
        title={`Scene ${index + 1}`}
        actions={
          <Menu
            align="end"
            trigger={<button type="button" aria-label="More for this scene" className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-panel-3"><MoreVertical size={17} /></button>}
            items={[
              { label: "Move earlier", icon: <ArrowUp size={15} />, disabled: index === 0, onSelect: () => (change((s) => moveScene(s, index, index - 1)), open(index - 1)) },
              { label: "Move later", icon: <ArrowDown size={15} />, disabled: index === story.scenes.length - 1, onSelect: () => (change((s) => moveScene(s, index, index + 1)), open(index + 1)) },
              { label: "Make a copy", icon: <Copy size={15} />, onSelect: () => (change((s) => void copyScene(s, scene.id, newId)), open(index + 1)) },
              { label: "Delete scene", icon: <Trash2 size={15} />, danger: true, disabled: story.scenes.length < 2, onSelect: () => (change((s) => void removeScene(s, scene.id)), open(Math.max(0, index - 1))) },
            ]}
          />
        }
      >
        <textarea aria-label="Text of the scene" value={text} onChange={(e) => setText(e.target.value)} rows={3} className="w-full resize-y rounded-lg border border-line bg-panel-2 p-3 text-sm leading-relaxed outline-none focus:border-accent" />
        {text.trim() !== scene.text.trim() && text.trim() && (
          <div className="flex items-center gap-3">
            <Button variant="primary" className="h-10" icon={<RefreshCw size={15} />} onClick={again}>Read again</Button>
            <p className="text-xs text-muted">Builds this scene from the new text. Your changes below are replaced.</p>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          <Labeled name="Place"><Select aria-label="Place" className="h-10" value={scene.place} options={opts(PLACES)} onChange={(v) => edit((s) => void (s.place = v))} /></Labeled>
          <Labeled name="Light"><Select aria-label="Light" className="h-10" value={scene.light} options={opts(LIGHTS)} onChange={(v) => edit((s) => void (s.light = v))} /></Labeled>
          <Labeled name="Weather"><Select aria-label="Weather" className="h-10" value={scene.weather} options={opts(WEATHERS)} onChange={(v) => edit((s) => void (s.weather = v))} /></Labeled>
        </div>
        <div className="flex items-center justify-between gap-3">
          <Toggle checked={scene.auto} onChange={(v) => edit((s) => void (s.auto = v))} label="Length follows the action" />
          {!scene.auto && <span className="flex items-center gap-2 text-xs text-muted"><NumberInput value={scene.duration} min={1} max={60} step={0.5} onChange={(v) => edit((s) => void (s.duration = v), "length")} /> s</span>}
        </div>
      </Section>

      <Group icon={<MessageSquareQuote size={15} />} title="Speech" onAdd={() => edit((s) => {
        const words = "New line";
        if (lead) actor(s, lead);
        s.lines.push({ id: newId("lin"), t: Math.round((end + 0.2) * 10) / 10, character: lead ?? null, text: words, dur: speechSeconds(words, story.language) });
      })}>
        {scene.lines.map((l) => <LineRow key={l.id} scene={scene} line={l} people={people} edit={edit} seek={(t) => seek(start + t)} />)}
      </Group>

      <Group icon={<Footprints size={15} />} title="Movement" onAdd={lead ? () => edit((s) => void actor(s, lead).actions.push({ id: newId("act"), t: 0.3, dur: actionLength("wave", story.genre), do: "wave" })) : undefined}>
        {visible.flatMap((a) => a.actions.map((x) => (
          <Row key={x.id} t={x.t} dur={x.dur} onTime={(v) => edit((s) => void (find(s, a.character, x.id)!.t = v), x.id)} onDur={(v) => edit((s) => void (find(s, a.character, x.id)!.dur = v), `${x.id}d`)} onShow={() => seek(start + x.t + x.dur / 2)} onRemove={() => edit((s) => { const c = actor(s, a.character); c.actions = c.actions.filter((y) => y.id !== x.id); })}>
            <Select aria-label="Who" className="h-10" value={a.character} options={people} onChange={(v) => edit((s) => { const from = actor(s, a.character); const it = from.actions.find((y) => y.id === x.id)!; from.actions = from.actions.filter((y) => y.id !== x.id); actor(s, v).actions.push(it); })} />
            <Select aria-label="Movement" className="h-10" value={x.do} options={opts(ACTIONS)} onChange={(v) => edit((s) => { const it = find(s, a.character, x.id)!; it.do = v; it.dur = actionLength(v, story.genre); })} />
            <Select aria-label="Towards" className="h-10" value={x.target ?? ""} options={[{ value: "", label: "No target" }, { value: "door", label: "The door" }, ...people.filter((p) => p.value !== a.character)]} onChange={(v) => edit((s) => { const it = find(s, a.character, x.id)!; if (v) it.target = v; else delete it.target; })} />
          </Row>
        )))}
      </Group>

      <Group icon={<Smile size={15} />} title="Feelings" onAdd={lead ? () => edit((s) => void actor(s, lead).moods.push({ t: 0, is: "happy" })) : undefined}>
        {visible.flatMap((a) => a.moods.map((m, n) => (
          <Row key={`${a.character}${n}`} t={m.t} onTime={(v) => edit((s) => void (actor(s, a.character).moods[n].t = v), `${a.character}m${n}`)} onShow={() => seek(start + m.t + 0.6)} onRemove={() => edit((s) => void actor(s, a.character).moods.splice(n, 1))}>
            <Select aria-label="Who" className="h-10" value={a.character} options={people} onChange={(v) => edit((s) => { const [it] = actor(s, a.character).moods.splice(n, 1); actor(s, v).moods.push(it); })} />
            <Select aria-label="Feeling" className="h-10" value={m.is} options={opts(EXPRESSIONS)} onChange={(v) => edit((s) => void (actor(s, a.character).moods[n].is = v))} />
          </Row>
        )))}
      </Group>

      <Group icon={<Camera size={15} />} title="Camera" onAdd={() => edit((s) => void s.shots.push({ id: newId("sht"), t: Math.round(scene.duration * 5) / 10, shot: "close", move: "push_in", target: lead }))}>
        {[...scene.shots].sort((a, b) => a.t - b.t).map((x) => (
          <Row key={x.id} t={x.t} onTime={(v) => edit((s) => void (s.shots.find((y) => y.id === x.id)!.t = v), x.id)} onShow={() => seek(start + x.t + 0.3)} onRemove={scene.shots.length > 1 ? () => edit((s) => void (s.shots = s.shots.filter((y) => y.id !== x.id))) : undefined}>
            <Select aria-label="Shot" className="h-10" value={x.shot} options={opts(SHOTS)} onChange={(v) => edit((s) => void (s.shots.find((y) => y.id === x.id)!.shot = v))} />
            <Select aria-label="Camera movement" className="h-10" value={x.move} options={opts(MOVES)} onChange={(v) => edit((s) => void (s.shots.find((y) => y.id === x.id)!.move = v))} />
            <Select aria-label="Camera looks at" className="h-10" value={x.target ?? ""} options={[{ value: "", label: "Main person" }, { value: "door", label: "The door" }, ...people]} onChange={(v) => edit((s) => { const it = s.shots.find((y) => y.id === x.id)!; if (v) it.target = v; else delete it.target; })} />
          </Row>
        ))}
      </Group>

      <Group icon={<Volume2 size={15} />} title="Sound effects" onAdd={() => edit((s) => void s.sounds.push({ id: newId("snd"), t: 0.5, sound: "suspense_sting", volume: 0.9 }))}>
        {scene.sounds.map((x) => (
          <Row key={x.id} t={x.t} onTime={(v) => edit((s) => void (s.sounds.find((y) => y.id === x.id)!.t = v), x.id)} onRemove={() => edit((s) => void (s.sounds = s.sounds.filter((y) => y.id !== x.id)))}>
            <Select aria-label="Sound" className="h-10" value={x.sound} options={opts(SOUNDS)} onChange={(v) => edit((s) => void (s.sounds.find((y) => y.id === x.id)!.sound = v))} />
            <input type="range" aria-label="Volume of the sound" min={0} max={1.5} step={0.05} value={x.volume} onChange={(e) => edit((s) => void (s.sounds.find((y) => y.id === x.id)!.volume = Number(e.target.value)), `${x.id}v`)} className="h-10 min-w-0 flex-1" />
          </Row>
        ))}
      </Group>

      <Group icon={<Sparkles size={15} />} title="Effects" onAdd={() => edit((s) => void s.effects.push({ id: newId("fx"), t: 0, dur: 1.6, fx: "flicker" }))}>
        {scene.effects.map((x) => (
          <Row key={x.id} t={x.t} dur={x.dur} onTime={(v) => edit((s) => void (s.effects.find((y) => y.id === x.id)!.t = v), x.id)} onDur={(v) => edit((s) => void (s.effects.find((y) => y.id === x.id)!.dur = v), `${x.id}d`)} onShow={() => seek(start + x.t + x.dur * 0.6)} onRemove={() => edit((s) => void (s.effects = s.effects.filter((y) => y.id !== x.id)))}>
            <Select aria-label="Effect" className="h-10" value={x.fx} options={opts(EFFECTS)} onChange={(v) => edit((s) => { const it = s.effects.find((y) => y.id === x.id)!; it.fx = v; it.dur = FX_LENGTH[v] ?? 1; })} />
          </Row>
        ))}
      </Group>

      <Section title={scene.place === "news_studio" ? "Headline and title" : "Title on screen"}>
        {scene.place === "news_studio" && <input aria-label="Headline" value={scene.headline ?? ""} placeholder="Headline under the presenter" onChange={(e) => edit((s) => void (s.headline = e.target.value), "headline")} className="h-10 w-full rounded-md border border-line bg-panel-2 px-3 text-sm outline-none focus:border-accent" />}
        <input aria-label="Title on screen" value={scene.title?.text ?? ""} placeholder="No title in this scene" onChange={(e) => edit((s) => { const v = e.target.value; if (!v) delete s.title; else if (s.title) s.title.text = v; else s.title = { t: 0.4, dur: 3, text: v }; }, "title")} className="h-10 w-full rounded-md border border-line bg-panel-2 px-3 text-sm outline-none focus:border-accent" />
      </Section>
      <p className="px-4 pt-3 text-xs text-faint">In this scene: {visible.map((a) => nameOf(a.character)).join(", ") || "nobody"}</p>
    </>
  );
}

const DOUBTS = (d: string[]) => {
  const parts = d.map((x) => ({ place: "where this happens", speaker: "who is speaking", sentence: "one of the sentences" })[x] ?? x);
  return `I wasn't sure about ${parts.join(" and ")}. Please check.`;
};
const find = (s: Scene, who: string, id: string) => s.actors.find((a) => a.character === who && !a.shadow)?.actions.find((x) => x.id === id);

function Labeled({ name, children }: { name: string; children: ReactNode }) {
  return <div className="space-y-1"><span className="text-xs text-muted">{name}</span>{children}</div>;
}

function Group({ icon, title, onAdd, children }: { icon: ReactNode; title: string; onAdd?: () => void; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><span className="text-muted">{icon}</span>{title}</h3>
        {onAdd && <IconButton label={`Add: ${title}`} size="lg" onClick={onAdd}><Plus size={18} /></IconButton>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Row({ t, dur, onTime, onDur, onShow, onRemove, children }: { t: number; dur?: number; onTime: (v: number) => void; onDur?: (v: number) => void; onShow?: () => void; onRemove?: () => void; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-panel p-2">
      <div className="flex items-center gap-2">{children}</div>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted">
        <span>At</span><NumberInput value={t} min={0} max={60} step={0.1} onChange={onTime} /><span>s</span>
        {onDur && dur !== undefined && (<><span className="ml-1">for</span><NumberInput value={dur} min={0.1} max={30} step={0.1} onChange={onDur} /><span>s</span></>)}
        <span className="flex-1" />
        {onShow && <button type="button" onClick={onShow} className="h-9 rounded-md px-2.5 font-medium text-fg hover:bg-panel-3">Show</button>}
        {onRemove && <IconButton label="Remove" onClick={onRemove}><Trash2 size={15} /></IconButton>}
      </div>
    </div>
  );
}

function LineRow({ scene, line, people, edit, seek }: { scene: Scene; line: Line; people: { value: string; label: string }[]; edit: (f: (s: Scene) => void, group?: string) => void; seek: (t: number) => void }) {
  const { change } = useStory.getState();
  const [busy, setBusy] = useState<"" | "voice" | "recording" | "saving">("");
  const [error, setError] = useState("");
  const rec = useRef<Recording | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const story = useStory((s) => s.story)!;
  const kind = voiceKind(story);
  const making = useVoiceMaker((s) => s.at) !== null;
  const keep = (key: string, seconds: number, by: VoiceKind | null) =>
    change((st) => {
      const s = st.scenes.find((x) => x.id === scene.id);
      const l = s?.lines.find((x) => x.id === line.id);
      if (!s || !l) return;
      l.audio = key;
      if (by) {
        l.by = by;
        delete l.own;
      } else l.own = true;
      setLineLength(s, line.id, seconds);
    });
  const run = async (state: typeof busy, f: () => Promise<void>) => {
    setBusy(state);
    setError("");
    try {
      await f();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy("");
  };
  const voice = () => run("voice", async () => {
    const st = useStory.getState().story!;
    const r = await speakLine(st, line, kind!);
    keep(r.key, r.seconds, kind);
  });
  const toggleRecord = async () => {
    if (rec.current) {
      const r = rec.current;
      rec.current = null;
      await run("saving", async () => {
        const blob = await r.stop();
        const x = await store(useStory.getState().story!, line.id, blob, blob.type.includes("mp4") ? "m4a" : "webm");
        keep(x.key, x.seconds, null);
      });
      return;
    }
    setError("");
    try {
      rec.current = await record();
      setBusy("recording");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div className="rounded-lg bg-panel p-2">
      <div className="flex items-center gap-2">
        <Select aria-label="Speaker" className="h-10" value={line.character ?? ""} options={[{ value: "", label: "Narrator" }, ...people]} onChange={(v) => edit((s) => {
          const l = s.lines.find((x) => x.id === line.id)!;
          l.character = v || null;
          if (!l.own) delete l.audio;
          if (v && !s.actors.some((a) => a.character === v && !a.shadow)) s.actors.push({ character: v, mark: ["a", "b", "c"][s.actors.filter((a) => !a.shadow).length] ?? "c", moods: [], actions: [] });
        })} />
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">At <NumberInput value={line.t} min={0} max={60} step={0.1} onChange={(v) => edit((s) => void (s.lines.find((x) => x.id === line.id)!.t = v), line.id)} /> s</span>
        <IconButton label="Remove this line" onClick={() => edit((s) => removeLine(s, line.id))}><Trash2 size={15} /></IconButton>
      </div>
      <textarea aria-label="Words" rows={2} value={line.text} onChange={(e) => change((s) => setLineText(s, scene.id, line.id, e.target.value), `${line.id}text`)} className="mt-2 w-full resize-y rounded-md border border-line bg-panel-2 p-2.5 text-sm outline-none focus:border-accent" />
      <label className="mt-1.5 flex items-center gap-2 text-xs text-muted">
        <span className="shrink-0">Said</span>
        <input aria-label="How it is said" value={line.style ?? ""} placeholder={actingStyle(story, scene, line)} onChange={(e) => edit((s) => {
          const l = s.lines.find((x) => x.id === line.id)!;
          if (e.target.value) l.style = e.target.value;
          else delete l.style;
          if (!l.own) delete l.audio;
        }, `${line.id}style`)} className="h-10 min-w-0 flex-1 rounded-md border border-line bg-panel-2 px-2.5 text-sm text-fg outline-none placeholder:text-faint focus:border-accent" />
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {kind && <Button className="h-10" icon={<Volume2 size={15} />} disabled={!!busy || making} onClick={() => void voice()}>{busy === "voice" ? "Making voice" : line.audio && !line.own ? "Say it differently" : "Make voice"}</Button>}
        <Button className={cn("h-10", busy === "recording" && "bg-bad text-white hover:bg-bad")} icon={busy === "recording" ? <Square size={14} fill="currentColor" /> : <Mic size={15} />} disabled={busy === "voice" || busy === "saving"} onClick={() => void toggleRecord()}>{busy === "recording" ? "Stop" : line.own ? "Record again" : "Record"}</Button>
        <input ref={file} type="file" accept="audio/*,.mp3,.m4a,.wav" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void run("saving", async () => {
            const x = await store(useStory.getState().story!, line.id, f, (f.name.split(".").pop() || "mp3").replace(/[^a-z0-9]/gi, "").slice(0, 5) || "mp3");
            keep(x.key, x.seconds, null);
          });
        }} />
        <Button className="h-10" disabled={!!busy} onClick={() => file.current?.click()}>Use a file</Button>
        <button type="button" onClick={() => seek(line.t + line.dur * 0.4)} className="h-10 rounded-md px-2.5 text-xs font-medium hover:bg-panel-3">Show</button>
        <span className="ml-auto text-xs text-muted">{line.audio ? (line.own ? "Your own sound" : "Voice ready") : making ? "Voice is coming" : "No voice yet"}, {line.dur.toFixed(1)} s</span>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-bad">{error}</p>}
    </div>
  );
}
