/**
 * Acted voices: Google's Gemini speech, called straight from the phone with the user's own key.
 * Only the words of a line, how to say them and the voice name are sent. The key stays on the phone
 * and Google is asked not to keep the request.
 */
const API = "https://generativelanguage.googleapis.com/v1beta";
const MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];
const KEY = "reelstory-voice-key";
export const KEY_PAGE = "https://aistudio.google.com/apikey";

export const voiceKey = () => (typeof localStorage === "undefined" ? "" : (localStorage.getItem(KEY) ?? ""));
export const forgetKey = () => localStorage.removeItem(KEY);

const OFFLINE = "No internet. Acted voices need it while they are being made.";
const send = (url: string, init: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(90_000) }).catch(() => {
  throw new Error(OFFLINE);
});

/** Checks the key without making a voice, then keeps it on the phone. */
export async function saveKey(raw: string): Promise<void> {
  const key = raw.trim();
  if (!/^[\w.-]{20,}$/.test(key)) throw new Error("This doesn't look like a key. Copy the whole key from Google AI Studio.");
  const r = await send(`${API}/models/${MODELS[0]}`, { headers: { "x-goog-api-key": key } });
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error("Google doesn't accept this key. Copy it again, or make a new one.");
  if (!r.ok) throw new Error(`Google answered ${r.status}. Try again in a moment.`);
  localStorage.setItem(KEY, key);
}

/** The first sound in Google's answer. */
export function audioIn(answer: unknown): { data: string; mime: string } | null {
  const steps = (answer as { steps?: { content?: { type?: string; data?: string; mime_type?: string }[] }[] })?.steps;
  for (const s of steps ?? []) for (const c of s.content ?? []) if (c.type === "audio" && c.data) return { data: c.data, mime: c.mime_type ?? "audio/wav" };
  return null;
}
/** How long Google asks to wait, in seconds. */
export const waitAsked = (body: string, header: string | null) => Number(/retry[^\d]{1,20}(\d+(?:\.\d+)?)\s*s/i.exec(body)?.[1] ?? header ?? 20);

export async function speakActed(text: string, style: string, voice: string, onWait?: (seconds: number) => void): Promise<Blob> {
  let busy = "";
  for (const model of MODELS) {
    for (let go = 0; go < 3; go++) {
      const r = await send(`${API}/interactions`, {
        method: "POST",
        headers: { "x-goog-api-key": voiceKey(), "content-type": "application/json" },
        body: JSON.stringify({
          model, store: false,
          input: [{ type: "user_input", content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style }] }] }],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice }] },
        }),
      });
      if (r.ok) {
        const a = audioIn(await r.json());
        if (!a) throw new Error("Google didn't speak this line. Change its words and try again.");
        return new Blob([Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0))], { type: a.mime });
      }
      const why = await r.text();
      if (r.status === 401 || r.status === 403 || /api key not valid/i.test(why)) throw new Error("Google doesn't accept your key any more. Add it again in the Sound tab.");
      if (r.status !== 429 && r.status < 500) throw new Error(`Google couldn't make this voice (${r.status}).`);
      busy = r.status === 429 ? "Google's limit for your key is reached for now. Wait a while, or use the phone's voice for the rest." : "Google's voices are busy. Try again in a moment.";
      const wait = Math.ceil(waitAsked(why, r.headers.get("retry-after")));
      // A daily limit asks for hours: the lighter model has its own.
      if (wait > 65 || go === 2) break;
      onWait?.(wait);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
    }
  }
  throw new Error(busy);
}
