/**
 * Text as the current writes it: line by line, with a few characters of water at the point
 * that writes. `washOut` takes the text in the window away and `writeIn` brings new text.
 *
 * The lines are uncovered with a mask on the element that holds them, so nothing is measured
 * or laid out again while they run, and the text is there for a reader or a search all along.
 */
import { token } from "../art/ink";
import { clamp, onFrame } from "../clock";

export interface Line {
  /** In the element. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** In the window. */
  left: number;
  top: number;
  size: number;
  /** Seconds before the pen reaches it. */
  wait: number;
}

export interface Block {
  element: HTMLElement;
  lines: Line[];
}

/** Pixels the pen covers in a second, and how soft the edge behind it is. */
const PEN = 2300;
const SOFT = 26;
/** Seconds between two lines, and the most that all of them may wait. */
const NEXT = 0.03;
const LAST = 0.42;
const WATER = ["~", "-", "=", "/", "~", "\\", "-", "'"];
/** What holds text but is not written: drawn by itself, or out of sight. */
const SKIP = "[aria-hidden='true'], .visually-hidden, script, style, svg, canvas, button[hidden]";

/** The elements with text of their own under `root` that are in the window, with their lines. */
export function blocks(root: HTMLElement): Block[] {
  const found: Block[] = [];
  const range = document.createRange();
  const walk = (element: HTMLElement): void => {
    if (element.matches(SKIP)) return;
    const box = element.getBoundingClientRect();
    const near = box.bottom > 0 && box.top < innerHeight;
    const own = [...element.childNodes].some(
      (node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim(),
    );
    if (!own) {
      // A box without size may still hold children that are placed elsewhere.
      if (near || !box.height)
        for (const child of element.children) if (child instanceof HTMLElement) walk(child);
      return;
    }
    if (!near || box.width < 2 || !element.checkVisibility({ visibilityProperty: true })) return;
    range.selectNodeContents(element);
    const size = parseFloat(getComputedStyle(element).fontSize);
    const lines: Line[] = [];
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < size * 0.6) continue;
      const last = lines.at(-1);
      if (last && Math.abs(r.bottom - (last.top + last.height)) < size * 0.5) {
        const right = Math.max(last.left + last.width, r.right);
        last.left = Math.min(last.left, r.left);
        last.width = right - last.left;
        last.height = Math.max(last.top + last.height, r.bottom) - Math.min(last.top, r.top);
        last.top = Math.min(last.top, r.top);
      } else
        lines.push({
          x: 0,
          y: 0,
          width: r.width,
          height: r.height,
          left: r.left,
          top: r.top,
          size,
          wait: 0,
        });
    }
    for (const line of lines) {
      line.x = line.left - box.left - element.clientLeft;
      line.y = line.top - box.top - element.clientTop;
    }
    if (lines.length) found.push({ element, lines });
  };
  walk(root);
  return found;
}

let canvas: HTMLCanvasElement | undefined;
/** How many write on it. */
let writers = 0;

/** A canvas over the window for the characters at the pens, there as long as anybody writes. */
export const sheet = {
  open(): CanvasRenderingContext2D {
    writers++;
    canvas ??= document.createElement("canvas");
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.className = "pens";
    canvas.setAttribute("aria-hidden", "true");
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    document.body.append(canvas);
    const to = canvas.getContext("2d")!;
    to.setTransform(dpr, 0, 0, dpr, 0, 0);
    to.textBaseline = "middle";
    to.textAlign = "center";
    to.fillStyle = token("--water");
    return to;
  },
  close(): void {
    if (!--writers) canvas?.remove();
  },
};

type Way = "in" | "out";

/** Room around a line for what hangs over it: markers, underlines, and descenders. */
const PAD = 36;
const over = ({ size }: Line): number => 4 + size * 0.18;

function mask({ element, lines }: Block, way: Way, time: number): boolean {
  const { style } = element;
  const sizes: string[] = [];
  const places: string[] = [];
  let done = true;
  for (const line of lines) {
    const whole = line.width + PAD * 2 + SOFT;
    const run = clamp((time - line.wait) * PEN, 0, whole);
    if (run < whole) done = false;
    const shown = way === "in" ? run : whole - run;
    sizes.push(`${shown.toFixed(1)}px ${(line.height + over(line) * 2).toFixed(1)}px`);
    places.push(
      `${(line.x - PAD + (way === "in" ? 0 : run)).toFixed(1)}px ${(line.y - over(line)).toFixed(1)}px`,
    );
  }
  style.maskSize = sizes.join();
  style.maskPosition = places.join();
  return done;
}

function cover({ element, lines }: Block, way: Way): void {
  const edge =
    way === "in"
      ? `linear-gradient(90deg,#000 calc(100% - ${SOFT}px),transparent)`
      : `linear-gradient(270deg,#000 calc(100% - ${SOFT}px),transparent)`;
  const { style } = element;
  style.maskImage = lines.map(() => edge).join();
  style.maskRepeat = "no-repeat";
  style.maskClip = "no-clip";
}

/** Shows a text whole again, however much of it was covered. */
export function uncover({ element }: Block): void {
  for (const name of ["image", "repeat", "clip", "size", "position"])
    element.style.removeProperty(`mask-${name}`);
  if (!element.getAttribute("style")) element.removeAttribute("style");
}

/** Draws the water at the pens; `at` says how far along its line each of them is. */
export function pens(
  to: CanvasRenderingContext2D,
  lines: Iterable<Line>,
  time: number,
  at: (line: Line) => number,
): void {
  const tick = Math.floor(time * 22);
  let n = 0;
  for (const line of lines) {
    n++;
    const run = at(line);
    if (run < 0 || run > line.width + 40) continue;
    const step = line.size * 0.56;
    to.font = `400 ${line.size.toFixed(1)}px "Commit Mono", monospace`;
    for (let k = 0; k < 4; k++) {
      const x = run - k * step + step * 0.4;
      if (x < 0 || x > line.width) continue;
      to.globalAlpha = [0.95, 0.7, 0.42, 0.2][k]!;
      to.fillText(
        WATER[(tick * 5 + k * 3 + n * 7) % WATER.length]!,
        line.left + x,
        line.top + line.height * 0.54,
      );
    }
  }
  to.globalAlpha = 1;
}

/** Runs the pens over `list` until every line is done. Text that went stays gone. */
function run(list: Block[], way: Way, signal: AbortSignal): Promise<void> {
  const all = list.filter(({ lines }) => lines.length);
  if (!all.length) return Promise.resolve();
  const to = sheet.open();
  let time = 0;
  for (const block of all) {
    cover(block, way);
    mask(block, way, 0);
  }
  const lines = all.flatMap((block) => block.lines);
  return new Promise((resolve) => {
    let stop = (): void => {};
    const end = (): void => {
      stop();
      signal.removeEventListener("abort", end);
      if (way === "in") all.forEach(uncover);
      sheet.close();
      resolve();
    };
    signal.addEventListener("abort", end, { once: true });
    stop = onFrame((_, step) => {
      time += step;
      to.clearRect(0, 0, innerWidth, innerHeight);
      let done = true;
      for (const block of all) if (!mask(block, way, time)) done = false;
      pens(to, lines, time, ({ wait }) => (time - wait) * PEN - PAD);
      if (done) end();
    }, 4);
  });
}

/** The pens start at the top of the window and go down it, however many lines there are. */
function inOrder(list: Block[], next: number, last: number, from = 0): void {
  const lines = list.flatMap((block) => block.lines);
  const between = Math.min(next, last / Math.max(1, lines.length));
  lines.sort((a, b) => a.top - b.top || a.left - b.left);
  lines.forEach((line, i) => (line.wait = from + i * between));
}

/** Takes the text away; it stays gone until `uncover`, since what holds it is about to go too. */
export function washOut(list: Block[], signal: AbortSignal): Promise<void> {
  inOrder(list, 0.012, 0.12);
  return run(list, "out", signal);
}

/** Writes new text, after `wait` seconds. */
export function writeIn(list: Block[], signal: AbortSignal, wait = 0): Promise<void> {
  inOrder(list, NEXT, LAST, wait);
  return run(list, "in", signal);
}
