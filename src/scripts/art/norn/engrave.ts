/**
 * Turns a drawing into characters. The drawing is a field of ink, 0 (bare) to 1 (solid), with
 * 3 x 5 samples per character; every cell gets the character whose own ink lies most like the
 * field under it, so an edge becomes the stroke that runs along it and a shade the character
 * of that weight. Pure arithmetic: pages use it at build time, canvases at run time.
 */

/** Long work in steps, so a canvas can spread it over many frames. */
export type Work<T> = Generator<void, T>;

/** Runs work to its end at once. */
export function finish<T>(work: Work<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** Runs work a slice at a time (`breather()` in `spare.ts`); gives up when `over` says so. */
export async function unhurried<T>(
  work: Work<T>,
  breathe: () => Promise<void> | undefined,
  over: () => boolean = () => false,
): Promise<T | undefined> {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
    await breathe();
    if (over()) return undefined;
  }
}

export const SX = 3;
export const SY = 5;
const N = SX * SY;

/**
 * Ink of the printable ASCII characters of Commit Mono on a cell of 0.6 x 1 em with the
 * baseline at 0.76 em: a hex digit per sample, row by row, `f` being three quarters covered.
 */
const INK =
  "0000000000000000700900500a00005a52420000000000568caac86610005d58a11a96d60309579c22c87690007909b0ab99980000a00400000000000910901800a00521900900810a02500002724f42220000000806d60400000000000000a02300000004840000000000000000a000001808109054060049495bb595950004a02900905c60006941282a09950005951571396960000934a4cba04400059498231a696000496a84c1a596000688072090070000595777949696000694a0c48a6950000000a00000a00000000a00000a02300002947810240000005855850000000004921874200005951470600a000028598c8ab7960000c04b4999708000895a58a49887000496a01a0149700089490a90a995000785952942786000696942952710000596a13a3b699000707a5aa4a7070004b40900904c4000387009109795000718ab1ba3709000610810810696000b0bc9c9d9707000a2699998a71b000595a0a90969600078792aa62700000595a0a95a6ab000786a3aa9570800059695115a7970007b70900900700007079099096960007079194b40d00006268e8babb1b0008083e33e38090008074c40a0070000699083380a860001b21801801801a48101800900450062b10810810814a10b06460000000000000000000005850b0011000000000000587679788000800a9890989700000069590049600000889a909798000000696a765950000a45d409007000000069a8948977878009879097070000804b00904c50000613c10810813a0800955ad1717000690090090094000000bca999777000000887909707000000797909595000000998909a9770000089990979a0070006967206200000006953955960000705d40900940000008089096870000008184a40d00000008889d9a390000006761f17370000008084a40d06600004b71a07950000a20906900900650800800800800502a0090096090560000322687000000";
/** The strokes of the engraving: marks, not words. */
export const MARKS = ` .,:;'"\`^~-_=+*!|/\\()[]{}<>?#%xvo`;

export interface Glyph {
  code: number;
  ink: Float32Array;
  mean: number;
}

/** Every stroke, from the blank to the heaviest. */
export const GLYPHS: Glyph[] = [];
for (let code = 32; code < 127; code++) {
  if (!MARKS.includes(String.fromCharCode(code))) continue;
  const ink = Float32Array.from(
    { length: N },
    (_, k) => parseInt(INK[(code - 32) * N + k]!, 16) / 15,
  );
  GLYPHS.push({ code, ink, mean: ink.reduce((sum, x) => sum + x, 0) / N });
}
GLYPHS.sort((a, b) => a.mean - b.mean);

/** The heaviest character covers this much of its cell. */
export const HEAVIEST = GLYPHS.at(-1)!.mean;
/** How much the weight of a character counts against its shape. */
export const WEIGHT = 14;

const cell = new Float32Array(N);

/** The character for one cell of a field `stride` samples wide. */
export function pickGlyph(field: Float32Array, stride: number, col: number, row: number): number {
  let mean = 0;
  for (let j = 0, k = 0; j < SY; j++) {
    const line = (row * SY + j) * stride + col * SX;
    for (let i = 0; i < SX; i++) {
      const ink = field[line + i]!;
      cell[k++] = ink;
      mean += ink;
    }
  }
  mean /= N;
  if (mean < 0.018) return 32;
  const weight = Math.min(1, mean) * HEAVIEST;
  let best = Infinity;
  let code = 32;
  for (const glyph of GLYPHS) {
    const off = glyph.mean - weight;
    let distance = off * off * WEIGHT * N;
    if (distance >= best) {
      if (off > 0) break;
      continue;
    }
    for (let k = 0; k < N && distance < best; k++) {
      const d = glyph.ink[k]! - cell[k]! * 0.8;
      distance += d * d;
    }
    if (distance < best) {
      best = distance;
      code = glyph.code;
    }
  }
  return code;
}

/** Mean ink of one cell. */
export function cellInk(field: Float32Array, stride: number, col: number, row: number): number {
  let mean = 0;
  for (let j = 0; j < SY; j++) {
    const line = (row * SY + j) * stride + col * SX;
    for (let i = 0; i < SX; i++) mean += field[line + i]!;
  }
  return mean / N;
}

/** Repeatable random numbers from 0 to 1. */
export function random(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
