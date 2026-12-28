/**
 * Turns a written story into scenes, without the internet or an AI model: it looks for scene
 * headings, names, speech, and the words in words.ts. What it isn't sure about goes into
 * `scene.doubts` for the user to check. Pure: the same text gives the same story.
 */
import {
  DEFAULT_SUBTITLES, GENRES,
  type Action, type ActionKind, type Actor, type Body, type Character, type EffectKind, type Expression, type Format, type Genre, type Language,
  type LightId, type PlaceId, type Scene, type Shot, type ShotKind, type MoveKind, type SoundId, type Story, type Weather,
} from "./types";
import { CAMERA_WORDS, GENRE_WORDS, MEN, MOVE_WORDS, MUSIC_FOR, SHOT_WORDS, WOMEN, WORDS } from "./words";
import { actionLength, defaultLook, directScene, sceneLength, speechSeconds } from "./direct";

const L = "\\p{L}\\p{M}";
const cache = new Map<string, RegExp>();

/** Matches any of the words at the start of a word ("walk" also finds "walking"). */
export function starts(words: string, flags = "iu"): RegExp {
  const key = `${words}/${flags}`;
  let r = cache.get(key);
  if (!r) {
    r = new RegExp(`(?<![${L}])(?:${words.replace(/\\b/g, `(?![${L}])`).replace(/(^|\|)\(\?!\[[^\]]*\]\)/g, "$1")})`, flags);
    cache.set(key, r);
  }
  return r;
}
/** Matches any of the words, whole. */
const whole = (words: string) => starts(`(?:${words})(?![${L}])`);

function find<T extends string>(table: Partial<Record<T, string>>, text: string): T | null {
  for (const k in table) if (starts(table[k]!).test(text)) return k;
  return null;
}
function findAll<T extends string>(table: Partial<Record<T, string>>, text: string): { id: T; at: number }[] {
  const out: { id: T; at: number }[] = [];
  for (const k in table) {
    const m = starts(table[k]!).exec(text);
    if (m) out.push({ id: k, at: m.index });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The language a text is written in, from its letters. Hindi and Marathi share a script. */
export function detectLanguage(text: string): Language {
  const n = (r: RegExp) => (text.match(r) ?? []).length;
  const te = n(/[\u0c00-\u0c7f]/g), ta = n(/[\u0b80-\u0bff]/g), de = n(/[\u0900-\u097f]/g), en = n(/[a-z]/gi);
  const top = Math.max(te, ta, de);
  if (top === 0 || en > top * 3) return "en";
  if (top === te) return "te";
  if (top === ta) return "ta";
  const mr = n(/(?:आहे|नाही|आणि|होता|होती|म्हण|ळ|त्याने|तिने)/g), hi = n(/(?:है|हैं|नहीं|और|था|थी|कहा|उसने|में)/g);
  return mr > hi ? "mr" : "hi";
}

export function detectGenre(text: string): Genre | null {
  return GENRE_WORDS.find(([, r]) => r.test(text))?.[0] ?? null;
}

/** What people say, without the directions around it. */
const spoken = (text: string) => [...text.matchAll(/["“]([^"”]+)["”]|^[^:："“\n]{2,30}[:：]\s*([^"“\n]+)$/gmu)].map((m) => m[1] ?? m[2]).join(" ");

/** The language a story is spoken in: many scripts have English directions and speech in another language. */
export function storyLanguage(text: string): Language {
  const said = detectLanguage(spoken(text));
  return said === "en" ? detectLanguage(text) : said;
}
/** The language its directions are written in. */
function directionLanguage(text: string, lang: Language): Language {
  if (lang === "en") return lang;
  const rest = text.replace(/["“][^"”]*["”]/g, " ").replace(/^([^:：\n]{2,30}[:：]).*$/gmu, "$1");
  return detectLanguage(rest) === "en" && /[a-z]{3}/i.test(rest) ? "en" : lang;
}

interface Block {
  text: string;
  headed: boolean;
}

const SENTENCE_END = /(?<=[.!?।…]["”’']?)\s+(?=\S)/u;

/** Sentences of a paragraph; a quote is never cut in two. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    let open = "";
    for (const part of line.trim().split(SENTENCE_END)) {
      if (!part) continue;
      open = open ? `${open} ${part}` : part;
      const straight = (open.match(/"/g) ?? []).length;
      const curly = (open.match(/“/g) ?? []).length - (open.match(/”/g) ?? []).length;
      if (straight % 2 || curly > 0) continue;
      out.push(open.trim());
      open = "";
    }
    if (open.trim()) out.push(open.trim());
  }
  return out;
}

/** "TITLE: …" and "GENRE: …" lines at the top. */
function header(text: string): { title?: string; genre?: Genre; body: string } {
  let title: string | undefined;
  let genre: Genre | undefined;
  const titles = Object.values(WORDS).map((w) => w.title).join("|");
  const body = text
    .split("\n")
    .filter((line, i) => {
      if (i > 12) return true;
      const m = /^\s*([^:：]{2,20})\s*[:：]\s*(.+)$/.exec(line);
      if (!m) return true;
      if (!title && whole(titles).test(m[1])) {
        title = m[2].trim().replace(/^["“]|["”]$/g, "");
        return false;
      }
      if (!genre && /genre/i.test(m[1])) {
        genre = GENRES.find((g) => new RegExp(`\\b${g}`, "i").test(m[2])) ?? detectGenre(m[2]) ?? undefined;
        return false;
      }
      return !/^\s*language/i.test(m[1]);
    })
    .join("\n");
  return { title, genre, body };
}

function splitScenes(text: string, lang: Language): Block[] {
  const w = `${WORDS[lang].scene}|${WORDS.en.scene}`;
  const head = new RegExp(`^\\s*(?:${w})\\s*[-#]?\\s*\\d+\\s*(?:[:.\\-–—]\\s*(.*))?$|^\\s*(?:INT|EXT)[.\\s].*$`, "iu");
  const blocks: Block[] = [];
  let cur: string[] | null = null;
  const loose: string[] = [];
  for (const line of text.split("\n")) {
    const m = head.exec(line);
    if (m) {
      if (cur) blocks.push({ text: cur.join("\n").trim(), headed: true });
      cur = [m[1] ?? (/^\s*(INT|EXT)/i.test(line) ? line : "")];
    } else (cur ?? loose).push(line);
  }
  if (cur) {
    blocks.push({ text: cur.join("\n").trim(), headed: true });
    const intro = loose.join("\n").trim();
    if (intro) blocks.unshift({ text: intro, headed: false });
    return blocks.filter((b) => b.text);
  }
  // Prose: a new scene for each paragraph, and when the place changes or a paragraph runs long.
  for (const para of loose.join("\n").split(/\n\s*\n/)) {
    let part: string[] = [];
    let place: PlaceId | null = null;
    for (const s of sentences(para)) {
      // "He had left the city" doesn't take us there.
      const p = lang === "en" && /\b(?:left|leaves|from|about|remember\w*|miss\w*)\b/i.test(s) ? null : find(WORDS[lang].place, s);
      if (part.length && ((p && place && p !== place) || part.length >= 4)) {
        blocks.push({ text: part.join(" "), headed: false });
        part = [];
        place = null;
      }
      part.push(s);
      place = p ?? place;
    }
    if (part.length) blocks.push({ text: part.join(" "), headed: false });
  }
  return blocks;
}

const NOT_NAMES = new Set(
  ("the a an he she it they we you i his her their its my our your this that these those there here then when where while who what why how one two three once suddenly finally later after before " +
    "scene chapter part camera music sound title genre narrator narration low high soft loud display play plays show screen fade int ext day night morning evening afternoon but and or so if as in on at to of from with by for " +
    "everyone everybody someone somebody nobody no yes oh hey hello hi please thank thanks god sir madam mr mrs ms dr good bad help stop wait look run come go let not never always just now today tomorrow yesterday " +
    "monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december india english hindi telugu tamil marathi " +
    "breaking news headline reporter anchor all both each every some many most much more next last first second third inside outside behind near far slowly quickly quietly with without is are was were do does did have has had").split(" "),
);

interface Found {
  name: string;
  body: Body | null;
  relation?: string;
  words: RegExp;
}

function bodyNear(text: string, name: string, lang: Language): Body | null {
  const i = text.indexOf(name);
  if (i < 0) return null;
  if (lang === "en") {
    // "A man named Rahul stands here. A woman named Priya …": only the words that belong to the name count.
    const before = new RegExp(`^.*(?:\\b(?:an?|the|his|her|their|my)|['’]s)\\s+((?:[\\w-]+\\s+){1,4}?)(?:(?:${WORDS.en.named})\\s+)?$`, "i");
    const after = /^\s*(?:,|is|was)\s+(?:an?|the|his|her)\s+((?:[\w-]+\s*){1,4})/i;
    for (const part of text.split(/[.!?\n]+/)) {
      const at = part.indexOf(name);
      if (at < 0) continue;
      const own = before.exec(part.slice(0, at))?.[1] ?? after.exec(part.slice(at + name.length))?.[1];
      const body = own ? find(WORDS.en.body, own) : null;
      if (body) return body;
    }
    return null;
  }
  const near = text.slice(Math.max(0, i - 45), i + name.length + 40);
  return find(WORDS[lang].body, near) ?? find(WORDS.en.body, near);
}

/** Man or woman from the names we know, or from the "he"/"she" after the name. */
function guessBody(name: string, text: string): Body | null {
  const n = name.toLowerCase().split(" ")[0];
  if (MEN.includes(n)) return "man";
  if (WOMEN.includes(n)) return "woman";
  const after = [...text.matchAll(new RegExp(`${escape(name)}[^.!?]*[.!?]?[^.!?]{0,80}`, "gu"))].map((m) => m[0]).join(" ");
  const he = (after.match(/\b(he|him|his)\b/gi) ?? []).length, she = (after.match(/\b(she|her|hers)\b/gi) ?? []).length;
  return he > she ? "man" : she > he ? "woman" : null;
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Everyone in the story: named people, speakers of "Name: …" lines, then people without a name. */
export function findPeople(text: string, lang: Language): Found[] {
  const w = WORDS[lang];
  const score = new Map<string, number>();
  const add = (n: string | undefined, by: number) => {
    let name = n?.trim().replace(/['’]s$/, "").replace(/[.,!?]+$/, "");
    // PRIYA and Priya are one person.
    if (name) name = [...score.keys()].find((k) => k.toLowerCase() === name!.toLowerCase()) ?? name;
    if (!name || name.length < 2 || NOT_NAMES.has(name.toLowerCase())) return;
    if (whole(`${w.narrator}|${WORDS.en.narrator}`).test(name) || starts(CAMERA_WORDS).test(name)) return;
    score.set(name, (score.get(name) ?? 0) + by);
  };
  const plain = text.replace(/["“][^"”]*["”]/g, " ");
  if (lang === "en") {
    for (const m of plain.matchAll(new RegExp(`(?:${w.named})\\s+([A-Z][\\p{L}]+)`, "gu"))) add(m[1], 5);
    for (const m of text.matchAll(new RegExp(`([A-Z][\\p{L}]+)\\s+(?:${w.says})(?![\\p{L}])`, "gu"))) add(m[1], 3);
    for (const m of text.matchAll(new RegExp(`["”]\\s*,?\\s*(?:${w.says})\\s+([A-Z][\\p{L}]+)`, "gu"))) add(m[1], 3);
    // Capital letters: worth more inside a sentence than at its start.
    for (const m of plain.matchAll(/(^|[.!?:\n]\s*)?(?<![\p{L}])([A-Z][a-z]{2,})(?![\p{L}])/gmu)) {
      const n = m[2].toLowerCase();
      if (/\b(?:in|at|to|from|near|of|across|through)\s+$/.test(plain.slice(0, m.index)) && !MEN.includes(n) && !WOMEN.includes(n)) continue;
      add(m[2], (m[1] === undefined ? 1.7 : 0.5) + (MEN.includes(n) || WOMEN.includes(n) ? 1.6 : 0));
    }
  } else {
    // "राहुल नाम का आदमी", "రాహుల్ అనే వ్యక్తి": the name comes before the word for "named".
    for (const m of plain.matchAll(new RegExp(`([${L}]+)\\s+(?:${w.named})`, "gu"))) add(m[1], 5);
    for (const m of plain.matchAll(new RegExp(`(?:^|[।.!?\\n"”])\\s*([${L}]+)(?:\\s+(?:ने|नेे))?\\s*(?:${w.says})`, "gu"))) add(m[1].replace(/(?:ने)$/u, ""), 3);
  }
  for (const m of text.matchAll(new RegExp(`^\\s*([${L}][${L} ]{1,24}?)\\s*(?:\\([^)]*\\))?\\s*[:：]\\s*\\S`, "gmu"))) {
    const n = m[1].trim();
    const words = n.split(/\s+/);
    const says = starts(w.says).test(n) || starts(WORDS.en.says).test(n);
    if (words.length <= 2 && !says && !whole(`${w.scene}|${w.title}|scene|title|genre`).test(n)) add(n[0].toUpperCase() + n.slice(1), 4);
  }
  // Pronouns and place words are never people.
  const never = lang === "en" ? null : whole(`${w.he}|${w.she}|${w.they}`);
  const out: Found[] = [];
  for (const [name, s] of [...score].sort((a, b) => b[1] - a[1])) {
    if (s < 1.6 || never?.test(name) || out.length >= 6) continue;
    if (find(w.place, name) || out.some((o) => o.name.includes(name) || name.includes(o.name))) continue;
    out.push({ name, body: bodyNear(plain, name, lang) ?? guessBody(name, plain), words: starts(escape(lang === "en" ? `${name}\\b` : name).replace(/\\\\b/g, "\\b")) });
  }
  // "his sister Meera"
  if (lang === "en")
    for (const p of out) {
      const m = new RegExp(`(?:([A-Z][a-z]+)['’]s|his|her|their|my)\\s+(?:\\w+\\s+)?(${w.relation})\\s*,?\\s+${p.name}`, "iu").exec(plain);
      if (m) p.relation = m[1] && m[1] !== p.name ? `${m[2]} of ${m[1]}` : m[2];
    }
  // The daughter of an old man is grown up, unless the story says she is little.
  if (out.some((p) => p.body?.startsWith("old")))
    for (const p of out)
      if ((p.body === "girl" || p.body === "boy") && /^(?:daughter|son)\b/i.test(p.relation ?? "") && !/\b(?:little|young|small)\b/i.test(plain)) p.body = p.body === "girl" ? "woman" : "man";
  // "A man", "the old woman": people without a name, when no named person was described that way.
  for (const { id } of findAll(w.body, plain.replace(new RegExp(out.map((o) => escape(o.name)).join("|") || "$^", "gu"), "§"))) {
    if (out.length >= 4) break;
    const m = starts(w.body[id]!, "giu");
    const free = [...plain.matchAll(m)].some((x) => {
      const near = plain.slice(Math.max(0, x.index - 30), x.index + x[0].length + 22);
      return !out.some((o) => near.includes(o.name)) && !/named|called/i.test(near);
    });
    if (!free || out.some((o) => o.body === id && !o.relation && lang === "en" && out.length > 0 && !new RegExp(`(?:another|second|an?|the)\\s+(?:\\w+\\s+)?(?:${w.body[id]!.replace(/\\b/g, "")})`, "iu").test(plain))) continue;
    if (out.some((o) => o.body === id)) continue;
    out.push({ name: lang === "en" ? NAME_FOR[id] : (m.exec(plain)?.[0] ?? NAME_FOR[id]), body: id, words: starts(w.body[id]!) });
  }
  return out;
}
const NAME_FOR: Record<Body, string> = { man: "Man", woman: "Woman", boy: "Boy", girl: "Girl", old_man: "Old man", old_woman: "Old woman" };

interface Said {
  who: string | null;
  text: string;
  /** What's left of the sentence without the speech. */
  rest: string;
  /** How it is said. */
  how?: string;
}

const VERB_STYLE: [RegExp, string][] = [[/\bwhisper/i, "whispering"], [/\b(?:shout|yell)/i, "shouting"], [/\bscream/i, "screaming"], [/\bcrie[sd]\b/i, "crying"], [/\bmutter/i, "muttering"]];
/** "says in a frightened whisper", "(whispering)": how a line is said. */
function delivery(around: string): { how?: string; rest: string } {
  const inside = /\(([^)]{2,80})\)/.exec(around)?.[1];
  const outside = around.replace(/\([^)]*\)/g, " ");
  const verb = new RegExp(`\\b(?:${WORDS.en.says})\\b\\s*(?:to\\s+[A-Z][\\p{L}]+(?![\\p{L}]))?\\s*,?\\s*([^:："“()]{2,90}?)\\s*[:：,]?\\s*$`, "u").exec(outside.trimEnd());
  const after = verb && !/^to\s/i.test(verb[1]) ? verb[1].trim() : undefined;
  const how = [after ?? VERB_STYLE.find(([r]) => r.test(outside))?.[1], inside].filter(Boolean).join(", ") || undefined;
  // The direction must not become a movement or a sound of its own.
  let rest = outside.replace(/\bwhisper\p{L}*/giu, "says");
  if (after) rest = rest.replace(after, " ");
  return { how, rest };
}

/** Speech in a sentence: Rahul says: "…" / "…" said Rahul / RAHUL: … / Narrator: … */
function speech(s: string, lang: Language, who: (text: string) => string | null): Said | null {
  const w = WORDS[lang];
  const narr = new RegExp(`^\\s*(?:${w.narrator}|${WORDS.en.narrator})(?![\\p{L}])\\s*([^:："“]{0,90}?)\\s*[:：]\\s*(.+)$`, "iu").exec(s);
  if (narr) return { who: null, text: narr[2].replace(/^["“]|["”]$/g, "").trim(), rest: "", how: narr[1].replace(/^(?:says|speaks)\b/i, "").replace(/[()]/g, "").trim() || undefined };
  const q = /["“]([^"”]+)["”]/u.exec(s);
  if (q) {
    const rest = (s.slice(0, q.index) + " " + s.slice(q.index + q[0].length)).trim();
    const d = delivery(rest);
    return { who: who(rest) ?? "?", text: q[1].trim(), rest: d.rest, how: d.how };
  }
  const line = new RegExp(`^\\s*([${L}][${L} ]{1,24}?)\\s*(?:\\(([^)]*)\\))?\\s*[:：]\\s*(.+)$`, "u").exec(s);
  if (line && line[1].trim().split(/\s+/).length <= 3) {
    const p = who(line[1]);
    if (p) return { who: p, text: line[3].trim(), rest: "", how: line[2]?.trim() || undefined };
  }
  return null;
}

let counter = 0;
const nid = (p: string) => `${p}_${(++counter).toString(36)}`;

export interface ReadOptions {
  title?: string;
  genre?: Genre;
  language?: Language;
  format?: Format;
  id?: string;
  now?: number;
}

export function readStory(raw: string, opts: ReadOptions = {}): Story {
  counter = 0;
  const text = raw.replace(/\r\n?/g, "\n").replace(/[\u200b\ufeff]/g, "").trim();
  const h = header(text);
  const voice = opts.language ?? storyLanguage(h.body);
  const lang = directionLanguage(h.body, voice);
  const genre = opts.genre ?? h.genre ?? detectGenre(h.body) ?? "drama";
  const people = findPeople(h.body, lang);
  if (!people.length && genre === "news") people.push({ name: "Anchor", body: "woman", words: /anchor/i });
  const characters: Character[] = people.map((p, i) => makeCharacter(p.name, p.body ?? "man", i, genre, p.relation));

  const blocks = splitScenes(h.body, lang);
  const script = isScript(blocks, h.body);
  let place: PlaceId | null = null;
  let light: LightId | null = null;
  let last: string | null = null;
  let title = opts.title ?? h.title;
  const scenes: Scene[] = blocks.map((b) => {
    const r = readScene(b.text, { lang, voice, genre, people, characters, place, light, last, script });
    place = r.scene.place;
    light = r.scene.light;
    last = r.last;
    if (r.scene.title && !title) title = r.scene.title.text;
    return r.scene;
  });
  // Fading to black after the lights went out: it is dark already, so don't wait.
  scenes.forEach((s, i) => {
    const fade = s.effects.find((e) => e.fx === "fade_out" && e.t < 0.1);
    if (!fade || !scenes[i - 1]?.effects.some((e) => e.fx === "lights_out")) return;
    const cut = fade.dur - 0.25;
    fade.dur = 0.25;
    for (const x of [...s.sounds, ...s.lines, ...(s.title ? [s.title] : [])]) if (x.t > cut) x.t = Math.round((x.t - cut) * 100) / 100;
    s.duration = sceneLength(s);
  });
  const now = opts.now ?? Date.now();
  return {
    v: 1, id: opts.id ?? `st_${now.toString(36)}`, title: title || firstWords(h.body), genre, language: voice, format: opts.format ?? "9:16", seed: 7, text: raw,
    characters, scenes, narrator: { name: "", pitch: genre === "horror" || genre === "thriller" ? 0.8 : 1, speed: 0.95 },
    music: { id: MUSIC_FOR[genre], volume: 0.5 }, voiceVolume: 1, soundVolume: 0.8, subtitles: { ...DEFAULT_SUBTITLES }, createdAt: now, updatedAt: now,
  };
}

export const VOICE_PITCH: Record<Body, number> = { man: 0.85, woman: 1.15, boy: 1.35, girl: 1.45, old_man: 0.72, old_woman: 0.98 };
export function makeCharacter(name: string, body: Body, index: number, genre: Genre, relation?: string): Character {
  return {
    id: `chr_${index + 1}`, name, body, relation, look: defaultLook(body, index, genre),
    voice: { name: "", pitch: VOICE_PITCH[body] + (index % 3) * 0.04, speed: body.startsWith("old") ? 0.88 : 1 },
  };
}

/** A script has scene headings or camera directions; anything else is prose, told by the narrator. */
const isScript = (blocks: Block[], body: string) => blocks.some((b) => b.headed) || starts(CAMERA_WORDS).test(body);

/** Read one scene again after its text was changed. New people join the story; the rest of it stays. */
export function rereadScene(story: Story, index: number, text: string): { scene: Scene; added: Character[] } {
  const old = story.scenes[index];
  counter = Date.now() % 2 ** 31;
  const lang = directionLanguage(text, story.language);
  const people: Found[] = story.characters.map((c) => ({ name: c.name, body: c.body, words: starts(escape(c.name)) }));
  const added: Character[] = [];
  for (const p of findPeople(text, lang)) {
    if (people.some((x) => x.words.test(p.name) || p.words.test(x.name))) continue;
    people.push(p);
    const top = Math.max(0, ...[...story.characters, ...added].map((c) => Number(c.id.split("_")[1]) || 0));
    added.push(makeCharacter(p.name, p.body ?? "man", top, story.genre, p.relation));
  }
  const before = story.scenes[index - 1];
  const all = header(story.text).body;
  const { scene } = readScene(text, {
    lang, voice: story.language, genre: story.genre, people, characters: [...story.characters, ...added], place: old?.place ?? before?.place ?? null, light: old?.light ?? before?.light ?? null,
    last: before?.actors.filter((a) => !a.shadow).at(-1)?.character ?? null, script: isScript(splitScenes(all, directionLanguage(all, story.language)), all),
  });
  if (old) scene.id = old.id;
  return { scene, added };
}

const firstWords = (t: string) => t.replace(/\s+/g, " ").split(" ").slice(0, 5).join(" ").replace(/[.,!?:]+$/, "") || "My story";

interface Context {
  /** The language of the directions, and the one people speak. */
  lang: Language;
  voice?: Language;
  genre: Genre;
  people: Found[];
  characters: Character[];
  place: PlaceId | null;
  light: LightId | null;
  last: string | null;
  script: boolean;
}

export function readScene(text: string, c: Context): { scene: Scene; last: string | null } {
  const w = WORDS[c.lang];
  const doubts: string[] = [];
  const stage = text.replace(/["“][^"”]*["”]/g, " ");

  const foundPlace = find(w.place, stage.replace(/\b(?:left|leaves|from)\s+(?:the|his|her|their)\s+\w+/gi, " ")) ?? (c.lang !== "en" ? find(WORDS.en.place, stage) : null);
  const place: PlaceId = foundPlace ?? c.place ?? (c.genre === "news" ? "news_studio" : c.genre === "horror" ? "dark_corridor" : "living_room");
  // News without a place is read in the studio: nothing to ask about.
  if (!foundPlace && !c.place && c.genre !== "news") doubts.push("place");
  const indoor = !["street", "city", "village", "forest", "park"].includes(place);
  const foundLight = find(w.light, stage);
  const moved = foundPlace && foundPlace !== c.place;
  const light: LightId =
    place === "news_studio" ? "studio"
    : foundLight && !(indoor && (foundLight === "day" || foundLight === "sunset")) ? foundLight
    : !moved && c.light ? c.light
    : place === "dark_corridor" || place === "haunted_house" || (c.genre === "horror" && indoor) ? "horror"
    : indoor ? "indoor" : c.genre === "horror" || c.genre === "thriller" ? "night" : "day";
  const weather: Weather = (find(w.weather, stage) as Weather | null) ?? (c.genre === "horror" && !indoor ? "fog" : "none");

  const scene: Scene = { id: nid("scn"), text, place, light, weather, duration: 4, auto: true, actors: [], shots: [], lines: [], sounds: [], effects: [], doubts };
  const actors = new Map<string, Actor>();
  const actor = (id: string): Actor => {
    let a = actors.get(id);
    if (!a) actors.set(id, (a = { character: id, mark: ["a", "b", "c"][actors.size] ?? "c", moods: [], actions: [] }));
    return a;
  };
  let last = c.last;
  const idOf = (p: Found) => c.characters[c.people.indexOf(p)].id;
  const bodyOf = (id: string) => c.characters.find((x) => x.id === id)!.body;
  const female = (b: Body) => b === "woman" || b === "girl" || b === "old_woman";
  const he = whole(w.he), she = whole(w.she), they = whole(w.they);

  /** The people a sentence is about, in the order they appear. */
  const who = (s: string): string[] => {
    const named = c.people.map((p) => ({ id: idOf(p), at: p.words.exec(s)?.index ?? -1 })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.id);
    if (named.length) {
      // "He tells Priya": the pronoun is someone else.
      if (c.lang === "en" && named.length === 1 && last && last !== named[0] && /^\s*(he|she)\b/i.test(s)) return [last, ...named];
      return named;
    }
    const pool = [...actors.keys()];
    if (they.test(s) && pool.length > 1) return pool.slice(0, 2);
    if (c.lang === "en") {
      const want = she.test(s) ? true : he.test(s) ? false : null;
      if (want === null) return [];
      if (last && female(bodyOf(last)) === want) return [last];
      const p = [...pool].reverse().find((id) => female(bodyOf(id)) === want) ?? c.characters.find((x) => female(x.body) === want)?.id;
      return p ? [p] : last ? [last] : [];
    }
    return (he.test(s) || she.test(s)) && last ? [last] : [];
  };

  let t = 0;
  /** When the thing before started: a camera line describes it, so it starts with it. */
  let prev = 0;
  let free = true;
  const add = (kind: ActionKind, id: string, at: number, target?: string, speed?: number): Action => {
    const a: Action = { id: nid("act"), t: at, dur: actionLength(kind, c.genre), do: kind, target, speed };
    actor(id).actions.push(a);
    return a;
  };
  const mood = (id: string, is: Expression, at: number) => actor(id).moods.push({ t: Math.max(0, at), is });

  for (const s of sentences(text)) {
    if (!/[\p{L}\d]/u.test(s)) continue;
    const said = speech(s, c.lang, (r) => who(r)[0] ?? null);
    const rest = said ? said.rest : s;

    // Title cards: Display the title: THE LAST DOOR.
    const card = new RegExp(`(?:${w.title}|title)\\s*(?:card)?\\s*[:：]?\\s*["“]?([^"”]+?)["”]?[.!]?\\s*$`, "iu").exec(s);
    if (card && /title/i.test(s) && !said?.who?.startsWith("chr")) {
      scene.title = { t: t + 0.4, dur: 3, text: card[1].trim() };
      prev = t;
      t += 3.4;
      free = false;
      continue;
    }
    // Camera directions.
    if (starts(CAMERA_WORDS).test(rest) && !said) {
      const shot = SHOT_WORDS.find(([, r]) => r.test(rest))?.[0];
      const move = MOVE_WORDS.find(([, r]) => r.test(rest))?.[0];
      const target = who(rest)[0] ?? undefined;
      const door = scene.effects.some((e) => e.fx === "door_open") && !target;
      const x: Shot = { id: nid("sht"), t: prev, shot: (shot ?? (move === "follow" ? "behind" : "medium")) as ShotKind, move: (move ?? "still") as MoveKind, target: target ?? (door ? "door" : (last ?? undefined)) };
      const same = scene.shots.find((y) => Math.abs(y.t - x.t) < 0.3);
      if (same) Object.assign(same, { shot: shot ?? same.shot, move: move ?? same.move, target: x.target });
      else scene.shots.push(x);
      continue;
    }

    const at = t;
    let took = 0;
    const effects = findAll(w.effect, rest).map((e) => e.id);
    const music = /music/i.test(rest) || /संगीत|సంగీత|இசை/u.test(rest);
    const names = who(rest);
    const acts = music ? [] : findAll(w.action, rest);
    const byItself = effects.includes("door_open") && !names.length;

    // Effects. "The corridor light flickers and goes out."
    let e = at;
    for (const fx of effects as EffectKind[]) {
      if (fx === "door_open" && acts.some((a) => a.id === "open_door") && names.length) {
        scene.effects.push({ id: nid("fx"), t: at + 1, dur: 1.6, fx });
        continue;
      }
      const dur = { flicker: 1.6, lights_out: 0.4, door_open: 2.6, door_close: 0.7, fade_out: 1.2, fade_in: 1, flash: 0.4, fire: 4, lightning: 0.8 }[fx];
      scene.effects.push({ id: nid("fx"), t: e, dur, fx });
      e += fx === "fire" ? 0.6 : dur;
    }
    took = Math.max(took, e - at);

    // Sounds.
    if (!music) {
      const seen = new Set<SoundId>();
      for (const { id } of findAll(w.sound, rest).slice(0, 2)) {
        if (seen.has(id) || (id === "rain" && weather !== "rain")) continue;
        if (id === "suspense_sting" && seen.size) continue;
        seen.add(id);
        // "Display the title. Play a final sound.": the sound belongs to the title.
        const start = scene.title && !names.length ? scene.title.t : id === "suspense_sting" && !names.length ? Math.max(prev, 0) + 0.2 : at + 0.2;
        scene.sounds.push({ id: nid("snd"), t: start, sound: id, volume: 0.9 });
      }
      if (seen.size) took = Math.max(took, scene.title ? 0.01 : names.length ? 0.9 : 0.6);
    }

    // A shadow or a ghost is a dark figure behind the door.
    if (/shadow|ghost|silhouette|dark figure/i.test(rest) || /साया|परछाई|सावली|నీడ|నిழல்|நிழல்/u.test(rest)) {
      const id = names.find((n) => actors.has(n)) ?? names[0] ?? last ?? c.characters[0]?.id;
      if (id && !scene.actors.some((a) => a.shadow)) {
        scene.actors.push({ character: id, mark: "door_behind", moods: [], actions: [], shadow: true, from: at });
        took = Math.max(took, 1.6);
      }
      if (!actors.has(id!)) names.length = 0;
    } else if (names.length) {
      const [a, b] = names;
      const list = acts.length ? acts : [];
      let ta = at;
      const doorNear = /door|gate/i.test(rest) || /दरवाज|दार|తలుపు|கதவு/u.test(rest);
      const seen = new Set<ActionKind>();
      for (const { id: kind } of list) {
        if ([...seen].some((k) => SAME[k]?.includes(kind)) || seen.size >= 3) continue;
        seen.add(kind);
        const slow = /slow|quiet|careful/i.test(rest) || /धीरे|हळू|నెమ్మది|మెల్ల|மெதுவாக/u.test(rest);
        const target = kind === "open_door" || (doorNear && ["look", "walk", "run", "point", "turn"].includes(kind)) ? "door" : b;
        const x = add(kind, a, ta, target, slow && (kind === "walk" || kind === "step_back") ? 0.6 : undefined);
        if (b && ["hug", "handshake"].includes(kind)) add(kind, b, ta, a);
        if (b && kind === "punch") add("hit", b, ta + 0.35, a);
        ta += x.dur * (kind === "stop" || kind === "turn" ? 0.7 : 1);
      }
      if (!list.length) actor(a);
      if (b) actor(b);
      took = Math.max(took, ta - at);
      const feel = find(w.mood, rest);
      if (feel) mood(a, feel, at);
      // "Priya laughs." has no movement, but the face needs time to be seen.
      if (feel && took === 0) took = 1.4;
      last = a;
    }

    if (said) {
      let speaker = said.who;
      if (speaker === "?") {
        const pool = [...actors.keys()];
        speaker = names[0] ?? pool.find((p) => p !== last) ?? last ?? c.characters[0]?.id ?? null;
        if (!doubts.includes("speaker")) doubts.push("speaker");
      }
      const start = names.length && acts.length && !starts(w.says).test(rest) ? at + took * 0.8 : at + 0.2;
      const dur = speechSeconds(said.text, c.voice ?? c.lang);
      scene.lines.push({ id: nid("lin"), t: start, character: speaker, text: said.text, ...(said.how ? { style: said.how } : {}), dur });
      if (speaker) {
        const a = actor(speaker);
        const feel = find(w.mood, `${said.how ?? ""} ${rest} ${said.text}`);
        if (feel && !a.moods.some((m) => Math.abs(m.t - start) < 0.5)) mood(speaker, feel, start - 0.2);
        // Someone else in the scene listens.
        last = speaker;
      }
      took = Math.max(took, start - at + dur + 0.25);
    } else if (!c.script && c.genre !== "news" && !music) {
      // Prose: the narrator tells what the pictures show.
      const dur = speechSeconds(s, c.voice ?? c.lang);
      scene.lines.push({ id: nid("lin"), t: at + 0.1, character: null, text: s.replace(/^["“]|["”]$/g, ""), dur });
      took = Math.max(took, dur + 0.35);
    } else if (c.genre === "news" && !music && !(c.script && names.length)) {
      // Everything is read out, except directions such as "Anita sits in the news studio."
      const id = names[0] ?? c.characters[0]?.id ?? null;
      const dur = speechSeconds(s, c.voice ?? c.lang);
      if (id) actor(id);
      scene.lines.push({ id: nid("lin"), t: at + 0.1, character: id, text: s, dur });
      took = Math.max(took, dur + 0.3);
      scene.headline ??= s.replace(/[.!।]+$/u, "").split(/\s+/).slice(0, 9).join(" ");
    }

    if (took === 0 && !music) {
      if (/[\p{L}]/u.test(rest) && !byItself && !doubts.includes("sentence")) doubts.push("sentence");
      took = music ? 0 : 0.8;
    }
    if (took > 0) {
      prev = at;
      free = false;
    }
    t = at + took;
  }
  void free;

  // Nobody named here, but the story goes on with someone: keep them in the picture.
  if (!actors.size && !scene.title && last && !scene.effects.some((e) => e.fx === "fade_out")) actor(last);
  scene.actors.unshift(...actors.values());
  if (c.genre === "horror" || c.genre === "thriller")
    for (const a of scene.actors) if (!a.shadow && !a.moods.length) a.moods.push({ t: 0, is: "scared" });
  scene.duration = sceneLength(scene, t);
  directScene(scene, c.genre);
  return { scene, last };
}

/** Words that describe one movement: "turns to look at" is a look, "stands up" isn't also "stands". */
const SAME: Partial<Record<ActionKind, ActionKind[]>> = {
  look: ["turn", "idle"], turn: ["look"], step_back: ["walk", "idle", "turn"], open_door: ["walk"], stand: ["idle", "walk"], stop: ["idle"], shake_head: ["turn"],
  run: ["walk"], walk: ["idle", "run"], sit: ["idle", "walk"], hug: ["walk"], handshake: ["walk"], point: ["look"], phone: ["walk"], listen: ["look"], punch: ["hit"], fall: ["walk"],
};
