/**
 * The log of a boot as a picture: one line every few milliseconds, so the height of a line is
 * its time. Most of a line is runs of marks, like text seen from too far away; the few
 * readable words are the parts of the system as they come up.
 */
const MARKS = [":", "-", "=", ".", ":", "-", "~", "+"] as const;

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

export interface LogMetrics {
  /** Size of the column, in CSS pixels; `height` is the length of this boot. */
  width: number;
  height: number;
  /** Milliseconds of this boot. */
  length: number;
  /** The words to name on the way; the last one ends the boot. */
  names: readonly string[];
  cell: number;
  line: number;
  dpr: number;
  family: string;
}

export interface LogInk {
  mark: string;
  word: string;
  time: string;
  last: string;
}

/** Draws the whole log once; a race shows it line by line. */
export function drawLog(size: LogMetrics, ink: LogInk): HTMLCanvasElement {
  const { width, height, length, names, cell, line, dpr, family } = size;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil((height + line) * dpr);
  const pen = canvas.getContext("2d")!;
  pen.scale(dpr, dpr);
  pen.textBaseline = "middle";
  const lines = Math.round(height / line);
  const columns = Math.floor(width / cell);
  const next = random(71);
  const named = new Map(
    names.map((name, i) => [Math.round((i / (names.length - 1)) * (lines - 1)), name]),
  );
  const write = (
    text: string,
    column: number,
    y: number,
    color: string,
    weight: 400 | 700,
    alpha: number,
  ): void => {
    pen.font = `${weight} ${cell / 0.6}px ${family}`;
    pen.fillStyle = color;
    pen.globalAlpha = alpha;
    for (let i = 0; i < text.length; i++) pen.fillText(text[i]!, (column + i) * cell, y);
  };
  for (let row = 0; row < lines; row++) {
    const y = (row + 0.5) * line;
    const last = row === lines - 1;
    const time = Math.round(last ? length : (row / (lines - 1)) * length);
    write(String(time).padStart(3), 0, y, last ? ink.last : ink.time, last ? 700 : 400, 1);
    let column = 5;
    const word = named.get(row);
    if (word) {
      write(word, column, y, last ? ink.last : ink.word, 700, 1);
      column += word.length + 1;
    }
    const end = last
      ? column
      : Math.min(columns, 5 + Math.floor((0.34 + 0.66 * next()) * (columns - 5)));
    while (column < end) {
      const run = Math.min(end - column, 2 + Math.floor(next() * 9));
      const mark = MARKS[Math.floor(next() * MARKS.length)]!;
      write(mark.repeat(run), column, y, ink.mark, 400, 0.4 + 0.6 * next());
      column += run + 1;
    }
  }
  return canvas;
}
