/**
 * Draws the salmon on a small canvas of its own that stays with the window. The water lies on
 * the page, and a phone scrolls the page a frame or two ahead of the script: a fish drawn in
 * the water would tremble by that much whenever it keeps its place in the window.
 */
import { clamp } from "../clock";
import { MARK, MARKS, NODES, paintFish } from "./fish";
import { GLYPHS } from "./glyphs";
import type { Build } from "./fish";
import type { Cell, Inks } from "./look";

/** Where the salmon goes through the surface, and which way: what is past that is not seen. */
export type Surface = readonly [x: number, y: number, dx: number, dy: number];

interface Place {
  /** Out at sea, or on its way: above that water. */
  sea: boolean;
  /** The top of the footer on the page, for a salmon that lies on it and not on the window. */
  foot: number | undefined;
  /** How much larger it is drawn. */
  grown: number;
  surface: Surface | undefined;
}

/** The two warmths a mark can have: the line along the back, and everything else. */
const WARMTHS = [0.42, 1] as const;

const css = (from: readonly number[], to: readonly number[], t: number): string =>
  `rgb(${from.map((v, i) => Math.round((v + (to[i]! - v) * t) * 255)).join(" ")})`;

export class Body {
  /** Behind the page's text; and above the sea, behind the text there. */
  readonly #layers: readonly HTMLCanvasElement[];
  readonly #pens: readonly CanvasRenderingContext2D[];
  #on = 0;
  /** Glyphs across, regular and bold down, once in white and once in each warmth. */
  readonly #shapes = document.createElement("canvas");
  readonly #sheet = document.createElement("canvas");
  readonly #marks = new Float32Array(MARKS * MARK);
  #build: Build = { length: 0, step: 8, size: 1 };
  #side = 0;
  #dpr = 1;
  #cell = 0;

  constructor(river: HTMLCanvasElement, sea: HTMLCanvasElement) {
    this.#layers = [river, sea];
    this.#pens = this.#layers.map((layer) => layer.getContext("2d")!);
  }

  size(build: Build, { font }: Cell, family: string, dpr: number): void {
    this.#build = build;
    this.#dpr = dpr;
    this.#side = Math.ceil(build.length * 1.6);
    for (const layer of this.#layers) {
      layer.width = layer.height = Math.round(this.#side * dpr);
      layer.style.width = layer.style.height = `${this.#side}px`;
    }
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

  /** Puts the salmon on the layer of the river (0) or that of the sea (1), and takes it off the other. */
  #take(layer: 0 | 1): void {
    if (layer === this.#on) return;
    this.#on = layer;
    this.#layers.forEach((one, i) => (one.style.visibility = i === layer ? "" : "hidden"));
  }

  hide(hidden: boolean): void {
    this.#layers[this.#on]!.style.visibility = hidden ? "hidden" : "";
  }

  /**
   * `spine` in the coordinates of the page, which is scrolled to `top` in the window. `light`
   * is how much of the fish is seen.
   */
  draw(
    spine: Float32Array,
    top: number,
    light: number,
    { sea, foot, grown, surface }: Place,
  ): void {
    this.#take(sea ? 1 : 0);
    const to = this.#pens[this.#on]!;
    const from = foot ?? top;
    const side = this.#side;
    const cell = this.#cell;
    const dpr = this.#dpr;
    const middle = ((NODES / 2) | 0) * 2;
    const left = Math.round(spine[middle]! - side / 2);
    const up = Math.round(spine[middle + 1]! - from - side / 2);
    this.#layers[this.#on]!.style.transform = `translate3d(${left}px,${up}px,0)`;
    if (sea) this.#layers[1]!.style.position = foot === undefined ? "fixed" : "absolute";
    const y = up + from - top;
    if (left > innerWidth || left < -side || y > innerHeight || y < -side) return;
    const marks = this.#marks;
    const count = paintFish(spine, this.#build, marks);
    to.setTransform(1, 0, 0, 1, 0, 0);
    to.clearRect(0, 0, side * dpr, side * dpr);
    const half = side / 2;
    for (let o = 0; o < count * MARK; o += MARK) {
      const glyph = marks[o + 3]!;
      let turn = marks[o + 2]! - GLYPHS[glyph]!.angle;
      turn = (turn - Math.PI * Math.round(turn / Math.PI)) * 0.62;
      const size = marks[o + 6]! * grown;
      const c = Math.cos(turn) * size;
      const s = Math.sin(turn) * size;
      const x = marks[o]!;
      const y = marks[o + 1]!;
      let ink = marks[o + 4]! * light;
      if (surface)
        ink *= clamp(0.5 - ((x - surface[0]) * surface[2] + (y - surface[1]) * surface[3]) / 14);
      to.globalAlpha = ink;
      to.setTransform(
        c,
        s,
        -s,
        c,
        (half + (x - left - half) * grown) * dpr,
        (half + (y - from - up - half) * grown) * dpr,
      );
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
