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

/** How dense the water is at a cell, 0 to 1. Whole cycles only, so the row loops. */
function density(cell: number, row: number): number {
  const x = (cell / CELLS) * TAU;
  const swell =
    Math.sin(x * 7 + row * 0.62) * 0.55 +
    Math.sin(x * 16 - row * 0.9 + 2) * 0.4 +
    Math.sin(x * 29 + row * 1.7) * 0.2;
  return Math.min(0.999, Math.max(0, 0.52 + swell * 0.52));
}

export interface Metrics {
  cell: number;
  line: number;
  dpr: number;
  family: string;
  weight: number;
}

export function sheet(
  color: string,
  { cell, line, dpr, family, weight }: Metrics,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(CELLS * cell * dpr);
  canvas.height = Math.ceil(ROWS * PITCH * line * dpr);
  const ink = canvas.getContext("2d")!;
  ink.scale(canvas.width / (CELLS * cell), dpr);
  ink.font = `${weight} ${cell / 0.6}px ${family}`;
  ink.textBaseline = "middle";
  ink.fillStyle = color;
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i < CELLS; i++) {
      const d = density(i, row);
      const glyph = RAMP[Math.floor(d * RAMP.length)]!;
      ink.globalAlpha = 0.3 + 0.7 * d;
      ink.fillText(glyph, i * cell, (row + 0.5) * PITCH * line);
    }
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
