/** How a line is spoken: the feeling, and which voice fits the person. Pure. */
import type { Body, Character, Expression, Genre, Line, Scene, Story } from "./types";

/** Sounds inside the speech, such as <gasp> or <sigh>, are heard, never shown or read aloud. */
export const plainWords = (text: string) => text.replace(/<[a-z][a-z -]{1,20}>/gi, " ").replace(/\s+/g, " ").trim();

const FEELING: Record<Exclude<Expression, "neutral">, string> = {
  scared: "frightened, trembling, short of breath", happy: "warm and happy, smiling", sad: "sad, soft and slow", angry: "angry and tense, forceful",
  surprised: "shocked and breathless", confused: "unsure and hesitant", crying: "crying, voice breaking", laughing: "amused, laughing while speaking",
};
const NARRATOR: Record<Genre, string> = {
  horror: "low, slow and ominous storytelling", thriller: "tense and hushed storytelling", comedy: "playful storytelling with a wink", emotional: "gentle, heartfelt and unhurried storytelling",
  action: "intense, driving storytelling", mystery: "quiet, secretive storytelling", fantasy: "wondrous, grand storytelling", romance: "tender, soft storytelling",
  adventure: "bold, excited storytelling", drama: "sincere, thoughtful storytelling", news: "clear, confident newsreader delivery",
};
const TONE: Record<Genre, string> = {
  horror: "uneasy and quiet", thriller: "tense and wary", comedy: "lively and playful", emotional: "heartfelt and gentle", action: "determined and energetic", mystery: "curious and careful",
  fantasy: "full of wonder", romance: "tender and warm", adventure: "eager and brave", drama: "sincere and natural", news: "clear, confident newsreader delivery",
};

/** What the person feels when they say this. */
export function moodAt(scene: Scene, line: Line): Expression {
  const moods = scene.actors.find((a) => a.character === line.character && !a.shadow)?.moods ?? [];
  return moods.filter((m) => m.t <= line.t + 0.4).sort((a, b) => a.t - b.t).at(-1)?.is ?? "neutral";
}
/** The direction for a line: the script's own words, else the person's mood, else what suits the story. */
export function actingStyle(story: Story, scene: Scene, line: Line): string {
  if (line.style?.trim()) return line.style.trim();
  if (!line.character) return NARRATOR[story.genre];
  const mood = moodAt(scene, line);
  return mood === "neutral" ? TONE[story.genre] : FEELING[mood];
}

/** The phone's own voice can't act: a little higher or lower, faster or slower is all it has. */
export function phoneFeeling(story: Story, scene: Scene, line: Line): { pitch: number; speed: number } {
  const mood = line.character ? moodAt(scene, line) : "neutral";
  const [pitch, speed] = ({ scared: [1.08, 1.08], happy: [1.06, 1.04], sad: [0.94, 0.86], angry: [0.97, 1.1], surprised: [1.12, 1.08], confused: [1.03, 0.94], crying: [1.04, 0.84], laughing: [1.08, 1.05], neutral: [1, 1] } as const)[mood];
  const slow = !line.character && ["horror", "mystery", "emotional", "thriller"].includes(story.genre) ? 0.9 : 1;
  return { pitch, speed: speed * slow };
}

/** Google's ready-made voices: man or woman, and their character. */
export const ACTED_VOICES: { name: string; woman: boolean; is: string }[] = [
  ["Charon", 0, "informative"], ["Puck", 0, "upbeat"], ["Fenrir", 0, "excitable"], ["Orus", 0, "firm"], ["Achird", 0, "friendly"], ["Algenib", 0, "gravelly"], ["Algieba", 0, "smooth"], ["Alnilam", 0, "strong"],
  ["Enceladus", 0, "breathy"], ["Iapetus", 0, "clear"], ["Rasalgethi", 0, "informative"], ["Sadachbia", 0, "lively"], ["Sadaltager", 0, "knowledgeable"], ["Schedar", 0, "even"], ["Umbriel", 0, "easy-going"], ["Zubenelgenubi", 0, "casual"],
  ["Kore", 1, "firm"], ["Aoede", 1, "breezy"], ["Leda", 1, "youthful"], ["Sulafat", 1, "warm"], ["Achernar", 1, "soft"], ["Autonoe", 1, "bright"], ["Callirrhoe", 1, "easy-going"], ["Despina", 1, "smooth"],
  ["Erinome", 1, "clear"], ["Gacrux", 1, "mature"], ["Laomedeia", 1, "upbeat"], ["Pulcherrima", 1, "forward"], ["Vindemiatrix", 1, "gentle"], ["Zephyr", 1, "bright"],
].map(([name, woman, is]) => ({ name: name as string, woman: !!woman, is: is as string }));

const FITS: Record<Body, string[]> = {
  man: ["Achird", "Orus", "Iapetus", "Umbriel"], woman: ["Sulafat", "Aoede", "Kore", "Despina"], boy: ["Puck", "Sadachbia"], girl: ["Leda", "Zephyr"], old_man: ["Algenib", "Schedar"], old_woman: ["Gacrux", "Vindemiatrix"],
};
const TELLS: Partial<Record<Genre, string>> = { horror: "Enceladus", thriller: "Enceladus", mystery: "Enceladus", comedy: "Laomedeia", emotional: "Vindemiatrix", romance: "Achernar", news: "Charon" };

/** The chosen voice, or one that fits. Two people never get the same one by themselves. */
export function actedVoice(story: Story, who: Character | null): string {
  if (!who) return story.narrator.acted || TELLS[story.genre] || "Charon";
  if (who.voice.acted) return who.voice.acted;
  const used = new Set(story.characters.map((c) => c.voice.acted).filter(Boolean) as string[]);
  for (const c of story.characters) {
    if (c.voice.acted) continue;
    const pick = FITS[c.body].find((v) => !used.has(v)) ?? FITS[c.body][0];
    if (c.id === who.id) return pick;
    used.add(pick);
  }
  return FITS[who.body][0];
}
