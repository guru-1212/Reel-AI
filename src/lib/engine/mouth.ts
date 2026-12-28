/**
 * Mouth shapes while someone talks: the letters of the line, spread over its length, and opened
 * by how loud the voice is at that moment. Works for Latin letters and the Indian scripts.
 */
export type Shape = "aa" | "E" | "I" | "O" | "U" | "PP" | "FF" | "SS" | "rest";
export interface Sound {
  shape: Shape;
  /** Start and end, 0–1 of the line. */
  a: number;
  b: number;
}

const LATIN: Record<string, Shape> = {
  a: "aa", e: "E", i: "I", y: "I", o: "O", u: "U", w: "U", q: "U", p: "PP", b: "PP", m: "PP", f: "FF", v: "FF",
  s: "SS", z: "SS", c: "SS", x: "SS", j: "SS", t: "SS", d: "SS", n: "SS", l: "E", r: "E", k: "E", g: "E", h: "aa",
};
/** Letters of an Indian script, by their place in the Unicode block (the same in every block). */
function indic(o: number): Shape[] {
  if (o >= 0x05 && o <= 0x14) return [o <= 0x06 ? "aa" : o <= 0x08 ? "I" : o <= 0x0a ? "U" : o <= 0x10 ? "E" : "O"];
  if (o >= 0x3e && o <= 0x4c) return [o === 0x3e ? "aa" : o <= 0x40 ? "I" : o <= 0x44 ? "U" : o <= 0x48 ? "E" : "O"];
  if (o >= 0x15 && o <= 0x39) {
    const c: Shape = o >= 0x2a && o <= 0x2e ? "PP" : o === 0x35 ? "FF" : (o >= 0x36 && o <= 0x38) || (o >= 0x1a && o <= 0x28) ? "SS" : "E";
    return [c, "aa"];
  }
  return [];
}

export function mouthShapes(text: string): Sound[] {
  const raw: { s: Shape; w: number }[] = [];
  const add = (s: Shape) => {
    const last = raw[raw.length - 1];
    const w = s === "rest" ? 1.6 : s === "PP" || s === "FF" || s === "SS" ? 0.7 : 1.15;
    if (last?.s === s) last.w += w * 0.35;
    else raw.push({ s, w });
  };
  const chars = [...text.toLowerCase().normalize("NFC")];
  chars.forEach((ch, i) => {
    const code = ch.codePointAt(0)!;
    if (code >= 0x0900 && code < 0x0d80) {
      const o = code & 0x7f;
      if (o === 0x4d && raw.length && raw[raw.length - 1].s === "aa") raw.pop();
      // A vowel sign replaces the "a" the consonant came with.
      if (o >= 0x3e && o <= 0x4c && raw.length && raw[raw.length - 1].s === "aa") raw.pop();
      indic(o).forEach(add);
    } else if (LATIN[ch]) {
      if (ch === "e" && !/[a-z]/.test(chars[i + 1] ?? "") && /[a-z]/.test(chars[i - 1] ?? "") && chars.length > 3) return; // silent e
      add(LATIN[ch]);
    } else if (/[,;:.!?…।]/.test(ch)) add("rest");
  });
  const total = raw.reduce((n, r) => n + r.w, 0) || 1;
  let at = 0;
  return raw.map((r) => {
    const a = at / total;
    at += r.w;
    return { shape: r.s, a, b: at / total };
  });
}

/** Weights of the mouth shapes at `u` (0–1 of the line), softened into their neighbours. */
export function mouthAt(sounds: Sound[], u: number, dur: number, loud: number): Partial<Record<Shape, number>> {
  const out: Partial<Record<Shape, number>> = {};
  if (u < 0 || u > 1) return out;
  const soft = 0.055 / Math.max(0.3, dur);
  for (const s of sounds) {
    if (s.b < u - soft || s.a > u + soft || s.shape === "rest") continue;
    const w = Math.min(1, Math.max(0, Math.min((u - s.a) / soft + 0.5, (s.b - u) / soft + 0.5)));
    const closed = s.shape === "PP" || s.shape === "FF";
    out[s.shape] = Math.max(out[s.shape] ?? 0, w * (closed ? 0.9 : 0.25 + 0.75 * loud));
  }
  return out;
}
