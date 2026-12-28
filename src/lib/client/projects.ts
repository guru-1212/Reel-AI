/** Stories stored on the device: stories/<id>.json, their sounds, thumbnails and finished videos. */
import { list, prepareUrls, readFile, readJson, remove, urlFor, writeFile, writeJson } from "@/lib/local/opfs";
import { unusedAudio } from "@/lib/story/edit";
import { storyDuration, type Genre, type Story } from "@/lib/story/types";

export interface ProjectCard {
  id: string;
  title: string;
  genre: Genre;
  scenes: number;
  seconds: number;
  updatedAt: number;
  thumb: string;
}
const file = (id: string) => `stories/${id}.json`;
const thumb = (id: string) => `thumbs/${id}.jpg`;
export const videoKey = (id: string) => `videos/${id}.mp4`;
export const audioFolder = (id: string) => `audio/${id}`;

export async function listProjects(): Promise<ProjectCard[]> {
  const ids = (await list("stories")).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5));
  await prepareUrls(ids.map(thumb));
  const all = await Promise.all(ids.map((id) => readJson<Story>(file(id))));
  return all
    .filter((s): s is Story => !!s?.scenes)
    .map((s) => ({ id: s.id, title: s.title, genre: s.genre, scenes: s.scenes.length, seconds: storyDuration(s), updatedAt: s.updatedAt, thumb: urlFor(thumb(s.id)) }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export const loadStory = (id: string) => readJson<Story>(file(id));
export const saveStory = (s: Story) => writeJson(file(s.id), s);
export const saveThumb = (id: string, b: Blob) => writeFile(thumb(id), b);

export async function deleteProject(id: string): Promise<void> {
  for (const k of [file(id), thumb(id), videoKey(id), audioFolder(id)]) await remove(k);
}
export async function copyProject(id: string): Promise<void> {
  const s = await loadStory(id);
  if (!s) return;
  const now = Date.now();
  const copy: Story = { ...s, id: `st_${now.toString(36)}`, title: `${s.title} (copy)`, createdAt: now, updatedAt: now };
  // Each story owns its sounds, so deleting one never breaks the other.
  const move = async (key?: string) => {
    if (!key) return undefined;
    const f = await readFile(key);
    if (!f) return undefined;
    const to = `${audioFolder(copy.id)}/${key.split("/").pop()}`;
    await writeFile(to, f);
    return to;
  };
  for (const sc of copy.scenes) for (const l of sc.lines) l.audio = await move(l.audio);
  copy.music = { ...copy.music, own: await move(copy.music.own) };
  await saveStory(copy);
  const t = await readFile(thumb(id));
  if (t) await writeFile(thumb(copy.id), t);
}
/** Remove recordings that no line uses any more (called when a story is opened, when undo can't need them). */
export async function tidyAudio(s: Story): Promise<void> {
  const have = (await list(audioFolder(s.id))).map((n) => `${audioFolder(s.id)}/${n}`);
  for (const k of unusedAudio(s, have)) await remove(k);
}
