/**
 * Draws the salmon on a small canvas of its own that stays with the window. The water lies on
 * the page, and a phone scrolls the page a frame or two ahead of the script: a fish drawn in
 * the water would tremble by that much whenever it keeps its place in the window.
 */
import { MARK, MARKS, NODES, paintFish } from "./fish";
import { GLYPHS } from "./glyphs";
import type { Build } from "./fish";
import type { Cell, Inks } from "./look";

/** The two warmths a mark can have: the line along the back, and everything else. */
const WARMTHS = [0.42, 1] as const;

const css = (from: readonly number[], to: readonly number[], t: number): string =>
  `rgb(${from.map((v, i) => Math.round((v + (to[i]! - v) * t) * 255)).join(" ")})`;

export class Body {
  readonly #canvas: HTMLCanvasElement;
  readonly #to: CanvasRenderingContext2D;
  /** Glyphs across, regular and bold down, once in white and once in each warmth. */
  readonly #shapes = document.createElement("canvas");
  readonly #sheet = document.createElement("canvas");
  readonly #marks = new Float32Array(MARKS * MARK);
  #build: Build = { length: 0, step: 8, size: 1 };
  #side = 0;
  #dpr = 1;
  #cell = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
    this.#to = canvas.getContext("2d")!;
  }

  size(build: Build, { font }: Cell, family: string, dpr: number): void {
    this.#build = build;
    this.#dpr = dpr;
    this.#side = Math.ceil(build.length * 1.5);
    this.#canvas.width = this.#canvas.height = Math.round(this.#side * dpr);
    this.#canvas.style.width = this.#canvas.style.height = `${this.#side}px`;
    const cell = (this.#cell = Math.ceil(font * 1.7 * dpr));
    this.#shapes.width = this.#sheet.width = cell * GLYPHS.length;
    this.#shapes.height = cell * 2;
    this.#sheet.height = cell * 2 * WARMTHS.length;
    const ink = this.#shapes.getContext("2d")!;
    ink.fillStyle = "#fff";
    [400, 700].forEach((weight, row) =>
      GLYPHS.forEach(({ char, size }, i) => {
        ink.font = `${weight} ${font * size * dpr}px ${family}`;
        const box = ink.measureText(char);
        // centred on its own ink, so it can turn about its middle
        ink.fillText(
          char,
          (i + 0.5) * cell + (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2,
          (row + 0.5) * cell + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2,
        );
      }),
    );
  }

  colours({ deep, salmon }: Inks): void {
    const ink = this.#sheet.getContext("2d")!;
    const { width, height } = this.#shapes;
    if (!width) return;
    ink.globalCompositeOperation = "copy";
    ink.fillStyle = css(deep, salmon, WARMTHS[0]);
    ink.fillRect(0, 0, width, height);
    ink.globalCompositeOperation = "source-over";
    ink.fillStyle = css(deep, salmon, WARMTHS[1]);
    ink.fillRect(0, height, width, height);
    ink.globalCompositeOperation = "destination-in";
    // one image for the whole sheet: what it leaves out would be cleared
    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height * 2;
    const both = mask.getContext("2d")!;
    both.drawImage(this.#shapes, 0, 0);
    both.drawImage(this.#shapes, 0, height);
    ink.drawImage(mask, 0, 0);
  }

  /**
   * `spine` in the coordinates of the page, which is scrolled to `top` in the window. `light`
   * is how much of the fish is seen.
   */
  draw(spine: Float32Array, top: number, light: number): void {
    const to = this.#to;
    const side = this.#side;
    const cell = this.#cell;
    const dpr = this.#dpr;
    const middle = ((NODES / 2) | 0) * 2;
    const left = Math.round(spine[middle]! - side / 2);
    const up = Math.round(spine[middle + 1]! - top - side / 2);
    this.#canvas.style.transform = `translate3d(${left}px,${up}px,0)`;
    if (left > innerWidth || left < -side || up > innerHeight || up < -side) return;
    const marks = this.#marks;
    const count = paintFish(spine, this.#build, marks);
    to.setTransform(1, 0, 0, 1, 0, 0);
    to.clearRect(0, 0, side * dpr, side * dpr);
    for (let o = 0; o < count * MARK; o += MARK) {
      const glyph = marks[o + 3]!;
      let turn = marks[o + 2]! - GLYPHS[glyph]!.angle;
      turn = (turn - Math.PI * Math.round(turn / Math.PI)) * 0.62;
      const size = marks[o + 6]!;
      const c = Math.cos(turn) * size;
      const s = Math.sin(turn) * size;
      to.globalAlpha = marks[o + 4]! * light;
      to.setTransform(c, s, -s, c, (marks[o]! - left) * dpr, (marks[o + 1]! - top - up) * dpr);
      const row = (marks[o + 7]! < 0.7 ? 0 : 2) + (marks[o + 5]! > 0.85 ? 1 : 0);
      to.drawImage(
        this.#sheet,
        glyph * cell,
        row * cell,
        cell,
        cell,
        -cell / 2,
        -cell / 2,
        cell,
        cell,
      );
    }
  }
}
