"use client";
/** Plays a story on a canvas: the same stage as the export, with the sound's clock driving the picture. */
import { loudness, mixStory, type Voices } from "@/lib/audio/mix";
import { Overlay } from "@/lib/engine/overlay";
import { Stage } from "@/lib/engine/stage";
import { exportSize, loadFonts } from "@/lib/local/render";
import { storyDuration, type Story } from "@/lib/story/types";
import { storyVoices } from "./voices";

export interface PlayerState {
  time: number;
  playing: boolean;
  /** 0–1 while people and places load, null when ready. */
  loading: number | null;
  /** Waiting for the sound to be mixed before playing. */
  mixing: boolean;
  error: string | null;
}

export class Player {
  state: PlayerState = { time: 0, playing: false, loading: 0, mixing: false, error: null };
  private listeners = new Set<() => void>();
  private stage: Stage | null = null;
  private overlay = new Overlay();
  private gl = document.createElement("canvas");
  private canvas: HTMLCanvasElement | null = null;
  private story: Story | null = null;
  private wanted: Story | null = null;
  private loadingNow = false;
  private audio: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private mix: { story: Story; buffer: AudioBuffer } | null = null;
  private began = 0;
  private from = 0;
  private frame = 0;
  private closed = false;

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  snapshot = () => this.state;
  private set(p: Partial<PlayerState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((f) => f());
  }

  attach(c: HTMLCanvasElement | null) {
    this.canvas = c;
    if (c) this.size();
    this.redraw();
  }

  /** Show this version of the story. Only what changed is loaded. */
  show(story: Story) {
    this.wanted = story;
    if (this.mix && !sameSound(this.mix.story, story)) this.mix = null;
    void this.work();
  }

  private async work() {
    if (this.loadingNow || this.closed) return;
    this.loadingNow = true;
    try {
      while (this.wanted && this.wanted !== this.story && !this.closed) {
        const s = this.wanted;
        if (!this.stage) {
          await loadFonts();
          this.stage = new Stage(this.gl, "low");
        }
        if (!this.story || this.story.id !== s.id || !this.stage.use(s)) {
          this.set({ loading: 0 });
          await this.stage.load(s, (d, n) => this.set({ loading: d / n }));
        }
        if (this.closed) break;
        this.story = s;
        this.size();
        const voices = await storyVoices(s);
        this.stage.loudness = loudness(voices);
        const total = storyDuration(s);
        this.set({ loading: null, error: null, time: Math.min(this.state.time, Math.max(0, total - 0.01)) });
        if (this.state.playing && !this.mix) this.pause();
        this.redraw();
      }
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : String(e), loading: null });
    } finally {
      this.loadingNow = false;
      if (this.closed) this.stage?.dispose();
    }
  }

  private size() {
    if (!this.canvas || !this.story || !this.stage) return;
    const [w, h] = exportSize(this.story, 540);
    if (this.canvas.width !== w || this.canvas.height !== h || this.gl.width !== w || this.gl.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.stage.resize(w, h);
    }
  }

  redraw() {
    if (!this.canvas || !this.story || !this.stage) return;
    const x = this.canvas.getContext("2d", { alpha: false })!;
    const m = this.stage.draw(this.state.time);
    if (!m) return;
    x.drawImage(this.gl, 0, 0);
    this.overlay.draw(x, this.canvas.width, this.canvas.height, this.story, m);
  }

  seek(t: number) {
    const total = this.story ? storyDuration(this.story) : 0;
    const time = Math.min(Math.max(0, t), Math.max(0, total - 0.01));
    this.set({ time });
    if (this.state.playing) this.start(time);
    else this.redraw();
  }

  async play() {
    if (!this.story || this.state.playing || this.state.mixing) return;
    // Made on the tap, or the browser keeps it silent.
    this.audio ??= new AudioContext();
    void this.audio.resume();
    if (!this.mix) {
      this.set({ mixing: true });
      const s = this.story;
      try {
        const voices: Voices = await storyVoices(s);
        this.mix = { story: s, buffer: await mixStory(s, voices) };
      } catch (e) {
        this.set({ mixing: false, error: `The sound could not be made: ${e instanceof Error ? e.message : e}` });
        return;
      }
      this.set({ mixing: false });
      if (this.closed || this.story !== s) return;
    }
    const total = storyDuration(this.story);
    this.set({ playing: true });
    this.start(this.state.time >= total - 0.05 ? 0 : this.state.time);
  }

  private start(at: number) {
    const a = this.audio!;
    this.source?.stop();
    this.source = a.createBufferSource();
    this.source.buffer = this.mix!.buffer;
    this.source.connect(a.destination);
    this.began = a.currentTime + 0.04;
    this.from = at;
    this.source.start(this.began, at);
    cancelAnimationFrame(this.frame);
    const tick = () => {
      if (!this.state.playing) return;
      const t = this.from + Math.max(0, a.currentTime - this.began);
      const total = this.story ? storyDuration(this.story) : 0;
      if (t >= total) {
        this.pause();
        this.set({ time: 0 });
        this.redraw();
        return;
      }
      this.set({ time: t });
      this.redraw();
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  pause() {
    cancelAnimationFrame(this.frame);
    try {
      this.source?.stop();
    } catch {}
    this.source = null;
    if (this.state.playing) this.set({ playing: false });
  }

  /** A small picture of the story for the home screen. */
  async thumb(): Promise<Blob | null> {
    if (!this.story || !this.stage || !this.canvas || this.state.playing) return null;
    const was = this.state.time;
    this.state = { ...this.state, time: Math.min(2.2, storyDuration(this.story) / 2) };
    this.redraw();
    const c = document.createElement("canvas");
    c.width = Math.round(this.canvas.width / 2);
    c.height = Math.round(this.canvas.height / 2);
    c.getContext("2d")!.drawImage(this.canvas, 0, 0, c.width, c.height);
    this.state = { ...this.state, time: was };
    this.redraw();
    return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.8));
  }

  /** Give the graphics memory back, for an export or when leaving. */
  close() {
    this.pause();
    this.closed = true;
    void this.audio?.close();
    if (!this.loadingNow) this.stage?.dispose();
  }
}

/** Colours and camera don't change the sound, so the mix can stay. */
function sameSound(a: Story, b: Story): boolean {
  const pick = (s: Story) =>
    JSON.stringify([s.id, s.seed, s.music, s.voiceVolume, s.soundVolume, s.scenes.map((x) => [x.duration, x.place, x.weather, x.sounds, x.lines.map((l) => [l.t, l.audio, l.character === null]), x.actors.map((c) => [c.shadow, c.actions])])]);
  return pick(a) === pick(b);
}
