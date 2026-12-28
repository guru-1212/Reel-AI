"use client";
import { ArrowLeft, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { saveStory } from "@/lib/client/projects";
import { storyLanguage, readStory } from "@/lib/story/reader";
import { SAMPLES } from "@/lib/story/samples";
import { FORMATS, GENRES, LANGUAGES, label, storyDuration, type Format, type Genre, type Language } from "@/lib/story/types";
import { go } from "./App";
import { clock } from "./Home";
import { Button, Field, IconButton, Segmented, Select } from "./ui";

const FORMAT_NAMES: Record<Format, string> = { "9:16": "Reel 9:16", "1:1": "Square", "16:9": "Wide 16:9" };

/** A script chosen on another screen, waiting to be opened here. */
export const draft = { text: "" };

export function Write() {
  const [text, setText] = useState(() => draft.text);
  // Used once: the next new story starts empty.
  useEffect(() => void (draft.text = ""), []);
  const [genre, setGenre] = useState<Genre | "auto">("auto");
  const [lang, setLang] = useState<Language | "auto">("auto");
  const [format, setFormat] = useState<Format>("9:16");
  const [error, setError] = useState("");
  const enough = text.trim().length > 12;
  const preview = useMemo(() => {
    if (!enough) return null;
    try {
      return readStory(text, { genre: genre === "auto" ? undefined : genre, language: lang === "auto" ? undefined : lang, format, now: 1 });
    } catch {
      return null;
    }
  }, [text, genre, lang, format, enough]);

  const make = async () => {
    try {
      const s = readStory(text, { genre: genre === "auto" ? undefined : genre, language: lang === "auto" ? undefined : lang, format });
      await saveStory(s);
      window.location.replace(`#/story/${s.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col">
      <header className="flex items-center gap-2 px-3 py-3">
        <IconButton label="Back" size="lg" onClick={() => go("/")}><ArrowLeft size={20} /></IconButton>
        <h1 className="text-base font-semibold">New story</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
          <span className="shrink-0 self-center text-xs text-muted">Try an example:</span>
          {SAMPLES.map((s) => (
            <button key={s.name} type="button" onClick={() => setText(s.text)} className="h-9 shrink-0 rounded-full border border-line-2 px-3.5 text-xs font-medium hover:bg-panel-3">{s.name}</button>
          ))}
        </div>
        <textarea
          aria-label="Your story"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'Rahul walks slowly through a dark corridor. He hears a strange noise and stops.\n\nRahul says: "Who is there?"'}
          className="h-[46dvh] w-full resize-none rounded-xl border border-line bg-panel p-4 text-base leading-relaxed outline-none placeholder:text-faint focus:border-accent"
        />
        <p className="mt-2 text-xs text-muted">Short sentences work best. For voices with feeling, say how: <span className="whitespace-nowrap">Rahul says in a frightened whisper: “Who is there?”</span></p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Field label="Kind of story">
            <Select aria-label="Kind of story" className="h-11" value={genre} onChange={setGenre} options={[{ value: "auto" as const, label: preview ? `Auto (${label(preview.genre)})` : "Auto" }, ...GENRES.map((g) => ({ value: g, label: label(g) }))]} />
          </Field>
          <Field label="Language">
            <Select aria-label="Language" className="h-11" value={lang} onChange={setLang} options={[{ value: "auto" as const, label: enough ? `Auto (${LANGUAGES[storyLanguage(text)]})` : "Auto" }, ...(Object.keys(LANGUAGES) as Language[]).map((l) => ({ value: l, label: LANGUAGES[l] }))]} />
          </Field>
        </div>
        <div className="mt-4"><Segmented className="flex w-full [&>button]:h-10" value={format} onChange={setFormat} options={(Object.keys(FORMATS) as Format[]).map((f) => ({ value: f, label: FORMAT_NAMES[f] }))} /></div>
        {error && <p role="alert" className="mt-4 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
      <footer className="flex items-center gap-3 border-t border-line px-4 py-3">
        <p className="min-w-0 flex-1 text-xs text-muted">
          {preview ? `${preview.scenes.length} ${preview.scenes.length === 1 ? "scene" : "scenes"}, about ${clock(storyDuration(preview))}${preview.characters.length ? ` with ${preview.characters.map((c) => c.name).join(", ")}` : ""}` : "Write a story to begin."}
        </p>
        <Button variant="primary" size="lg" icon={<Sparkles size={18} />} disabled={!enough || !preview} onClick={() => void make()}>Make scenes</Button>
      </footer>
    </div>
  );
}
