"use client";
import { Check, Download, Share2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { appBridge, saveToDevice, shareBridge, shareVideo } from "@/lib/client/bridge";
import { videoKey } from "@/lib/client/projects";
import { useStory } from "@/lib/client/store";
import { restVoices } from "@/lib/client/own-voices";
import { makeVoices, missingLines, useVoiceMaker, voiceKind, voicesToMake } from "@/lib/client/voice-maker";
import { storyVoices } from "@/lib/client/voices";
import { prepareUrls, readFile, urlFor } from "@/lib/local/opfs";
import { Cancelled, DEFAULT_EXPORT, exportStory, type ExportOptions, type ExportResult } from "@/lib/local/render";
import { storyDuration } from "@/lib/story/types";
import { clock } from "../Home";
import { Button, Modal, Progress, Segmented } from "../ui";

const APPS = [["com.instagram.android", "Instagram"], ["com.google.android.youtube", "YouTube"], ["com.facebook.katana", "Facebook"], ["com.whatsapp", "WhatsApp"]] as const;
const QUALITY = [{ value: "low" as const, label: "Fast" }, { value: "balanced" as const, label: "Balanced" }, { value: "high" as const, label: "Best" }];

export function Export({ onClose }: { onClose: () => void }) {
  const story = useStory((s) => s.story)!;
  const [o, setO] = useState<ExportOptions>(DEFAULT_EXPORT);
  const [at, setAt] = useState<{ part: number; message: string; left: number | null } | null>(null);
  const [done, setDone] = useState<{ r: ExportResult; url: string } | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const stop = useRef<AbortController | null>(null);
  const silent = missingLines(story).length;
  const can = voiceKind(story) !== null;
  const making = useVoiceMaker((s) => s.at);
  /** Voices failed once: the next press makes the video anyway. */
  const [without, setWithout] = useState(false);
  const name = `${story.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 50) || "reel"}.mp4`;
  const apps = useMemo(() => {
    try {
      const have = JSON.parse(shareBridge()?.installed(JSON.stringify(APPS.map(([p]) => p))) ?? "[]") as string[];
      return APPS.filter(([p]) => have.includes(p));
    } catch {
      return [];
    }
  }, []);
  useEffect(() => () => stop.current?.abort(), []);

  const make = async () => {
    setError("");
    setNote("");
    setDone(null);
    const c = (stop.current = new AbortController());
    appBridge()?.keepScreenOn(true);
    try {
      if ((silent || voicesToMake(story)) && can && !without) {
        setAt({ part: 0, message: "Making voices", left: null });
        const ok = await makeVoices(true);
        if (c.signal.aborted) throw new Cancelled();
        if (!ok) {
          setWithout(true);
          throw new Error(`${useVoiceMaker.getState().error || "Some voices could not be made."} You can also make the video without the missing voices.`);
        }
      }
      // The video needs the memory now.
      restVoices();
      // The voices changed the length of the scenes.
      const now = useStory.getState().story ?? story;
      const r = await exportStory(now, await storyVoices(now), o, videoKey(story.id), (part, message, left) => setAt({ part, message, left }), c.signal);
      await prepareUrls([r.file]);
      setDone({ r, url: urlFor(r.file) });
    } catch (e) {
      if (!(e instanceof Cancelled)) setError(e instanceof Error ? e.message : String(e));
    }
    appBridge()?.keepScreenOn(false);
    setAt(null);
  };
  const withFile = async (what: string, f: (file: Blob) => Promise<string>) => {
    setError("");
    setNote(what);
    try {
      const file = await readFile(done!.r.file);
      if (!file) throw new Error("The video is missing. Export it again.");
      setNote(await f(file));
    } catch (e) {
      setNote("");
      if ((e as Error).name !== "AbortError") setError(e instanceof Error ? e.message : String(e));
    }
  };
  const share = (app: string) => withFile("Opening the app", async (f) => (await shareVideo(f, name, app), ""));

  return (
    <Modal open onOpenChange={(x) => !x && !at && onClose()} title={done ? "Your reel is ready" : at ? "Making your reel" : "Export"}>
      <div className="space-y-5 p-5">
        {at ? (
          <div data-testid="exporting" className="space-y-3">
            <Progress value={making ? making.done / making.of : at.part} />
            <p className="flex justify-between text-sm"><span>{making ? (making.wait ? `Google asks to wait ${making.wait} seconds` : `Making voice ${Math.min(making.done + 1, making.of)} of ${making.of}`) : at.message}</span><span className="tabular-nums text-muted">{at.left !== null ? `${clock(at.left)} left` : `${Math.round(at.part * 100)}%`}</span></p>
            <p className="text-xs text-muted">Keep the app open until it finishes.</p>
            <Button className="h-11 w-full" onClick={() => stop.current?.abort()}>Cancel</Button>
          </div>
        ) : done ? (
          <div data-testid="exported" className="space-y-4">
            <video src={done.url} controls playsInline className="mx-auto max-h-[42dvh] rounded-lg bg-black" />
            <Button variant="primary" size="lg" className="h-12 w-full" icon={<Download size={18} />} onClick={() => void withFile("Saving", (f) => saveToDevice(f, name, "video/mp4", (p) => setNote(`Saving, ${Math.round(p * 100)}%`)))}>Save to gallery</Button>
            <div className="grid grid-cols-2 gap-2">
              {apps.map(([p, n]) => <Button key={p} className="h-11" onClick={() => void share(p)}>{n}</Button>)}
              <Button className="h-11" icon={<Share2 size={16} />} onClick={() => void share("")}>{apps.length ? "Other apps" : "Share"}</Button>
              <Button variant="ghost" className="h-11" onClick={() => setDone(null)}>Export again</Button>
            </div>
            {note && <p role="status" className="flex items-center gap-2 text-sm text-ok"><Check size={16} /> {note}</p>}
            <p className="text-xs text-faint">{done.r.width}×{done.r.height}, {done.r.fps} fps, {(done.r.size / 1e6).toFixed(1)} MB. Made in {clock(done.r.timing.total)}: preparing {done.r.timing.prepare} s, drawing {done.r.timing.draw} s, encoding {done.r.timing.encode} s, sound {done.r.timing.audio} s.</p>
          </div>
        ) : (
          <>
            {silent > 0 && !can && <p className="rounded-lg bg-warn/12 px-3 py-2.5 text-sm">{silent} {silent === 1 ? "line has" : "lines have"} no voice. {silent === 1 ? "It" : "They"} will only show as subtitles. You can add voices in the Sound tab.</p>}
            <Choice name="Size"><Segmented className="flex w-full [&>button]:h-10" value={o.size} onChange={(size) => setO({ ...o, size })} options={[{ value: 720 as const, label: "720p, faster" }, { value: 1080 as const, label: "1080p, best for reels" }]} /></Choice>
            <Choice name="Smoothness"><Segmented className="flex w-full [&>button]:h-10" value={o.fps} onChange={(fps) => setO({ ...o, fps })} options={[{ value: 24 as const, label: "24 fps, film" }, { value: 30 as const, label: "30 fps" }, { value: 60 as const, label: "60 fps" }]} /></Choice>
            <Choice name="Shadows and edges"><Segmented className="flex w-full [&>button]:h-10" value={o.quality} onChange={(quality) => setO({ ...o, quality })} options={QUALITY} /></Choice>
            <Button variant="primary" size="lg" className="h-12 w-full" onClick={() => void make()}>{without && silent ? "Make it without those voices" : "Make the video"}, {clock(storyDuration(story))}</Button>
          </>
        )}
        {error && <p role="alert" className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
    </Modal>
  );
}

function Choice({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={name} className="space-y-1.5">
      <p className="text-xs font-medium text-muted">{name}</p>
      {children}
    </div>
  );
}
