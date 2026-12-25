/**
 * The river of the site for a terminal: a sheet of character cells with words on it, the water
 * that runs down beside them from its source to the sea, and the salmon that swims up.
 */

export type Ink = "text" | "strong" | "dim" | "salmon" | "pale" | "deep";

interface Cell {
  char: string;
  ink: Ink;
  link?: string;
}

/** Some words in one ink. Their link is for terminals that can open one (OSC 8). */
export interface Words {
  text: string;
  ink?: Ink;
  link?: string;
}

/** Columns a terminal has at least. */
const COLUMNS = 80;
/** Rows from where the river leaves its bed to where the sea begins, and rows of the sea. */
const MOUTH = 3;
const SEA = 6;
/** Columns the river moves aside in a row at most, and how often it changes sides on its way. */
const TURN = 2.2;
const BENDS = 3;
/** Lines of the current. */
const LINES = 7;

const SGR: Record<Ink, string> = {
  text: "",
  strong: "1",
  dim: "2",
  salmon: "38;5;167",
  pale: "38;5;66",
  deep: "38;5;73",
};

/** From above, on its way up. A space inside it is a gap the water does not fill. */
const SALMON = [
  "   /\\    ",
  "  /||\\   ",
  "  ||||   ",
  " '||||'  ",
  "  \\|||\\  ",
  "   \\|||  ",
  "    \\|/  ",
  "     |   ",
  "    /|\\  ",
];

const clamp = (value: number, min = 0, max = 1): number => Math.max(min, Math.min(max, value));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, value: number): number => {
  const t = clamp((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A number from 0 to 1 that is the same for the same two whole numbers. */
function chance(x: number, y: number): number {
  const wave = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
}

/** `chance` with everything between the whole numbers filled in. */
function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
  return mix(
    mix(chance(i, j), chance(i + 1, j), u),
    mix(chance(i, j + 1), chance(i + 1, j + 1), u),
    v,
  );
}

/** The character that lies along a direction, in columns and rows. A row is as high as two columns. */
function along(dx: number, dy: number, tone: number): string {
  const lean = Math.abs(dx) / Math.max(1e-6, Math.abs(dy) * 2);
  if (lean < 0.22) return "|";
  if (lean < 1.5) return dx * dy > 0 ? "\\" : "/";
  return tone > 0.72 ? "=" : tone > 0.45 ? "~" : "-";
}

/** Lines of words with the water beside and below them, and the salmon from a line on. */
export function sheet(lines: readonly Words[][], salmonAt: number): string {
  const rows = lines.length + MOUTH + SEA;
  const cells: (Cell | undefined)[][] = Array.from({ length: rows }, () => []);
  const ends = lines.map((words, row) => {
    let column = 0;
    for (const { text, ink = "text", link } of words)
      for (const char of text) cells[row]![column++] = { char, ink, link };
    return column;
  });

  // The left bank keeps clear of the words and turns no faster than water would: a long line
  // is felt some rows above and below it.
  const last = lines.length - 1;
  const bank = ends.map((_, row) =>
    Math.max(
      8,
      ...ends.map((end, other) => end + 3 - TURN * Math.max(0, Math.abs(row - other) - 1)),
    ),
  );
  const half = (row: number): number =>
    clamp(mix(1.6, 7.5, smooth(0, 0.6, row / last)), 0, (COLUMNS - 1 - bank[row]!) / 2);
  let middle = bank.map((left, row) => {
    const [from, to] = [left + half(row), COLUMNS - 1 - half(row)];
    return mix(from, to, 0.5 + 0.5 * Math.cos((row / last) * BENDS * Math.PI));
  });
  for (let pass = 0; pass < 60; pass++)
    middle = middle.map((at, row) => {
      const between =
        (middle[Math.max(0, row - 1)]! + at * 2 + middle[Math.min(last, row + 1)]!) / 4;
      return clamp(between, bank[row]! + half(row), COLUMNS - 1 - half(row));
    });

  /** The middle of the river and half its width in a row, which may lie between two. */
  const bed = (row: number): [number, number] => {
    const at = clamp(row, 0, last);
    const [above, below] = [Math.floor(at), Math.ceil(at)];
    return [mix(middle[above]!, middle[below]!, at % 1), mix(half(above), half(below), at % 1)];
  };

  const put = (x: number, row: number, char: string, ink: Ink): void => {
    const column = Math.round(x);
    if (row < 0 || row >= rows || column < 0 || column >= COLUMNS) return;
    cells[row]![column] ??= { char, ink };
  };

  const [spine] = bed(salmonAt + SALMON.length / 2);
  SALMON.forEach((marks, i) =>
    [...marks].forEach((char, column) =>
      put(Math.round(spine) - 4 + column, salmonAt + i, char, "salmon"),
    ),
  );

  // Lines of the current, each a string of dashes. Below the last words they spread to the sea.
  for (let line = 0; line < LINES; line++) {
    const side = (line / (LINES - 1)) * 2 - 1;
    const point = (row: number): [number, number] => {
      const [center, wide] = bed(row);
      const out = smooth(last, lines.length + MOUTH, row);
      return [mix(center + side * wide, COLUMNS / 2 + side * 46, out ** 1.8), row];
    };
    let run = chance(line, 3) * 9;
    let [x, y] = point(0);
    for (let at = 0.04; at < lines.length + MOUTH; at += 0.04) {
      const [nx, ny] = point(at);
      run += Math.hypot(nx - x, (ny - y) * 2);
      const tone = noise(nx * 0.16 + line * 5, at * 0.3);
      // A narrow bed has room for fewer lines.
      const [, wide] = bed(at);
      const fits = wide > 4 || line % (wide > 2.4 ? 2 : 3) === 0;
      if (fits && (run + line * 3.7) % 13 < 9)
        put(nx, Math.round(ny), along(nx - x, ny - y, tone), tone > 0.5 ? "deep" : "pale");
      [x, y] = [nx, ny];
    }
  }

  // The sea, and in it the light of the moon, wider the nearer it is.
  for (let i = 0; i < SEA; i++) {
    const row = lines.length + MOUTH + i;
    const near = i / (SEA - 1);
    for (let column = 0; column < COLUMNS; column++) {
      const tone = noise(column * mix(0.3, 0.12, near) + i * 7.3, i * 1.7);
      const aside = Math.abs(column - COLUMNS / 2) / mix(3, 13, near);
      const lit = aside < 1 && chance(column >> 1, i) > aside * 0.9;
      if (lit) put(column, row, tone > 0.5 ? "=" : "~", "strong");
      else if (tone > mix(0.42, 0.3, near))
        put(column, row, tone > 0.62 ? "~" : "-", tone > 0.6 ? "deep" : "pale");
    }
  }
  return cells.map(write).join("\n");
}

/** A row of cells as text with escape codes, one for each change of ink or link. */
function write(cells: (Cell | undefined)[]): string {
  let [out, ink, link] = ["", "text" as Ink, undefined as string | undefined];
  const turn = (nextInk: Ink, nextLink?: string): void => {
    if (nextLink !== link) out += `\x1b]8;;${nextLink ?? ""}\x1b\\`;
    if (nextInk !== ink) out += `\x1b[${SGR[nextInk] ? `0;${SGR[nextInk]}` : "0"}m`;
    [ink, link] = [nextInk, nextLink];
  };
  for (const cell of Array.from(cells)) {
    const { char, ink: next, link: to } = cell ?? { char: " ", ink: "text" as Ink };
    turn(char === " " ? (to ? next : "text") : next, to);
    out += char;
  }
  turn("text");
  return out.trimEnd();
}
