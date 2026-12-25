/** A small deterministic random, so every visit sees the same moon. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const WIDE = 256;
const TALL = 128;

/** The ground of the moon, wrapped round: the slope of the land in red and green, its brightness in blue. */
export function land(): { width: number; height: number; pixels: Uint8Array } {
  const next = random(11);
  const height = new Float32Array(WIDE * TALL);
  const bright = new Float32Array(WIDE * TALL).fill(0.62);
  for (let i = 0; i < 90; i++) {
    const large = i < 14;
    const size = large ? 0.16 + next() * 0.16 : 0.04 + next() * 0.08;
    const lon = next() * Math.PI * 2;
    const lat = Math.asin(next() * 1.9 - 0.95);
    const deep = 0.5 + next() * 0.5;
    const reach = size * 1.7;
    const [low, high] = [lat - reach, lat + reach].map((a) =>
      Math.round((a / Math.PI + 0.5) * TALL),
    ) as [number, number];
    for (let y = Math.max(0, low); y < Math.min(TALL, high); y++) {
      const at = ((y + 0.5) / TALL - 0.5) * Math.PI;
      for (let x = 0; x < WIDE; x++) {
        const turn = (x / WIDE) * Math.PI * 2 - lon;
        const cos = Math.sin(at) * Math.sin(lat) + Math.cos(at) * Math.cos(lat) * Math.cos(turn);
        if (cos < Math.cos(reach)) continue;
        const d = Math.acos(Math.min(1, cos)) / size;
        // A flat floor, a steep wall, a rim that falls away outside.
        const bowl = d < 1 ? -1 + d ** 4 * 1.35 : 0.35 * Math.max(0, 1 - (d - 1) / 0.7) ** 2;
        const k = y * WIDE + x;
        height[k] = height[k]! + bowl * size * deep;
        bright[k] = bright[k]! + (d < 0.85 ? -0.13 : d < 1.5 ? 0.1 : 0) * deep;
      }
    }
  }
  const pixels = new Uint8Array(WIDE * TALL * 4);
  for (let y = 0; y < TALL; y++) {
    const shrink = Math.max(0.3, Math.cos(((y + 0.5) / TALL - 0.5) * Math.PI));
    for (let x = 0; x < WIDE; x++) {
      const k = y * WIDE + x;
      const east =
        height[y * WIDE + ((x + 1) % WIDE)]! - height[y * WIDE + ((x + WIDE - 1) % WIDE)]!;
      const north =
        height[Math.min(TALL - 1, y + 1) * WIDE + x]! - height[Math.max(0, y - 1) * WIDE + x]!;
      const slope = (d: number): number => Math.max(0, Math.min(255, 127.5 - d * 1900));
      pixels[k * 4] = slope(east / shrink);
      pixels[k * 4 + 1] = slope(north);
      pixels[k * 4 + 2] = Math.max(0, Math.min(255, bright[k]! * 255));
      pixels[k * 4 + 3] = 255;
    }
  }
  return { width: WIDE, height: TALL, pixels };
}
