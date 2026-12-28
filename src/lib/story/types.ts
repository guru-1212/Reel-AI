/**
 * The story file: everything a video is made from. The reader writes it, the editor changes it and
 * the engine draws it. Times are in seconds from the start of their scene.
 */

export const GENRES = ["horror", "thriller", "comedy", "emotional", "action", "mystery", "fantasy", "romance", "adventure", "drama", "news"] as const;
export type Genre = (typeof GENRES)[number];

export const LANGUAGES = { en: "English", hi: "Hindi", mr: "Marathi", te: "Telugu", ta: "Tamil" } as const;
export type Language = keyof typeof LANGUAGES;
/** What Android's text-to-speech calls each language. */
export const LOCALES: Record<Language, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN", te: "te-IN", ta: "ta-IN" };

export const FORMATS = { "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1080, 1080] } as const;
export type Format = keyof typeof FORMATS;

export const EXPRESSIONS = ["neutral", "happy", "sad", "angry", "scared", "surprised", "confused", "crying", "laughing"] as const;
export type Expression = (typeof EXPRESSIONS)[number];

export const PLACES = [
  "dark_corridor", "haunted_house", "bedroom", "living_room", "kitchen", "office", "school", "hospital", "gym",
  "street", "city", "village", "forest", "park", "news_studio",
] as const;
export type PlaceId = (typeof PLACES)[number];

export const LIGHTS = ["day", "sunset", "night", "moonlight", "indoor", "horror", "studio"] as const;
export type LightId = (typeof LIGHTS)[number];

export const WEATHERS = ["none", "fog", "rain", "dust", "smoke"] as const;
export type Weather = (typeof WEATHERS)[number];

export const ACTIONS = [
  "idle", "walk", "run", "stop", "step_back", "turn", "look", "sit", "stand", "jump", "fall", "talk", "listen", "wave", "point",
  "hug", "handshake", "pickup", "open_door", "punch", "hit", "nod", "shake_head", "phone", "fold_arms", "dance",
] as const;
export type ActionKind = (typeof ACTIONS)[number];

export interface Action {
  id: string;
  t: number;
  dur: number;
  do: ActionKind;
  /** A mark in the place, a prop of the place ("door"), or another character's id. */
  target?: string;
  /** Slower or faster than normal (walks, gestures). */
  speed?: number;
}

export interface Mood {
  t: number;
  is: Expression;
}

export interface Actor {
  character: string;
  mark: string;
  moods: Mood[];
  actions: Action[];
  /** Drawn as a dark figure (a shadow behind a door, a ghost). */
  shadow?: boolean;
  /** Appears this many seconds into the scene. */
  from?: number;
}

export const SHOTS = ["wide", "medium", "medium_close", "close", "over_shoulder", "behind", "low", "high"] as const;
export type ShotKind = (typeof SHOTS)[number];
export const MOVES = ["still", "follow", "push_in", "pull_out", "pan", "tilt", "orbit", "handheld", "shake"] as const;
export type MoveKind = (typeof MOVES)[number];

export interface Shot {
  id: string;
  t: number;
  shot: ShotKind;
  move: MoveKind;
  /** A character's id, or a prop of the place. */
  target?: string;
}

export interface Line {
  id: string;
  t: number;
  /** null: the narrator. */
  character: string | null;
  /** May hold sounds like <gasp> or <sigh>, which are heard but not shown. */
  text: string;
  /** How it is said: "in a frightened whisper". Empty: from the mood. */
  style?: string;
  /** Length of the voice in seconds (measured once it exists, guessed until then). */
  dur: number;
  /** Stored sound for this line: a voice made by the app, or the user's own recording. */
  audio?: string;
  own?: boolean;
  /** Which voices made it. Missing in older stories: the phone's. */
  by?: VoiceKind;
}

export const SOUNDS = [
  "door_creak", "door_close", "strange_noise", "suspense_sting", "final_hit", "whisper", "heartbeat", "thunder", "rain", "wind", "fire",
  "birds", "crowd", "traffic", "phone_ring", "knock", "glass", "thud", "punch", "news_intro", "bell", "magic",
] as const;
export type SoundId = (typeof SOUNDS)[number];

export interface SoundCue {
  id: string;
  t: number;
  sound: SoundId;
  volume: number;
}

export const EFFECTS = ["flicker", "lights_out", "door_open", "door_close", "fade_out", "fade_in", "flash", "fire", "lightning"] as const;
export type EffectKind = (typeof EFFECTS)[number];

export interface EffectCue {
  id: string;
  t: number;
  dur: number;
  fx: EffectKind;
}

export interface TitleCard {
  t: number;
  dur: number;
  text: string;
  sub?: string;
}

export interface Scene {
  id: string;
  /** The part of the story this scene was made from. */
  text: string;
  place: PlaceId;
  light: LightId;
  weather: Weather;
  duration: number;
  /** True: the length follows the lines and actions. Turned off when the user sets a length. */
  auto: boolean;
  actors: Actor[];
  shots: Shot[];
  lines: Line[];
  sounds: SoundCue[];
  effects: EffectCue[];
  title?: TitleCard;
  /** News: the headline under the presenter. */
  headline?: string;
  /** Things the reader wasn't sure about, for the user to check. */
  doubts: string[];
}

export const BODIES = ["man", "woman", "boy", "girl", "old_man", "old_woman"] as const;
export type Body = (typeof BODIES)[number];

export interface Look {
  /** Which model file. */
  model: string;
  hair: string;
  skin: string;
  hairColor: string;
  top: string;
  bottom: string;
  height: number;
  glasses: boolean;
}

/** "own": the voices inside the app. "google": Google's, with the user's key. "phone": the phone's flat reading voice. */
export type VoiceKind = "own" | "google" | "phone";

export interface Voice {
  /** Android voice name; empty: the best offline voice for the language. */
  name: string;
  pitch: number;
  speed: number;
  /** Name of the acted (Google) voice; empty: one that fits the person. */
  acted?: string;
  /** Name of the app's own voice; empty: one that fits the person. */
  own?: string;
}

export interface Character {
  id: string;
  name: string;
  body: Body;
  look: Look;
  voice: Voice;
  /** "sister of Rahul" */
  relation?: string;
}

export const MUSIC = ["none", "horror", "suspense", "happy", "emotional", "action", "mystery", "fantasy", "romance", "adventure", "drama", "news"] as const;
export type MusicId = (typeof MUSIC)[number];

export interface Subtitles {
  on: boolean;
  size: number;
  color: string;
  /** 0 top … 1 bottom */
  position: number;
  background: boolean;
  outline: boolean;
  names: boolean;
}

export interface Story {
  v: 1;
  id: string;
  title: string;
  genre: Genre;
  language: Language;
  format: Format;
  seed: number;
  text: string;
  characters: Character[];
  scenes: Scene[];
  narrator: Voice;
  music: { id: MusicId; volume: number; own?: string };
  voiceVolume: number;
  soundVolume: number;
  subtitles: Subtitles;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_SUBTITLES: Subtitles = { on: true, size: 1, color: "#ffffff", position: 0.78, background: false, outline: true, names: false };

export const storyDuration = (s: Story) => s.scenes.reduce((n, x) => n + x.duration, 0);

/** Scene playing at a moment of the whole video, and the time inside it. */
export function sceneAt(s: Story, time: number): { scene: Scene; index: number; t: number; start: number } | null {
  let start = 0;
  for (let i = 0; i < s.scenes.length; i++) {
    const scene = s.scenes[i];
    if (time < start + scene.duration || i === s.scenes.length - 1) return { scene, index: i, t: Math.min(scene.duration, Math.max(0, time - start)), start };
    start += scene.duration;
  }
  return null;
}

export const label = (id: string) => {
  const s = id.replace(/_/g, " ");
  return s[0].toUpperCase() + s.slice(1);
};
