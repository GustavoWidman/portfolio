/**
 * The river of an Open Graph card, as SVG. The water is solved as on the site
 * (`src/scripts/river/solve.ts`), with the card's text as stones it parts round; the characters
 * get their ink as `src/scripts/river/water.ts` gives it, at one moment of the current; the
 * salmon is the site's, and lines of text drift in the water as titles do on the blog's page.
 */
import { MARK, MARKS, NODES, paintFish, room } from "../scripts/river/fish";
import { STRIDE } from "../scripts/river/format";
import { GLYPHS } from "../scripts/river/glyphs";
import { solve } from "../scripts/river/solve";
import type { Course, Stone } from "../scripts/river/solve";
import type { Outlines } from "./outlines";

export interface Waters {
  width: number;
  height: number;
  course: Course;
  /** Where the salmon has its nose, as a share of the card's width. */
  fish: number;
  /** Lines that drift in the water, in the order they are read. */
  words: string[];
  /** Any number; cards with another one get another moment of the current. */
  seed: number;
}

export interface Paint {
  deep: string;
  pale: string;
  salmon: string;
}

/** Sizes of the site's own river, larger: a card is mostly seen small. */
const FONT = 23;
const STEP = 16;
const LINE = 17;
export const SALMON = { length: 330, step: 11.4, size: 1 };
/** How far the water runs on past the sides of the card, and past its top and bottom. */
const ASIDE = 460;
const BEYOND = 300;

/** Lines of the river that may carry words, from the edge to the middle and back. */
const CARRIERS = [40, 64, 88, 112, 16];
/** Size of the letters, and characters of water between two lines of text. */
const LETTERS = STEP / 0.6;
const GAP = 9;

type Point = readonly [x: number, y: number];
type Color = readonly [number, number, number];

const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const fract = (x: number): number => x - Math.floor(x);

/** Noise with one value per whole point, and smooth between them. */
export function dust(x: number, y: number): number {
  let [a, b, c] = [fract(x * 0.1031), fract(y * 0.1031), fract(x * 0.1031)];
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  [a, b, c] = [a + d, b + d, c + d];
  return fract((a + b) * c);
}

function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((f) => f * f * (3 - 2 * f)) as [number, number];
  return mix(mix(dust(i, j), dust(i + 1, j), u), mix(dust(i, j + 1), dust(i + 1, j + 1), u), v);
}

const rgb = (hex: string): Color =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as unknown as Color;

const blend = (a: Color, b: Color, t: number): string =>
  `#${a
    .map((v, i) =>
      Math.round(mix(v, b[i]!, t))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** The part of a turn that is left between a character's own slope and the current. */
const lean = (slope: number, own: number): number =>
  (slope - own - Math.PI * Math.round((slope - own) / Math.PI)) * 0.62;

/** The salmon on its way along `path`: a point per node, nose first; `beat` is where its stroke is. */
export function pose(path: Float32Array, nose: number, beat: number): Float32Array {
  const spine = new Float32Array(NODES * 2);
  const at = (n: number): Point => {
    const i = clamp(Math.floor(n), 0, path.length / 3 - 2);
    return [
      mix(path[i * 3]!, path[i * 3 + 3]!, n - i),
      mix(path[i * 3 + 1]!, path[i * 3 + 4]!, n - i),
    ];
  };
  const spacing = Math.hypot(path[3]! - path[0]!, path[4]! - path[1]!);
  for (let i = 0; i < NODES; i++) {
    const s = i / (NODES - 1);
    const n = nose - (s * SALMON.length) / spacing;
    const [x, y] = at(n);
    const [ax, ay] = at(n - 2);
    const [bx, by] = at(n + 2);
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const off = SALMON.length * 0.62 * (0.012 + 0.082 * s * s) * Math.sin(beat + 1.1 - s * 4.6);
    spine[i * 2] = x - ((by - ay) / l) * off;
    spine[i * 2 + 1] = y + ((bx - ax) / l) * off;
  }
  return spine;
}

/** From the nearest point of the salmon to a place in the water, and the room it takes there. */
export function berth(
  spine: Float32Array,
  x: number,
  y: number,
): [dx: number, dy: number, r: number] {
  let best = Infinity;
  let found: [number, number, number] = [0, 0, 1];
  for (let i = 0; i < NODES - 1; i++) {
    const [ax, ay, bx, by] = spine.subarray(i * 2, i * 2 + 4) as unknown as number[];
    const [dx, dy] = [bx! - ax!, by! - ay!];
    const u = clamp(((x - ax!) * dx + (y - ay!) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const r = room((i + u) / (NODES - 1)) * SALMON.length;
    const [px, py] = [x - ax! - dx * u, y - ay! - dy * u];
    const far = Math.hypot(px, py) / r;
    if (far < best) [best, found] = [far, [px, py, r]];
  }
  return found;
}

/** Where the water at a place goes to make way for the salmon. */
export function wake(spine: Float32Array, x: number, y: number): Point {
  const [dx, dy, r] = berth(spine, x, y);
  const l = Math.hypot(dx, dy) + 0.01;
  const push = r * Math.exp((-l / r) * 0.9) * 1.02;
  return [x + (dx / l) * push, y + (dy / l) * push];
}

/** SVG elements of the river: definitions and the characters that use them. */
export function riverSvg(
  waters: Waters,
  stones: Stone[],
  { regular, bold }: { regular: Outlines; bold: Outlines },
  paint: Paint,
): string {
  const { width, height, course, words, seed } = waters;
  const reach = solve({
    width,
    top: -BEYOND,
    bottom: height + BEYOND,
    course,
    stones,
    pads: [22, 58],
    grid: 10,
    across: [-ASIDE, width + ASIDE],
    step: STEP,
    line: LINE,
    spill: 250,
    quick: [120, 540],
  });
  const { data, path } = reach;
  const [deep, pale, salmon] = [rgb(paint.deep), rgb(paint.pale), rgb(paint.salmon)];

  const shapes = new Map<string, string>();
  const marks: string[] = [];
  const use = (
    name: string,
    shape: () => string,
    [x, y]: Point,
    size: number,
    turn: number,
    fill: string,
    ink: number,
  ): void => {
    if (x < -40 || x > width + 40 || y < -40 || y > height + 40 || ink < 0.03) return;
    if (!shapes.has(name)) shapes.set(name, `<path id="${name}" d="${shape()}"/>`);
    const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size].map((v) => v.toFixed(2));
    const minus = s!.startsWith("-") ? s!.slice(1) : `-${s}`;
    marks.push(
      `<use href="#${name}" transform="matrix(${c} ${s} ${minus} ${c} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" fill-opacity="${ink.toFixed(2)}"/>`,
    );
  };
  const glyph = (index: number, heavy: boolean): [string, () => string] => [
    `${heavy ? "b" : "r"}${index}`,
    () => (heavy ? bold : regular).mark(GLYPHS[index]!.char),
  ];

  // Downstream along the path until the nose is where it should be.
  let nose = 0;
  for (let i = 1; i < path.length / 3; i++) {
    const [a, b] = [path[i * 3 - 3]!, path[i * 3]!];
    if (
      (a - waters.fish * width) * (b - waters.fish * width) <= 0 &&
      path[i * 3 + 1]! < height + 60
    )
      nose = i;
  }
  const spine = pose(path, nose, seed);

  // The text first: water keeps clear of its letters.
  const lines = new Map<number, number[]>();
  for (let o = 0; o < data.length; o += STRIDE) {
    if (!CARRIERS.includes(data[o + 3]!) || data[o + 7]! < 0) continue;
    const line = lines.get(data[o + 3]!) ?? [];
    line.push(o);
    lines.set(data[o + 3]!, line);
  }
  const letters: Point[] = [];
  const taken = new Set<number>();
  const waiting = [...words];
  CARRIERS.forEach((number, row) => {
    const line = (lines.get(number) ?? []).sort((a, b) => data[a + 2]! - data[b + 2]!);
    if (line.length < 2 || !waiting.length) return;
    const back = data[line[0]!]! > data[line.at(-1)!]!;
    if (back) line.reverse();
    // A letter needs water under it, dry land clear of it, and the fish elsewhere.
    const free = line.map((o) => {
      const [x, y] = [data[o]!, data[o + 1]!];
      const [dx, dy, r] = berth(spine, x, y);
      return (
        x > 24 &&
        x < width - 24 &&
        y > 0 &&
        y < height - 26 &&
        data[o + 5]! > 0.55 &&
        data[o + 7]! > 46 &&
        Math.hypot(dx, dy) > r + 24
      );
    });
    let i = free.indexOf(true) + 2 + Math.floor(dust(seed, row) * 16);
    while (i < line.length && waiting.length) {
      const next = waiting.findIndex(
        (text) => free.slice(i, i + text.length).every(Boolean) && i + text.length <= line.length,
      );
      if (next < 0) {
        i++;
        continue;
      }
      const [text] = waiting.splice(next, 1) as [string];
      [...text].forEach((char, k) => {
        const o = line[i + k]!;
        const at = wake(spine, data[o]!, data[o + 1]!);
        taken.add(o);
        letters.push(at);
        if (char === " ") return;
        const turn = data[o + 4]! + (back ? Math.PI : 0);
        use(
          `t${char.codePointAt(0)}`,
          () => regular.letter(char),
          at,
          LETTERS,
          turn,
          paint.deep,
          1,
        );
      });
      i += text.length + GAP + Math.floor(dust(seed + i, row + 7) * 8);
    }
  });

  const time = seed * 1.7;
  for (let o = 0; o < data.length; o += STRIDE) {
    if (data[o + 7]! < 0 || taken.has(o)) continue;
    const [x, y, slot, line, slope, thick, quick, clear] = data.subarray(o, o + STRIDE);
    let weight = thick!;
    const seedOf = dust(slot!, line!);
    const along = noise(slot! * 0.14 - time * 0.4, line! * 0.23);
    const slow = noise(x! / 430, y! / 300 - time * 0.05);
    const tone = clamp(
      0.08 + 0.72 * smooth(0.22, 0.8, along) + 0.62 * (slow - 0.42) + 0.34 * quick!,
      0,
      1,
    );
    const [dx, dy, r] = berth(spine, x!, y!);
    weight *= smooth(0.1, 0.75, Math.hypot(dx, dy) / r);
    const ink = weight * smooth(0.02, 0.36, tone) * mix(0.5, 1, tone);
    if (ink < 0.03) continue;
    const here = wake(spine, x!, y!);
    const on = wake(spine, x! + Math.cos(slope!) * 2.5, y! + Math.sin(slope!) * 2.5);
    const far = Math.hypot(here[0] - x!, here[1] - y!);
    const push = Math.min(1, Math.max(0, clear! - 9) / Math.max(far, 0.01));
    const at: Point = [mix(x!, here[0], push), mix(y!, here[1], push)];
    if (letters.some(([a, b]) => Math.hypot((a - at[0]) * 0.8, b - at[1]) < LETTERS * 0.66))
      continue;
    let angle = Math.atan2(on[1] - here[1], on[0] - here[0]);
    if (angle > Math.PI / 2) angle -= Math.PI;
    else if (angle <= -Math.PI / 2) angle += Math.PI;
    const steep = Math.abs(angle) + (seedOf - 0.5) * 0.12;
    const index =
      steep < 0.52
        ? seedOf < 0.1 && tone > 0.6
          ? 2
          : seedOf < 0.3
            ? 1
            : 0
        : steep < 1.32
          ? angle < 0
            ? 3
            : 4
          : seedOf < 0.16
            ? 6
            : 5;
    use(
      ...glyph(index, tone > 0.62),
      at,
      FONT * GLYPHS[index]!.size,
      lean(angle, GLYPHS[index]!.angle),
      blend(pale, deep, Math.round(smooth(0.12, 0.72, tone) * 12) / 12),
      ink,
    );
  }

  const body = new Float32Array(MARKS * MARK);
  const count = paintFish(spine, SALMON, body);
  for (let o = 0; o < count * MARK; o += MARK) {
    const index = body[o + 3]!;
    use(
      ...glyph(index, body[o + 5]! > 0.85),
      [body[o]!, body[o + 1]!],
      FONT * GLYPHS[index]!.size * body[o + 6]!,
      lean(body[o + 2]!, GLYPHS[index]!.angle),
      blend(deep, salmon, body[o + 7]!),
      body[o + 4]!,
    );
  }
  return `<defs>${[...shapes.values()].join("")}</defs>${marks.join("")}`;
}
