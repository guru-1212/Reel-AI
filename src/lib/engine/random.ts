/** Repeatable random numbers: the same seed always gives the same video. */
export function random(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Smooth wobble around 0 (about -1…1) at a moment, for hand-held cameras and flames. */
export function wobble(t: number, seed: number): number {
  const s = seed * 12.9898;
  return Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 2.9 + s * 1.7) * 0.3 + Math.sin(t * 5.3 + s * 2.3) * 0.2;
}
