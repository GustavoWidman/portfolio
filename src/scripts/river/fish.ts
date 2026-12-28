/**
 * The salmon, seen from above, as a list of characters laid along a bent spine. The list says
 * where each character goes and how strong it is; anything that can draw a character can draw
 * the fish.
 */
/** Points of a spine, nose first. */
export const NODES = 14;
/** Numbers per mark: x, y, slope, character; ink, boldness, size, warmth. */
export const MARK = 8;
/** Marks there is room for. */
export const MARKS = 200;

export interface Build {
  length: number;
  /** Distance between characters along the body. */
  step: number;
  /** Size of the characters next to those of the water. */
  size: number;
}

/** Lines of characters on each side of the spine. */
const SIDES = 2;

/** Half the width of the body, in body lengths, from nose to tail. */
function girth(s: number): number {
  const front = Math.sqrt(Math.max(0, 1 - (1 - Math.min(s, 0.32) / 0.32) ** 2));
  const back = s > 0.32 ? Math.cos((Math.min(s, 0.9) - 0.32) * 2.42) : 1;
  return 0.07 * front * Math.max(back, 0.17);
}

/** Half the room the body takes in the water, in body lengths, from nose to tail. */
export function room(s: number): number {
  return 0.028 + (s < 0.72 ? 0.066 * Math.sin((s / 0.72) * Math.PI) ** 0.8 : 0);
}

/** The character that lies along a slope, as in the water. */
function glyph(angle: number, soft: boolean): number {
  let a = angle % Math.PI;
  if (a > Math.PI / 2) a -= Math.PI;
  if (a < -Math.PI / 2) a += Math.PI;
  const lean = Math.abs(a);
  return lean < 0.52 ? (soft ? 1 : 0) : lean < 1.32 ? (a < 0 ? 3 : 4) : 5;
}

/** The part of a body that is above the water, from the nose (0) to the tail (1), and how soft its ends are. */
export type Above = [from: number, to: number];
export const SOFT = 0.1;

/** How much is seen of the body at a place, from nose to tail. */
export const visible = (s: number, [from, to]: Above): number =>
  Math.min(1, Math.max(0, Math.min(s - from, to - s) / SOFT + 0.5));

/**
 * Writes the marks of a fish into `out` and returns how many. `spine` holds x and y of its
 * `NODES` points.
 */
export function paintFish(
  spine: Float32Array,
  build: Build,
  out: Float32Array,
  above?: Above,
): number {
  const { length, step, size } = build;
  let count = 0;
  const put = (
    s: number,
    v: number,
    turn: number,
    ink: number,
    bold: number,
    warm: number,
    scale = 1,
  ): void => {
    if ((count + 1) * MARK > out.length) return;
    const u = Math.min(Math.max(s, 0), 0.9999) * (NODES - 1);
    const i = u | 0;
    const f = u - i;
    const at = i * 2;
    const x0 = spine[at]!;
    const y0 = spine[at + 1]!;
    const x1 = spine[at + 2]!;
    const y1 = spine[at + 3]!;
    // slopes at both ends of the segment, so the lines of the body bend instead of breaking
    const px = i ? spine[at - 2]! : x0 * 2 - x1;
    const py = i ? spine[at - 1]! : y0 * 2 - y1;
    const nx = i < NODES - 2 ? spine[at + 4]! : x1 * 2 - x0;
    const ny = i < NODES - 2 ? spine[at + 5]! : y1 * 2 - y0;
    const h00 = f * f * (2 * f - 3) + 1;
    const h10 = f * (f - 1) ** 2;
    const h11 = f * f * (f - 1);
    const x = x0 * h00 + x1 * (1 - h00) + (h10 * (x1 - px) + h11 * (nx - x0)) / 2;
    const y = y0 * h00 + y1 * (1 - h00) + (h10 * (y1 - py) + h11 * (ny - y0)) / 2;
    const tx = (x1 - px) * (1 - f) + (nx - x0) * f;
    const ty = (y1 - py) * (1 - f) + (ny - y0) * f;
    const l = Math.hypot(tx, ty) || 1;
    const angle = Math.atan2(ty, tx) + turn;
    const o = count * MARK;
    out[o] = x - (ty / l) * v * length;
    out[o + 1] = y + (tx / l) * v * length;
    out[o + 2] = angle;
    out[o + 3] = glyph(angle, ((o / MARK) * 7) % 11 < 2);
    out[o + 4] = above ? ink * visible(s, above) : ink;
    out[o + 5] = bold;
    out[o + 6] = size * scale;
    out[o + 7] = warm;
    count++;
  };

  const ds = step / length;
  for (let j = -SIDES; j <= SIDES; j++) {
    const k = Math.abs(j);
    // outer lines are shorter, so the body tapers at both ends
    const reach = k / SIDES;
    const head = 0.015 + 0.055 * reach ** 2;
    const tail = 0.9 - 0.24 * reach ** 2;
    for (let s = head + (k % 2) * ds * 0.5, n = 0; s < tail; s += ds, n++) {
      const spread = j / (SIDES + 0.35);
      const slope = ((girth(s + 0.012) - girth(s - 0.012)) / 0.024) * spread;
      // a broken dark line along the back, lighter flanks, thin towards the tail
      const back = k === 0 && s > 0.14 && s < 0.8 && n % 4 > 0;
      const ends = Math.min(1, (tail - s) / 0.08 + 0.55);
      put(
        s,
        girth(s) * spread,
        Math.atan(slope),
        (1 - 0.18 * reach - 0.16 * ((n * 5 + k * 3) % 7 > 4 ? 1 : 0)) * ends,
        1,
        back ? 0.42 : 1,
      );
    }
  }
  // pectorals: short strokes swept back from behind the head
  for (const side of [-1, 1]) {
    for (let n = 0; n < 3; n++) {
      const s = 0.25 + n * 0.028;
      put(s, side * (girth(0.25) + 0.004 + n * 0.0125), side * 0.42, 0.85 - n * 0.2, 0.7, 1, 0.92);
    }
  }
  // the tail, a blade seen from above, barely open
  for (let j = -1; j <= 1; j++) {
    for (let n = 0; n < 3; n++) {
      const s = 0.9 + n * 0.036;
      put(s, j * (0.007 + n * 0.0135), j * 0.34, 1 - n * 0.14, 1, 1);
    }
  }
  return count;
}
