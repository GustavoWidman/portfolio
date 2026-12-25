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
const CRATERS = 90;

/** The ground of the moon, wrapped round: the slope of the land in red and green, its brightness in blue. */
export async function land(
  breathe: () => Promise<void> | undefined,
): Promise<{ width: number; height: number; pixels: Uint8Array }> {
  const next = random(11);
  const height = new Float32Array(WIDE * TALL);
  const bright = new Float32Array(WIDE * TALL).fill(0.62);
  const turned = new Float64Array(WIDE);
  for (let i = 0; i < CRATERS; i++) {
    await breathe();
    const large = i < 14;
    const size = large ? 0.16 + next() * 0.16 : 0.04 + next() * 0.08;
    const lon = next() * Math.PI * 2;
    const lat = Math.asin(next() * 1.9 - 0.95);
    const deep = 0.5 + next() * 0.5;
    const reach = size * 1.7;
    const edge = Math.cos(reach);
    const [low, high] = [lat - reach, lat + reach].map((a) =>
      Math.round((a / Math.PI + 0.5) * TALL),
    ) as [number, number];
    for (let x = 0; x < WIDE; x++) turned[x] = Math.cos((x / WIDE) * Math.PI * 2 - lon);
    for (let y = Math.max(0, low); y < Math.min(TALL, high); y++) {
      const at = ((y + 0.5) / TALL - 0.5) * Math.PI;
      const up = Math.sin(at) * Math.sin(lat);
      const across = Math.cos(at) * Math.cos(lat);
      for (let x = 0; x < WIDE; x++) {
        const cos = up + across * turned[x]!;
        if (cos < edge) continue;
        const d = Math.acos(Math.min(1, cos)) / size;
        // A flat floor, a steep wall, a rim that falls away outside.
        const bowl = d < 1 ? -1 + d ** 4 * 1.35 : 0.35 * Math.max(0, 1 - (d - 1) / 0.7) ** 2;
        const k = y * WIDE + x;
        height[k] = height[k]! + bowl * size * deep;
        bright[k] = bright[k]! + (d < 0.85 ? -0.13 : d < 1.5 ? 0.1 : 0) * deep;
      }
    }
  }
  const slope = (d: number): number => Math.max(0, Math.min(255, 127.5 - d * 1900));
  const pixels = new Uint8Array(WIDE * TALL * 4);
  for (let y = 0; y < TALL; y++) {
    await breathe();
    const shrink = Math.max(0.3, Math.cos(((y + 0.5) / TALL - 0.5) * Math.PI));
    const row = y * WIDE;
    const above = Math.min(TALL - 1, y + 1) * WIDE;
    const below = Math.max(0, y - 1) * WIDE;
    for (let x = 0; x < WIDE; x++) {
      const k = row + x;
      const east = height[row + ((x + 1) % WIDE)]! - height[row + ((x + WIDE - 1) % WIDE)]!;
      const north = height[above + x]! - height[below + x]!;
      pixels[k * 4] = slope(east / shrink);
      pixels[k * 4 + 1] = slope(north);
      pixels[k * 4 + 2] = Math.max(0, Math.min(255, bright[k]! * 255));
      pixels[k * 4 + 3] = 255;
    }
  }
  return { width: WIDE, height: TALL, pixels };
}
