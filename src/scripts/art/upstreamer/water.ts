/**
 * The water of the lanes. A sheet holds rows of characters, each a loop; a row flows by
 * drawing the sheet at a moving offset, so a lane of any length costs a couple of copies per
 * row and frame.
 */
const RAMP = "..--~~==++##";
/** Cells in one loop, and rows on a sheet. */
const CELLS = 240;
export const ROWS = 14;
/** Height of a row on the sheet, in lines: tall enough that no glyph reaches into the next. */
const PITCH = 2;

const TAU = Math.PI * 2;
const LETTERS = [...new Set(RAMP)];

function density(cell: number, row: number): number {
  const x = (cell / CELLS) * TAU;
  const swell =
    Math.sin(x * 7 + row * 0.62) * 0.55 +
    Math.sin(x * 16 - row * 0.9 + 2) * 0.4 +
    Math.sin(x * 29 + row * 1.7) * 0.2;
  return Math.min(0.999, Math.max(0, 0.52 + swell * 0.52));
}

/** How dense the water is at each cell, row by row, 0 to 1. Whole cycles only, so a row loops. */
const DENSITY = Float32Array.from({ length: ROWS * CELLS }, (_, i) =>
  density(i % CELLS, Math.floor(i / CELLS)),
);

export interface Metrics {
  cell: number;
  line: number;
  dpr: number;
  family: string;
  weight: number;
}

/** Places between two device pixels that the browser tells apart when it draws text. */
const PLACES = 4;
/** Room around a character on the strip, in device pixels. */
const ROOM = 2;

/** Each character once per place, a row for each place. */
function strip(color: string, scale: number, metrics: Metrics): HTMLCanvasElement {
  const { cell, line, dpr, family, weight } = metrics;
  const canvas = document.createElement("canvas");
  canvas.width = sideOf(cell * scale) * LETTERS.length;
  canvas.height = Math.ceil(PLACES * PITCH * line * dpr);
  const ink = canvas.getContext("2d")!;
  ink.scale(scale, dpr);
  ink.font = `${weight} ${cell / 0.6}px ${family}`;
  ink.textBaseline = "middle";
  ink.fillStyle = color;
  for (let place = 0; place < PLACES; place++)
    LETTERS.forEach((letter, i) => {
      const x = i * sideOf(cell * scale) + ROOM + place / PLACES;
      ink.fillText(letter, x / scale, (place + 0.5) * PITCH * line);
    });
  return canvas;
}
const sideOf = (cell: number): number => Math.ceil(cell) + 2 * ROOM;

/** Yields after each row, so a caller can spread the work. */
export function* sheet(color: string, metrics: Metrics): Generator<void, HTMLCanvasElement> {
  const { cell, line, dpr } = metrics;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(CELLS * cell * dpr);
  canvas.height = Math.ceil(ROWS * PITCH * line * dpr);
  const wide = canvas.width / CELLS;
  const tall = PITCH * line * dpr;
  const side = sideOf(wide);
  const letters = strip(color, wide / cell, metrics);
  const ink = canvas.getContext("2d")!;
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i < CELLS; i++) {
      const d = DENSITY[row * CELLS + i]!;
      const letter = LETTERS.indexOf(RAMP[Math.floor(d * RAMP.length)]!);
      const at = Math.round(i * wide * PLACES);
      const place = at % PLACES;
      const x = (at - place) / PLACES - ROOM;
      ink.globalAlpha = 0.3 + 0.7 * d;
      ink.drawImage(letters, letter * side, place * tall, side, tall, x, row * tall, side, tall);
    }
    yield;
  }
  return canvas;
}

/** Copies `from..to` (device pixels along the lane) of a row that has flowed `shift` pixels. */
export function flow(
  ink: CanvasRenderingContext2D,
  water: HTMLCanvasElement,
  row: number,
  line: number,
  left: number,
  top: number,
  from: number,
  to: number,
  shift: number,
): void {
  const loop = water.width;
  const tall = line * PITCH;
  let x = from;
  while (x < to - 0.01) {
    const at = (((x - shift) % loop) + loop) % loop;
    const run = Math.min(loop - at, to - x);
    if (run < 0.01) break;
    ink.drawImage(water, at, row * tall, run, tall, left + x, top - (tall - line) / 2, run, tall);
    x += run;
  }
}
