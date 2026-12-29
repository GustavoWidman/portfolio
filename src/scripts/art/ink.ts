/** Colours and the font of the page for canvases: CSS values resolved to numbers. */
import { mix } from "../clock";

type Color = [r: number, g: number, b: number];

const known = new Map<string, Color>();
let paint: CanvasRenderingContext2D | undefined;

/** Any CSS colour as `[r, g, b]`, each 0 to 1. */
export function rgb(color: string): Color {
  let found = known.get(color);
  if (found) return found;
  // A change of theme goes through many colours that never come again.
  if (known.size > 200) known.clear();
  known.set(color, (found = resolve(color)));
  return found;
}

function resolve(color: string): Color {
  const hex = /^#([\da-f]{6})$/i.exec(color)?.[1];
  if (hex) {
    const n = parseInt(hex, 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  if (!paint) {
    const pixel = document.createElement("canvas");
    pixel.width = pixel.height = 1;
    paint = pixel.getContext("2d", { willReadFrequently: true })!;
  }
  paint.clearRect(0, 0, 1, 1);
  paint.fillStyle = color;
  paint.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = paint.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** A colour as numbers, for a shader. */
export type Colour = readonly number[];

/** `t` of the way from one colour to the other. */
export const blend = (a: Colour, b: Colour, t: number): Colour => a.map((x, i) => mix(x, b[i]!, t));

/** The same colour for a style, or for a 2D canvas. */
export const css = (color: Colour): string =>
  `rgb(${color.map((v) => Math.round(v * 255)).join(" ")})`;

/** The value of a colour token (`--fg`, `--water`, `--tint`, …) as it applies at `element`. */
export function token(name: string, element: Element = document.body): string {
  return getComputedStyle(element).getPropertyValue(name).trim();
}

const FAMILY = '"Commit Mono", ui-monospace, Menlo, monospace';
let ready: Promise<string> | undefined;

/** The font the canvases draw with, ready to use. */
export function monoReady(): Promise<string> {
  ready ??= Promise.all([
    document.fonts.load(`400 16px ${FAMILY}`),
    document.fonts.load(`700 16px ${FAMILY}`),
  ]).then(
    () => FAMILY,
    () => FAMILY,
  );
  return ready;
}
