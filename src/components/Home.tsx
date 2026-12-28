"use client";
import { Clapperboard, Copy, MoreVertical, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { copyProject, deleteProject, listProjects, type ProjectCard } from "@/lib/client/projects";
import { APP_VERSION } from "@/lib/client/version";
import { label } from "@/lib/story/types";
import { go } from "./App";
import { Button, cn, Menu, Modal, Spinner } from "./ui";

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The app's name and its two main screens. */
export function MainHeader({ tab }: { tab: "stories" | "scripts" }) {
  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
          <Clapperboard className="text-accent" size={26} /> ReelStory
        </h1>
        <span className="text-xs text-faint">{APP_VERSION}</span>
      </header>
      <nav role="tablist" aria-label="Main" className="mt-4 flex gap-6 border-b border-line">
        {([["stories", "Stories", "/"], ["scripts", "Scripts", "/scripts"]] as const).map(([id, name, to]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(to)} className={cn("-mb-px h-11 border-b-2 border-transparent text-sm font-semibold text-muted", tab === id && "border-accent text-fg")}>{name}</button>
        ))}
      </nav>
    </>
  );
}

export function Home() {
  const [items, setItems] = useState<ProjectCard[] | null>(null);
  const [error, setError] = useState("");
  const [doomed, setDoomed] = useState<ProjectCard | null>(null);
  const refresh = useCallback(() => listProjects().then(setItems, (e: Error) => setError(e.message)), []);
  useEffect(() => void refresh(), [refresh]);
  const run = (p: Promise<unknown>) => void p.then(refresh, (e: Error) => setError(e.message));

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 pb-28 pt-6 sm:pt-10">
        <MainHeader tab="stories" />
        {error && <p role="alert" className="mt-4 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
        {!items ? (
          !error && <div className="mt-24 flex justify-center"><Spinner /></div>
        ) : items.length === 0 ? (
          <section className="mt-16 max-w-md sm:mt-24">
            <h2 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">Write a story. Watch it as a 3D reel.</h2>
            <p className="mt-4 text-base text-muted">Type a few lines. The app builds the scenes, moves the people and makes a video for you, all on your phone.</p>
            <Button variant="primary" size="lg" className="mt-7 h-12 px-6" icon={<Plus size={20} />} onClick={() => go("/write")}>Start a story</Button>
          </section>
        ) : (
          <>
            <h2 className="mb-3 mt-8 text-sm font-semibold text-muted">Your stories</h2>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {items.map((p) => (
                <li key={p.id} data-testid="project">
                  <button type="button" onClick={() => go(`/story/${p.id}`)} className="relative block aspect-[9/14] w-full overflow-hidden rounded-xl bg-panel-2 text-left focus-visible:outline-2 focus-visible:outline-accent">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.thumb ? <img src={p.thumb} alt="" className="h-full w-full object-cover" /> : <Clapperboard className="absolute inset-0 m-auto text-faint" />}
                    <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums">{clock(p.seconds)}</span>
                  </button>
                  <div className="mt-2 flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.title}</p>
                      <p className="text-xs text-muted">{label(p.genre)}, {p.scenes} {p.scenes === 1 ? "scene" : "scenes"}</p>
                    </div>
                    <Menu
                      align="end"
                      trigger={<button type="button" aria-label={`More for ${p.title}`} className="-mr-1 flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-panel-3"><MoreVertical size={17} /></button>}
                      items={[
                        { label: "Make a copy", icon: <Copy size={15} />, onSelect: () => run(copyProject(p.id)) },
                        { label: "Delete", icon: <Trash2 size={15} />, danger: true, onSelect: () => setDoomed(p) },
                      ]}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <Button variant="primary" size="lg" className="fixed bottom-6 right-5 h-13 rounded-full px-6 shadow-2xl" icon={<Plus size={20} />} onClick={() => go("/write")}>New story</Button>
          </>
        )}
      </div>
      <Modal
        open={!!doomed}
        onOpenChange={(o) => !o && setDoomed(null)}
        title={`Delete “${doomed?.title}”?`}
        footer={
          <>
            <Button onClick={() => setDoomed(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => (doomed && run(deleteProject(doomed.id)), setDoomed(null))}>Delete story</Button>
          </>
        }
      >
        <p className="px-5 py-4 text-sm text-muted">The story, its recordings and its finished video in the app are removed. Videos already saved to your gallery stay.</p>
      </Modal>
    </div>
  );
}
