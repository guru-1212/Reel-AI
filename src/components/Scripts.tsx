"use client";
import { Check, ChevronDown, Copy, Download, Sparkles } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SAMPLES } from "@/lib/story/samples";
import { GENRES, LANGUAGES, label, type Genre, type Language } from "@/lib/story/types";
import { go } from "./App";
import { MainHeader } from "./Home";
import { Button, cn, Field, Select } from "./ui";
import { draft } from "./Write";

/** Always the newest skill file, ready to upload to an AI. */
const SKILL_FILE = "https://github.com/guru-1212/Reel-AI/releases/latest/download/reelstory-script.zip";
const LENGTHS = [{ value: 30, label: "30 seconds" }, { value: 45, label: "45 seconds" }, { value: 60, label: "60 seconds" }];

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Some phone web views refuse the clipboard: the old way still works there.
    const t = document.createElement("textarea");
    t.value = text;
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    if (!ok) throw new Error("Copying isn't allowed here. Hold the text to select it.");
  }
}

function CopyButton({ text, children, primary }: { text: string; children: ReactNode; primary?: boolean }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => setState(""), 2200);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <Button variant={primary ? "primary" : undefined} className="h-11 w-full" disabled={!text} icon={state === "done" ? <Check size={16} /> : <Copy size={16} />} onClick={() => void copy(text).then(() => setState("done"), () => setState("failed"))}>
      {state === "done" ? "Copied" : state === "failed" ? "Couldn't copy" : children}
    </Button>
  );
}

function Text({ name, children }: { name: string; children: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ChevronDown size={16} className={cn("transition-transform", open && "rotate-180")} /> {open ? "Hide" : "Read"} {name}
      </button>
      {open && <pre className="max-h-[50dvh] select-text overflow-y-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 font-sans text-sm leading-relaxed">{children}</pre>}
    </div>
  );
}

export function Scripts() {
  const [skill, setSkill] = useState("");
  const [idea, setIdea] = useState("");
  const [genre, setGenre] = useState<Genre | "any">("any");
  const [length, setLength] = useState(30);
  const [lang, setLang] = useState<Language>("en");
  useEffect(() => {
    fetch("/skill/SKILL.md").then((r) => (r.ok ? r.text() : "")).then(setSkill, () => {});
  }, []);
  const rules = skill.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
  const prompt = rules && `${rules}

MY REQUEST
Idea: ${idea.trim() || "choose a fresh one yourself"}
Genre: ${genre === "any" ? "the one that suits the idea" : genre}
Length: ${length} seconds
Language of the words inside the quotes: ${LANGUAGES[lang]}`;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-6 sm:pt-10">
        <MainHeader tab="scripts" />

        <section className="mt-7">
          <h2 className="text-lg font-bold">Get a new script from your AI</h2>
          <p className="mt-1 text-sm text-muted">Fill this in, copy it, and paste it into ChatGPT, Gemini, Claude or any other AI. It answers with one script for one video. Copy that back into a new story.</p>
          <textarea aria-label="Your idea" value={idea} onChange={(e) => setIdea(e.target.value)} rows={3} placeholder="Your idea: a boy finds a letter from his future self" className="mt-4 w-full resize-y rounded-xl border border-line bg-panel p-3.5 text-base outline-none placeholder:text-faint focus:border-accent" />
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Kind of story"><Select aria-label="Kind of story" className="h-11" value={genre} onChange={setGenre} options={[{ value: "any" as const, label: "Any" }, ...GENRES.map((g) => ({ value: g, label: label(g) }))]} /></Field>
            <Field label="Length"><Select aria-label="Length" className="h-11" value={length} onChange={(v) => setLength(Number(v))} options={LENGTHS} /></Field>
            <Field label="People speak"><Select aria-label="People speak" className="h-11" value={lang} onChange={setLang} options={(Object.keys(LANGUAGES) as Language[]).map((l) => ({ value: l, label: LANGUAGES[l] }))} /></Field>
          </div>
          <div className="mt-4"><CopyButton primary text={prompt}>Copy the prompt</CopyButton></div>
          <Text name="the prompt">{prompt}</Text>
        </section>

        <section className="mt-9">
          <h2 className="text-lg font-bold">Teach your AI once</h2>
          <p className="mt-1 text-sm text-muted">With the skill file your AI knows all the rules. After that, send it only your idea.</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><b>ChatGPT:</b> make a GPT or a project and paste the skill into its instructions.</li>
            <li><b>Gemini:</b> make a Gem and paste the skill into its instructions.</li>
            <li><b>Claude:</b> upload the file under Skills in the settings.</li>
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <CopyButton text={rules}>Copy the skill</CopyButton>
            <Button className="h-11 w-full" icon={<Download size={16} />} onClick={() => window.location.assign(SKILL_FILE)}>Download file</Button>
          </div>
          <Text name="the skill">{rules}</Text>
        </section>

        <section className="mt-9">
          <h2 className="text-lg font-bold">Ready scripts</h2>
          <p className="mt-1 text-sm text-muted">Each script makes one video.</p>
          <ul className="mt-2 divide-y divide-line">
            {SAMPLES.map((s) => (
              <li key={s.name} data-testid="script" className="py-4">
                <h3 className="font-semibold">{s.name}: {/^TITLE: (.+)$/m.exec(s.text)?.[1]}</h3>
                <p className="mt-0.5 text-sm text-muted">{s.about}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <CopyButton text={s.text}>Copy</CopyButton>
                  <Button className="h-11 w-full" icon={<Sparkles size={16} />} onClick={() => ((draft.text = s.text), go("/write"))}>Use this script</Button>
                </div>
                <Text name="the script">{s.text}</Text>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
