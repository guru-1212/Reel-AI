/** Everything drawn flat over the 3D picture: film look, fades, title, subtitles and news graphics. */
import { plainWords } from "@/lib/story/acting";
import type { Genre, Scene, Story } from "@/lib/story/types";
import type { Moment } from "./stage";
import { ease } from "./blocking";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export const TEXT_FONT = `Inter, "Noto Sans Devanagari", "Noto Sans Telugu", "Noto Sans Tamil", "Nirmala UI", sans-serif`;
const TITLE_FONT: Partial<Record<Genre, string>> = { horror: "Anton", thriller: "Anton", action: "Anton", comedy: "Anton", news: "Inter" };

/** A colour wash per genre: shadows and light parts lean different ways, like graded film. */
const GRADE: Record<Genre, [string, string, number]> = {
  horror: ["#0a1a24", "#9fc3c9", 0.2], thriller: ["#0b1a28", "#c9b48f", 0.18], comedy: ["#2b1c10", "#fff0c2", 0.1], emotional: ["#1f1a2c", "#ffd9b8", 0.14], action: ["#0c2230", "#ffbf85", 0.2],
  mystery: ["#141a2e", "#c6c3a8", 0.18], fantasy: ["#241540", "#ffd8f2", 0.16], romance: ["#30161f", "#ffd6c4", 0.15], adventure: ["#142417", "#ffe2a8", 0.15], drama: ["#16181f", "#f3dcc0", 0.12], news: ["#0d1a30", "#ffffff", 0.04],
};

export class Overlay {
  private look: { key: string; canvas: HTMLCanvasElement } | null = null;

  draw(x: Ctx, W: number, H: number, story: Story, m: Moment) {
    const { scene, t } = m;
    x.save();
    this.film(x, W, H, story.genre);
    if (m.flash > 0.01) {
      x.fillStyle = `rgba(235,242,255,${Math.min(0.85, m.flash)})`;
      x.fillRect(0, 0, W, H);
    }
    if (m.black > 0.001) {
      x.fillStyle = `rgba(0,0,0,${Math.min(1, m.black)})`;
      x.fillRect(0, 0, W, H);
    }
    if (scene.place === "news_studio") this.news(x, W, H, story, scene, t);
    if (scene.title && t >= scene.title.t && t <= scene.title.t + scene.title.dur + 0.4) this.title(x, W, H, story, scene, t);
    if (story.subtitles.on) this.subtitle(x, W, H, story, scene, t);
    x.restore();
  }

  private film(x: Ctx, W: number, H: number, genre: Genre) {
    const key = `${W}x${H}/${genre}`;
    if (this.look?.key !== key) {
      const c = document.createElement("canvas");
      c.width = Math.round(W / 4);
      c.height = Math.round(H / 4);
      const g = c.getContext("2d")!;
      const R = Math.hypot(c.width, c.height) / 2;
      const v = g.createRadialGradient(c.width / 2, c.height * 0.46, R * 0.42, c.width / 2, c.height / 2, R * 1.04);
      const strong = genre === "horror" || genre === "thriller" || genre === "mystery" ? 0.72 : genre === "news" ? 0.12 : 0.36;
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(0.65, `rgba(0,0,0,${strong * 0.35})`);
      v.addColorStop(1, `rgba(0,0,0,${strong})`);
      g.fillStyle = v;
      g.fillRect(0, 0, c.width, c.height);
      this.look = { key, canvas: c };
    }
    const [shadow, light, a] = GRADE[genre];
    x.globalAlpha = a;
    x.globalCompositeOperation = "screen";
    x.fillStyle = shadow;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = a * 1.4;
    x.globalCompositeOperation = "multiply";
    x.fillStyle = light;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "source-over";
    x.drawImage(this.look!.canvas, 0, 0, W, H);
  }

  private title(x: Ctx, W: number, H: number, story: Story, scene: Scene, time: number) {
    const c = scene.title!;
    const u = time - c.t;
    const a = Math.min(ease(u / 0.7), ease((c.t + c.dur + 0.4 - time) / 0.4));
    const latin = !/[\u0900-\u0dff]/.test(c.text);
    const face = latin ? `${TITLE_FONT[story.genre] ?? "Bebas Neue"}, ${TEXT_FONT}` : TEXT_FONT;
    const base = Math.min(W, H);
    let size = base * 0.16;
    const lines = fit(x, c.text, W * 0.84, (s) => `${latin ? 400 : 800} ${s}px ${face}`, size, base * 0.07, 3);
    size = lines.size;
    // Darken what is behind, so the title always reads.
    x.fillStyle = `rgba(0,0,0,${0.62 * a})`;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = a;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = `${latin ? 400 : 800} ${size}px ${face}`;
    const grow = 1 + 0.045 * Math.min(1, u / c.dur);
    x.translate(W / 2, H * 0.46);
    x.scale(grow, grow);
    const h = size * 1.14;
    lines.lines.forEach((l, i) => {
      const y = (i - (lines.lines.length - 1) / 2) * h;
      x.shadowColor = story.genre === "horror" ? "rgba(190,20,20,0.75)" : "rgba(0,0,0,0.6)";
      x.shadowBlur = size * 0.28;
      x.fillStyle = story.genre === "horror" ? "#f1e7e2" : "#ffffff";
      x.fillText(l, 0, y);
    });
    x.shadowBlur = 0;
    if (c.sub) {
      x.font = `600 ${base * 0.036}px ${TEXT_FONT}`;
      x.fillStyle = "#ffffffcc";
      x.fillText(c.sub, 0, (lines.lines.length * h) / 2 + base * 0.05);
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
  }

  /** Long lines are shown a few words at a time, in step with the voice. */
  private subtitle(x: Ctx, W: number, H: number, story: Story, scene: Scene, t: number) {
    const s = story.subtitles;
    const line = scene.lines.find((l) => t >= l.t && t < l.t + l.dur + 0.12);
    if (!line) return;
    const parts = subtitleParts(plainWords(line.text), W < H ? 30 : 46);
    const total = parts.reduce((n, p) => n + p.length, 0) || 1;
    let at = 0;
    const u = Math.min(0.9999, (t - line.t) / line.dur) * total;
    let part = parts[parts.length - 1];
    for (const p of parts) {
      if (u < at + p.length) {
        part = p;
        break;
      }
      at += p.length;
    }
    const who = s.names && line.character ? story.characters.find((c) => c.id === line.character)?.name : null;
    const text = who ? `${who}: ${part}` : part;
    const base = Math.min(W, H);
    const f = fit(x, text, W * 0.86, (z) => `800 ${z}px ${TEXT_FONT}`, base * 0.052 * s.size, base * 0.034 * s.size, 2);
    x.font = `800 ${f.size}px ${TEXT_FONT}`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    const lh = f.size * 1.32;
    const news = scene.place === "news_studio" ? 0.1 : 0;
    const cy = H * Math.max(0.06, s.position - news);
    f.lines.forEach((l, i) => {
      const y = cy + (i - (f.lines.length - 1) / 2) * lh;
      if (s.background) {
        const w = x.measureText(l).width + f.size * 0.9;
        x.fillStyle = "rgba(0,0,0,0.62)";
        x.beginPath();
        x.roundRect(W / 2 - w / 2, y - lh / 2, w, lh, f.size * 0.25);
        x.fill();
      }
      if (s.outline) {
        x.lineJoin = "round";
        x.lineWidth = f.size * 0.17;
        x.strokeStyle = "rgba(0,0,0,0.85)";
        x.strokeText(l, W / 2, y);
      }
      x.fillStyle = s.color;
      x.fillText(l, W / 2, y);
    });
  }

  private news(x: Ctx, W: number, H: number, story: Story, scene: Scene, t: number) {
    const base = Math.min(W, H);
    const y = H * (W < H ? 0.8 : 0.82);
    const h = base * 0.12;
    const inn = ease(t / 0.6);
    x.fillStyle = "#c8102e";
    x.fillRect(0, y - base * 0.058, W * 0.3 * inn, base * 0.058);
    x.fillStyle = "#ffffff";
    x.font = `900 ${base * 0.034}px ${TEXT_FONT}`;
    x.textAlign = "left";
    x.textBaseline = "middle";
    if (inn > 0.8) x.fillText({ en: "NEWS", hi: "समाचार", mr: "बातम्या", te: "వార్తలు", ta: "செய்திகள்" }[story.language], base * 0.04, y - base * 0.028);
    x.fillStyle = "rgba(9,24,58,0.94)";
    x.fillRect(0, y, W * inn, h);
    x.fillStyle = "#2f7bff";
    x.fillRect(0, y + h, W * inn, base * 0.008);
    const f = fit(x, scene.headline || story.title, W * 0.92, (z) => `800 ${z}px ${TEXT_FONT}`, base * 0.05, base * 0.03, 2);
    x.globalAlpha = ease((t - 0.35) / 0.4);
    x.font = `800 ${f.size}px ${TEXT_FONT}`;
    x.fillStyle = "#ffffff";
    f.lines.forEach((l, i) => x.fillText(l, base * 0.04, y + h / 2 + (i - (f.lines.length - 1) / 2) * f.size * 1.15));
    x.globalAlpha = 1;
  }
}

/** Split a line into pieces of about `max` letters at natural places. */
export function subtitleParts(text: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.trim().split(/\s+/)) {
    if (cur && (cur.length + w.length + 1 > max * 1.5 || (cur.length >= max * 0.45 && /[.!?,;:।…]["”']?$/.test(cur)))) {
      out.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out.length ? out : [""];
}

/** The biggest letters (between `max` and `min` px) that fit the width in at most `rows` lines. */
function fit(x: Ctx, text: string, width: number, font: (s: number) => string, max: number, min: number, rows: number): { lines: string[]; size: number } {
  for (let size = max; ; size *= 0.92) {
    x.font = font(size);
    const lines: string[] = [];
    let cur = "";
    for (const w of text.split(/\s+/)) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && x.measureText(next).width > width) {
        lines.push(cur);
        cur = w;
      } else cur = next;
    }
    lines.push(cur);
    if ((lines.length <= rows && lines.every((l) => x.measureText(l).width <= width)) || size <= min) return { lines, size };
  }
}
