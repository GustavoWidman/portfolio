/** Colours of the page for canvases: CSS values resolved to numbers. */
const pixel = document.createElement("canvas");
pixel.width = pixel.height = 1;
const paint = pixel.getContext("2d", { willReadFrequently: true })!;

/** Any CSS colour as `[r, g, b]`, each 0 to 1. */
export function rgb(color: string): [number, number, number] {
  paint.clearRect(0, 0, 1, 1);
  paint.fillStyle = color;
  paint.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = paint.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** The value of a colour token (`--fg`, `--water`, `--tint`, …) as it applies at `element`. */
export function token(name: string, element: Element = document.documentElement): string {
  const probe = document.createElement("i");
  probe.style.cssText = `position:absolute;visibility:hidden;color:var(${name})`;
  element.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

/** The font the canvases draw with, ready to use. */
export async function monoReady(): Promise<string> {
  const family = '"Commit Mono", ui-monospace, Menlo, monospace';
  await Promise.all([
    document.fonts.load(`400 16px ${family}`),
    document.fonts.load(`700 16px ${family}`),
  ]).catch(() => undefined);
  return family;
}
