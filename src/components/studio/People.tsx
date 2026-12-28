"use client";
import { Plus } from "lucide-react";
import { voiceKind } from "@/lib/client/voice-maker";
import { phoneVoices } from "@/lib/client/voices";
import { useStory } from "@/lib/client/store";
import { APP_VOICES, appVoice } from "@/lib/audio/perform";
import { ACTED_VOICES, actedVoice } from "@/lib/story/acting";
import { HAIR, MODELS } from "@/lib/story/direct";
import { makeCharacter, VOICE_PITCH } from "@/lib/story/reader";
import { BODIES, label, type Character } from "@/lib/story/types";
import { Button, cn, Section, Select, Slider, Toggle } from "../ui";

const SKIN = ["#ffffff", "#f0d5c0", "#dcb79c", "#bf9478", "#96705a", "#6e5143"];
const HAIR_COLORS = ["#1d1512", "#3b2417", "#6b4226", "#a8763e", "#7a1f1f", "#b9b4ac"];
const CLOTHES = ["#3f6f8f", "#8a3b3b", "#4d6b45", "#c9a24b", "#6a4f86", "#d8d3c8", "#26282d", "#c65f7f"];
const HAIR_NAMES: Record<string, string> = { short01: "Short, side", short02: "Short, fringe", short03: "Long fringe", short04: "Combed back", cortu_short_messy_hair: "Messy", long01: "Long", ponytail01: "Ponytail", bob01: "Bob, side", bob02: "Bob", braid01: "Braid", rehmanpolanski_hair_bun_brown: "Bun" };
const CLOTHES_NAMES: Record<string, string> = { casual: "Casual", shirt: "Long shirt", sport: "Sport", suit: "Suit", dress: "Dress" };
const RECOLOUR = /casual|shirt|sport|boy|girl|old/;

export function People() {
  const story = useStory((s) => s.story)!;
  const { change } = useStory.getState();
  const { voices } = phoneVoices(story.language);
  const add = () => change((s) => {
    const top = Math.max(0, ...s.characters.map((c) => Number(c.id.split("_")[1]) || 0));
    s.characters.push(makeCharacter(`Person ${s.characters.length + 1}`, s.characters.length % 2 ? "woman" : "man", top, s.genre));
  });
  return (
    <>
      {story.characters.map((c) => <Person key={c.id} c={c} voices={voices.map((v, i) => ({ value: v.name, label: `Voice ${i + 1}` }))} />)}
      <div className="p-4">
        <Button className="h-11 w-full" icon={<Plus size={17} />} onClick={add}>Add a person</Button>
        <p className="mt-3 text-xs text-muted">Someone new appears in a scene when you give them speech or a movement there.</p>
      </div>
    </>
  );
}

function Person({ c, voices }: { c: Character; voices: { value: string; label: string }[] }) {
  const { change } = useStory.getState();
  const set = (f: (c: Character) => void, group = "") => change((s) => void f(s.characters.find((x) => x.id === c.id)!), group && `${c.id}${group}`);
  /** A different voice means the lines have to be spoken again. */
  const voice = (f: (c: Character) => void, group = "") => change((s) => {
    f(s.characters.find((x) => x.id === c.id)!);
    for (const sc of s.scenes) for (const l of sc.lines) if (l.character === c.id && !l.own) delete l.audio;
  }, group && `${c.id}${group}`);
  const models = MODELS[c.body];
  const story = useStory((s) => s.story)!;
  const kind = voiceKind(story);
  return (
    <Section title={c.relation ? `${c.name}, ${c.relation}` : c.name}>
      <div className="grid grid-cols-2 gap-2">
        <input aria-label="Name" value={c.name} onChange={(e) => set((x) => void (x.name = e.target.value), "name")} className="h-10 min-w-0 rounded-md border border-line bg-panel-2 px-3 text-sm outline-none focus:border-accent" />
        <Select aria-label="Body" className="h-10" value={c.body} options={BODIES.map((b) => ({ value: b, label: label(b) }))} onChange={(b) => voice((x) => {
          x.body = b;
          x.look.model = MODELS[b][0];
          x.look.hair = HAIR[x.look.model][0];
          x.voice.pitch = VOICE_PITCH[b];
        })} />
        {models.length > 1 && <Select aria-label="Clothes" className="h-10" value={c.look.model} options={models.map((m) => ({ value: m, label: CLOTHES_NAMES[m.split("_")[1]] ?? label(m) }))} onChange={(m) => set((x) => { x.look.model = m; x.look.hair = HAIR[m][0]; })} />}
        <Select aria-label="Hair" className="h-10" value={c.look.hair} options={(HAIR[c.look.model] ?? []).map((h) => ({ value: h, label: HAIR_NAMES[h] ?? label(h) }))} onChange={(h) => set((x) => void (x.look.hair = h))} />
      </div>
      <Swatches name="Skin" list={SKIN} value={c.look.skin} onPick={(v) => set((x) => void (x.look.skin = v))} />
      <Swatches name="Hair colour" list={HAIR_COLORS} value={c.look.hairColor} onPick={(v) => set((x) => void (x.look.hairColor = v))} />
      {RECOLOUR.test(c.look.model) && <Swatches name="Clothes colour" list={CLOTHES} value={c.look.top} onPick={(v) => set((x) => void (x.look.top = v))} />}
      <Slider label="Height" value={c.look.height} min={0.85} max={1.12} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((x) => void (x.look.height = v), "height")} />
      <Toggle checked={c.look.glasses} onChange={(v) => set((x) => void (x.look.glasses = v))} label="Glasses" />
      {kind === "own" && <Select aria-label="Voice" className="h-10" value={c.voice.own ?? ""} options={[{ value: "", label: `Voice that fits (${label(APP_VOICES.find((v) => v.name === appVoice(story, c))!.is)})` }, ...APP_VOICES.map((v) => ({ value: v.name, label: `${v.woman ? "Woman" : "Man"}, ${v.is}` }))]} onChange={(v) => voice((x) => { if (v) x.voice.own = v; else delete x.voice.own; })} />}
      {kind === "google" && <Select aria-label="Acted voice" className="h-10" value={c.voice.acted ?? ""} options={[{ value: "", label: `Voice that fits (${actedVoice(story, c)})` }, ...ACTED_VOICES.map((v) => ({ value: v.name, label: `${v.name}: ${v.woman ? "woman" : "man"}, ${v.is}` }))]} onChange={(v) => voice((x) => { if (v) x.voice.acted = v; else delete x.voice.acted; })} />}
      {kind === "phone" && <Select aria-label="Voice" className="h-10" value={c.voice.name} options={[{ value: "", label: "Best phone voice" }, ...voices]} onChange={(v) => voice((x) => void (x.voice.name = v))} />}
      {kind !== "google" && <div className="grid grid-cols-2 gap-4">
        <Slider label="Voice pitch" value={c.voice.pitch} min={0.5} max={1.8} step={0.05} onChange={(v) => voice((x) => void (x.voice.pitch = v), "pitch")} />
        <Slider label="Voice speed" value={c.voice.speed} min={0.6} max={1.5} step={0.05} onChange={(v) => voice((x) => void (x.voice.speed = v), "speed")} />
      </div>}
    </Section>
  );
}

export function Swatches({ name, list, value, onPick }: { name: string; list: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted">{name}</span>
      <div className="flex flex-wrap justify-end gap-1.5">
        {list.map((c, i) => <button key={c} type="button" aria-label={`${name} ${i + 1}`} aria-pressed={c === value} onClick={() => onPick(c)} style={{ background: c }} className={cn("h-8 w-8 rounded-full ring-1 ring-line-2", c === value && "ring-2 ring-white ring-offset-2 ring-offset-bg")} />)}
      </div>
    </div>
  );
}
