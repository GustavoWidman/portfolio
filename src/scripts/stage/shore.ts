/**
 * The edge between two grounds: a band where water of the next colour laps over the last
 * one. The water is a few lines of characters that follow the same swell at different
 * depths, close together at the edge and further apart below it. The bottom of the band is
 * always full, so what continues underneath can start on a straight line.
 */
import { monoReady } from "../art/ink";
import { clamp } from "../clock";
import type { Crossing } from "./crossing";

/** One glyph per slope, from falling to rising, twice: at the edge and below it. */
const GLYPHS = ["\\", "`", "~", "'", "/", "-", "=", "."] as const;
const [FALL, EASE, FLAT, LIFT, RISE, STILL, FAST, FOAM] = GLYPHS.keys() as unknown as number[];
/** Depth of each line under the edge, in line heights, and how strong it is. */
const LINES = [
  { depth: 0, ink: 1 },
  { depth: 0.62, ink: 0.8 },
  { depth: 1.4, ink: 0.62 },
  { depth: 2.35, ink: 0.46 },
  { depth: 3.5, ink: 0.3 },
  { depth: 4.8, ink: 0.18 },
];

/** Where still water stands in the band, in lines from its top. */
const MIDDLE = 4.2;

export class Shore {
  readonly #canvas: HTMLCanvasElement;
  readonly #ink: CanvasRenderingContext2D;
  #family = "monospace";
  #width = 0;
  #cell = 9;
  #line = 18;
  #dpr = 1;
  #fill = "";
  #stroke = "";
  #sprites?: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
    this.#ink = canvas.getContext("2d")!;
    void monoReady().then((family) => {
      this.#family = family;
      this.#sprites = undefined;
    });
  }

  get height(): number {
    return this.#line * 11;
  }

  resize(width: number): void {
    const small = width < 720;
    this.#dpr = Math.min(devicePixelRatio || 1, 2);
    this.#cell = small ? 8 : 9.5;
    this.#line = small ? 14 : 18;
    this.#width = width;
    this.#canvas.width = Math.ceil(width * this.#dpr);
    this.#canvas.height = Math.ceil(this.height * this.#dpr);
    this.#canvas.style.height = `${this.height}px`;
    this.#sprites = undefined;
  }

  /** The ground below the waves and the colour of the characters. */
  colours(fill: string, stroke: string): void {
    if (stroke !== this.#stroke) this.#sprites = undefined;
    this.#fill = fill;
    this.#stroke = stroke;
  }

  #sheet(size: number): HTMLCanvasElement {
    if (this.#sprites) return this.#sprites;
    const sheet = document.createElement("canvas");
    sheet.width = size * GLYPHS.length;
    sheet.height = size;
    const ink = sheet.getContext("2d")!;
    ink.font = `400 ${this.#cell * this.#dpr * 1.66}px ${this.#family}`;
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.fillStyle = this.#stroke;
    GLYPHS.forEach((glyph, i) => ink.fillText(glyph, (i + 0.5) * size, size / 2));
    this.#sprites = sheet;
    return sheet;
  }

  /** Height of the swell at `x`, in lines. */
  #swell(x: number, time: number, depth: number): number {
    const calm = 1 - depth * 0.09;
    return (
      1.7 * calm * Math.sin(x * 0.0052 + time * 0.5 + depth * 0.22) +
      0.95 * calm * Math.sin(x * 0.0147 - time * 0.8 + 1.7 + depth * 0.5) +
      0.42 * Math.sin(x * 0.037 + time * 1.5 + depth * 1.3)
    );
  }

  /** The surface of the water at `x`, `depth` lines down, from the top of the canvas. */
  surface(x: number, time: number, depth: number): number {
    return (MIDDLE + depth + this.#swell(x, time, depth)) * this.#line;
  }

  /** Draws the shore, with `salmon` crossing it. */
  draw(time: number, salmon?: Crossing): void {
    const ink = this.#ink;
    const dpr = this.#dpr;
    const size = Math.round(this.#line * 1.4 * dpr);
    const sheet = this.#sheet(size);
    const width = this.#canvas.width;
    const height = this.#canvas.height;
    const y = (x: number, depth: number): number => this.surface(x, time, depth) * dpr;

    ink.clearRect(0, 0, width, height);
    ink.fillStyle = this.#fill;
    ink.globalAlpha = 1;
    ink.beginPath();
    ink.moveTo(0, height);
    for (let x = 0; x <= this.#width + 12; x += 12) ink.lineTo(x * dpr, y(x, 0));
    ink.lineTo(width, height);
    ink.fill();

    const columns = Math.ceil(this.#width / this.#cell);
    LINES.forEach(({ depth, ink: strength }, k) => {
      for (let c = 0; c <= columns; c++) {
        const x = c * this.#cell;
        // Each line breaks where the water is slow, and the breaks drift with the current.
        const run =
          Math.sin(x * 0.012 - time * (0.5 + k * 0.07) + k * 2.4) +
          0.6 * Math.sin(x * 0.031 + time * 0.35 + k * 1.1);
        const alpha = strength * (k === 0 ? 1 : clamp(run * 1.4 + 0.55 - k * 0.12));
        if (alpha < 0.05 || salmon?.covers(x, y(x, depth) / dpr)) continue;
        const slope = (y(x + 4, depth) - y(x - 4, depth)) / (8 * dpr);
        const glyph =
          slope > 0.42
            ? FALL!
            : slope < -0.42
              ? RISE!
              : slope > 0.2
                ? EASE!
                : slope < -0.2
                  ? LIFT!
                  : k === 0
                    ? FLAT!
                    : run > 1.1
                      ? FAST!
                      : STILL!;
        ink.globalAlpha = alpha;
        ink.drawImage(
          sheet,
          glyph * size,
          0,
          size,
          size,
          x * dpr - size / 2,
          y(x, depth) - size / 2,
          size,
          size,
        );
      }
    });
    // A little foam over the crests.
    for (let c = 0; c < columns; c += 3) {
      const x = c * this.#cell;
      const beat = Math.sin(c * 91.7) * 0.5 + 0.5;
      const age = (time * (0.16 + beat * 0.1) + beat * 7) % 1;
      if (beat < 0.55) continue;
      ink.globalAlpha = 0.75 * Math.sin(age * Math.PI);
      const rise = age * (0.8 + beat) * this.#line * dpr;
      ink.drawImage(
        sheet,
        FOAM! * size,
        0,
        size,
        size,
        x * dpr - size / 2,
        y(x, 0) - rise - size * 0.72,
        size,
        size,
      );
    }
    ink.globalAlpha = 1;
    if (!salmon) return;
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    salmon.draw(ink, this.#family);
    ink.setTransform(1, 0, 0, 1, 0, 0);
  }
}
