"use client";
import { produce } from "immer";
import { nanoid } from "nanoid";
import { create } from "zustand";
import type { Story } from "@/lib/story/types";
import { saveStory } from "./projects";

interface State {
  story: Story | null;
  past: Story[];
  future: Story[];
  sceneId: string | null;
  saved: "saved" | "saving" | "failed";
  open(s: Story): void;
  close(): Promise<void>;
  /** Edit the story. Changes with the same `group` in quick succession (a slider) are one undo step. */
  change(f: (s: Story) => void, group?: string): void;
  /** Add something the app made by itself (a voice): not an undo step, and undoing an edit keeps it. */
  patch(f: (s: Story) => void): void;
  undo(): void;
  redo(): void;
  select(id: string): void;
}
let timer: ReturnType<typeof setTimeout> | null = null;
let last = { group: "", at: 0 };
let writing: Promise<void> = Promise.resolve();

export const newId = (prefix: string) => `${prefix}_${nanoid(7).replace(/[^a-zA-Z0-9]/g, "x")}`;

export const useStory = create<State>((set, get) => {
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const s = get().story;
    if (!s) return writing;
    set({ saved: "saving" });
    // One write at a time, in order: an older version never lands on top of a newer one.
    writing = writing.then(() => saveStory(s)).then(() => {
      if (get().story === s) set({ saved: "saved" });
    }, () => set({ saved: "failed" }));
    return writing;
  };
  const later = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, 700);
  };
  const keep = (s: Story) => ({ sceneId: s.scenes.some((x) => x.id === get().sceneId) ? get().sceneId : (s.scenes[0]?.id ?? null) });
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => document.hidden && timer && void save());
  return {
    story: null, past: [], future: [], sceneId: null, saved: "saved",
    open: (story) => {
      last = { group: "", at: 0 };
      set({ story, past: [], future: [], sceneId: story.scenes[0]?.id ?? null, saved: "saved" });
    },
    close: async () => {
      if (timer) await save();
      await writing;
      set({ story: null, past: [], future: [] });
    },
    change: (f, group = "") => {
      const old = get().story;
      if (!old) return;
      const next = produce(old, (d) => void f(d as Story));
      if (next === old) return;
      const story = { ...next, updatedAt: Date.now() };
      const joined = group !== "" && group === last.group && Date.now() - last.at < 900;
      last = { group, at: Date.now() };
      set({ story, past: joined ? get().past : [...get().past.slice(-59), old], future: [], ...keep(story) });
      later();
    },
    patch: (f) => {
      const { story, past, future } = get();
      if (!story) return;
      const add = (s: Story) => produce(s, (d) => void f(d as Story));
      set({ story: { ...add(story), updatedAt: Date.now() }, past: past.map(add), future: future.map(add) });
      later();
    },
    undo: () => {
      const { past, story, future } = get();
      const s = past.at(-1);
      if (!s || !story) return;
      last = { group: "", at: 0 };
      set({ story: s, past: past.slice(0, -1), future: [story, ...future], ...keep(s) });
      later();
    },
    redo: () => {
      const { past, story, future } = get();
      const s = future[0];
      if (!s || !story) return;
      last = { group: "", at: 0 };
      set({ story: s, past: [...past, story], future: future.slice(1), ...keep(s) });
      later();
    },
    select: (sceneId) => set({ sceneId }),
  };
});
