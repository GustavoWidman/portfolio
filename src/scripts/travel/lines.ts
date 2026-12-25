/**
 * Text as the current writes it: line by line, with a few characters of water at the point
 * that writes. `washOut` takes the text in the window away, `writeIn` brings new text, and
 * `rewrite` does both at once where one text takes the place of another.
 *
 * The lines are uncovered with a mask on the element that holds them, so nothing is measured
 * or laid out again while they run, and the text is there for a reader or a search all along.
 */
import { token } from "../art/ink";
import { clamp, onFrame } from "../clock";

interface Line {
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

/**
 * The elements with text of their own under `root` that are in the window, with their lines,
 * without what is inside `except`.
 */
export function blocks(root: HTMLElement, except = "script"): Block[] {
  const found: Block[] = [];
  const range = document.createRange();
  const walk = (element: HTMLElement): void => {
    if (element.matches(SKIP) || element.matches(except)) return;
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
    if (!near || !box.width || !element.checkVisibility({ visibilityProperty: true })) return;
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

let sheet: HTMLCanvasElement | undefined;
/** How many runs write on it. */
let writers = 0;

/** A canvas over the window for the characters at the pens. */
function water(): CanvasRenderingContext2D {
  sheet ??= document.createElement("canvas");
  const dpr = Math.min(devicePixelRatio || 1, 2);
  sheet.className = "pens";
  sheet.setAttribute("aria-hidden", "true");
  sheet.width = Math.round(innerWidth * dpr);
  sheet.height = Math.round(innerHeight * dpr);
  document.body.append(sheet);
  const to = sheet.getContext("2d")!;
  to.setTransform(dpr, 0, 0, dpr, 0, 0);
  to.textBaseline = "middle";
  to.textAlign = "center";
  to.fillStyle = token("--water");
  return to;
}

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

function pens(to: CanvasRenderingContext2D, lines: Iterable<Line>, time: number): void {
  const tick = Math.floor(time * 22);
  let n = 0;
  for (const line of lines) {
    n++;
    const run = (time - line.wait) * PEN - PAD;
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
}

/** Runs the pens over `parts` until every line is done. */
function run(
  parts: { block: Block; way: Way; keep?: boolean }[],
  signal: AbortSignal,
): Promise<void> {
  const all = parts.filter(({ block }) => block.lines.length);
  if (!all.length) return Promise.resolve();
  const to = water();
  writers++;
  let time = 0;
  for (const { block, way } of all) {
    cover(block, way);
    mask(block, way, 0);
  }
  // One pen for each line, also where an old and a new text share it.
  const drawn = all.filter(({ way }) => way === "in").length
    ? all.filter(({ way }) => way === "in")
    : all;
  const lines = drawn.flatMap(({ block }) => block.lines);
  return new Promise((resolve) => {
    let stop = (): void => {};
    const end = (): void => {
      stop();
      signal.removeEventListener("abort", end);
      for (const { block, keep } of all) if (!keep) uncover(block);
      if (!--writers) sheet?.remove();
      resolve();
    };
    signal.addEventListener("abort", end, { once: true });
    stop = onFrame((_, step) => {
      time += step;
      to.clearRect(0, 0, innerWidth, innerHeight);
      let done = true;
      for (const { block, way } of all) if (!mask(block, way, time)) done = false;
      pens(to, lines, time);
      to.globalAlpha = 1;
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
  return run(
    list.map((block) => ({ block, way: "out", keep: true })),
    signal,
  );
}

/** Writes new text, after `wait` seconds. */
export function writeIn(list: Block[], signal: AbortSignal, wait = 0): Promise<void> {
  inOrder(list, NEXT, LAST, wait);
  return run(
    list.map((block) => ({ block, way: "in" })),
    signal,
  );
}

/** `old` goes as `fresh` comes, in a wave that starts at `from`, a height of the window. */
export function rewrite(
  old: Block[],
  fresh: Block[],
  from: number,
  signal: AbortSignal,
): Promise<void> {
  for (const { lines } of [...old, ...fresh])
    for (const line of lines) line.wait = (Math.abs(line.top - from) / innerHeight) * 0.42;
  return run(
    [
      ...old.map((block) => ({ block, way: "out" as const, keep: true })),
      ...fresh.map((block) => ({ block, way: "in" as const })),
    ],
    signal,
  );
}
