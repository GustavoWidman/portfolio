/** Colours and the font of the page for canvases: CSS values resolved to numbers. */
type Color = [r: number, g: number, b: number];

const known = new Map<string, Color>();
let paint: CanvasRenderingContext2D | undefined;

/** Any CSS colour as `[r, g, b]`, each 0 to 1. */
export function rgb(color: string): Color {
  let found = known.get(color);
  if (!found) known.set(color, (found = resolve(color)));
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

const root = document.documentElement;
const read = (name: string, element: Element): string =>
  getComputedStyle(element).getPropertyValue(name).trim();

/**
 * While the theme changes (`data-dusk`) the page's tokens are on their way from the old values
 * to the new ones. They are the new ones at `themechange`, and are kept from then.
 */
const settled = new Map<string, string>();
document.addEventListener("themechange", () => {
  for (const name of settled.keys()) settled.set(name, read(name, root));
});

/** The value of a colour token (`--fg`, `--water`, `--tint`, …) as it applies at `element`. */
export function token(name: string, element: Element = root): string {
  if (element !== root) return read(name, element);
  if (!("dusk" in root.dataset) || !settled.has(name)) settled.set(name, read(name, root));
  return settled.get(name)!;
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
